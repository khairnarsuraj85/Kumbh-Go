import * as Keychain from 'react-native-keychain';
import { API_BASE_URL, API_PREFIX, REQUEST_TIMEOUT_MS } from '../config/env';
import { ApiEnvelope } from '../types/api';
import { capturePartnerFailure } from '../monitoring';

let accessToken: string | null = null;
let refreshToken: string | null = null;
let generation = 0;
let refreshPromise: Promise<boolean> | null = null;
let storageQueue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const service = 'kumbhgo.session';
export function onSessionExpired(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function setAccessToken(token: string | null) {
  accessToken = token;
}
export async function setSessionTokens(
  access: string | null,
  refresh: string | null = null,
) {
  const version = ++generation;
  const previousAccessToken = accessToken;
  const previousRefreshToken = refreshToken;
  accessToken = access;
  refreshToken = refresh;
  storageQueue = storageQueue
    .catch(() => undefined)
    .then<unknown>(() =>
      access
        ? Keychain.setGenericPassword(
            'session',
            JSON.stringify({ access, refresh }),
            {
              service,
              accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
            },
          )
        : Keychain.resetGenericPassword({ service }),
    );
  try {
    await storageQueue;
  } catch (error) {
    if (generation === version && access !== null) {
      accessToken = previousAccessToken;
      refreshToken = previousRefreshToken;
    }
    throw error;
  }
}
export async function clearSession() {
  const pending = setSessionTokens(null, null);
  listeners.forEach(listener => listener());
  await pending;
}
export async function restoreSession() {
  await storageQueue;
  const credentials = await Keychain.getGenericPassword({ service });
  if (!credentials) return false;
  try {
    const parsed = JSON.parse(credentials.password);
    if (
      typeof parsed.access !== 'string' ||
      (parsed.refresh !== null && typeof parsed.refresh !== 'string')
    )
      throw new Error('Invalid session');
    generation += 1;
    accessToken = parsed.access;
    refreshToken = parsed.refresh;
    return true;
  } catch {
    await clearSession();
    return false;
  }
}
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
export async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<ApiEnvelope<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const requestGeneration = generation;
  try {
    const result = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body && !(options.body instanceof FormData)
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    });
    const responseText = await result.text();
    let body: Partial<ApiEnvelope<T>> | undefined;
    if (responseText.trim()) {
      try {
        const parsed: unknown = JSON.parse(responseText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
          body = parsed as Partial<ApiEnvelope<T>>;
      } catch {
        // Preserve the HTTP status for proxy, HTML and malformed responses.
      }
    }
    if (
      result.status === 401 &&
      retry &&
      refreshToken &&
      ![
        '/auth/login',
        '/auth/register',
        '/auth/refresh',
        '/auth/otp/send',
        '/auth/otp/verify',
      ].includes(path)
    ) {
      if (requestGeneration !== generation && accessToken)
        return request<T>(path, options, false);
      if (!refreshPromise) {
        const version = generation;
        refreshPromise = request<{
          access_token: string;
          refresh_token: string;
        }>(
          '/auth/refresh',
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${refreshToken}` },
          },
          false,
        )
          .then(async refreshed => {
            if (version !== generation) return false;
            await setSessionTokens(
              refreshed.data.access_token,
              refreshed.data.refresh_token,
            );
            return true;
          })
          .catch(async error => {
            if (
              version === generation &&
              error instanceof ApiError &&
              [401, 403].includes(error.status)
            )
              await clearSession();
            throw error;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }
      if (await refreshPromise) return request<T>(path, options, false);
    }
    if (!result.ok) {
      if (
        result.status === 401 &&
        retry &&
        accessToken &&
        requestGeneration === generation &&
        !path.startsWith('/auth/login')
      )
        await clearSession();
      const fields = Object.values(body?.error?.fields ?? {})
        .flat()
        .join(' ');
      throw new ApiError(
        fields || body?.error?.message || 'Please try again.',
        result.status,
        body?.error?.code,
      );
    }
    if (responseText.trim() && !body)
      throw new ApiError(
        'The server returned an unreadable response.',
        result.status,
      );
    return (
      body ?? {success: true, data: undefined as T}
    ) as ApiEnvelope<T>;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0 || error.status >= 500)
        capturePartnerFailure('partner', 'api_request', error);
      throw error;
    }
    capturePartnerFailure('partner', 'api_transport', error);
    throw new ApiError(
      error instanceof Error && error.name === 'AbortError'
        ? 'Connection timed out. Please retry.'
        : 'Cannot connect. Check your connection and try again.',
      0,
    );
  } finally {
    clearTimeout(timeout);
  }
}
