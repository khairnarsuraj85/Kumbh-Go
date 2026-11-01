import { AppearanceSettings } from '../../shared/components/AppearanceSettings';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSession } from '../../app/providers/SessionProvider';
import { useLanguage } from '../../app/providers/LanguageProvider';
import { updateProfile } from './api/profile-api';
import {
  listSavedPlaces,
  removeSavedPlace,
} from '../saved-places/api/saved-places-api';
import { cancelBooking, listBookings } from '../bookings/api/bookings-api';
import {
  cancelMyRestaurantOrder,
  listMyRestaurantOrders,
} from '../orders/api/orders-api';
import { listNotifications } from '../notifications/api/notifications-api';
import RazorpayCheckout from 'react-native-razorpay';
import {
  createRestaurantPaymentCheckout,
  verifyRestaurantPayment,
} from '../orders/api/orders-api';
import { RootNavigation, RootParams } from '../../navigation/root-types';
import {
  Page,
  Heading,
  Field,
  Button,
  Choice,
  Message,
  useKit,
} from '../../shared/components/Kit';
export function AccountScreen() {
  const { ui } = useKit();

  const nav = useNavigation<RootNavigation>();
  const { params } = useRoute<RouteProp<RootParams, 'Account'>>();
  const { user, signIn, signOut } = useSession();
  const { language, setLanguage, t } = useLanguage();
  const section = params?.section || 'profile';
  const [name, setName] = useState(user?.name || '');
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const load = async (nextPage = 1) => {
    if (section === 'profile') return;
    setBusy(true);
    try {
      const result =
        section === 'saved'
          ? await listSavedPlaces()
          : section === 'bookings'
            ? await listBookings()
            : section === 'orders'
              ? await listMyRestaurantOrders(nextPage)
              : await listNotifications();
      setItems(current =>
        nextPage === 1 || section !== 'orders'
          ? (result.data as unknown as Record<string, unknown>[])
          : [...current, ...(result.data as unknown as Record<string, unknown>[])],
      );
      setPage(nextPage);
      setHasMore(
        section === 'orders' && nextPage < (result.pagination?.total_pages || 1),
      );
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load your items.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await load();
      setMessage('Updated.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title={
          section === 'profile'
            ? t('Your account')
            : section === 'saved'
              ? t('Saved places')
              : section === 'bookings'
                ? t('My bookings')
                  : section === 'orders'
                    ? t('My restaurant orders')
                    : t('Updates for you')
        }
      />
      <Message text={message} />
      {section === 'profile' ? (
        <>
          <AppearanceSettings />
          <Field label={t('Name')} value={name} onChangeText={setName} />
          {(['en-IN', 'hi-IN', 'mr-IN'] as const).map((value, index) => (
            <Choice
              key={value}
              label={t(['English', 'हिन्दी', 'मराठी'][index])}
              selected={language === value}
              onPress={() => setLanguage(value)}
            />
          ))}
          <Button
            title="Save profile"
            busy={busy}
            onPress={async () => {
              setBusy(true);
              try {
                const r = await updateProfile({ name, language });
                signIn(r.data);
                setLanguage(language);
                setMessage(t('Profile saved.'));
              } catch (e) {
                setMessage(
                  e instanceof Error ? e.message : t('Could not save profile.'),
                );
              } finally {
                setBusy(false);
              }
            }}
          />
          {(['bookings', 'orders', 'saved', 'notifications'] as const).map(value => (
            <Button
              key={value}
              quiet
              title={t(value === 'orders' ? 'My restaurant orders' : 'My ' + value)}
              onPress={() => nav.push('Account', { section: value })}
            />
          ))}
          <Button
            quiet
              title={t('Sign out')}
            onPress={() => {
              signOut().catch(e => setMessage(e.message));
            }}
          />
        </>
      ) : (
        <>
          {!items.length && !busy && (
            <Text style={ui.body}>{t('Nothing here yet.')}</Text>
          )}
          {items.map(item => (
            <View key={String(item.id)} style={ui.card}>
              <Text style={ui.heading}>
                {String(
                  item.title ||
                    item.restaurant_name ||
                    item.service_type ||
                    item.place_type ||
                    'Update',
                )}
              </Text>
              <Text style={ui.body}>
                {String(
                  item.message ||
                    item.body ||
                    (section === 'orders'
                      ? t('Status: {status}', {status: String(item.status || 'pending')})
                      : item.status) ||
                    'Saved for later',
                )}
              </Text>
              {section === 'orders' ? (
                <>
                  <Text style={ui.body}>
                    {t('Order #{id}', {id: String(item.id).slice(0, 8)})} · {t('Pickup order')}
                  </Text>
                  {typeof item.created_at === 'string' ? (
                    <Text style={ui.caption}>
                      {new Date(item.created_at).toLocaleString('en-IN')}
                    </Text>
                  ) : null}
                  {Array.isArray(item.items)
                    ? item.items.map((line, index) => {
                        const orderLine = line as Record<string, unknown>;
                        return (
                          <Text key={`${String(item.id)}-${index}`} style={ui.body}>
                            {String(orderLine.name)} × {String(orderLine.quantity)} · ₹{Number(orderLine.line_total_rupees || 0).toLocaleString('en-IN')}
                          </Text>
                        );
                      })
                    : null}
                  <Text style={ui.heading}>
                    {t('Menu subtotal')}: ₹{Number(item.total_rupees || 0).toLocaleString('en-IN')}
                  </Text>
                  <Text style={ui.caption}>
                    {item.payment_method === 'razorpay' && item.status === 'cancelled' && item.payment_status === 'refund_pending'
                      ? t('Order cancelled. The refund is pending provider confirmation.')
                      : item.payment_method === 'razorpay' && item.status === 'cancelled' && item.payment_status === 'refund_failed'
                      ? t('Order cancelled. The refund attempt failed. Contact support for help.')
                      : item.payment_method === 'razorpay' && item.status === 'cancelled' && item.payment_status === 'refunded'
                      ? t('Order cancelled. The refund was processed to the original payment method.')
                      : item.payment_method === 'razorpay' && item.status === 'cancelled' && item.payment_status === 'pending'
                      ? t('Order cancelled. If an online payment completes, a refund will be requested automatically.')
                      : item.payment_method === 'razorpay' && item.status === 'cancelled' && item.payment_status === 'unknown'
                      ? t('Order cancelled. The payment status is still being confirmed.')
                      : item.payment_method === 'razorpay' && item.status === 'cancelled'
                      ? t('Order cancelled. No online refund is pending.')
                      : item.payment_method === 'razorpay'
                      ? t('Pay online after the restaurant accepts this order.')
                      : t('Pay directly at the restaurant. Payment is not processed or recorded in the app.')}
                  </Text>
                  {item.payment_method === 'razorpay' && item.status === 'accepted' && ['unpaid', 'failed', 'pending'].includes(String(item.payment_status)) ? (
                    <Button
                      title={t('Pay securely with Razorpay')}
                      busy={busy}
                      onPress={() => act(async () => {
                        const orderId = String(item.id);
                        const checkout = await createRestaurantPaymentCheckout(orderId);
                        if (checkout.data.already_paid) {
                          setMessage(t('Payment was verified. The restaurant can start preparing your order.'));
                          return;
                        }
                        const result = await RazorpayCheckout.open({
                          key: checkout.data.key_id,
                          order_id: checkout.data.order_id,
                          amount: String(checkout.data.amount),
                          currency: checkout.data.currency,
                          name: 'KumbhGo',
                          description: t('Restaurant pickup order'),
                        });
                        const verified = await verifyRestaurantPayment(orderId, {
                          razorpay_order_id: result.razorpay_order_id,
                          razorpay_payment_id: result.razorpay_payment_id,
                          razorpay_signature: result.razorpay_signature,
                        });
                        setMessage(verified.data.payment_status === 'paid'
                          ? t('Payment verified. The restaurant can start preparing your order.')
                          : t('Payment is still processing. Refresh this page to check its status.'));
                      })}
                    />
                  ) : null}
                  {item.payment_method === 'razorpay' && typeof item.payment_status === 'string' ? (
                    <Text style={ui.caption}>{t('Payment status: {status}', {status: item.payment_status.replace(/_/g, ' ')})}</Text>
                  ) : null}
                  {item.status === 'pending' || (item.status === 'accepted' && item.payment_method === 'razorpay') ? (
                    <Button
                      quiet
                      title={t('Cancel order')}
                      busy={busy}
                      onPress={() => act(() => cancelMyRestaurantOrder(String(item.id)))}
                    />
                  ) : null}
                </>
              ) : section === 'saved' ? (
                <>
                  <Button
                    quiet
                    title={t('View place')}
                    onPress={() =>
                      nav.navigate('Detail', {
                        category: (
                          {
                            restaurant: 'restaurants',
                            hotel: 'hotels',
                            parking: 'parking',
                            place: 'places',
                          } as Record<string, string>
                        )[String(item.place_type)],
                        id: String(item.place_id),
                      })
                    }
                  />
                  <Button
                    quiet
                    title={t('Remove')}
                    onPress={() =>
                      act(() => removeSavedPlace(String(item.place_id)))
                    }
                  />
                </>
              ) : section === 'bookings' &&
                ['pending', 'confirmed'].includes(String(item.status)) ? (
                <Button
                  quiet
                  title={t('Cancel booking')}
                  busy={busy}
                  onPress={() => act(() => cancelBooking(String(item.id)))}
                />
              ) : null}
            </View>
          ))}
          {hasMore ? (
            <Button quiet title={t('Load more')} busy={busy} onPress={() => load(page + 1)} />
          ) : null}
          <Button quiet title="Refresh" busy={busy} onPress={() => load()} />
        </>
      )}
    </Page>
  );
}
