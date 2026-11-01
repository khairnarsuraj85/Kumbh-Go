import {DiscoveryItem} from '../../../core/types/api';
import {LocationQuery} from '../../../shared/types/location';

export type DiscoveryCategory = 'restaurants' | 'hotels' | 'parking' | 'places' | 'bus/stops' | 'bus/routes' | 'bus/partner-routes';

export type DiscoveryQuery = LocationQuery & {
  category?: DiscoveryCategory;
  page?: number;
  limit?: number;
  search?: string;
};

export type DiscoveryResult = DiscoveryItem[];
