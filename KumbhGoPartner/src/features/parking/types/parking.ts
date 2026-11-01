import type {GalleryPhoto} from '../../media/types/media';

export type ParkingVehicleCategory =
  | 'two_wheeler'
  | 'car'
  | 'auto_rickshaw'
  | 'bus'
  | 'other';
export type ParkingStatus = 'open' | 'closed' | 'unavailable' | 'unknown';
export type ParkingRateModel = 'hourly' | 'fixed_duration' | 'daily' | 'other';

export type ParkingRate = {
  model: ParkingRateModel;
  amount: number;
  duration_minutes?: number;
  description?: string;
};

export type ParkingListing = {
  id: string;
  business_id?: string | null;
  name: string;
  description?: string | null;
  facility_type?: string | null;
  address: string;
  area?: string | null;
  city?: string | null;
  pincode?: string | null;
  phone?: string | null;
  contact_person?: string | null;
  latitude: number;
  longitude: number;
  vehicle_capacities?: Partial<Record<ParkingVehicleCategory, number>> | null;
  available_by_vehicle?: Partial<Record<ParkingVehicleCategory, number>> | null;
  car_capacity?: number | null;
  bike_capacity?: number | null;
  available_car_spaces?: number | null;
  available_bike_spaces?: number | null;
  price?: number | null;
  pricing?: Partial<Record<ParkingVehicleCategory, ParkingRate>> | null;
  opening_hours?: Record<string, string[][]> | null;
  photos?: GalleryPhoto[] | string[] | null;
  status?: ParkingStatus | null;
  availability_at?: string | null;
};

export type ParkingAvailability = {
  status: ParkingStatus;
  available_car_spaces: number | null;
  available_bike_spaces: number | null;
  available_by_vehicle: Partial<Record<ParkingVehicleCategory, number>> | null;
  updated_at: string | null;
};

export type ParkingListingInput = Omit<
  ParkingListing,
  | 'id'
  | 'business_id'
  | 'availability_at'
  | 'status'
  | 'available_by_vehicle'
  | 'available_car_spaces'
  | 'available_bike_spaces'
>;
