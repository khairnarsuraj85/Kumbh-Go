import React, {useCallback, useEffect, useState} from 'react';
import {Alert, Text, View} from 'react-native';
import {CalendarDays} from 'lucide-react-native';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {
  BookingAction,
  listPartnerBookings,
  updateBooking,
} from '../../bookings/api/bookings-api';
import type {ParkingReservation} from '../types/reservations';
import {Button, Heading, Message, Page, useKit} from '../../../shared/components/Kit';

function isParkingReservation(booking: {service_type?: string}): booking is ParkingReservation {
  return booking.service_type?.toLowerCase() === 'parking';
}

export function ParkingReservationsScreen() {
  const {ui, palette} = useKit();
  const {t, language} = useLanguage();
  const {profile, developmentPreview} = useWorkspace();
  const businessId = profile?.business_id;
  const [reservations, setReservations] = useState<ParkingReservation[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setMessage('');
    setLoading(true);
    try {
      if (developmentPreview || !businessId) {
        setReservations([]);
        setMessage(
          developmentPreview
            ? t('Reservations require a connected partner account; preview data is not shown here.')
            : t('Register a business before managing parking reservations.'),
        );
        return;
      }
      const result = await listPartnerBookings(businessId);
      setReservations((result.data ?? []).filter(isParkingReservation));
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : t('Parking reservations are unavailable.'),
      );
    } finally {
      setLoading(false);
    }
  }, [businessId, developmentPreview, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(id: string, status: BookingAction) {
    if (!businessId) return;
    setBusyId(id);
    setMessage('');
    try {
      await updateBooking(businessId, id, status);
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : t('Reservation status could not be updated.'),
      );
    } finally {
      setBusyId(null);
    }
  }

  function decline(id: string, status: 'failed' | 'cancelled') {
    Alert.alert(
      t(status === 'failed' ? 'Decline this reservation request?' : 'Cancel this reservation?'),
      t('The customer will see the updated reservation status.'),
      [
        {text: t('Keep reservation'), style: 'cancel'},
        {
          text: t('Continue'),
          style: 'destructive',
          onPress: () => changeStatus(id, status),
        },
      ],
    );
  }

  return (
    <Page>
      <View style={ui.row}>
        <CalendarDays color={palette.orange} />
        <Text style={ui.eyebrow}>{t('PARKING')}</Text>
      </View>
      <Heading
        title="Parking reservations"
        subtitle="Review customer requests and confirm facility availability."
      />
      <Button
        title="Refresh reservations"
        quiet
        busy={loading}
        disabled={busyId !== null}
        onPress={load}
      />
      <Message text={message} />
      {!loading && !message && reservations.length === 0 ? (
        <Text style={ui.body}>{t('No parking reservation requests yet.')}</Text>
      ) : null}
      {reservations.map(reservation => (
        <View key={reservation.id} style={ui.card}>
          <Text style={ui.heading}>{reservation.name || t('Parking reservation')}</Text>
          <Text style={ui.eyebrow}>{t((reservation.status ?? 'pending').toUpperCase())}</Text>
          {reservation.metadata?.vehicle_type ? (
            <Text style={ui.body}>
              {t('Vehicle')}: {t(reservation.metadata.vehicle_type.replace(/_/g, ' '))}
            </Text>
          ) : null}
          {reservation.start_time ? (
            <Text style={ui.body}>
              {t('Arrival')}: {new Date(reservation.start_time).toLocaleString(language)}
            </Text>
          ) : null}
          {reservation.end_time ? (
            <Text style={ui.body}>
              {t('Departure')}: {new Date(reservation.end_time).toLocaleString(language)}
            </Text>
          ) : null}
          <Text selectable style={ui.body}>
            {t('Reference')}: {reservation.id}
          </Text>
          {reservation.status === 'pending' ? (
            <>
              <Button
                title="Confirm reservation"
                busy={busyId === reservation.id}
                disabled={busyId !== null || loading}
                onPress={() => changeStatus(reservation.id, 'confirmed')}
              />
              <Button
                title="Decline request"
                quiet
                disabled={busyId !== null || loading}
                onPress={() => decline(reservation.id, 'failed')}
              />
            </>
          ) : null}
          {reservation.status === 'confirmed' ? (
            <>
              <Button
                title="Mark completed"
                busy={busyId === reservation.id}
                disabled={busyId !== null || loading}
                onPress={() => changeStatus(reservation.id, 'completed')}
              />
              <Button
                title="Cancel reservation"
                quiet
                disabled={busyId !== null || loading}
                onPress={() => decline(reservation.id, 'cancelled')}
              />
            </>
          ) : null}
        </View>
      ))}
    </Page>
  );
}
