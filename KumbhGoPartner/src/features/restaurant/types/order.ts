export type RestaurantOrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export type RestaurantOrderLine = {
  menu_item_id: string;
  name: string;
  quantity: number;
  id: string;
  unit_price_rupees: number;
  line_total_rupees: number;
};

export type RestaurantOrder = {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  customer_id: string;
  items: RestaurantOrderLine[];
  fulfillment_type: 'pickup';
  payment_method: 'pay_at_restaurant' | 'razorpay';
  payment_status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'unknown' | 'refund_pending' | 'refund_failed' | 'refunded';
  currency: 'INR';
  total_rupees: number;
  status: RestaurantOrderStatus;
  created_at: string;
  updated_at: string;
};
