import {request} from '../../../core/api/api-client';

export async function listSavedPlaces() {
  return request<Record<string, unknown>[]>('/users/me/saved-places');
}

export async function savePlace(placeId: string, placeType: 'restaurant' | 'hotel' | 'parking' | 'place') {
  return request<unknown>('/users/me/saved-places', {method: 'POST', body: JSON.stringify({place_id: placeId, place_type: placeType})});
}

export async function removeSavedPlace(placeId: string) {
  return request<unknown>(`/users/me/saved-places/${placeId}`, {method: 'DELETE'});
}
