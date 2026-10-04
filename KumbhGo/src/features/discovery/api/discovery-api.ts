import {request} from '../../../core/api/api-client';
import {DiscoveryItem} from '../../../core/types/api';
import {DiscoveryQuery} from '../types/discovery';

function toQuery(query: DiscoveryQuery) {
  const params = new URLSearchParams();
  if (query.latitude !== undefined) params.set('latitude', String(query.latitude));
  if (query.longitude !== undefined) params.set('longitude', String(query.longitude));
  if (query.radiusKm !== undefined) params.set('radius', String(query.radiusKm));
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.search) params.set('q', query.search);
  return params.toString();
}

export async function listDiscovery(category: DiscoveryQuery['category'], query: DiscoveryQuery) {
  const suffix = toQuery(query);
  return request<DiscoveryItem[]>(`/${category}${suffix ? `?${suffix}` : ''}`);
}

export async function listDirectory(
  category: string,
  page: number,
  search: string,
) {
  const params = new URLSearchParams({ page: String(page) });
  if (search.trim()) params.set('q', search.trim());
  return request<DiscoveryItem[]>(`/${category}?${params.toString()}`);
}

export function getDirectoryItem(category: string, id: string) {
  return request<DiscoveryItem>(`/${category}/${encodeURIComponent(id)}`);
}

export function listDirectoryExtras(
  category: string,
  id: string,
  kind: 'rooms' | 'menu',
) {
  return request<DiscoveryItem[]>(
    `/${category}/${encodeURIComponent(id)}/${kind}`,
  );
}

export function listNearbyGhats() {
  return request<DiscoveryItem[]>('/places/nearby?category=ghat');
}

export function createPartnerServiceRequest(id: string, message: string) {
  return request(`/partner-services/${encodeURIComponent(id)}/requests`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}
