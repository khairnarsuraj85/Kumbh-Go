import {request} from '../../../core/api/api-client';
import {RestaurantOrder, RestaurantOrderStatus} from '../types/order';

export async function listRestaurantOrders(
  businessId: string,
  page = 1,
  limit = 20,
) {
  return request<RestaurantOrder[]>(
    `/businesses/${encodeURIComponent(businessId)}/orders?page=${page}&limit=${limit}`,
  );
}

export async function updateRestaurantOrderStatus(
  businessId: string,
  orderId: string,
  status: RestaurantOrderStatus,
) {
  return request<RestaurantOrder>(
    `/businesses/${encodeURIComponent(businessId)}/orders/${encodeURIComponent(orderId)}/status`,
    {method: 'PATCH', body: JSON.stringify({status})},
  );
}

export function getRestaurantOrderSummary(businessId: string) {
  return request<{today_orders: number; pending_orders: number}>(
    `/businesses/${encodeURIComponent(businessId)}/orders/summary`,
  );
}
