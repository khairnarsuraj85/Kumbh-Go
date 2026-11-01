import { request } from '../../../core/api/api-client';
import { getCurrentLocation } from '../../../services/location/location-service';
import type { Partner } from '../../onboarding/types/partner';
import {
  listPartnerBookings,
  updateBooking,
} from '../../bookings/api/bookings-api';
import type { PartnerUser } from '../../../core/types/api';
import type {
  TransportAvailabilityStatus,
  TransportPartnerType,
  TransportRideRequest,
} from '../types/transport';
import {
  saveTransportAvailabilityStatus,
} from '../services/transport-profile-service';

type AvailabilityResult = {
  status: TransportAvailabilityStatus;
  backendPersisted: boolean;
  refreshWorkspace?: boolean;
  notice?: string;
};

function toString(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function locationLabel(value: unknown) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const point = value as Record<string, unknown>;
  return toString(point.name || point.label || point.address);
}

function mapRideRequest(value: Record<string, unknown>): TransportRideRequest {
  const metadata =
    value.metadata && typeof value.metadata === 'object'
      ? (value.metadata as Record<string, unknown>)
      : {};
  const fareMinorUnits =
    typeof value.fare_minor_units === 'number'
      ? value.fare_minor_units
      : undefined;
  return {
    id: toString(value.id),
    status: toString(value.status),
    rideStatus: toString(value.ride_status),
    serviceType: toString(value.service_type),
    createdAt: toString(value.created_at),
    startTime: toString(value.start_time),
    endTime: toString(value.end_time),
    message: toString(metadata.message),
    pickup: locationLabel(metadata.pickup),
    destination: locationLabel(metadata.destination),
    passengers:
      typeof metadata.passengers === 'number' ? metadata.passengers : undefined,
    estimatedDistanceMeters:
      typeof metadata.distance_meters === 'number'
        ? metadata.distance_meters
        : undefined,
    fareMinorUnits,
    currency: toString(value.currency) || undefined,
  };
}

export async function setTransportAvailability(input: {
  user: PartnerUser;
  partner: Partner;
  available: boolean;
  developmentPreview: boolean;
}): Promise<AvailabilityResult> {
  const { user, partner, available, developmentPreview } = input;
  if (!isSupportedTransportRole(partner.partner_type))
    throw new Error('Availability is only available for transport partners.');
  const requestedStatus = available ? 'ONLINE' : 'OFFLINE';

  if (
    partner.partner_type === 'AUTO_RICKSHAW' &&
    user.role === 'driver' &&
    !developmentPreview
  ) {
    let point = await getCurrentLocation();
    if (!point.coordinates && !available) {
      const latitude = Number(partner.common.latitude);
      const longitude = Number(partner.common.longitude);
      if (Number.isFinite(latitude) && Number.isFinite(longitude))
        point = {
          state: 'granted',
          coordinates: { latitude, longitude, accuracy: 0 },
        };
    }
    if (!point.coordinates)
      throw new Error(
        point.message || 'Location is required to update driver availability.',
      );
    await request<{
      id: string;
      vehicle_number: string;
      latitude: number;
      longitude: number;
      location_at: string | null;
      approved: boolean;
      available: boolean;
    }>('/driver/profile', {
      method: 'PUT',
      body: JSON.stringify({
        vehicle_number: partner.details.vehicle_number,
        latitude: point.coordinates.latitude,
        longitude: point.coordinates.longitude,
        available,
      }),
    });
    await saveTransportAvailabilityStatus(user.id, partner.partner_type, requestedStatus);
    return { status: requestedStatus, backendPersisted: true, refreshWorkspace: true };
  }

  if (
    partner.partner_type === 'CAB' &&
    !developmentPreview
  ) {
    await request<Partner>('/partners/me/operations', {
      method: 'PUT',
      body: JSON.stringify({
        service_area: toString(partner.details.service_area),
        available,
      }),
    });
    await saveTransportAvailabilityStatus(user.id, partner.partner_type, requestedStatus);
    return {
      status: requestedStatus,
      backendPersisted: true,
      refreshWorkspace: true,
    };
  }

  await saveTransportAvailabilityStatus(
    user.id,
    partner.partner_type,
    requestedStatus,
  );
  return {
    status: requestedStatus,
    backendPersisted: false,
    notice:
      developmentPreview
        ? 'Availability is saved in development preview only.'
        : partner.partner_type === 'AUTO_RICKSHAW'
        ? 'Availability is saved on this device. Live ride operations require a driver-enabled account.'
        : 'Availability is saved in development preview only.',
  };
}

export async function listTransportRideRequests(input: {
  partner: Partner;
  user: PartnerUser;
  developmentPreview?: boolean;
}): Promise<{ supported: boolean; requests: TransportRideRequest[] }> {
  const { partner, user, developmentPreview = false } = input;
  if (!isSupportedTransportRole(partner.partner_type))
    return { supported: false, requests: [] };
  if (developmentPreview) return { supported: false, requests: [] };
  if (partner.partner_type === 'AUTO_RICKSHAW') {
    if (user.role !== 'driver') return { supported: false, requests: [] };
    const result = await request<Record<string, unknown>[]>('/driver/requests');
    return {
      supported: true,
      requests: (result.data ?? []).map(mapRideRequest),
    };
  }
  if (!partner.business_id) return { supported: false, requests: [] };
  const result = await listPartnerBookings(partner.business_id);
  return {
    supported: true,
    requests: (result.data ?? [])
      .filter(booking => (booking.service_type || '').toLowerCase() === 'cab')
      .map(booking => mapRideRequest(booking as unknown as Record<string, unknown>)),
  };
}

export type TransportRideAction =
  | 'accepted'
  | 'arriving'
  | 'trip_started'
  | 'completed'
  | 'cancelled'
  | 'confirmed'
  | 'failed';

export async function updateTransportRideRequest(input: {
  partner: Partner;
  user: PartnerUser;
  requestId: string;
  action: TransportRideAction;
}) {
  const { partner, user, requestId, action } = input;
  if (!isSupportedTransportRole(partner.partner_type))
    throw new Error('Ride actions are only available for transport partners.');
  if (partner.partner_type === 'AUTO_RICKSHAW') {
    if (user.role !== 'driver')
      throw new Error('Ride actions require a driver-enabled account.');
    return request<unknown>(`/driver/requests/${requestId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status: action }),
    });
  }
  if (!partner.business_id)
    throw new Error('A registered business is required to manage cab requests.');
  const bookingAction =
    action === 'confirmed' || action === 'failed' || action === 'completed' || action === 'cancelled'
      ? action
      : action === 'accepted'
        ? 'confirmed'
        : undefined;
  if (!bookingAction)
    throw new Error('This transport action is not supported for cab bookings.');
  return updateBooking(partner.business_id, requestId, bookingAction);
}

export function getTransportAvailabilityStatus(input: {
  partner: Partner;
  savedStatus: TransportAvailabilityStatus;
  busy: boolean;
}) {
  if (input.busy) return 'BUSY';
  if (input.partner.partner_type === 'CAB')
    return input.partner.operations.available ? 'ONLINE' : 'OFFLINE';
  return input.savedStatus;
}

export function isSupportedTransportRole(role: unknown): role is TransportPartnerType {
  return role === 'AUTO_RICKSHAW' || role === 'CAB';
}
