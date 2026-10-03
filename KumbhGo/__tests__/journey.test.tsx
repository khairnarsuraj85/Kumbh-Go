import { ThemeProvider } from '../src/core/theme/ThemeProvider';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { JourneyScreen } from '../src/features/journey/JourneyScreen';
import { Button, Choice, Message } from '../src/shared/components/Kit';
import { request } from '../src/core/api/api-client';
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: jest.fn() }),
}));
jest.mock('../src/core/api/api-client', () => ({ request: jest.fn() }));
const options = {
  arrival: ['CBS'],
  transport: ['Cab'],
  stay: ['Hotel'],
  food: ['Vegetarian'],
  places: ['Ghats'],
};
test('completes the five preference steps and saves a draft without creating a booking', async () => {
  (request as jest.Mock).mockImplementation(async (path: string) => ({
    data: path === '/journeys/options' ? options : [],
  }));
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <JourneyScreen />
      </ThemeProvider>,
    );
  });
  const press = async (title: string) => {
    await act(async () => {
      await tree.root
        .findAllByType(Button)
        .find(node => node.props.title === title)!
        .props.onPress();
    });
  };
  await press('Start a new plan');
  for (let step = 0; step < 5; step++) {
    await act(async () => {
      tree.root.findAllByType(Choice)[0].props.onPress();
    });
    await press('Continue');
  }
  (request as jest.Mock).mockResolvedValueOnce({ data: { id: 'draft-one' } });
  await press('Save journey preferences');
  expect(request).toHaveBeenLastCalledWith('/journeys', {
    method: 'POST',
    body: JSON.stringify({
      preferences: {
        arrival: 'CBS',
        transport: 'Cab',
        stay: 'Hotel',
        food: 'Vegetarian',
        places: ['Ghats'],
      },
    }),
  });
  expect(
    (request as jest.Mock).mock.calls.some(([path]) =>
      path.includes('bookings'),
    ),
  ).toBe(false);
  expect(tree.root.findByType(Message).props.text).toContain('No bookings');
  await act(async () => tree.unmount());
});
