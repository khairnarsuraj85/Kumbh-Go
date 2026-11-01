import type {PartnerBooking} from '../../bookings/api/bookings-api';

/** A parking reservation is the existing API booking record for a parking listing. */
export type ParkingReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'failed'
  | 'completed'
  | 'cancelled';

export type ParkingReservation = PartnerBooking & {
  service_type: 'parking';
  status?: ParkingReservationStatus;
};
