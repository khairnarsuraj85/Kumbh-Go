import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Button,
  Heading,
  LoadingState,
  Message,
  Page,
  StatusBadge,
  useKit,
} from '../../../shared/components/Kit';
import {
  listNotifications,
  PartnerNotification,
  markNotificationRead,
} from '../api/notifications-api';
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
    <Page>
      <Heading
        eyebrow="NOTIFICATIONS"
        title="Keep up with operations"
        subtitle="Booking, admin and service notifications are loaded from the shared API."
      />
      {loading ? (
        <LoadingState label="Loading notifications…" />
      ) : message ? (
        <>
          <Message text={message} />
          <Button title="Retry" onPress={load} />
        </>
      ) : !items.length ? (
        <>
          <View style={ui.card}>
            <Text style={ui.heading}>{t('Notification status')}</Text>
            <Text style={ui.body}>{t('No partner notifications are available.')}</Text>
          </View>
          <Button title="Refresh notifications" busy={loading} onPress={load} />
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
                <Button
                  title="Mark as read"
                  busy={busyId === item.id}
                  onPress={() => {
                    markRead(item.id);
                  }}
                />
              ) : (
                <StatusBadge label="Read" tone="success" />
              )}
            </View>
          ))}
          <Button title="Refresh notifications" busy={loading} onPress={load} />
        </>
      )}
    </Page>
  );
}
