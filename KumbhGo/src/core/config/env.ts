import { Platform } from 'react-native';
import { PUBLIC_CONFIG } from './public-config';

const configuredOrigin = PUBLIC_CONFIG.apiUrl.replace(/\/$/, '');
const isDefaultDevelopmentOrigin =
  PUBLIC_CONFIG.environment === 'development' &&
  configuredOrigin === 'http://localhost:5000';

// Android emulators reach the host machine through 10.0.2.2, not localhost.
export const API_BASE_URL =
  Platform.OS === 'android' && isDefaultDevelopmentOrigin
    ? 'http://10.0.2.2:5000'
    : configuredOrigin;
export const API_PREFIX = '/api/v1';
export const REQUEST_TIMEOUT_MS = 15000;
