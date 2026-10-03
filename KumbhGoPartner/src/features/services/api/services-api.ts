import {request} from '../../../core/api/api-client';

export type ServiceCapability = {
  supports_booking?: boolean;
  supports_live_availability?: boolean;
  supports_contact?: boolean;
  supports_online_payment?: boolean;
};

export async function listServices(businessId: string) {
  return request<unknown>(`/businesses/${businessId}/listing`);
}

export async function addMenuItem(businessId: string, input: {name: string; price: number; description?: string; is_available?: boolean}) {
  return request<unknown>(`/businesses/${businessId}/menu`, {method: 'POST', body: JSON.stringify(input)});
}

export async function addRoom(businessId: string, input: {name: string; capacity: number; quantity: number; price: number; is_active?: boolean}) {
  return request<unknown>(`/businesses/${businessId}/rooms`, {method: 'POST', body: JSON.stringify(input)});
}
