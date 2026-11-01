import {request} from '../../../core/api/api-client';

export type RestaurantOrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export type RestaurantOrderItem = {
  id: string;
  menu_item_id: string | null;
  name: string;
  quantity: number;
  unit_price_rupees: number;
  line_total_rupees: number;
};

export type RestaurantOrder = {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  customer_id: string;
  status: RestaurantOrderStatus;
  fulfillment_type: 'pickup';
  payment_method: 'pay_at_restaurant' | 'razorpay';
  payment_status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'unknown' | 'refund_pending' | 'refund_failed' | 'refunded';
  currency: 'INR';
  total_rupees: number;
  items: RestaurantOrderItem[];
  created_at: string;
  updated_at: string;
};

export function createRestaurantOrder(
  restaurantId: string,
  input: {
    idempotency_key: string;
    items: {menu_item_id: string; quantity: number}[];
    payment_method?: 'pay_at_restaurant' | 'razorpay';
  },
) {
  return request<RestaurantOrder>(
    `/restaurants/${encodeURIComponent(restaurantId)}/orders`,
    {method: 'POST', body: JSON.stringify(input)},
  );
}

export type RestaurantPaymentCheckout = {
  key_id: string;
  order_id: string;
  amount: number;
  currency: 'INR';
  already_paid?: boolean;
};

export function createRestaurantPaymentCheckout(orderId: string) {
  return request<RestaurantPaymentCheckout>(
    `/orders/${encodeURIComponent(orderId)}/payments/razorpay`,
    {method: 'POST'},
  );
}

export function verifyRestaurantPayment(
  orderId: string,
  payment: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
) {
  return request<RestaurantOrder>(
    `/orders/${encodeURIComponent(orderId)}/payments/verify`,
    {method: 'POST', body: JSON.stringify(payment)},
  );
}

export function listMyRestaurantOrders(page = 1, limit = 20) {
  return request<RestaurantOrder[]>(`/orders?page=${page}&limit=${limit}`);
}

export function cancelMyRestaurantOrder(orderId: string) {
  return request<RestaurantOrder>(`/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
  });
}
