import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CalendarDays, FileCheck2, ShieldCheck } from 'lucide-react-native';
import { useSession } from '../../../app/providers/SessionProvider';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import type { PartnerTabParamList } from '../../../navigation/navigation-types';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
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
import { useTransportLocalProfile } from '../hooks/useTransportLocalProfile';
import {
  getTransportAvailabilityStatus,
  listTransportRideRequests,
  setTransportAvailability,
} from '../api/transport-api';
import type {
  TransportAvailabilityStatus,
  TransportRideRequest,
} from '../types/transport';
import { captureTransportFailure } from '../services/transport-monitoring';
import { PartnerSubscriptionCard } from '../../../shared/components/PartnerSubscriptionCard';

const activeStatuses = new Set(['accepted', 'arriving', 'trip_started', 'in_progress']);

export function TransportDashboard() {
  const { palette, ui } = useKit();
  const { language, t } = useLanguage();
  const { user } = useSession();
  const { profile, developmentPreview, refresh } = useWorkspace();
  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const [requests, setRequests] = useState<TransportRideRequest[]>([]);
  const [requestsSupported, setRequestsSupported] = useState(false);
  const [availability, setAvailability] = useState<TransportAvailabilityStatus>('OFFLINE');
  const [backendPersisted, setBackendPersisted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const local = useTransportLocalProfile(
    user?.id,
    profile?.partner_type === 'CAB' ? 'CAB' : 'AUTO_RICKSHAW',
  );

  const loadRequests = useCallback(async () => {
    if (!profile || !user) return;
    try {
      const result = await listTransportRideRequests({ partner: profile, user, developmentPreview });
      setRequests(result.requests);
      setRequestsSupported(result.supported);
    } catch (error) {
      captureTransportFailure('load_requests', error);
      setRequestsSupported(false);
      setMessage('Ride requests could not be loaded. Refresh to try again.');
    }
  }, [developmentPreview, profile, user]);

  useEffect(() => {
    if (!profile || !local.profile) return;
    const status = developmentPreview
      ? local.profile.availabilityStatus
      : getTransportAvailabilityStatus({
          partner: profile,
          savedStatus: local.profile.availabilityStatus,
          busy: false,
        });
    setAvailability(status);
    if (!developmentPreview && profile.partner_type === 'CAB' && profile.operations.available)
      setBackendPersisted(Boolean(profile.operations.available));
  }, [developmentPreview, local.profile, profile]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  if (!profile || !user || (profile.partner_type !== 'AUTO_RICKSHAW' && profile.partner_type !== 'CAB'))
    return null;

  const isBusy = requests.some(request =>
    activeStatuses.has((request.rideStatus || request.status).toLowerCase()),
  );
  const status: TransportAvailabilityStatus = isBusy ? 'BUSY' : availability;
  const missingDriverApi = profile.partner_type === 'AUTO_RICKSHAW' && user.role !== 'driver';
  const verified = profile.verification_status === 'APPROVED';
  const completedCount = requests.filter(request =>
    ['completed', 'complete'].includes((request.rideStatus || request.status).toLowerCase()),
  ).length;

  const changeAvailability = async (online: boolean) => {
    setBusy(true);
    setMessage('');
    try {
      const result = await setTransportAvailability({
        user,
        partner: profile,
        available: online,
        developmentPreview,
      });
      setAvailability(result.status);
      setBackendPersisted(result.backendPersisted);
      if (result.refreshWorkspace) {
        // Refresh server-owned access and operations state after the update.
        await refresh();
      }
      if (result.notice) setMessage(result.notice);
    } catch (error) {
      captureTransportFailure('set_availability', error);
      setMessage(error instanceof Error ? error.message : 'Could not update availability.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <Text style={ui.eyebrow}>{t('KUMBHGO TRANSPORT')}</Text>
      {developmentPreview ? <Text style={ui.eyebrow}>{t('DEVELOPMENT PREVIEW')}</Text> : null}
      <Heading
        title={`${t('Welcome, ')}${String(profile.common.full_name || user.name || '')}`}
        subtitle={profile.partner_type === 'CAB' ? t('Cab partner dashboard') : t('Auto rickshaw partner dashboard')}
      />
      <StatusBadge
        label={profile.verification_status.replace(/_/g, ' ')}
        tone={statusToneFor(profile.verification_status)}
      />

      <View style={[ui.card, { backgroundColor: status === 'ONLINE' ? palette.light : undefined }]}>
        <View style={ui.row}>
          <View style={ui.grow}>
            <Text style={ui.eyebrow}>{t('DRIVER STATUS')}</Text>
            <Text style={ui.heading}>{t(status)}</Text>
          </View>
          {verified ? <ShieldCheck color={palette.green} size={24} /> : null}
        </View>
        <Text style={ui.body}>
          {verified ? t('KumbhGo approved this transport profile.') : t('Partner verification is not approved yet.')}
        </Text>
        {status === 'BUSY' ? <Text style={ui.body}>{t('An active trip is in progress.')}</Text> : null}
        <View style={ui.row}>
          <Button title="Go online" busy={busy} disabled={status === 'ONLINE' || status === 'BUSY'} onPress={() => { changeAvailability(true); }} />
          <Button title="Go offline" quiet busy={busy} disabled={status === 'OFFLINE' || status === 'BUSY'} onPress={() => { changeAvailability(false); }} />
        </View>
        {backendPersisted ? <Text style={ui.caption}>{t('Availability synced with KumbhGo.')}</Text> : null}
        {missingDriverApi ? <Text style={ui.caption}>{t('For Auto Rickshaw, live availability and dispatch require a driver-enabled account. Your setting is saved locally.')}</Text> : null}
        {developmentPreview ? <Text style={ui.caption}>{t('Preview values are local only and do not receive live ride dispatch.')}</Text> : null}
      </View>

      <View style={ui.row}>
        <View style={[ui.card, ui.grow]}>
          <Text style={ui.eyebrow}>{t('RIDE REQUESTS')}</Text>
          <Text style={ui.title}>{requestsSupported ? String(requests.length) : '—'}</Text>
          <Text style={ui.caption}>{requestsSupported ? t('From the connected partner API') : t('Unavailable for this account')}</Text>
        </View>
        <View style={[ui.card, ui.grow]}>
          <Text style={ui.eyebrow}>{t('COMPLETED')}</Text>
          <Text style={ui.title}>{requestsSupported ? String(completedCount) : '—'}</Text>
          <Text style={ui.caption}>{t('Based on returned request statuses')}</Text>
        </View>
      </View>
      <View style={ui.card}>
        <Text style={ui.eyebrow}>{t('EARNINGS')}</Text>
        <Text style={ui.title}>—</Text>
        <Text style={ui.caption}>{t('Earnings are not supplied by the current partner API.')}</Text>
      </View>
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      {requestsSupported && !requests.length ? <Text style={ui.body}>{t('No ride requests yet.')}</Text> : null}
      {!requestsSupported && !missingDriverApi ? <Text style={ui.caption}>{t('Ride requests are not available from the connected API.')}</Text> : null}
      <Message text={message} />
      <Button quiet title="Refresh dashboard" busy={busy} onPress={() => { loadRequests(); refresh(); local.refresh(); }} />
      <Tile title="Ride requests" description="View and update requests returned by KumbhGo." icon={CalendarDays} onPress={() => nav.navigate('Services')} />
      {profile.partner_type === 'CAB' ? <Tile title="Cab bookings" description="Review customer cab bookings supported by your account." icon={CalendarDays} onPress={() => nav.navigate('Bookings')} /> : null}
      <Tile title="Transport documents" description="Review required uploads and your overall verification state." icon={FileCheck2} onPress={() => nav.navigate('Documents')} />
      <Tile title="Membership & profile" description="View vehicle, service and subscription details." icon={ShieldCheck} onPress={() => nav.navigate('Profile')} />
      {profile.access.subscription.valid_until ? <Text style={ui.caption}>{t('Access until ')}{new Date(profile.access.subscription.valid_until).toLocaleDateString(language)}</Text> : null}
    </Page>
  );
}
