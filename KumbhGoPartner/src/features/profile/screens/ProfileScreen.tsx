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
  useKit,
} from '../../../shared/components/Kit';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
export function ProfileScreen() {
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
        <Text style={ui.body}>
          {t('Verification: ')}
          {t(profile?.verification_status.replace(/_/g, ' ') ?? '')}
        </Text>
        <Text style={ui.body}>
          {t('Membership: ')}
          {t(profile?.access.subscription.status.replace(/_/g, ' ') ?? '')}
        </Text>
        <Text style={ui.body}>
          ₹{(profile?.access.subscription.plan.monthly_price_minor || 0) / 100}
          {t('/month')}
        </Text>
      </View>
      <AppearanceSettings />
      <Message text={message} />
      {confirm ? (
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
