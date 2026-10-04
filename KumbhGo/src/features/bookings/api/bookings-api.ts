import {request} from '../../../core/api/api-client';

export type BookingCapability = {
  supports_booking?: boolean;
  supports_live_availability?: boolean;
  supports_contact?: boolean;
  supports_online_payment?: boolean;
};

export type CreateBookingInput = {
  service_type: string;
  service_id: string;
  start_time?: string;
  end_time?: string;
  metadata?: Record<string, unknown>;
};

export async function createBooking(input: CreateBookingInput) {
  return request<{id: string}>('/bookings', {method: 'POST', body: JSON.stringify(input)});
}

export async function listBookings() {
  return request<Record<string, unknown>[]>('/bookings');
}

export function cancelBooking(id: string) {
  return request(`/bookings/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
  });
}
