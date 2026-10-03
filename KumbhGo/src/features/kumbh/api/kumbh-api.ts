import {request} from '../../../core/api/api-client';
import {DiscoveryItem} from '../../../core/types/api';

export type KumbhUpdate = DiscoveryItem & {
  category?: string;
  published_at?: string;
  updated_at?: string;
  source?: string;
  active?: boolean;
};

export async function listUpdates() {
  return request<KumbhUpdate[]>('/kumbh/updates');
}
