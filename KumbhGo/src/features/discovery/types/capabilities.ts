export type ServiceCapabilities = {
  supports_booking: boolean;
  supports_live_availability: boolean;
  supports_contact: boolean;
  supports_online_payment: boolean;
  supports_reviews: boolean;
};

export type DataFreshness = {
  mode: 'live' | 'scheduled' | 'static' | 'unavailable';
  updatedAt?: string;
  source?: string;
};
