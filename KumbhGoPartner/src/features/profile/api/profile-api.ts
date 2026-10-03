import {request} from '../../../core/api/api-client';
import {PartnerUser} from '../../../core/types/api';

export async function getPartnerProfile() {
  return request<PartnerUser>('/users/me');
}
