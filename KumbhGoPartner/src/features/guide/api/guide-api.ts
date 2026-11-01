import { request } from '../../../core/api/api-client';
import { Partner } from '../../onboarding/types/partner';

export type GuideTourStatus = 'draft' | 'published' | 'archived';
export type GuidePricingUnit =
  | 'per_hour'
  | 'per_tour'
  | 'per_person'
  | 'per_group'
  | 'custom_quote';

export type GuideTour = {
  id: string;
  partner_id: string;
  created_at?: string;
  updated_at?: string;
  title: string;
  short_description: string;
  description: string;
  category: string;
  start_location: string;
  meeting_point: string;
  end_location: string;
  itinerary: string[];
  duration_minutes: number;
  languages: string[];
  min_group_size: number;
  max_group_size: number | null;
  tour_type: string;
  accessibility_info: string;
  family_friendly: boolean;
  senior_friendly: boolean;
  included_services: string[];
  excluded_services: string[];
  visitor_instructions: string;
  cancellation_policy: string;
  cover_photo_id: string | null;
  photos: string[];
  pricing_unit: GuidePricingUnit;
  price_rupees: number | null;
  is_starting_price: boolean;
  additional_fees: string;
  is_kumbh_tour: boolean;
  service_start_date: string | null;
  service_end_date: string | null;
  walking_distance_km: number | null;
  status: GuideTourStatus;
};

export type GuideAvailability = {
  id?: string;
  partner_id?: string;
  weekly_hours: Record<string, [string, string][]>;
  unavailable_dates: string[];
  daily_tour_limit: number | null;
  max_participants: number | null;
  service_start_date: string | null;
  service_end_date: string | null;
  is_paused: boolean;
  booking_confirmation_required?: true;
};

const toursEndpoint = '/partners/me/guide/tours';
const profileEndpoint = '/partners/me/guide/profile';

export async function saveGuideProfile(values: {
  details?: Record<string, string | string[]>;
  profile_photo?: string | null;
}) {
  return (await request<Partner>(profileEndpoint, {
    method: 'PUT',
    body: JSON.stringify(values),
  })).data;
}

export async function listGuideTours() {
  return (await request<GuideTour[]>(toursEndpoint)).data ?? [];
}

export async function saveGuideTour(
  values: Record<string, unknown>,
  id?: string,
) {
  const result = await request<GuideTour>(
    `${toursEndpoint}${id ? `/${encodeURIComponent(id)}` : ''}`,
    { method: id ? 'PATCH' : 'POST', body: JSON.stringify(values) },
  );
  return result.data;
}

export async function archiveGuideTour(id: string) {
  await request<{ archived: boolean }>(
    `${toursEndpoint}/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

export async function getGuideAvailability() {
  return (await request<GuideAvailability | null>(
    '/partners/me/guide/availability',
  )).data;
}

export async function saveGuideAvailability(values: Partial<GuideAvailability>) {
  return (await request<GuideAvailability>('/partners/me/guide/availability', {
    method: 'PUT',
    body: JSON.stringify(values),
  })).data;
}
