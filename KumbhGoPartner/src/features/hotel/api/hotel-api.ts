import {request} from '../../../core/api/api-client';
import {HotelListing, HotelRoom} from '../types/hotel';

export async function getHotelListing(businessId: string) {
  return request<HotelListing | null>(`/businesses/${businessId}/listing`);
}

export async function saveHotelListing(
  businessId: string,
  input: Omit<HotelListing, 'id'>,
) {
  return request<HotelListing>(`/businesses/${businessId}/listing`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function listHotelRooms(businessId: string) {
  return request<HotelRoom[]>(`/businesses/${businessId}/rooms`);
}

export async function addHotelRoom(
  businessId: string,
  input: Omit<HotelRoom, 'id'>,
) {
  return request<HotelRoom>(`/businesses/${businessId}/rooms`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateHotelRoom(
  businessId: string,
  roomId: string,
  input: Partial<Omit<HotelRoom, 'id'>>,
) {
  return request<HotelRoom>(`/businesses/${businessId}/rooms/${roomId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function setHotelRoomAvailability(
  businessId: string,
  roomId: string,
  date: string,
  available: number,
) {
  return request<{date: string; available: number}>(
    `/businesses/${businessId}/rooms/${roomId}/availability`,
    {method: 'PUT', body: JSON.stringify({date, available})},
  );
}

export async function getHotelAvailability(
  listingId: string,
  checkIn: string,
  checkOut: string,
) {
  const params = new URLSearchParams({check_in: checkIn, check_out: checkOut});
  return request<Array<HotelRoom & {available: number}>>(
    `/hotels/${listingId}/availability?${params.toString()}`,
  );
}
