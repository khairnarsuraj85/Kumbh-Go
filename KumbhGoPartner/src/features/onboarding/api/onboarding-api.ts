import {request} from '../../../core/api/api-client';
import {Business, PartnerRole} from '../../../core/types/api';

export type BusinessRegistration = {business_name: string; owner_name: string; category: PartnerRole; address: string; latitude: number; longitude: number; phone: string};

export async function registerBusiness(input: BusinessRegistration) {
  return request<Business>('/businesses', {method: 'POST', body: JSON.stringify(input)});
}

export async function listOwnedBusinesses() {
  return request<Business[]>('/businesses/mine');
}
