import { request } from '../../../core/api/api-client';

export type JourneyPreferences = Record<string, string | string[]>;
export type JourneyPlan = { id: string; preferences: JourneyPreferences };

export function getJourneyOptions() {
  return request<Record<string, string[]>>('/journeys/options');
}

export function listJourneyPlans() {
  return request<JourneyPlan[]>('/journeys');
}

export function saveJourneyPlan(
  preferences: JourneyPreferences,
  id?: string,
) {
  return request<JourneyPlan>(id ? `/journeys/${encodeURIComponent(id)}` : '/journeys', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify({ preferences }),
  });
}
