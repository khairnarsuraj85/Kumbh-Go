import type {
  Catalog,
  Partner,
  PartnerType,
} from '../../features/onboarding/types/partner';
import type { PartnerUser } from '../types/api';

const DEVELOPMENT_PARTNER_ID_PREFIX = 'development-partner-preview';

const plan = {
  id: 'development-preview-plan',
  name: 'Partner Monthly',
  currency: 'INR',
  monthly_price_minor: 49900,
  trial_days: 10,
};

const roleDetails: Record<
  PartnerType,
  { label: string; category: string; features: string[] }
> = {
  HOTEL: {
    label: 'Hotel / stay',
    category: 'hotel',
    features: ['Rooms', 'Availability', 'Bookings'],
  },
  RESTAURANT: {
    label: 'Restaurant',
    category: 'restaurant',
    features: ['Menu', 'Availability', 'Bookings'],
  },
  AUTO_RICKSHAW: {
    label: 'Auto rickshaw',
    category: 'transport',
    features: ['Vehicle', 'Availability', 'Ride requests'],
  },
  CAB: {
    label: 'Cab',
    category: 'transport',
    features: ['Vehicle', 'Availability', 'Ride requests'],
  },
  PARKING: {
    label: 'Parking Facility',
    category: 'parking',
    features: ['Facility profile', 'Capacity', 'Pricing', 'Availability', 'Reservations'],
  },
  BUS: {
    label: 'Bus operator',
    category: 'transport',
    features: ['Vehicle', 'Routes', 'Schedules'],
  },
  TOUR_GUIDE: {
    label: 'Tourist Guide / Local Guide',
    category: 'local_service',
    features: ['Guide profile', 'Tour experiences', 'Availability', 'Inquiries'],
  },
  OTHER: {
    label: 'Other service',
    category: 'local_service',
    features: ['Services', 'Requests'],
  },
};

export function createDevelopmentPartnerUser(
  partnerType: PartnerType,
): PartnerUser {
  return {
    id: `${DEVELOPMENT_PARTNER_ID_PREFIX}:${partnerType}`,
    name: 'Development Partner',
    phone: '+910000000000',
    role: 'business_owner',
  };
}

export function isDevelopmentPartnerUser(userId?: string | null) {
  return Boolean(
    userId?.startsWith(`${DEVELOPMENT_PARTNER_ID_PREFIX}:`),
  );
}

export function getDevelopmentPartnerType(userId?: string | null): PartnerType {
  const partnerType = userId?.split(':')[1] as PartnerType | undefined;
  return partnerType && partnerType in roleDetails ? partnerType : 'HOTEL';
}

export function createDevelopmentPartnerCatalog(
  partnerType: PartnerType,
): Catalog {
  const role = roleDetails[partnerType];
  return {
    roles: [
      {
        type: partnerType,
        label: role.label,
        category: role.category,
        fields: [],
        documents: [],
        features: role.features,
        settings: partnerType === 'PARKING'
          ? {
              facility_types: ['OPEN_AIR', 'COVERED', 'MULTI_LEVEL', 'PRIVATE_LOT', 'OTHER'],
              vehicle_categories: ['two_wheeler', 'car', 'auto_rickshaw', 'bus', 'other'],
              pricing_models: ['hourly', 'fixed_duration', 'daily', 'other'],
            }
          : undefined,
      },
    ],
    common_fields: [],
    plan,
  };
}

export function createDevelopmentPartnerProfile(
  partnerType: PartnerType,
): Partner {
  const validUntil = new Date(
    Date.now() + plan.trial_days * 24 * 60 * 60 * 1000,
  ).toISOString();
  return {
    id: DEVELOPMENT_PARTNER_ID_PREFIX,
    business_id: 'development-preview-business',
    partner_type: partnerType,
    common: {
      full_name: 'Development Partner',
      phone: '+910000000000',
      business_name: 'KumbhGo Demo Partner',
      address: 'Nashik, Maharashtra',
      city: 'Nashik',
      latitude: 20.0059,
      longitude: 73.7897,
    },
    details: {
      property_type: 'Hotel',
      vehicle_number: 'MH 15 AB 1234',
      vehicle_model: 'Demo vehicle',
      service_area: 'Nashik',
      room_types: 'Standard, Family',
      room_count: '12',
      amenities: 'Wi-Fi, parking',
      check_in: '12:00',
      check_out: '11:00',
      guide_name: 'Nashik Local Guide',
      introduction: 'Development preview guide profile.',
      biography: '',
      operating_area: 'Nashik',
      service_locations: ['nashik'],
      languages: ['en-IN', 'hi-IN'],
      years_experience: '0',
      specializations: ['local_sightseeing'],
      service_categories: ['local_sightseeing'],
    },
    operations: {
      route: 'Nashik city loop',
      schedule: 'Every 30 minutes',
      available: true,
    },
    verification_status: 'APPROVED',
    review_note: '',
    documents: [],
    access: {
      allowed: true,
      reason: null,
      subscription: {
        status: 'TRIAL',
        valid_until: validUntil,
        trial_started_at: new Date().toISOString(),
        billing_store: null,
        store_product_id: null,
        plan,
      },
    },
  };
}
