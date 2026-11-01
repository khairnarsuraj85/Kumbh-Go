import { interpretLocationPermissions } from '../src/services/location/location-service';

test('recognizes a permission that Android will not request again', () => {
  expect(
    interpretLocationPermissions({
      'android.permission.ACCESS_FINE_LOCATION': 'never_ask_again',
      'android.permission.ACCESS_COARSE_LOCATION': 'denied',
    }),
  ).toMatchObject({ state: 'blocked', message: expect.stringContaining('Settings') });
});

test('allows coarse location and keeps ordinary denial recoverable', () => {
  expect(
    interpretLocationPermissions({
      'android.permission.ACCESS_FINE_LOCATION': 'denied',
      'android.permission.ACCESS_COARSE_LOCATION': 'granted',
    }),
  ).toBeNull();
  expect(
    interpretLocationPermissions({
      'android.permission.ACCESS_FINE_LOCATION': 'denied',
      'android.permission.ACCESS_COARSE_LOCATION': 'denied',
    }),
  ).toMatchObject({ state: 'denied', message: expect.stringContaining('manually') });
});
