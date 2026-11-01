import {request} from '../../../core/api/api-client';
import type {
  ParkingAvailability,
  ParkingListing,
  ParkingListingInput,
  ParkingStatus,
  ParkingVehicleCategory,
} from '../types/parking';

export async function getParkingListing(businessId: string) {
  return request<ParkingListing | null>(`/businesses/${businessId}/listing`);
}

export async function saveParkingListing(
  businessId: string,
  input: ParkingListingInput,
) {
  return request<ParkingListing>(`/businesses/${businessId}/listing`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function saveParkingAvailability(
  businessId: string,
  listing: ParkingListingInput,
  status: ParkingStatus,
  available: Partial<Record<ParkingVehicleCategory, number>>,
) {
  return request<ParkingListing>(`/businesses/${businessId}/listing`, {
    method: 'PUT',
    body: JSON.stringify({
      ...listing,
      status,
      available_by_vehicle: available,
    }),
  });
}

export async function getParkingAvailability(listingId: string) {
  return request<ParkingAvailability>(`/parking/${listingId}/availability`);
}
