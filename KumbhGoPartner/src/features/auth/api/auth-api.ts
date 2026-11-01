import {clearSession, request, setSessionTokens} from '../../../core/api/api-client';
import {ApiEnvelope, SessionPayload} from '../../../core/types/api';

export type PartnerLoginInput = {phone: string; password: string};
const PARTNER_ROLES = new Set(['business_owner', 'driver', 'admin', 'super_admin']);

export async function login(input: PartnerLoginInput): Promise<ApiEnvelope<SessionPayload>> {
  const result = await request<SessionPayload>('/auth/login', {method: 'POST', body: JSON.stringify(input)});
  if (!PARTNER_ROLES.has(result.data.user.role.toLowerCase())) {
    throw new Error('Use the KumbhGo visitor app for this account.');
  }
  await setSessionTokens(result.data.access_token, result.data.refresh_token ?? null);
  return result;
}

export async function logout() {
  try {
    return await request<null>('/auth/logout', {method: 'POST'});
  } finally {
    await clearSession();
  }
}

