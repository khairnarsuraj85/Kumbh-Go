export type Coordinates = {
  latitude: number;
  longitude: number;
  accuracy?: number;
};

export type LocationQuery = Coordinates & {
  radiusKm?: number;
};

export type LocationPermissionState = 'unknown' | 'granted' | 'denied' | 'blocked' | 'unavailable';
