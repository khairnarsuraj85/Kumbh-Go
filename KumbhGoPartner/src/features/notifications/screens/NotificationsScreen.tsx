import { useKit } from '../../../shared/components/Kit';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import {
  listNotifications,
  PartnerNotification,
  markNotificationRead,
} from '../api/notifications-api';
import { Screen } from '../../../shared/components/Screen';
import { ScreenHeader } from '../../../shared/components/ScreenHeader';
import { StateMessage } from '../../../shared/components/StateMessage';
import { PrimaryButton } from '../../../shared/components/PrimaryButton';
import { useLanguage } from '../../../core/i18n/LanguageProvider';

const developmentNotifications: PartnerNotification[] = [
  {
    id: 'DEMO-NOTIFICATION-001',
    title: 'Sample booking update',
    message: 'This sample notification is part of the development preview.',
    is_read: false,
  },
];

export function NotificationsScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();
  const { developmentPreview } = useWorkspace();
  const [items, setItems] = useState<PartnerNotification[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setMessage('');
    try {
      if (developmentPreview) {
        setItems(developmentNotifications);
        return;
      }
      const result = await listNotifications();
      setItems(result.data ?? []);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Notifications are unavailable.',
      );
    } finally {
      setLoading(false);
    }
  }, [developmentPreview]);
  useEffect(() => {
    load();
  }, [load]);
  async function markRead(id: string) {
    setBusyId(id);
    setMessage('');
    if (developmentPreview) {
      setItems(current =>
        current.map(item => (item.id === id ? { ...item, is_read: true } : item)),
      );
      setBusyId(null);
      return;
    }
    try {
      await markNotificationRead(id);
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Notification update failed.',
      );
    } finally {
      setBusyId(null);
    }
  }
  return (
    <Screen>
      <ScreenHeader
        eyebrow="NOTIFICATIONS"
        title="Keep up with operations"
        subtitle="Booking, admin and service notifications are loaded from the shared API."
      />
      {loading ? (
        <StateMessage title="Notifications" message="Loading notifications..." />
      ) : message ? (
        <>
          <StateMessage title="Notification status" message={message} />
          <PrimaryButton title="Retry" onPress={load} />
        </>
      ) : !items.length ? (
        <>
          <StateMessage
            title="Notification status"
            message="No partner notifications are available."
          />
          <PrimaryButton title="Refresh notifications" onPress={load} />
        </>
      ) : (
        <>
          {items.map(item => (
            <View key={item.id} style={ui.card}>
              <Text style={ui.heading}>{t(item.title ?? 'Partner update')}</Text>
              <Text style={ui.body}>
                {t(item.message ?? 'No message supplied.')}
              </Text>
              {!item.is_read ? (
                <PrimaryButton
                  title="Mark as read"
                  busy={busyId === item.id}
                  onPress={() => {
                    markRead(item.id);
                  }}
                />
              ) : (
                <Text style={ui.eyebrow}>{t('Read')}</Text>
              )}
            </View>
          ))}
          <PrimaryButton title="Refresh notifications" onPress={load} />
        </>
      )}
    </Screen>
  );
}
