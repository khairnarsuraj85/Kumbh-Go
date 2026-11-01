import {GalleryPhoto} from '../../media/types/media';

export type OpeningSlot = [string, string];
export type WeeklyHours = Record<string, OpeningSlot[]>;

export type RestaurantListing = {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  cuisines?: string[] | null;
  food_type?: string;
  pure_veg?: boolean;
  address: string;
  area?: string | null;
  city?: string | null;
  pincode?: string | null;
  latitude: number;
  longitude: number;
  phone?: string | null;
  opening_hours?: WeeklyHours | null;
  seating_capacity?: number | null;
  price_range?: number | null;
  images?: Array<GalleryPhoto | string> | null;
  is_open: boolean;
  is_active: boolean;
};

export type MenuCategory = {
  id: string;
  name: string;
  position: number;
  is_active: boolean;
};

export type MenuItem = {
  id: string;
  category_id?: string | null;
  category?: string | null;
  name: string;
  description?: string | null;
  price: number;
  food_type: 'VEG' | 'NON_VEG' | 'EGG' | 'OTHER';
  image?: string | null;
  is_available: boolean;
};
