import { useKit } from '../../../shared/components/Kit';
import React, { useEffect, useState } from 'react';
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

export function NotificationsScreen() {
  const { ui } = useKit();
  const [items, setItems] = useState<PartnerNotification[]>([]);
  const [message, setMessage] = useState('Loading notifications...');
  const load = async () => {
    try {
      const result = await listNotifications();
      setItems(result.data ?? []);
      setMessage(
        result.data?.length ? '' : 'No partner notifications are available.',
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Notifications are unavailable.',
      );
    }
  };
  useEffect(() => {
    load();
  }, []);
  async function markRead(id: string) {
    try {
      await markNotificationRead(id);
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Notification update failed.',
      );
    }
  }
  return (
    <Screen>
      <ScreenHeader
        eyebrow="NOTIFICATIONS"
        title="Keep up with operations"
        subtitle="Booking, admin and service notifications are loaded from the shared API."
      />
      {message ? (
        <StateMessage title="Notification status" message={message} />
      ) : (
        items.map(item => (
          <View key={item.id} style={ui.card}>
            <Text style={ui.heading}>{item.title ?? 'Partner update'}</Text>
            <Text style={ui.body}>
              {item.message ?? 'No message supplied.'}
            </Text>
            {!item.is_read ? (
              <PrimaryButton
                title="Mark as read"
                onPress={() => {
                  markRead(item.id);
                }}
              />
            ) : (
              <Text style={ui.eyebrow}>Read</Text>
            )}
          </View>
        ))
      )}
    </Screen>
  );
}
