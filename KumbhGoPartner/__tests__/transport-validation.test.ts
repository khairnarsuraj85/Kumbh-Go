import {
  getMissingRequiredTransportDocuments,
  getTransportRoleTypes,
  isValidVehicleNumber,
  normalizeVehicleNumber,
  validateTransportCommonFields,
  validateTransportDetails,
} from '../src/features/transport/validation/transport-validation';
import { getDefaultTransportDetails } from '../src/features/transport/config/transport-config';
import type { FieldDefinition, RoleDefinition } from '../src/features/onboarding/types/partner';

const commonFields: FieldDefinition[] = [
  { key: 'full_name', label: 'Full name', kind: 'text', required: true },
  { key: 'phone', label: 'Phone', kind: 'phone', required: true },
  { key: 'email', label: 'Email', kind: 'email', required: true },
  { key: 'latitude', label: 'Latitude', kind: 'latitude', required: true },
  { key: 'longitude', label: 'Longitude', kind: 'longitude', required: true },
];

const roleFields = (role: 'AUTO_RICKSHAW' | 'CAB'): FieldDefinition[] => [
  { key: 'driver_name', label: 'Driver name', kind: 'text', required: true },
  { key: 'vehicle_number', label: 'Vehicle number', kind: 'text', required: true },
  ...(role === 'CAB'
    ? [{ key: 'vehicle_model', label: 'Vehicle model', kind: 'text', required: true }]
    : []),
  { key: 'license_number', label: 'Driving licence number', kind: 'text', required: true },
  { key: 'service_area', label: 'Service area', kind: 'text', required: true },
];

const documents: RoleDefinition['documents'] = [
  { key: 'identity', label: 'Identity', required: true, mime_types: ['application/pdf'] },
  { key: 'insurance', label: 'Insurance', required: true, mime_types: ['application/pdf'] },
  { key: 'extra', label: 'Extra', required: false, mime_types: ['application/pdf'] },
];

test.each(['AUTO_RICKSHAW', 'CAB'] as const)(
  '%s profile validation accepts valid transport details', role => {
    const supplemental = {
      ...getDefaultTransportDetails(role),
      vehicleModel: 'City',
      vehicleColor: 'White',
      seatingCapacity: role === 'CAB' ? '4' : '3',
    };
    const details = {
      driver_name: 'Driver Name',
      vehicle_number: 'MH 12 AB 1234',
      vehicle_model: 'City',
      license_number: 'DL1234567890',
      service_area: 'Nashik',
    };
    expect(validateTransportDetails(role, details, supplemental, roleFields(role), 'Sedan')).toBe('');
  },
);

test('common fields validate phone, email, and numeric coordinates', () => {
  expect(validateTransportCommonFields({
    full_name: 'Driver',
    phone: '+919876543210',
    email: 'driver@example.com',
    latitude: '19.99',
    longitude: '73.78',
  }, commonFields)).toBe('');
  expect(validateTransportCommonFields({ phone: '123', email: 'bad' }, commonFields)).toBe('Full name is required.');
});

test.each(['not-a-plate', 'MH12AB12345', '12BH123A'])('rejects malformed vehicle registration %s', value => {
  expect(isValidVehicleNumber(value)).toBe(false);
});

test('normalizes vehicle number spacing and accepts regular and Bharat plates', () => {
  expect(normalizeVehicleNumber('mh 12 ab 1234')).toBe('MH12AB1234');
  expect(isValidVehicleNumber('mh 12 ab 1234')).toBe(true);
  expect(isValidVehicleNumber('22BH1234AA')).toBe(true);
});

test('document checklist requires all required uploads but allows optional omissions', () => {
  expect(getMissingRequiredTransportDocuments(documents, ['identity'])).toEqual([
    documents[1],
  ]);
  expect(getMissingRequiredTransportDocuments(documents, ['identity', 'insurance', 'extra'])).toEqual([]);
});

test('only exposes auto rickshaw and cab in the transport role set', () => {
  expect(getTransportRoleTypes(['HOTEL', 'AUTO_RICKSHAW', 'CAB', 'PARKING'])).toEqual([
    'AUTO_RICKSHAW',
    'CAB',
  ]);
});
