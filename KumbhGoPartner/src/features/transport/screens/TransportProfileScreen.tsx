import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { AppearanceSettings } from '../../../shared/components/AppearanceSettings';
import { useSession } from '../../../app/providers/SessionProvider';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import type { PartnerTabParamList } from '../../../navigation/navigation-types';
import { request } from '../../../core/api/api-client';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { Button, Heading, Message, Page, useKit } from '../../../shared/components/Kit';
import { useTransportLocalProfile } from '../hooks/useTransportLocalProfile';
import { captureTransportFailure } from '../services/transport-monitoring';
import { PartnerSubscriptionCard } from '../../../shared/components/PartnerSubscriptionCard';
import { PartnerSubscriptionManager } from '../../subscription/PartnerSubscriptionManager';

export function TransportProfileScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();
  const { user, signOut } = useSession();
  const { profile, refresh, developmentPreview } = useWorkspace();
  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const role = profile?.partner_type === 'CAB' ? 'CAB' : 'AUTO_RICKSHAW';
  const local = useTransportLocalProfile(user?.id, role);

  if (!profile || !user) return null;
  const supplemental = local.profile?.supplemental;
  const cancel = async () => {
    if (developmentPreview) {
      setMessage('Subscription changes are unavailable in development preview.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await request('/partners/me/subscription/cancel', { method: 'POST' });
      await refresh();
      setConfirm(false);
    } catch (error) {
      captureTransportFailure('cancel_subscription', error);
      setMessage(error instanceof Error ? error.message : 'Cancellation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <Heading title="Transport partner profile" subtitle={String(profile.common.full_name || user.name)} />
      <ViewCard>
        <Text style={ui.heading}>{role === 'CAB' ? t('Cab partner') : t('Auto rickshaw partner')}</Text>
        <Text style={ui.body}>{user.phone}</Text>
        <Text style={ui.body}>{String(profile.common.email || '')}</Text>
        <Text style={ui.body}>{String(profile.common.address || '')}</Text>
        <Text style={ui.body}>{[profile.common.area, profile.common.city].filter(Boolean).join(', ')}</Text>
        <Text style={ui.body}>{t('Verification: ')}{t(profile.verification_status.replace(/_/g, ' '))}</Text>
        {profile.verification_status === 'APPROVED' ? <Text style={ui.caption}>{t('KumbhGo approved partner')}</Text> : null}
      </ViewCard>
      <ViewCard>
        <Text style={ui.eyebrow}>{t('VEHICLE DETAILS')}</Text>
        <Text style={ui.body}>{t('Vehicle number: ')}{profile.details.vehicle_number || '—'}</Text>
        <Text style={ui.body}>{t('Driver: ')}{String(profile.common.full_name || '—')}</Text>
        <Text style={ui.body}>{t('Driving licence: ')}{profile.details.license_number || '—'}</Text>
        {profile.details.service_area ? <Text style={ui.body}>{t('Service area: ')}{profile.details.service_area}</Text> : null}
        {profile.details.vehicle_model || supplemental?.vehicleModel ? <Text style={ui.body}>{t('Vehicle model: ')}{profile.details.vehicle_model || supplemental?.vehicleModel}</Text> : null}
        {supplemental?.vehicleType ? <Text style={ui.body}>{t('Vehicle type: ')}{supplemental.vehicleType === 'Other' ? supplemental.otherVehicleType : supplemental.vehicleType}</Text> : null}
        {supplemental?.vehicleColor ? <Text style={ui.body}>{t('Color: ')}{supplemental.vehicleColor}</Text> : null}
        {supplemental?.seatingCapacity ? <Text style={ui.body}>{t('Seats: ')}{supplemental.seatingCapacity}</Text> : null}
        {supplemental?.yearOfManufacture ? <Text style={ui.body}>{t('Year: ')}{supplemental.yearOfManufacture}</Text> : null}
        {supplemental ? <Text style={ui.caption}>{t('Additional vehicle information and service hours are stored on this device.')}</Text> : null}
      </ViewCard>
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      <PartnerSubscriptionManager />
      <Button title="Transport documents" quiet onPress={() => nav.navigate('Documents')} />
      <AppearanceSettings />
      <Message text={message || local.error} />
      {profile.access.subscription.billing_store ? (
        <Text style={ui.caption}>{t('Manage your subscription through the app store controls above.')}</Text>
      ) : confirm ? (
        <>
          <Text style={ui.body}>{t('Cancelling ends operational access immediately. Your verification records remain available. A cancelled trial cannot restart.')}</Text>
          <Button title="Confirm cancellation" busy={busy} onPress={() => { cancel(); }} />
          <Button title="Keep membership" quiet onPress={() => setConfirm(false)} />
        </>
      ) : (
        <Button title="Cancel membership" quiet onPress={() => setConfirm(true)} />
      )}
      <Button title="Sign out" quiet onPress={() => { signOut().catch(error => setMessage(error.message)); }} />
    </Page>
  );
}

function ViewCard({ children }: { children: React.ReactNode }) {
  const { ui } = useKit();
  return <View style={ui.card}>{children}</View>;
}
