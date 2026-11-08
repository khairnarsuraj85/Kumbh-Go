import Geolocation from '@react-native-community/geolocation';
import { PermissionsAndroid, Platform } from 'react-native';
export type LocationResult = {
  state: 'granted' | 'denied' | 'blocked' | 'unavailable';
  coordinates?: { latitude: number; longitude: number; accuracy: number };
  message?: string;
};

export function interpretLocationPermissions(
  result: Record<string, string>,
): LocationResult | null {
  const statuses = Object.values(result);
  if (statuses.some(status => status === PermissionsAndroid.RESULTS.GRANTED))
    return null;

  const blocked = statuses.some(
    status => status === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
  );
  return blocked
    ? {
        state: 'blocked',
        message:
          'Location access is blocked. Enable it in Settings or enter coordinates manually.',
      }
    : {
        state: 'denied',
        message:
          'Location permission was declined. You can enter coordinates manually.',
      };
}

export async function getCurrentLocation(): Promise<LocationResult> {
  if (Platform.OS === 'android') {
    let result: Record<string, string>;
    try {
      result = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
      ]);
    } catch {
      return {
        state: 'unavailable',
        message: 'Could not request location permission. Retry or enter coordinates manually.',
      };
    }
    const permissionFailure = interpretLocationPermissions(result);
    if (permissionFailure) return permissionFailure;
  } else {
    try {
      await new Promise<void>((resolve, reject) =>
        Geolocation.requestAuthorization(resolve, reject),
      );
    } catch {
      return {
        state: 'denied',
        message:
          'Allow location access in Settings or enter coordinates manually.',
      };
    }
  }
  return new Promise(resolve =>
    Geolocation.getCurrentPosition(
      position => resolve({ state: 'granted', coordinates: position.coords }),
      () =>
        resolve({
          state: 'unavailable',
          message:
            'Could not find your location. Check that location services are enabled and retry.',
        }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 30000 },
    ),
  );
}
