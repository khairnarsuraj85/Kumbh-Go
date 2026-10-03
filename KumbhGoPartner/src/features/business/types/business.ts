import {PartnerRole} from '../../../core/types/api';

export type BusinessProfile = {
  id: string;
  name: string;
  business_type: PartnerRole;
  description?: string;
  address?: string;
  phone?: string;
  status: 'pending' | 'verified' | 'rejected' | 'suspended';
};
