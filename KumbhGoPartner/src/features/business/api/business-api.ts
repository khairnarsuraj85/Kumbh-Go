import {request} from '../../../core/api/api-client';
import {Business} from '../../../core/types/api';

export async function getBusiness(id: string) {
  return request<Business>(`/businesses/${id}`);
}

export async function updateBusiness(id: string, input: Partial<Business>) {
  return request<Business>(`/businesses/${id}`, {method: 'PATCH', body: JSON.stringify(input)});
}
