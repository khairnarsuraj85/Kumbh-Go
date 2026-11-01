import { request } from '../../../core/api/api-client';

export type PartnerBooking = {
  id: string;
  status?: string;
  service_type?: string;
  service_id?: string;
  created_at?: string;
  start_time?: string;
  end_time?: string;
  name?: string;
  metadata?: {
    message?: string;
    tour_title?: string;
    participants?: number;
    preferred_language?: string | null;
    request_type?: string;
    vehicle_type?: string;
  };
};
export type BookingAction = 'confirmed' | 'failed' | 'completed' | 'cancelled';

export async function listPartnerBookings(businessId: string) {
  return request<PartnerBooking[]>(`/businesses/${businessId}/bookings`);
}

export async function updateBooking(
  businessId: string,
  id: string,
  status: BookingAction,
) {
  return request<PartnerBooking>(
    `/businesses/${businessId}/bookings/${id}/status`,
    { method: 'POST', body: JSON.stringify({ status }) },
  );
}
