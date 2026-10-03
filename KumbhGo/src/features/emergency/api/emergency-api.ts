import {request} from '../../../core/api/api-client';
import {DiscoveryItem} from '../../../core/types/api';

export async function listEmergencyServices() {
  return request<DiscoveryItem[]>('/emergency');
}
