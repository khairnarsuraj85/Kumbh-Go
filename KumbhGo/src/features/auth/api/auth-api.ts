import {clearSession, request, setSessionTokens} from '../../../core/api/api-client';
import {ApiEnvelope, SessionPayload, User} from '../../../core/types/api';

export type LoginInput = {phone: string; password: string};

export async function login(input: LoginInput): Promise<ApiEnvelope<SessionPayload>> {
  const result = await request<SessionPayload>('/auth/login', {method: 'POST', body: JSON.stringify(input)});
  setSessionTokens(result.data.access_token, result.data.refresh_token ?? null);
  return result;
}

export async function currentUser() {
  return request<User>('/auth/me');
}

export async function logout() {
  try {
    return await request<null>('/auth/logout', {method: 'POST'});
  } finally {
    clearSession();
  }
}

