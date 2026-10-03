import {request} from '../../../core/api/api-client';
import {User} from '../../../core/types/api';

export async function getProfile() {
  return request<User>('/users/me');
}

export async function updateProfile(input: Partial<Pick<User, 'name' | 'email' | 'language'>>) {
  return request<User>('/users/me', {method: 'PATCH', body: JSON.stringify(input)});
}
