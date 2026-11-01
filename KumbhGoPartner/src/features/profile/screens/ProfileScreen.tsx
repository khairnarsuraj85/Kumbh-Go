import { AppearanceSettings } from '../../../shared/components/AppearanceSettings';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { useSession } from '../../../app/providers/SessionProvider';
import { request } from '../../../core/api/api-client';
import {
  Page,
  Heading,
  Button,
  Message,
  StatusBadge,
  statusToneFor,
  useKit,
} from '../../../shared/components/Kit';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { TransportProfileScreen } from '../../transport/screens/TransportProfileScreen';
import { PartnerSubscriptionCard } from '../../../shared/components/PartnerSubscriptionCard';
import { PartnerSubscriptionManager } from '../../subscription/PartnerSubscriptionManager';
function LegacyProfileScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();

  const { profile, catalog, refresh, developmentPreview } = useWorkspace();
  const { user, signOut } = useSession();
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Page>
      <Heading title="Your partner account" subtitle={user?.name} />
      <View style={ui.card}>
        <Text style={ui.body}>{user?.phone}</Text>
        <Text style={ui.heading}>
          {t(
            catalog?.roles.find(item => item.type === profile?.partner_type)
              ?.label ?? profile?.partner_type.replace(/_/g, ' ') ?? '',
          )}
        </Text>
        <Text style={ui.eyebrow}>{t('VERIFICATION & SUBSCRIPTION')}</Text>
        <View style={ui.wrap}>
          {profile?.verification_status ? (
            <StatusBadge
              label={profile.verification_status.replace(/_/g, ' ')}
              tone={statusToneFor(profile.verification_status)}
            />
          ) : null}
        </View>
      </View>
      {profile?.access.subscription ? (
        <PartnerSubscriptionCard subscription={profile.access.subscription} />
      ) : null}
      <PartnerSubscriptionManager />
      <AppearanceSettings />
      <Message text={message} />
      {profile?.access.subscription.billing_store ? (
        <Text style={ui.caption}>{t('Manage this subscription through the app store controls above.')}</Text>
      ) : confirm ? (
        <>
          <Text style={ui.body}>
            {t(
              'Cancelling ends operational access immediately. Your verification records remain available. A cancelled trial cannot restart.',
            )}
          </Text>
          <Button
            title="Confirm cancellation"
            busy={busy}
            onPress={async () => {
              if (developmentPreview) {
                setMessage(
                  t('Subscription changes are unavailable in development preview.'),
                );
                return;
              }
              setBusy(true);
              try {
                await request('/partners/me/subscription/cancel', {
                  method: 'POST',
                });
                await refresh();
              } catch (e) {
                setMessage(
                  e instanceof Error ? e.message : 'Cancellation failed.',
                );
              } finally {
                setBusy(false);
              }
            }}
          />
          <Button
            quiet
            title="Keep membership"
            onPress={() => setConfirm(false)}
          />
        </>
      ) : (
        <Button
          quiet
          title="Cancel membership"
          onPress={() => setConfirm(true)}
        />
      )}
      <Button
        quiet
        title="Sign out"
        onPress={() => {
          signOut().catch(e => setMessage(e.message));
        }}
      />
    </Page>
  );
}

export function ProfileScreen() {
  const { profile } = useWorkspace();
  return profile?.partner_type === 'AUTO_RICKSHAW' || profile?.partner_type === 'CAB' ? (
    <TransportProfileScreen />
  ) : (
    <LegacyProfileScreen />
  );
}
