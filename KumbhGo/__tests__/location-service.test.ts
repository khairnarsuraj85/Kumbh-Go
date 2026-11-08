import {PermissionsAndroid, Platform} from 'react-native';
import { getCurrentLocation, interpretLocationPermissions } from '../src/services/location/location-service';

test('recognizes a permission that Android will not request again', () => {
  expect(
    interpretLocationPermissions({
      'android.permission.ACCESS_FINE_LOCATION': 'never_ask_again',
      'android.permission.ACCESS_COARSE_LOCATION': 'denied',
    }),
  ).toMatchObject({ state: 'blocked', message: expect.stringContaining('Settings') });
});

test('converts an Android permission exception into an unavailable result', async () => {
  const originalPlatform = Platform.OS;
  Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
  jest.spyOn(PermissionsAndroid, 'requestMultiple').mockRejectedValueOnce(
    new Error('Permission service unavailable'),
  );
  await expect(getCurrentLocation()).resolves.toMatchObject({
    state: 'unavailable',
    message: expect.stringContaining('Retry'),
  });
  Object.defineProperty(Platform, 'OS', {value: originalPlatform, configurable: true});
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
