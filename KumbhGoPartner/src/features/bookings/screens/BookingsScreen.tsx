import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import {
  BookingAction,
  listPartnerBookings,
  PartnerBooking,
  updateBooking,
} from '../api/bookings-api';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import {
  Button,
  Heading,
  Message,
  Page,
  useKit,
} from '../../../shared/components/Kit';
import { useLanguage } from '../../../core/i18n/LanguageProvider';

const developmentBookings: PartnerBooking[] = [
  {
    id: 'DEMO-BOOKING-001',
    status: 'pending',
    service_type: 'HOTEL',
    start_time: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    end_time: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    metadata: { message: 'Sample booking for development preview.' },
  },
];

export function BookingsScreen() {
  const { ui } = useKit();
  const { language, t } = useLanguage();

  const { profile, developmentPreview } = useWorkspace();
  const businessId = profile?.business_id;
  const [bookings, setBookings] = useState<PartnerBooking[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setMessage('');
    setLoading(true);
    try {
      if (!businessId) {
        setBookings([]);
        setMessage('Register a business before managing bookings.');
        return;
      }
      if (developmentPreview) {
        setBookings([
          {
            ...developmentBookings[0],
            service_type: profile?.partner_type ?? 'HOTEL',
          },
        ]);
        return;
      }
      const result = await listPartnerBookings(businessId);
      setBookings(result.data ?? []);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Bookings are unavailable.',
      );
    } finally {
      setLoading(false);
    }
  }, [businessId, developmentPreview, profile?.partner_type]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(id: string, status: BookingAction) {
    if (!businessId) return;
    setBusyId(id);
    setMessage('');
    if (developmentPreview) {
      setBookings(current =>
        current.map(booking =>
          booking.id === id ? { ...booking, status } : booking,
        ),
      );
      setBusyId(null);
      return;
    }
    try {
      await updateBooking(businessId, id, status);
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Booking update failed.',
      );
    } finally {
      setBusyId(null);
    }
  }

  function decline(id: string, status: 'failed' | 'cancelled') {
    Alert.alert(
      t(status === 'failed' ? 'Decline this request?' : 'Cancel this booking?'),
      t('The customer will see the updated booking status.'),
      [
        { text: t('Keep booking'), style: 'cancel' },
        {
          text: t('Continue'),
          style: 'destructive',
          onPress: () => {
            changeStatus(id, status);
          },
        },
      ],
    );
  }

  return (
    <Page>
      <Heading
        eyebrow="BOOKINGS"
        title="Customer requests"
        subtitle="Review requests, confirm availability and keep customers updated."
      />
      <Button
        title="Refresh bookings"
        quiet
        busy={loading}
        disabled={busyId !== null}
        onPress={load}
      />
      <Message text={message} />
      {!loading && !message && !bookings.length && (
        <Text style={ui.body}>{t('No customer bookings yet.')}</Text>
      )}
      {bookings.map(booking => (
        <View key={booking.id} style={ui.card}>
          <Text style={ui.heading}>
            {t((booking.service_type ?? 'Service').toUpperCase())}{' '}
            {t('request')}
          </Text>
          <Text style={ui.eyebrow}>
            {t((booking.status ?? 'pending').toUpperCase())}
          </Text>
          {booking.service_type === 'tour_guide' ? (
            <>
              <Text style={ui.heading}>{booking.metadata?.tour_title || booking.name || t('Guide tour inquiry')}</Text>
              {booking.metadata?.participants ? <Text style={ui.body}>{t('Participants')}: {booking.metadata.participants}</Text> : null}
              {booking.metadata?.preferred_language ? <Text style={ui.body}>{t('Preferred language')}: {booking.metadata.preferred_language}</Text> : null}
              <Text style={ui.caption}>{t('This is an inquiry. Confirm the date and details before accepting.')}</Text>
            </>
          ) : null}
          {booking.metadata?.message && (
            <Text selectable style={ui.body}>
              {t(booking.metadata.message)}
            </Text>
          )}
          {booking.start_time && (
            <Text style={ui.body}>
              {t('From: ')}{' '}
              {new Date(booking.start_time).toLocaleString(language)}
            </Text>
          )}
          {booking.end_time && (
            <Text style={ui.body}>
              {t('Until: ')}{' '}
              {new Date(booking.end_time).toLocaleString(language)}
            </Text>
          )}
          <Text selectable style={ui.body}>
            {t('Reference: ')}{booking.id}
          </Text>
          {booking.status === 'pending' && (
            <>
              <Button
                title="Confirm booking"
                busy={busyId === booking.id}
                disabled={busyId !== null || loading}
                onPress={() => {
                  changeStatus(booking.id, 'confirmed');
                }}
              />
              <Button
                title="Decline request"
                quiet
                disabled={busyId !== null || loading}
                onPress={() => decline(booking.id, 'failed')}
              />
            </>
          )}
          {booking.status === 'confirmed' && (
            <>
              <Button
                title="Mark completed"
                busy={busyId === booking.id}
                disabled={busyId !== null || loading}
                onPress={() => {
                  changeStatus(booking.id, 'completed');
                }}
              />
              <Button
                title="Cancel booking"
                quiet
                disabled={busyId !== null || loading}
                onPress={() => decline(booking.id, 'cancelled')}
              />
            </>
          )}
        </View>
      ))}
    </Page>
  );
}
