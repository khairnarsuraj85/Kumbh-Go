import { request } from '../../../core/api/api-client';

export type EmergencyContact = {
  id: string;
  name: string;
  phone: string;
  address: string;
};

export async function listEmergencyServices() {
  return request<EmergencyContact[]>('/emergency');
}
