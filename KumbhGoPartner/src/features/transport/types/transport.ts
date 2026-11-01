import type { Partner, PartnerType } from '../../onboarding/types/partner';

export type TransportPartnerType = Extract<PartnerType, 'AUTO_RICKSHAW' | 'CAB'>;
export type TransportAvailabilityStatus = 'ONLINE' | 'OFFLINE' | 'BUSY';

export type TransportSupplementalDetails = {
  vehicleType: string;
  otherVehicleType: string;
  vehicleModel: string;
  vehicleColor: string;
  seatingCapacity: string;
  yearOfManufacture: string;
  operatingHoursStart: string;
  operatingHoursEnd: string;
};

export type TransportLocalProfile = {
  supplemental: TransportSupplementalDetails;
  availabilityStatus: TransportAvailabilityStatus;
  documentPreviewUris: Record<string, string>;
};

export type TransportPartnerProfile = {
  partnerId: string;
  userId: string;
  partnerType: TransportPartnerType;
  driverName: string;
  vehicleType: string;
  vehicleModel: string;
  vehicleNumber: string;
  vehicleColor: string;
  seatingCapacity: number | null;
  yearOfManufacture: number | null;
  serviceArea: string;
  operatingHours: { start: string; end: string };
  verificationStatus: string;
  availabilityStatus: TransportAvailabilityStatus;
  availabilityIsBackendPersisted: boolean;
  subscriptionStatus: string;
  profile: Partner;
};

export type TransportRideRequest = {
  id: string;
  status: string;
  rideStatus?: string;
  serviceType?: string;
  createdAt?: string;
  startTime?: string;
  endTime?: string;
  message?: string;
  pickup?: string;
  destination?: string;
  passengers?: number;
  estimatedDistanceMeters?: number;
  /** Populated only when the trusted API supplies a fare. */
  fareMinorUnits?: number;
  currency?: string;
};

export type MeterFareResponse = {
  distanceMeters: number;
  durationSeconds: number;
  fareMinorUnits: number;
  currency: string;
};

export type CabFareEstimateResponse = {
  distanceMeters: number;
  durationSeconds: number;
  vehicleType: string;
  estimateMinorUnits: number;
  currency: string;
};

/** Pricing is owned by the backend; the app defines the response contract only. */
export interface TransportPricingService {
  getMeterFare(rideId: string): Promise<MeterFareResponse>;
  estimateCabFare(input: {
    pickup: { latitude: number; longitude: number };
    destination: { latitude: number; longitude: number };
    vehicleType: string;
  }): Promise<CabFareEstimateResponse>;
}
