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
};

export async function createBooking(input: CreateBookingInput) {
  return request<{id: string}>('/bookings', {method: 'POST', body: JSON.stringify(input)});
}

export async function listBookings() {
  return request<unknown[]>('/bookings');
}
