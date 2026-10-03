import { PUBLIC_CONFIG } from './public-config';
export const API_BASE_URL = PUBLIC_CONFIG.apiUrl.replace(/\/$/, '');
export const API_PREFIX = '/api/v1';
export const REQUEST_TIMEOUT_MS = 15000;
