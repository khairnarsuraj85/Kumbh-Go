export type PartnerRole = 'restaurant' | 'hotel' | 'parking' | 'transport' | 'rickshaw' | 'local_service';

export type PartnerUser = {
  id: string;
  name: string;
  phone: string;
  role: string;
  businessTypes?: PartnerRole[];
};

export type SessionPayload = {
  user: PartnerUser;
  access_token: string;
  refresh_token?: string;
};

export type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {page: number; limit?: number; total: number; total_pages: number};
  error?: {code?: string; message: string; fields?: Record<string, string[]>};
};

export type Business = {
  id: string;
  name?: string;
  business_type?: PartnerRole;
  status?: string;
  address?: string;
  [key: string]: unknown;
};
