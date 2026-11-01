import React from 'react';
import Renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {ThemeProvider} from '../src/core/theme/ThemeProvider';
import {ParkingReservationsScreen} from '../src/features/parking/screens/ParkingReservationsScreen';
import {Button} from '../src/shared/components/Kit';
import {listPartnerBookings, updateBooking} from '../src/features/bookings/api/bookings-api';

jest.mock('../src/features/bookings/api/bookings-api', () => ({
  listPartnerBookings: jest.fn(),
  updateBooking: jest.fn(),
}));
jest.mock('../src/app/providers/PartnerWorkspaceProvider', () => ({
  useWorkspace: () => ({
    profile: {business_id: 'parking-business'},
    developmentPreview: false,
  }),
}));
jest.mock('../src/core/i18n/LanguageProvider', () => {
  const mockTranslate = (value: string) => value;
  return {
    useLanguage: () => ({language: 'en-IN', t: mockTranslate}),
  };
});

const records = [
  {
    id: 'parking-booking-1',
    service_type: 'parking',
    service_id: 'parking-listing',
    status: 'pending',
    start_time: '2027-01-01T10:00:00+05:30',
    end_time: '2027-01-01T12:00:00+05:30',
    metadata: {vehicle_type: 'car'},
  },
  {
    id: 'hotel-booking-1',
    service_type: 'hotel',
    status: 'pending',
  },
];

test('shows only parking bookings and updates their status through the existing API', async () => {
  (listPartnerBookings as jest.Mock).mockResolvedValue({data: records});
  (updateBooking as jest.Mock).mockResolvedValue({data: {...records[0], status: 'confirmed'}});
  let tree!: Renderer.ReactTestRenderer;

  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <ParkingReservationsScreen />
      </ThemeProvider>,
    );
  });

  expect(listPartnerBookings).toHaveBeenCalledWith('parking-business');
  const text = tree.root
    .findAllByType(Text)
    .map(node => JSON.stringify(node.props.children))
    .join(' ');
  expect(text).toContain('parking-booking-1');
  expect(text).not.toContain('hotel-booking-1');

  const confirm = tree.root
    .findAllByType(Button)
    .find(node => node.props.title === 'Confirm reservation');
  expect(confirm).toBeDefined();
  await act(async () => {
    await confirm!.props.onPress();
  });

  expect(updateBooking).toHaveBeenCalledWith(
    'parking-business',
    'parking-booking-1',
    'confirmed',
  );
  await act(async () => tree.unmount());
});
