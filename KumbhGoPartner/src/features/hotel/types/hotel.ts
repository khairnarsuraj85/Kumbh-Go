import {GalleryPhoto} from '../../media/types/media';

export type HotelListing = {
  id: string;
  name: string;
  description?: string | null;
  hotel_type?: string;
  address: string;
  area?: string | null;
  city?: string | null;
  pincode?: string | null;
  phone?: string | null;
  check_in?: string | null;
  check_out?: string | null;
  amenities?: string[] | null;
  images?: Array<GalleryPhoto | string> | null;
  latitude: number;
  longitude: number;
};

export type HotelRoom = {
  id: string;
  name: string;
  description?: string | null;
  capacity: number;
  beds?: number | null;
  bed_type?: string | null;
  amenities?: string[] | null;
  images?: Array<GalleryPhoto | string> | null;
  quantity: number;
  price: number;
  is_active: boolean;
};
