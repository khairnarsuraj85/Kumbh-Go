import React, {useCallback, useState} from 'react';
import {Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {
  Button,
  Heading,
  Message,
  Page,
  StatusBadge,
  statusToneFor,
  useKit,
} from '../../../shared/components/Kit';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {capturePartnerFailure} from '../../../core/monitoring';
import {
  listRestaurantOrders,
  updateRestaurantOrderStatus,
} from '../api/order-service';
import {RestaurantOrder, RestaurantOrderStatus} from '../types/order';

const NEXT_ACTIONS: Record<RestaurantOrderStatus, {label: string; status: RestaurantOrderStatus}[]> = {
  pending: [
    {label: 'Accept order', status: 'accepted'},
    {label: 'Decline order', status: 'rejected'},
  ],
  accepted: [
    {label: 'Start preparing', status: 'preparing'},
    {label: 'Cancel order', status: 'cancelled'},
  ],
  preparing: [
    {label: 'Mark ready for pickup', status: 'ready'},
    {label: 'Cancel order', status: 'cancelled'},
  ],
  ready: [{label: 'Mark picked up', status: 'completed'}],
  completed: [],
  cancelled: [],
  rejected: [],
};

function orderDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? '—'
    : new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata',
      }).format(date);
}

export function RestaurantOrdersScreen() {
  const {ui} = useKit();
  const {t} = useLanguage();
  const {profile, catalog, developmentPreview} = useWorkspace();
  const role = catalog?.roles.find(item => item.type === 'RESTAURANT');
  const businessId = profile?.business_id || '';
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async (nextPage = 1) => {
    if (developmentPreview) {
      setOrders([]);
      setHasMore(false);
      setLoaded(true);
      setMessage(t('Live restaurant orders are unavailable in development preview.'));
      return;
    }
    if (!businessId || !role?.capabilities?.orders) {
      setOrders([]);
      setHasMore(false);
      setLoaded(true);
      setMessage(t('Restaurant order management is unavailable for this account.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await listRestaurantOrders(businessId, nextPage);
      setOrders(current => nextPage === 1 ? result.data : [...current, ...result.data]);
      setPage(nextPage);
      setHasMore(nextPage < (result.pagination?.total_pages || 1));
      setLoaded(true);
    } catch (error) {
      capturePartnerFailure('restaurant', 'load_orders', error);
      setMessage(error instanceof Error ? error.message : t('Could not load restaurant orders.'));
    } finally {
      setBusy(false);
    }
  }, [businessId, developmentPreview, role?.capabilities?.orders, t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const advanceOrder = async (orderId: string, status: RestaurantOrderStatus) => {
    if (!businessId) return;
    setBusyOrderId(orderId);
    setMessage('');
    try {
      const result = await updateRestaurantOrderStatus(businessId, orderId, status);
      setOrders(current => current.map(order => order.id === orderId ? result.data : order));
      setMessage(t('Order status updated.'));
    } catch (error) {
      capturePartnerFailure('restaurant', 'update_order_status', error);
      setMessage(error instanceof Error ? error.message : t('Could not update this order.'));
    } finally {
      setBusyOrderId('');
    }
  };

  return (
    <Page>
      <Heading eyebrow="RESTAURANT" title="Pickup orders" subtitle="Review requests and update preparation status" />
      <Message text={message} />
      {loaded && !busy && !orders.length && !message ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('No pickup orders yet')}</Text>
          <Text style={ui.body}>{t('New customer requests will appear here when the restaurant is open.')}</Text>
        </View>
      ) : null}
      {orders.map(order => (
        <View key={order.id} style={ui.card}>
          <View style={ui.row}>
            <Text style={[ui.heading, ui.grow]}>
              {t('Order reference')}: {order.id.slice(0, 8)}
            </Text>
            <StatusBadge
              label={t(order.status.replace(/_/g, ' '))}
              tone={statusToneFor(order.status)}
            />
          </View>
          <Text style={ui.caption}>{orderDate(order.created_at)}</Text>
          {order.items.map(line => (
            <Text key={line.id} style={ui.body}>
              {line.name} × {line.quantity} · INR {line.line_total_rupees.toLocaleString('en-IN')}
            </Text>
          ))}
          <Text style={ui.heading}>
            {t('Menu subtotal')}: INR {order.total_rupees.toLocaleString('en-IN')}
          </Text>
          <Text style={ui.body}>{t('Customer collects this order at the restaurant.')}</Text>
          <Text style={ui.caption}>
            {order.payment_method === 'razorpay'
              ? t('Online payment status: {status}').replace('{status}', order.payment_status.replace(/_/g, ' '))
              : t('Payment is due directly at the restaurant. This app does not collect or record payment.')}
          </Text>
          {NEXT_ACTIONS[order.status].map(action => (
            <Button
              key={action.status}
              quiet={action.status === 'cancelled' || action.status === 'rejected'}
              title={t(action.label)}
              busy={busyOrderId === order.id}
              disabled={Boolean(busyOrderId) || (
                action.status === 'preparing'
                && order.payment_method === 'razorpay'
                && order.payment_status !== 'paid'
              )}
              onPress={() => advanceOrder(order.id, action.status)}
            />
          ))}
        </View>
      ))}
      {hasMore ? (
        <Button quiet title={t('Load more')} busy={busy} onPress={() => load(page + 1)} />
      ) : null}
      <Button quiet title={t('Refresh orders')} busy={busy} onPress={() => load()} />
    </Page>
  );
}
