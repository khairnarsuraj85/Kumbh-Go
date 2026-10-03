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
export function ProfileScreen() {
  const { ui } = useKit();

  const { profile, refresh } = useWorkspace();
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
          {profile?.partner_type.replace(/_/g, ' ')}
        </Text>
        <Text style={ui.body}>
          Verification: {profile?.verification_status}
        </Text>
        <Text style={ui.body}>
          Membership: {profile?.access.subscription.status}
        </Text>
        <Text style={ui.body}>
          ₹{(profile?.access.subscription.plan.monthly_price_minor || 0) / 100}
          /month
        </Text>
      </View>
      <AppearanceSettings />
      <Message text={message} />
      {confirm ? (
        <>
          <Text style={ui.body}>
            Cancelling ends operational access immediately. Your verification
            records remain available. A cancelled trial cannot restart.
          </Text>
          <Button
            title="Confirm cancellation"
            busy={busy}
            onPress={async () => {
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
