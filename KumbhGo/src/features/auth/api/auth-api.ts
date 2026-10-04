import {
  clearSession,
  request,
  setSessionTokens,
} from '../../../core/api/api-client';
import { ApiEnvelope, Language, SessionPayload, User } from '../../../core/types/api';

export type LoginInput = {phone: string; password: string};

export async function loginUser(input: LoginInput) {
  return request<SessionPayload>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function registerUser(input: {
  name: string;
  phone: string;
  password: string;
  language: Language;
}) {
  return request<SessionPayload>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ ...input, account_type: 'user' }),
  });
}

export async function sendOtp(phone: string) {
  return request<{ challenge_id: string }>('/auth/otp/send', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
}

export async function verifyOtp(input: {
  phone: string;
  challenge_id: string;
  code: string;
}) {
  return request<SessionPayload>('/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function login(input: LoginInput): Promise<ApiEnvelope<SessionPayload>> {
  const result = await loginUser(input);
  await setSessionTokens(
    result.data.access_token,
    result.data.refresh_token ?? null,
  );
  return result;
}

export async function currentUser() {
  return request<User>('/auth/me');
}

export async function logout() {
  try {
    return await request<null>('/auth/logout', {method: 'POST'});
  } finally {
    await clearSession();
  }
}
