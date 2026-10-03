jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@zoontek/react-native-navigation-bar', () => ({
  NavigationBar: () => null,
}));
/* eslint-env jest */
jest.mock('react-native-webview', () => ({
  WebView: require('react-native').View,
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: require('react-native').View,
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('@react-native-community/geolocation', () => ({
  getCurrentPosition: jest.fn(),
  requestAuthorization: jest.fn(),
}));
jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only' },
  setGenericPassword: jest.fn().mockResolvedValue(true),
  resetGenericPassword: jest.fn().mockResolvedValue(true),
  getGenericPassword: jest.fn().mockResolvedValue(false),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock('@sentry/react-native', () => ({ init: jest.fn() }));
jest.mock('lucide-react-native', () => {
  const { View } = require('react-native');
  return Object.fromEntries(
    [
      'Home',
      'Map',
      'Compass',
      'Grid2X2',
      'LifeBuoy',
      'ArrowLeft',
      'ArrowUpRight',
      'ArrowRight',
      'ShieldCheck',
      'Bell',
      'Bookmark',
      'MapPin',
      'ParkingCircle',
      'Utensils',
      'BedDouble',
      'UserRound',
      'Car',
      'Bus',
      'CheckCircle2',
      'FileCheck2',
      'CalendarDays',
      'Store',
    ].map(name => [name, View]),
  );
});
