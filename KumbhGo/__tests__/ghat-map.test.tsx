import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { Linking, Text } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { GhatMapScreen } from '../src/features/maps/GhatMapScreen';
import { GoogleMapsConfiguredContext } from '../src/core/config/native-map-config';
import { ThemeProvider } from '../src/core/theme/ThemeProvider';
import { Button, Message, Tile } from '../src/shared/components/Kit';
import { listNearbyGhats } from '../src/features/discovery/api/discovery-api';

jest.mock('../src/features/discovery/api/discovery-api', () => ({
  listNearbyGhats: jest.fn(),
}));
const requestGhats = jest.mocked(listNearbyGhats);
const ghats = [
  { id: 'one', name: 'Test ghat one', latitude: 19.9975, longitude: 73.7898 },
  { id: 'two', name: 'Test ghat two', latitude: 19.94, longitude: 73.53 },
];
let tree: Renderer.ReactTestRenderer;

async function renderMap(configured = true) {
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <GoogleMapsConfiguredContext.Provider value={configured}>
          <GhatMapScreen />
        </GoogleMapsConfiguredContext.Provider>
      </ThemeProvider>,
    );
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  requestGhats.mockResolvedValue({ success: true, data: ghats });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('renders Google markers only for valid API coordinates and fits after native readiness and layout', async () => {
  requestGhats.mockResolvedValue({
    success: true,
    data: [
      ...ghats,
      {
        id: 'invalid',
        name: 'Invalid coordinate',
        latitude: 91,
        longitude: 181,
      },
      { id: 'missing', name: 'No coordinate' },
      { id: 'nonfinite', latitude: NaN, longitude: Infinity },
    ],
  });
  await renderMap();
  const nativeMap = tree.root.findByType(MapView);
  expect(nativeMap.props.provider).toBe(PROVIDER_GOOGLE);
  expect(nativeMap.props.showsUserLocation).toBe(false);
  expect(tree.root.findAllByType(Marker)).toHaveLength(2);
  expect(tree.root.findAllByType(Tile)).toHaveLength(2);
  await act(async () => nativeMap.props.onMapReady());
  expect(nativeMap.instance.fitToCoordinates).not.toHaveBeenCalled();
  await act(async () => nativeMap.props.onLayout());
  expect(nativeMap.instance.fitToCoordinates).toHaveBeenCalledWith(
    ghats.map(({ latitude, longitude }) => ({ latitude, longitude })),
    expect.objectContaining({ animated: false }),
  );
});

test('a build without a native key keeps directions usable without mounting the Google SDK view', async () => {
  await renderMap(false);
  expect(tree.root.findAllByType(MapView)).toHaveLength(0);
  await act(async () => tree.root.findAllByType(Tile)[0].props.onPress());
  expect(Linking.openURL).toHaveBeenCalledWith(
    'https://www.google.com/maps/dir/?api=1&destination=19.9975%2C73.7898',
  );
});

test('a single marker keeps a useful zoom and its callout opens Google directions', async () => {
  requestGhats.mockResolvedValue({ success: true, data: [ghats[0]] });
  await renderMap();
  const nativeMap = tree.root.findByType(MapView);
  await act(async () => {
    nativeMap.props.onLayout();
    nativeMap.props.onMapReady();
  });
  expect(nativeMap.instance.animateToRegion).toHaveBeenCalledWith(
    expect.objectContaining({ latitude: 19.9975, latitudeDelta: 0.015 }),
    0,
  );
  await act(async () => tree.root.findByType(Marker).props.onCalloutPress());
  expect(Linking.openURL).toHaveBeenCalledWith(
    expect.stringContaining('/maps/dir/?api=1&destination='),
  );
});

test('native readiness alone does not hide tile-loading failure and a late tile load clears the notice', async () => {
  jest.useFakeTimers();
  await renderMap();
  await act(async () => tree.root.findByType(MapView).props.onMapReady());
  await act(async () => jest.advanceTimersByTime(15000));
  expect(
    tree.root
      .findAllByType(Button)
      .some(node => node.props.title === 'Retry map'),
  ).toBe(true);
  await act(async () => tree.root.findByType(MapView).props.onMapLoaded());
  expect(
    tree.root
      .findAllByType(Button)
      .some(node => node.props.title === 'Retry map'),
  ).toBe(false);
});

test('an API error is shown without an empty-success message and refresh can recover', async () => {
  requestGhats.mockRejectedValueOnce(new Error('API unreachable'));
  await renderMap(false);
  expect(tree.root.findByType(Message).props.text).toBe('API unreachable');
  expect(
    tree.root
      .findAllByType(Text)
      .some(
        node =>
          node.props.children === 'Published ghat locations will appear here.',
      ),
  ).toBe(false);
  await act(async () => {
    await tree.root
      .findAllByType(Button)
      .find(node => node.props.title === 'Refresh locations')!
      .props.onPress();
  });
  expect(tree.root.findByType(Message).props.text).toBe('');
  expect(tree.root.findAllByType(Tile)).toHaveLength(2);
});
