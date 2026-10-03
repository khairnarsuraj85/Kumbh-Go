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
