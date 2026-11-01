import { request } from '../src/core/api/api-client';
import { getCurrentLocation } from '../src/services/location/location-service';
import {
  listPartnerBookings,
  updateBooking,
} from '../src/features/bookings/api/bookings-api';
import {
  listTransportRideRequests,
  setTransportAvailability,
  updateTransportRideRequest,
} from '../src/features/transport/api/transport-api';
import { saveTransportAvailabilityStatus } from '../src/features/transport/services/transport-profile-service';
import type { Partner } from '../src/features/onboarding/types/partner';
import type { PartnerUser } from '../src/core/types/api';

jest.mock('../src/core/api/api-client', () => ({ request: jest.fn() }));
jest.mock('../src/services/location/location-service', () => ({ getCurrentLocation: jest.fn() }));
jest.mock('../src/features/bookings/api/bookings-api', () => ({
  listPartnerBookings: jest.fn(),
  updateBooking: jest.fn(),
}));
jest.mock('../src/features/transport/services/transport-profile-service', () => ({
  saveTransportAvailabilityStatus: jest.fn().mockResolvedValue(undefined),
}));

const commonProfile: Partner = {
  id: 'partner-1',
  business_id: 'business-1',
  partner_type: 'CAB',
  common: { full_name: 'Partner', business_name: 'Cab Service' },
  details: { vehicle_number: 'MH12AB1234', service_area: 'Nashik' },
  operations: { available: false },
  verification_status: 'APPROVED',
  review_note: '',
  documents: [],
  access: {
    allowed: true,
    reason: null,
    subscription: {
      status: 'TRIALING',
      valid_until: null,
      trial_started_at: null,
      billing_store: null,
      store_product_id: null,
      plan: { id: 'transport', name: 'Transport', currency: 'INR', monthly_price_minor: 49900, trial_days: 10 },
    },
  },
};

const user = (role: PartnerUser['role']): PartnerUser => ({
  id: 'user-1',
  name: 'Partner',
  phone: '+919876543210',
  role,
});

beforeEach(() => {
  jest.clearAllMocks();
});

test('auto partner owner cannot use driver dispatch endpoints', async () => {
  const autoProfile = { ...commonProfile, partner_type: 'AUTO_RICKSHAW' as const };
  const result = await listTransportRideRequests({ partner: autoProfile, user: user('business_owner') });
  expect(result).toEqual({ supported: false, requests: [] });
  expect(request).not.toHaveBeenCalled();

  const availability = await setTransportAvailability({
    partner: autoProfile,
    user: user('business_owner'),
    available: true,
    developmentPreview: false,
  });
  expect(availability.backendPersisted).toBe(false);
  expect(availability.notice).toContain('driver-enabled account');
  expect(saveTransportAvailabilityStatus).toHaveBeenCalledWith('user-1', 'AUTO_RICKSHAW', 'ONLINE');
  expect(request).not.toHaveBeenCalled();
});

test('driver-enabled auto partner requests location and uses supported dispatch APIs', async () => {
  const autoProfile = { ...commonProfile, partner_type: 'AUTO_RICKSHAW' as const };
  (getCurrentLocation as jest.Mock).mockResolvedValue({
    state: 'granted',
    coordinates: { latitude: 19.99, longitude: 73.78 },
  });
  (request as jest.Mock).mockResolvedValue({ data: [{ id: 'ride-1', ride_status: 'searching' }] });
  const availability = await setTransportAvailability({
    partner: autoProfile,
    user: user('driver'),
    available: true,
    developmentPreview: false,
  });
  expect(availability.backendPersisted).toBe(true);
  expect(getCurrentLocation).toHaveBeenCalled();
  expect(request).toHaveBeenCalledWith('/driver/profile', expect.any(Object));

  const requests = await listTransportRideRequests({ partner: autoProfile, user: user('driver') });
  expect(requests).toEqual({
    supported: true,
    requests: [expect.objectContaining({ id: 'ride-1', rideStatus: 'searching' })],
  });
  await updateTransportRideRequest({
    partner: autoProfile,
    user: user('driver'),
    requestId: 'ride-1',
    action: 'accepted',
  });
  expect(request).toHaveBeenCalledWith('/driver/requests/ride-1/status', expect.any(Object));
});

test('cab availability and bookings use partner APIs', async () => {
  (request as jest.Mock).mockResolvedValue({ data: commonProfile });
  (listPartnerBookings as jest.Mock).mockResolvedValue({
    data: [
      { id: 'booking-hotel', status: 'pending', service_type: 'hotel' },
      { id: 'booking-1', status: 'pending', service_type: 'CAB' },
    ],
  });
  const availability = await setTransportAvailability({
    partner: commonProfile,
    user: user('business_owner'),
    available: true,
    developmentPreview: false,
  });
  expect(availability.backendPersisted).toBe(true);
  expect(request).toHaveBeenCalledWith('/partners/me/operations', expect.any(Object));

  const requests = await listTransportRideRequests({ partner: commonProfile, user: user('business_owner') });
  expect(listPartnerBookings).toHaveBeenCalledWith('business-1');
  expect(requests.requests).toEqual([expect.objectContaining({ id: 'booking-1', status: 'pending' })]);

  await updateTransportRideRequest({
    partner: commonProfile,
    user: user('business_owner'),
    requestId: 'booking-1',
    action: 'accepted',
  });
  expect(updateBooking).toHaveBeenCalledWith('business-1', 'booking-1', 'confirmed');
});
