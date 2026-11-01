import React, {useCallback, useState} from 'react';
import {Text, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {Bell, CircleDollarSign, ClipboardList, FileCheck2, ShieldCheck, Store, UtensilsCrossed} from 'lucide-react-native';
import {PartnerTabParamList} from '../../../navigation/navigation-types';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {useKumbhMode} from '../../partner/hooks/useKumbhMode';
import {capturePartnerFailure} from '../../../core/monitoring';
import {getRestaurantListing, listMenuItems} from '../api/restaurant-api';
import {getRestaurantOrderSummary} from '../api/order-service';
import {
  Button,
  Heading,
  Message,
  Page,
  StatusBadge,
  statusToneFor,
  Tile,
  useKit,
} from '../../../shared/components/Kit';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {PartnerSubscriptionCard} from '../../../shared/components/PartnerSubscriptionCard';

export function RestaurantDashboardScreen() {
  const {palette, ui} = useKit();
  const {t} = useLanguage();
  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const {profile, catalog, refresh, developmentPreview} = useWorkspace();
  const {mode, selectMode} = useKumbhMode();
  const [listing, setListing] = useState<{
    is_open: boolean;
    is_active: boolean;
  } | null>(null);
  const [counts, setCounts] = useState({todayOrders: 0, pendingOrders: 0, menuItems: 0, availableItems: 0, unavailableItems: 0});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (developmentPreview || !profile?.business_id) {
      setMessage(t('Live restaurant activity is unavailable in development preview.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const listingResult = await getRestaurantListing(profile.business_id);
      setListing(listingResult.data);
      const menuItems = listingResult.data
        ? (await listMenuItems(profile.business_id)).data
        : [];
      const supportsOrders = catalog?.roles.find(item => item.type === 'RESTAURANT')?.capabilities?.orders === true;
      const orderSummary = supportsOrders && listingResult.data
        ? (await getRestaurantOrderSummary(profile.business_id)).data
        : {today_orders: 0, pending_orders: 0};
      setCounts({
        todayOrders: orderSummary.today_orders,
        pendingOrders: orderSummary.pending_orders,
        menuItems: menuItems.length,
        availableItems: menuItems.filter(item => item.is_available).length,
        unavailableItems: menuItems.filter(item => !item.is_available).length,
      });
      setLoaded(true);
    } catch (error) {
      capturePartnerFailure('restaurant', 'load_dashboard', error);
      setMessage(error instanceof Error ? error.message : t('Could not load restaurant activity.'));
    } finally {
      setBusy(false);
    }
  }, [catalog?.roles, developmentPreview, profile?.business_id, t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!profile) return null;
  const name = String(profile.common.business_name ?? 'Restaurant');
  const isKumbhMode = mode === 'KUMBH';
  const status = developmentPreview
    ? 'Development preview · not a live verification state'
    : profile.verification_status === 'APPROVED'
    ? 'KumbhGo Verified'
    : profile.verification_status.replace(/_/g, ' ');

  return (
    <Page>
      <Text style={ui.eyebrow}>{t('RESTAURANT PARTNER')}</Text>
      {developmentPreview ? <Text style={ui.eyebrow}>{t('DEVELOPMENT PREVIEW')}</Text> : null}
      <Heading title={name} />
      <StatusBadge
        label={status}
        tone={developmentPreview ? 'info' : statusToneFor(profile.verification_status)}
      />
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      <View style={[ui.card, {backgroundColor: palette.light}]}>
        <Text style={ui.heading}>{isKumbhMode ? t('Kumbh mode') : t('Normal mode')}</Text>
        <Text style={ui.body}>
          {isKumbhMode
            ? t('Prioritizing restaurant status, menu availability and requests.')
            : t('Your restaurant overview and partner tools.')}
        </Text>
        <Button
          quiet
          title={isKumbhMode ? 'Switch to normal mode' : 'Switch to Kumbh mode'}
          onPress={() => selectMode(isKumbhMode ? 'NORMAL' : 'KUMBH')}
        />
      </View>
      <Message text={developmentPreview ? '' : busy && !loaded ? t('Loading restaurant activity...') : message} />
      {developmentPreview ? (
        <View style={ui.card}>
          <Text style={ui.body}>{t('Connect the backend to see live restaurant status, menu items and booking activity.')}</Text>
        </View>
      ) : (
        <>
          <View style={ui.card}>
            <View style={ui.row}>
              <Store color={listing?.is_open ? palette.green : palette.muted} />
              <Text style={ui.heading}>{t('Restaurant status')}</Text>
              <Text style={[ui.heading, ui.grow]}>
                {!loaded ? t('Loading profile...') : listing ? t(listing.is_open ? 'Open' : 'Closed') : t('Profile not published')}
              </Text>
            </View>
            {listing && !listing.is_active ? (
              <Text style={ui.body}>{t('This listing is hidden from discovery until it is reactivated.')}</Text>
            ) : null}
          </View>
          {!loaded ? null : catalog?.roles.find(item => item.type === 'RESTAURANT')?.capabilities?.orders ? (
            <View style={ui.row}>
              <View style={[ui.card, ui.grow]}>
                <Text style={ui.eyebrow}>{t('Today orders')}</Text>
                <Text style={ui.title}>{counts.todayOrders}</Text>
              </View>
              <View style={[ui.card, ui.grow]}>
                <Text style={ui.eyebrow}>{t('Pending orders')}</Text>
                <Text style={ui.title}>{counts.pendingOrders}</Text>
              </View>
            </View>
          ) : (
            <View style={ui.card}>
              <Text style={ui.heading}>{t('Orders not enabled yet')}</Text>
              <Text style={ui.body}>{t('The backend does not currently provide restaurant order management. No order metrics are shown.')}</Text>
            </View>
          )}
          <View style={ui.card}>
            <View style={ui.row}>
              <UtensilsCrossed color={palette.orange} />
              <Text style={ui.heading}>{t('Menu items')}</Text>
              <Text style={[ui.heading, ui.grow]}>{loaded ? counts.menuItems : '—'}</Text>
            </View>
            {isKumbhMode ? (
              <Text style={ui.body}>{t('Available')}: {counts.availableItems} · {t('Unavailable')}: {counts.unavailableItems}</Text>
            ) : null}
          </View>
        </>
      )}
      <Tile icon={Store} title="Restaurant profile and menu" onPress={() => nav.navigate('Services')} />
      <Tile icon={ClipboardList} title="Orders" onPress={() => nav.navigate('Orders')} />
      <Tile icon={FileCheck2} title="Business documents" onPress={() => nav.navigate('Documents')} />
      <Tile icon={Bell} title="Notifications" onPress={() => nav.navigate('Notifications')} />
      <Tile icon={ShieldCheck} title="Membership and account" onPress={() => nav.navigate('Profile')} />
      <View style={ui.card}>
        <View style={ui.row}>
          <CircleDollarSign color={palette.muted} />
          <Text style={ui.heading}>{t('Earnings')}</Text>
        </View>
        <Text style={ui.body}>{t('Earnings will appear when payment reporting is available.')}</Text>
      </View>
      <Button quiet title="Refresh activity" busy={busy} onPress={() => Promise.all([load(), refresh()])} />
    </Page>
  );
}
