export type PartnerType =
  | 'HOTEL'
  | 'RESTAURANT'
  | 'AUTO_RICKSHAW'
  | 'CAB'
  | 'PARKING'
  | 'BUS'
  | 'OTHER';
export type FieldDefinition = {
  key: string;
  label: string;
  kind: string;
  required: boolean;
};
export type RoleDefinition = {
  type: PartnerType;
  label: string;
  category: string;
  fields: FieldDefinition[];
  documents: {
    key: string;
    label: string;
    required: boolean;
    mime_types: string[];
  }[];
  features: string[];
};
export type Plan = {
  id: string;
  name: string;
  currency: string;
  monthly_price_minor: number;
  trial_days: number;
};
export type Catalog = {
  roles: RoleDefinition[];
  common_fields: FieldDefinition[];
  plan: Plan;
};
export type Partner = {
  id: string;
  business_id: string | null;
  partner_type: PartnerType;
  common: Record<string, string | number>;
  details: Record<string, string>;
  operations: Record<string, string | boolean>;
  verification_status: string;
  review_note: string;
  documents: { document_type: string; upload_id: string }[];
  access: {
    allowed: boolean;
    reason: string | null;
    subscription: {
      status: string;
      valid_until: string | null;
      trial_started_at: string | null;
      plan: Plan;
    };
  };
};
