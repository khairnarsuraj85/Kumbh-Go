import type {
  FieldDefinition,
  PartnerType,
  RoleDefinition,
} from '../../onboarding/types/partner';
import type {
  TransportSupplementalDetails,
  TransportPartnerType,
} from '../types/transport';

const internationalPhone = /^\+?[1-9][0-9]{9,14}$/;
const registrationNumber =
  /^(?:[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}|\d{2}BH\d{4}[A-Z]{1,2})$/;

export function normalizeVehicleNumber(value: string) {
  return value.toUpperCase().replace(/[\s-]/g, '');
}

export function isValidVehicleNumber(value: string) {
  return registrationNumber.test(normalizeVehicleNumber(value));
}

export function validateTransportCommonFields(
  common: Record<string, string | number>,
  fields: FieldDefinition[],
) {
  for (const field of fields) {
    const value = common[field.key];
    if (field.required && (value === undefined || String(value).trim() === ''))
      return `${field.label} is required.`;
    if (value === undefined || String(value).trim() === '') continue;
    if (
      field.kind === 'phone' &&
      !internationalPhone.test(String(value).trim())
    )
      return 'Enter a valid phone number with country code.';
    if (
      field.kind === 'email' &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())
    )
      return 'Enter a valid email address.';
    if (
      ['latitude', 'longitude'].includes(field.kind) &&
      !Number.isFinite(Number(value))
    )
      return `Enter a valid ${field.label.toLowerCase()}.`;
  }
  return '';
}

export function validateTransportDetails(
  partnerType: TransportPartnerType,
  details: Record<string, string>,
  supplemental: TransportSupplementalDetails,
  fields: FieldDefinition[],
  effectiveVehicleType: string,
) {
  for (const field of fields) {
    const value = details[field.key];
    if (field.required && !String(value ?? '').trim())
      return `${field.label} is required.`;
  }

  const vehicleNumber = details.vehicle_number?.trim();
  if (!vehicleNumber) return 'Vehicle registration number is required.';
  if (!isValidVehicleNumber(vehicleNumber))
    return 'Enter a valid vehicle registration number (for example, MH12AB1234).';

  const model = details.vehicle_model?.trim() || supplemental.vehicleModel.trim();
  if (!model) return 'Vehicle model is required.';
  if (!supplemental.vehicleColor.trim()) return 'Vehicle color is required.';
  if (!/^\d+$/.test(supplemental.seatingCapacity.trim()))
    return 'Enter the seating capacity as a whole number.';
  const seats = Number(supplemental.seatingCapacity);
  if (!Number.isSafeInteger(seats) || seats < 1 || seats > 20)
    return 'Seating capacity must be between 1 and 20.';
  if (partnerType === 'CAB' && !effectiveVehicleType.trim())
    return 'Choose a cab vehicle type.';

  if (
    supplemental.yearOfManufacture &&
    (!/^\d{4}$/.test(supplemental.yearOfManufacture) ||
      Number(supplemental.yearOfManufacture) < 1950 ||
      Number(supplemental.yearOfManufacture) > new Date().getFullYear())
  )
    return 'Enter a valid year of manufacture.';

  for (const time of [
    supplemental.operatingHoursStart,
    supplemental.operatingHoursEnd,
  ]) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      return 'Enter operating hours in 24-hour HH:MM format.';
  }
  if (supplemental.operatingHoursStart === supplemental.operatingHoursEnd)
    return 'Operating hours must have different start and end times.';
  return '';
}

export function getTransportRoleTypes(roles: PartnerType[]) {
  return roles.filter(
    (role): role is TransportPartnerType =>
      role === 'AUTO_RICKSHAW' || role === 'CAB',
  );
}

export function getMissingRequiredTransportDocuments(
  documents: RoleDefinition['documents'],
  uploadedTypes: string[],
) {
  const uploaded = new Set(uploadedTypes);
  return documents.filter(document => document.required && !uploaded.has(document.key));
}
