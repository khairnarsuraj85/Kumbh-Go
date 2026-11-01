export type PartnerType =
  | 'HOTEL'
  | 'RESTAURANT'
  | 'AUTO_RICKSHAW'
  | 'CAB'
  | 'PARKING'
  | 'BUS'
  | 'TOUR_GUIDE'
  | 'OTHER';
export type FieldDefinition = {
  key: string;
  label: string;
  kind: string;
  required: boolean;
  options?: string[];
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
  capabilities?: {
    orders?: boolean;
    earnings?: boolean;
    bookings?: boolean;
  };
  media_categories?: string[];
  settings?: {
    amenities?: string[];
    room_types?: string[];
    bed_types?: string[];
    property_types?: string[];
    cuisines?: string[];
    restaurant_food_types?: string[];
    menu_food_types?: string[];
    facility_types?: string[];
    vehicle_categories?: string[];
    pricing_models?: string[];
    bus_service_categories?: string[];
    guide_specializations?: string[];
    guide_service_locations?: string[];
    guide_languages?: string[];
    guide_service_categories?: string[];
    guide_tour_types?: string[];
    guide_pricing_units?: string[];
  };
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
  details: Record<string, string | number | string[]>;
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
      billing_store: 'apple' | 'google' | null;
      store_product_id: string | null;
      plan: Plan;
    };
  };
};
