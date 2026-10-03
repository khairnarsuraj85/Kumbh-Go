import {request} from '../../../core/api/api-client';

export type PartnerNotification = {id: string; title?: string; message?: string; is_read?: boolean; created_at?: string};

export async function listNotifications() {
  return request<PartnerNotification[]>('/notifications');
}

export async function markNotificationRead(id: string) {
  return request<PartnerNotification>(`/notifications/${id}/read`, {method: 'POST'});
}
