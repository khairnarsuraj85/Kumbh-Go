import {request} from '../../../core/api/api-client';
import {Coordinates} from '../../../shared/types/location';

export type FareEstimate = {
  estimated_fare?: number;
  distance_km?: number;
  meter_fare?: number;
  platform_fee?: number;
  source?: string;
  last_updated_at?: string;
};

export async function estimateFare(pickup: Coordinates, destination: Coordinates) {
  return request<FareEstimate>('/rickshaw/estimate', {
    method: 'POST',
    body: JSON.stringify({pickup, destination}),
  });
}
