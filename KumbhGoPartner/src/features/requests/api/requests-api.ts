import {request} from '../../../core/api/api-client';

export async function listPartnerRequests() {
  return request<unknown[]>('/driver/requests');
}

export async function updateRequest(id: string, status: 'accepted' | 'rejected' | 'completed') {
  return request<unknown>(`/driver/requests/${id}/status`, {method: 'POST', body: JSON.stringify({status})});
}
