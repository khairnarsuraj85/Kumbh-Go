export type BusServiceCategory =
  | 'local_shuttle'
  | 'kumbh_shuttle'
  | 'intercity'
  | 'private_bus'
  | 'tourist_bus'
  | 'contract_group';

export type BusService = {
  id: string;
  name: string;
  category: BusServiceCategory;
  description: string;
  operating_area: string;
  pickup_locations: string[];
  dropoff_locations: string[];
  operating_days: string[];
  start_time: string | null;
  end_time: string | null;
  passenger_capacity: number | null;
  accessibility_info: string;
  is_kumbh_service: boolean;
  service_start_date: string | null;
  service_end_date: string | null;
  is_active: boolean;
};

export type BusRoute = {
  id: string;
  service_id: string | null;
  route_name: string;
  route_code: string;
  start_location: string;
  destination: string;
  stops: string[];
  departure_time: string;
  estimated_arrival_time: string | null;
  operating_days: string[];
  capacity: number | null;
  pickup_rules: string;
  dropoff_rules: string;
  description: string;
  status: 'draft' | 'active' | 'inactive';
};

export type BusVehicle = {
  id: string;
  display_name: string;
  vehicle_type: string;
  registration_number: string;
  seating_capacity: number;
  amenities: string[];
  accessibility_features: string;
  photos: string[];
  status: 'active' | 'inactive' | 'maintenance';
  registration_on_file?: boolean;
};

export type BusTrip = {
  id: string;
  route_id: string;
  route_name: string | null;
  vehicle_id: string;
  vehicle_name: string | null;
  vehicle_type?: string | null;
  vehicle_capacity?: number | null;
  vehicle_amenities?: string[];
  vehicle_accessibility_features?: string | null;
  vehicle_photos?: string[];
  departure_at: string;
  arrival_at: string | null;
  passenger_capacity: number;
  status: 'scheduled' | 'boarding' | 'departed' | 'completed' | 'cancelled';
};

export type BusInventoryCounts = {
  services: number;
  routes: number;
  vehicles: number;
  trips: number;
};
