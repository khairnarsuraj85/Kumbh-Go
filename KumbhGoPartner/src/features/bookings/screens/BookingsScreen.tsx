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

export function BookingsScreen() {
  const { ui } = useKit();

  const { profile } = useWorkspace();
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
      const result = await listPartnerBookings(businessId);
      setBookings(result.data ?? []);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Bookings are unavailable.',
      );
    } finally {
      setLoading(false);
    }
  }, [businessId]);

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
        error instanceof Error ? error.message : 'Booking update failed.',
      );
    } finally {
      setBusyId(null);
    }
  }

  function decline(id: string, status: 'failed' | 'cancelled') {
    Alert.alert(
      status === 'failed' ? 'Decline this request?' : 'Cancel this booking?',
      'The customer will see the updated booking status.',
      [
        { text: 'Keep booking', style: 'cancel' },
        {
          text: 'Continue',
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
        <Text style={ui.body}>No customer bookings yet.</Text>
      )}
      {bookings.map(booking => (
        <View key={booking.id} style={ui.card}>
          <Text style={ui.heading}>
            {booking.service_type ?? 'Service'} request
          </Text>
          <Text style={ui.eyebrow}>{booking.status ?? 'pending'}</Text>
          {booking.metadata?.message && (
            <Text selectable style={ui.body}>
              {booking.metadata.message}
            </Text>
          )}
          {booking.start_time && (
            <Text style={ui.body}>
              From: {new Date(booking.start_time).toLocaleString()}
            </Text>
          )}
          {booking.end_time && (
            <Text style={ui.body}>
              Until: {new Date(booking.end_time).toLocaleString()}
            </Text>
          )}
          <Text selectable style={ui.body}>
            Reference: {booking.id}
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
