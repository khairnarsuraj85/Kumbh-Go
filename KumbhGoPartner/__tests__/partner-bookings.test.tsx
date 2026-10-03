import { ThemeProvider } from '../src/core/theme/ThemeProvider';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { BookingsScreen } from '../src/features/bookings/screens/BookingsScreen';
import {
  listPartnerBookings,
  updateBooking,
} from '../src/features/bookings/api/bookings-api';
import { Button } from '../src/shared/components/Kit';

jest.mock('../src/features/bookings/api/bookings-api', () => ({
  listPartnerBookings: jest.fn(),
  updateBooking: jest.fn(),
}));
jest.mock('../src/app/providers/PartnerWorkspaceProvider', () => ({
  useWorkspace: () => ({ profile: { business_id: 'active-business' } }),
}));

test('operator reads a customer request and confirms then completes it for the active business', async () => {
  const booking = {
    id: 'request-one',
    service_type: 'cab',
    status: 'pending',
    metadata: { message: 'Pickup at Gate 2, two passengers' },
  };
  (listPartnerBookings as jest.Mock).mockImplementation(async () => ({
    data: [{ ...booking }],
  }));
  (updateBooking as jest.Mock).mockImplementation(
    async (_business, _id, status) => {
      booking.status = status;
      return { data: { ...booking } };
    },
  );
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <BookingsScreen />
      </ThemeProvider>,
    );
  });
  expect(listPartnerBookings).toHaveBeenCalledWith('active-business');
  expect(JSON.stringify(tree.toJSON())).toContain(booking.metadata.message);
  for (const [title, status] of [
    ['Confirm booking', 'confirmed'],
    ['Mark completed', 'completed'],
  ]) {
    await act(async () => {
      tree.root
        .findAllByType(Button)
        .find(node => node.props.title === title)!
        .props.onPress();
    });
    expect(updateBooking).toHaveBeenLastCalledWith(
      'active-business',
      'request-one',
      status,
    );
  }
  expect(tree.root.findAllByType(Button).map(node => node.props.title)).toEqual(
    ['Refresh bookings'],
  );
  await act(async () => tree.unmount());
});

test('failed loading remains retryable', async () => {
  (listPartnerBookings as jest.Mock)
    .mockRejectedValueOnce(new Error('Connection lost'))
    .mockResolvedValue({ data: [] });
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <BookingsScreen />
      </ThemeProvider>,
    );
  });
  expect(JSON.stringify(tree.toJSON())).toContain('Connection lost');
  await act(async () => {
    await tree.root.findByType(Button).props.onPress();
  });
  expect(JSON.stringify(tree.toJSON())).toContain('No customer bookings yet.');
  await act(async () => tree.unmount());
});
