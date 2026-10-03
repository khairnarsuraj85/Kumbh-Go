import {request} from '../../../core/api/api-client';
import {DiscoveryItem} from '../../../core/types/api';

export type SearchGroups = {
  restaurants?: DiscoveryItem[];
  hotels?: DiscoveryItem[];
  parking?: DiscoveryItem[];
  places?: DiscoveryItem[];
  bus_routes?: DiscoveryItem[];
};

export type SearchQuery = {
  q: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
};

export async function search(query: SearchQuery) {
  const params = new URLSearchParams({q: query.q});
  if (query.latitude !== undefined) params.set('latitude', String(query.latitude));
  if (query.longitude !== undefined) params.set('longitude', String(query.longitude));
  if (query.radiusKm !== undefined) params.set('radius', String(query.radiusKm));
  return request<SearchGroups>(`/search?${params.toString()}`);
}
