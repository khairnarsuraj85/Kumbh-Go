import { Bike, Car } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { TransportPartnerType } from '../types/transport';

export const CAB_VEHICLE_TYPES = [
  'Hatchback',
  'Sedan',
  'SUV',
  'Other',
] as const;

export const TRANSPORT_ROLE_OPTIONS: {
  type: TransportPartnerType;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    type: 'AUTO_RICKSHAW',
    title: 'Auto Rickshaw',
    description:
      'Offer local rides and help KumbhGo visitors travel around Nashik.',
    icon: Bike,
  },
  {
    type: 'CAB',
    title: 'Cab / Taxi',
    description:
      'Provide comfortable point-to-point transportation for KumbhGo visitors.',
    icon: Car,
  },
];

export function isTransportPartnerType(
  value: unknown,
): value is TransportPartnerType {
  return value === 'AUTO_RICKSHAW' || value === 'CAB';
}

export function getDefaultTransportDetails(
  partnerType: TransportPartnerType,
) {
  return {
    vehicleType: partnerType === 'AUTO_RICKSHAW' ? 'Auto Rickshaw' : '',
    otherVehicleType: '',
    vehicleModel: '',
    vehicleColor: '',
    seatingCapacity: '',
    yearOfManufacture: '',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '23:00',
  };
}
