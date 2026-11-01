import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {
  Bell,
  CalendarDays,
  FileCheck2,
  Store,
  UserRound,
} from 'lucide-react-native';
import {PartnerTabParamList} from '../../../navigation/navigation-types';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {useKumbhMode} from '../../partner/hooks/useKumbhMode';
import {capturePartnerFailure} from '../../../core/monitoring';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {Button, Heading, Message, Page, StatusBadge, statusToneFor, Tile, useKit} from '../../../shared/components/Kit';
import {PartnerSubscriptionCard} from '../../../shared/components/PartnerSubscriptionCard';
import {getParkingListing} from '../api/parking-api';
import type {ParkingListing, ParkingStatus, ParkingVehicleCategory} from '../types/parking';
import {listPartnerBookings} from '../../bookings/api/bookings-api';

function indiaDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? ''
    : new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata'}).format(date);
}
function categoryCapacities(item: ParkingListing | null) {
  if (!item) return {} as Partial<Record<ParkingVehicleCategory, number>>;
  if (item.vehicle_capacities && Object.keys(item.vehicle_capacities).length)
    return item.vehicle_capacities;
  return {car: item.car_capacity ?? 0, two_wheeler: item.bike_capacity ?? 0};
}

export function ParkingDashboardScreen() {
  const {palette, ui} = useKit();
  const {t} = useLanguage();
  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const {profile, refresh, developmentPreview} = useWorkspace();
  const {mode, selectMode} = useKumbhMode();
  const businessId = profile?.business_id;
  const [listing, setListing] = useState<ParkingListing | null>(null);
  const [reservationCounts, setReservationCounts] = useState({today: 0, pending: 0, total: 0});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setMessage('');
    if (developmentPreview || !businessId) {
      setListing(null);
      setLoaded(true);
      return;
    }
    setBusy(true);
    try {
      const [listingResult, bookingsResult] = await Promise.all([
        getParkingListing(businessId),
        listPartnerBookings(businessId),
      ]);
      setListing(listingResult.data);
      const reservations = (bookingsResult.data ?? []).filter(
        booking => booking.service_type?.toLowerCase() === 'parking',
      );
      const today = indiaDate(new Date().toISOString());
      setReservationCounts({
        today: reservations.filter(item => item.start_time && indiaDate(item.start_time) === today).length,
        pending: reservations.filter(item => item.status === 'pending').length,
        total: reservations.length,
      });
      setLoaded(true);
    } catch (error) {
      capturePartnerFailure('parking', 'load_dashboard', error);
      setMessage(error instanceof Error ? error.message : t('Could not load parking facility activity.'));
    } finally {
      setBusy(false);
    }
  }, [businessId, developmentPreview, t]);

  useEffect(() => {
    load();
  }, [load]);

  if (!profile) return null;
  const capacities = categoryCapacities(listing);
  const capacityRows = Object.entries(capacities).filter(([, count]) => Number(count) > 0);
  const availableRows = listing?.available_by_vehicle && Object.keys(listing.available_by_vehicle).length
    ? Object.entries(listing.available_by_vehicle)
    : [
        ['car', listing?.available_car_spaces],
        ['two_wheeler', listing?.available_bike_spaces],
      ].filter(([, count]) => count !== null && count !== undefined) as [string, number][];
  const totalCapacity = capacityRows.reduce((sum, [, count]) => sum + Number(count), 0);
  const freshAvailability = Boolean(
    listing?.availability_at &&
      Date.now() - new Date(listing.availability_at).getTime() >= 0 &&
      Date.now() - new Date(listing.availability_at).getTime() <= 15 * 60 * 1000,
  );
  const currentStatus: ParkingStatus = listing?.status ?? 'unknown';
  const verified = profile.verification_status === 'APPROVED';
  const isKumbhMode = mode === 'KUMBH';
  const facilityName = listing?.name || String(profile.common.business_name ?? 'Parking Facility');
  const statusLabel = developmentPreview
    ? t('Development preview · not a live verification state')
    : verified
      ? t('KumbhGo Verified')
      : t(profile.verification_status.replace(/_/g, ' '));

  return (
    <Page>
      <Text style={ui.eyebrow}>{t('PARKING FACILITY PARTNER')}</Text>
      {developmentPreview ? <Text style={ui.eyebrow}>{t('DEVELOPMENT PREVIEW')}</Text> : null}
      <Heading title={facilityName} />
      <StatusBadge
        label={statusLabel}
        tone={developmentPreview ? 'info' : statusToneFor(profile.verification_status)}
      />

      <View style={[ui.card, {backgroundColor: palette.light}]}>
        <Text style={ui.heading}>{isKumbhMode ? t('Kumbh mode') : t('Normal mode')}</Text>
        <Text style={ui.body}>{isKumbhMode
          ? t('Prioritizing facility status, location, configured capacity and operating hours.')
          : t('Your parking facility overview and partner tools.')}</Text>
        <Button
          quiet
          title={isKumbhMode ? 'Switch to normal mode' : 'Switch to Kumbh mode'}
          onPress={() => selectMode(isKumbhMode ? 'NORMAL' : 'KUMBH')}
        />
      </View>

      <Message text={busy && !loaded ? t('Loading parking facility…') : message} />
      {developmentPreview ? (
        <View style={ui.card}>
          <Text style={ui.body}>{t('Connect the backend to load published facility details and live availability.')}</Text>
        </View>
      ) : (
        <>
          {profile.review_note ? (
            <View style={ui.card}>
              <Text style={ui.eyebrow}>{t('REVIEW NOTE')}</Text>
              <Text style={ui.body}>{profile.review_note}</Text>
            </View>
          ) : null}

          <View style={ui.card}>
            <View style={ui.row}>
              <Store color={palette.orange} />
              <Text style={ui.heading}>{t('Facility status')}</Text>
            </View>
            <Text style={ui.title}>{t(currentStatus.toUpperCase())}</Text>
            <Text style={ui.body}>{freshAvailability
              ? t('Status and live availability were updated within the last 15 minutes.')
              : t('The saved status may be old. Live availability is currently unavailable.')}</Text>
            <Text style={ui.body}>{listing?.address || String(profile.common.address ?? '')}</Text>
            {listing?.area || listing?.city ? <Text style={ui.body}>{[listing.area, listing.city, listing.pincode].filter(Boolean).join(', ')}</Text> : null}
            {listing?.opening_hours ? <Text style={ui.caption}>{t('Operating hours are managed in Facility services.')}</Text> : null}
          </View>

          <View style={ui.card}>
            <Text style={ui.heading}>{t('Configured capacity')}</Text>
            <Text style={ui.title}>{capacityRows.length ? totalCapacity : '—'}</Text>
            {capacityRows.length ? capacityRows.map(([category, count]) => (
              <View key={category} style={ui.row}>
                <Text style={[ui.body, ui.grow]}>{t(category.replace(/_/g, ' '))}</Text>
                <Text style={ui.body}>{count}</Text>
              </View>
            )) : <Text style={ui.body}>{t('No category capacity has been configured yet.')}</Text>}
            <Text style={ui.caption}>{t('Configured totals are not live occupancy.')}</Text>
          </View>

          <View style={ui.card}>
            <Text style={ui.heading}>{t('Live available spaces')}</Text>
            {freshAvailability && availableRows.length ? (
              availableRows.map(([category, count]) => (
                <View key={category} style={ui.row}>
                  <Text style={[ui.body, ui.grow]}>{t(category.replace(/_/g, ' '))}</Text>
                  <Text style={ui.body}>{count}</Text>
                </View>
              ))
            ) : (
              <Text style={ui.body}>{t('No recent live available-space values are supplied by the backend.')}</Text>
            )}
            <Text style={ui.caption}>{t('Occupied, reserved and unavailable counts are not available from the current backend.')}</Text>
          </View>

          <View style={ui.card}>
            <View style={ui.row}>
              <CalendarDays color={palette.muted} />
              <Text style={ui.heading}>{t('Today’s parking activity')}</Text>
            </View>
            <View style={ui.row}>
              <View style={ui.grow}>
                <Text style={ui.eyebrow}>{t('Starting today')}</Text>
                <Text style={ui.title}>{loaded ? reservationCounts.today : '—'}</Text>
              </View>
              <View style={ui.grow}>
                <Text style={ui.eyebrow}>{t('Pending')}</Text>
                <Text style={ui.title}>{loaded ? reservationCounts.pending : '—'}</Text>
              </View>
              <View style={ui.grow}>
                <Text style={ui.eyebrow}>{t('All reservations')}</Text>
                <Text style={ui.title}>{loaded ? reservationCounts.total : '—'}</Text>
              </View>
            </View>
            <Text style={ui.caption}>{t('Counts reflect customer requests returned by the booking API.')}</Text>
          </View>
        </>
      )}

      <Tile icon={Store} title="Manage facility services" description="Edit your facility profile, capacity, rates, hours, photos and availability." onPress={() => nav.navigate('Services')} />
      <Tile icon={CalendarDays} title="Reservations" description="Review requests and update their status." onPress={() => nav.navigate('Reservations')} />
      <Tile icon={FileCheck2} title="Business documents" onPress={() => nav.navigate('Documents')} />
      <Tile icon={Bell} title="Notifications" onPress={() => nav.navigate('Notifications')} />
      <Tile icon={UserRound} title="Manage account" onPress={() => nav.navigate('Profile')} />
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      <Button quiet title="Refresh facility" busy={busy} onPress={() => Promise.all([load(), refresh()])} />
    </Page>
  );
}
