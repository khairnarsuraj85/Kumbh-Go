import {request} from '../../../core/api/api-client';

export type NotificationItem = {id: string; title?: string; message?: string; read?: boolean; created_at?: string};

export async function listNotifications() {
  return request<(NotificationItem & Record<string, unknown>)[]>('/notifications');
}
