export type AvailabilityState = {
  isOpen: boolean;
  availableCount?: number;
  lastUpdatedAt?: string;
  source: 'partner' | 'admin' | 'unavailable';
};
