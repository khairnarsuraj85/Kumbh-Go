import {clearSession, request, setSessionTokens} from '../../../core/api/api-client';
import {ApiEnvelope, SessionPayload} from '../../../core/types/api';

export type PartnerLoginInput = {phone: string; password: string};

export async function login(input: PartnerLoginInput): Promise<ApiEnvelope<SessionPayload>> {
  const result = await request<SessionPayload>('/auth/login', {method: 'POST', body: JSON.stringify(input)});
  setSessionTokens(result.data.access_token, result.data.refresh_token ?? null);
  return result;
}

export async function logout() {
  try {
    return await request<null>('/auth/logout', {method: 'POST'});
  } finally {
    clearSession();
  }
}

