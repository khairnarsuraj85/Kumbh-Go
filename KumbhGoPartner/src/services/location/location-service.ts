import Geolocation from '@react-native-community/geolocation';
import { PermissionsAndroid, Platform } from 'react-native';
export type LocationResult = {
  state: 'granted' | 'denied' | 'blocked' | 'unavailable';
  coordinates?: { latitude: number; longitude: number; accuracy: number };
  message?: string;
};
export async function getCurrentLocation(): Promise<LocationResult> {
  if (Platform.OS === 'android') {
    const result = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    if (
      result[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] !==
        PermissionsAndroid.RESULTS.GRANTED &&
      result[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] !==
        PermissionsAndroid.RESULTS.GRANTED
    )
      return {
        state: 'denied',
        message:
          'Location permission was declined. You can enter coordinates manually.',
      };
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
