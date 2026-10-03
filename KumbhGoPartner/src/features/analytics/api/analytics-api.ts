import {request} from '../../../core/api/api-client';

export async function getDashboard() {
  return request<{businesses?: number; pending_approvals?: number; approved_businesses?: number; bookings?: number}>('/businesses/dashboard');
}
