import * as Keychain from 'react-native-keychain';
import {
  clearSession,
  request,
  restoreSession,
  setSessionTokens,
} from '../src/core/api/api-client';
import { sanitizeEvent } from '../src/core/monitoring';
const response = (status: number, data: unknown) =>
  {
    const envelope = {
      success: status < 400,
      data,
      error: status >= 400 ? { message: 'Unavailable' } : undefined,
    };
    return ({
    ok: status < 400,
    status,
    text: async () => JSON.stringify(envelope),
    json: async () => envelope,
  } as Response);
  };
beforeEach(async () => {
  jest.clearAllMocks();
  await clearSession();
  globalThis.fetch = jest.fn();
});
test('stores tokens in device-only secure storage and restores them', async () => {
  await setSessionTokens('access-test', 'refresh-test');
  expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
    'session',
    expect.any(String),
    expect.objectContaining({ accessible: 'device-only' }),
  );
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({
    password: JSON.stringify({
      access: 'restored',
      refresh: 'restored-refresh',
    }),
  });
  await restoreSession();
  (fetch as jest.Mock).mockResolvedValueOnce(response(200, {}));
  await request('/users/me');
  expect(fetch).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer restored' }),
    }),
  );
});
test('refreshes an expired current-user request and persists rotated tokens', async () => {
  await setSessionTokens('old-access', 'old-refresh');
  (fetch as jest.Mock)
    .mockResolvedValueOnce(response(401, null))
    .mockResolvedValueOnce(
      response(200, {
        access_token: 'new-access',
        refresh_token: 'new-refresh',
      }),
    )
    .mockResolvedValueOnce(response(200, { id: 'one' }));
  expect((await request<{ id: string }>('/auth/me')).data.id).toBe('one');
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(Keychain.setGenericPassword).toHaveBeenLastCalledWith(
    'session',
    JSON.stringify({ access: 'new-access', refresh: 'new-refresh' }),
    expect.anything(),
  );
});
test('does not erase the session on a temporary network failure', async () => {
  await setSessionTokens('a', 'r');
  (fetch as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await expect(request('/bookings')).rejects.toMatchObject({ status: 0 });
  expect(Keychain.resetGenericPassword).toHaveBeenCalledTimes(1);
});
test('private multipart uploads leave the boundary header to the native transport', async () => {
  await setSessionTokens('a', 'r');
  (fetch as jest.Mock).mockResolvedValueOnce(response(201, {}));
  const form = new FormData();
  form.append('purpose', 'business_document');
  await request('/uploads', { method: 'POST', body: form });
  const options = (fetch as jest.Mock).mock.calls[0][1];
  expect(options.headers['Content-Type']).toBeUndefined();
  expect(options.headers.Authorization).toBe('Bearer a');
});
test('preserves an HTTP error status when the response is not JSON', async () => {
  (fetch as jest.Mock).mockResolvedValueOnce({
    ok: false,
    status: 502,
    text: async () => '<html>Bad gateway</html>',
  });
  await expect(request('/bookings')).rejects.toMatchObject({status: 502});
});
test('restores in-memory tokens when secure storage fails', async () => {
  await setSessionTokens('old-access', 'old-refresh');
  (Keychain.setGenericPassword as jest.Mock).mockRejectedValueOnce(
    new Error('Keychain unavailable'),
  );
  await expect(setSessionTokens('new-access', 'new-refresh')).rejects.toThrow(
    'Keychain unavailable',
  );
  (fetch as jest.Mock).mockResolvedValueOnce(response(200, {}));
  await request('/users/me');
  expect(fetch).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      headers: expect.objectContaining({Authorization: 'Bearer old-access'}),
    }),
  );
});
test('Sentry event has no request, user, breadcrumb, message or local-variable data', () => {
  const event = {
    type: undefined,
    user: { email: 'private@example.invalid' },
    request: { data: 'secret' },
    breadcrumbs: [{ message: 'secret' }],
    exception: {
      values: [
        {
          type: 'Error',
          value: 'secret',
          stacktrace: {
            frames: [
              {
                filename: 'app.ts?token=secret',
                lineno: 1,
                vars: { password: 'secret' },
              },
            ],
          },
        },
      ],
    },
  };
  const clean = sanitizeEvent(event);
  expect(JSON.stringify(clean)).not.toContain('secret');
  expect(clean).not.toHaveProperty('user');
  expect(clean).not.toHaveProperty('request');
});
