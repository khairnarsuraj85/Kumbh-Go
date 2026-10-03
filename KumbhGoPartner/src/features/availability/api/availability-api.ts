import {request} from '../../../core/api/api-client';

export type AvailabilityUpdate = {date: string; available: number};

export async function updateRoomAvailability(businessId: string, roomId: string, input: AvailabilityUpdate) {
  return request<unknown>(`/businesses/${businessId}/rooms/${roomId}/availability`, {method: 'PUT', body: JSON.stringify(input)});
}
