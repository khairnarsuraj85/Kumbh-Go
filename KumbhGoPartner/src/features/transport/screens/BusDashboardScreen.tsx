import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { Bell, ClipboardList, FileCheck2, UserRound } from 'lucide-react-native';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { PartnerTabParamList } from '../../../navigation/navigation-types';
import { Button, Heading, Page, StatusBadge, statusToneFor, Tile, useKit } from '../../../shared/components/Kit';
import { loadBusInventory } from '../api/bus-api';
import type { BusInventoryCounts, BusTrip } from '../types/bus';
import { captureTransportFailure } from '../services/transport-monitoring';
import { PartnerSubscriptionCard } from '../../../shared/components/PartnerSubscriptionCard';

const emptyCounts: BusInventoryCounts = { services: 0, routes: 0, vehicles: 0, trips: 0 };

export function BusDashboardScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();
  const { profile, developmentPreview } = useWorkspace();
  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const [counts, setCounts] = useState(emptyCounts);
  const [upcoming, setUpcoming] = useState<BusTrip[]>([]);
  const [activeServices, setActiveServices] = useState(0);
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    if (developmentPreview) {
      setCounts(emptyCounts);
      setUpcoming([]);
      setInventoryLoaded(false);
      setBusy(false);
      return;
    }
    try {
      const inventory = await loadBusInventory();
      setCounts({
        services: inventory.services.length,
        routes: inventory.routes.length,
        vehicles: inventory.vehicles.length,
        trips: inventory.trips.length,
      });
      setActiveServices(inventory.services.filter(item => item.is_active).length);
      setInventoryLoaded(true);
      const now = Date.now();
      setUpcoming(
        inventory.trips
          .filter(item => item.status === 'scheduled' && Date.parse(item.departure_at) > now)
          .sort((left, right) => Date.parse(left.departure_at) - Date.parse(right.departure_at))
          .slice(0, 3),
      );
    } catch (cause) {
      setInventoryLoaded(false);
      captureTransportFailure('bus_dashboard', cause);
      setError(cause instanceof Error ? cause.message : 'Could not load bus dashboard.');
    } finally {
      setBusy(false);
    }
  }, [developmentPreview]);

  useEffect(() => {
    refresh();
  }, [refresh, profile?.id]);

  if (!profile) return null;
  const setupTasks = inventoryLoaded ? [
    !counts.services ? 'Add a transport service' : '',
    !counts.routes ? 'Configure a route' : '',
    !counts.vehicles ? 'Add a vehicle' : '',
    profile.verification_status !== 'APPROVED' ? 'Complete operator verification' : '',
  ].filter(Boolean) : [];
  return (
    <Page>
      <Heading
        eyebrow={t('BUS / TRANSPORT OPERATOR')}
        title={String(profile.common.business_name ?? 'Operator dashboard')}
        subtitle={t('Manage your transport profile and scheduled operations.')}
      />
      <View style={ui.card}>
        <Text style={ui.heading}>{t('Operator status')}</Text>
        <Text style={ui.eyebrow}>{t('VERIFICATION')}</Text>
        <View style={ui.wrap}>
          <StatusBadge
            label={profile.verification_status.replace(/_/g, ' ')}
            tone={statusToneFor(profile.verification_status)}
          />
        </View>
      </View>
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      <View style={ui.card}>
        <Text style={ui.heading}>{t('Configured operations')}</Text>
        {inventoryLoaded ? (
          <>
            <Text style={ui.body}>{t('Services')}: {counts.services} · {t('active')}: {activeServices}</Text>
            <Text style={ui.body}>{t('Routes')}: {counts.routes}</Text>
            <Text style={ui.body}>{t('Vehicles')}: {counts.vehicles}</Text>
            <Text style={ui.body}>{t('Trip records')}: {counts.trips}</Text>
          </>
        ) : (
          <Text style={ui.caption}>{developmentPreview ? t('Live bus operation data is unavailable in development preview.') : t('Configured operations could not be loaded.')}</Text>
        )}
        {busy ? <Text style={ui.caption}>{t('Refreshing')}…</Text> : null}
        {error ? <Text accessibilityRole="alert" style={ui.caption}>{error}</Text> : null}
      </View>
      <View style={ui.card}>
        <Text style={ui.heading}>{t('Upcoming scheduled trips')}</Text>
        {inventoryLoaded && upcoming.length ? upcoming.map(item => (
          <Text key={item.id} style={ui.body}>
            {item.route_name || t('Route')} · {new Date(item.departure_at).toLocaleString()}
          </Text>
        )) : <Text style={ui.caption}>{inventoryLoaded ? t('No upcoming scheduled trips are available.') : t('Upcoming schedules are unavailable.')}</Text>}
        <Text style={ui.caption}>{t('This schedule does not include live location or confirmed booking data.')}</Text>
      </View>
      <View style={ui.card}>
        <Text style={ui.heading}>{t('Pending setup')}</Text>
        {!inventoryLoaded ? <Text style={ui.caption}>{t('Setup tasks will appear when the bus records load.')}</Text> : setupTasks.length ? setupTasks.map(task => <Text key={task} style={ui.body}>• {t(task)}</Text>) : <Text style={ui.body}>{t('No setup tasks are pending.')}</Text>}
      </View>
      <Tile icon={ClipboardList} title="Manage services, routes, vehicles & trips" description="Edit operator records and published schedule details." onPress={() => nav.navigate('Services')} />
      <Tile icon={UserRound} title="Manage operator profile" description="Review business information and membership." onPress={() => nav.navigate('Profile')} />
      <Tile icon={FileCheck2} title="Manage verification documents" description="Review uploaded private documents." onPress={() => nav.navigate('Documents')} />
      <Tile icon={Bell} title="Notifications and support" description="Open partner updates and contact options." onPress={() => nav.navigate('Notifications')} />
      <Button quiet title="Refresh dashboard" busy={busy} onPress={() => { refresh(); }} />
    </Page>
  );
}
