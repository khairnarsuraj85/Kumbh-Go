import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {BedDouble, Bell, CalendarDays, CircleDollarSign, FileCheck2, Hotel, ShieldCheck} from 'lucide-react-native';
import {PartnerTabParamList} from '../../../navigation/navigation-types';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {useKumbhMode} from '../../partner/hooks/useKumbhMode';
import {listPartnerBookings, PartnerBooking} from '../../bookings/api/bookings-api';
import {capturePartnerFailure} from '../../../core/monitoring';
import {
  getHotelAvailability,
  getHotelListing,
} from '../api/hotel-api';
import {
  Button,
  Heading,
  Message,
  Page,
  StatusBadge,
  statusToneFor,
  Tile,
  useKit,
} from '../../../shared/components/Kit';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {PartnerSubscriptionCard} from '../../../shared/components/PartnerSubscriptionCard';

type HotelMetrics = {
  totalRooms: number;
  roomsAvailable: number;
  roomsOccupied: number;
  roomsReserved: number;
  roomsUnavailable: number;
  checkIns: number;
  checkOuts: number;
  pendingRequests: number;
};

function indiaDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? ''
    : new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata'}).format(date);
}

function todayInIndia() {
  return indiaDate(new Date().toISOString());
}

function tomorrowInIndia(day: string) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function HotelDashboardScreen() {
  const {palette, ui} = useKit();
  const {t} = useLanguage();
  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const {profile, refresh, developmentPreview} = useWorkspace();
  const {mode, selectMode} = useKumbhMode();
  const [metrics, setMetrics] = useState<HotelMetrics>({
    totalRooms: 0,
    roomsAvailable: 0,
    roomsOccupied: 0,
    roomsReserved: 0,
    roomsUnavailable: 0,
    checkIns: 0,
    checkOuts: 0,
    pendingRequests: 0,
  });
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (developmentPreview || !profile?.business_id) {
      setMessage(t('Live hotel activity is unavailable in development preview.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const [listing, bookingResult] = await Promise.all([
        getHotelListing(profile.business_id),
        listPartnerBookings(profile.business_id),
      ]);
      const bookings = bookingResult.data as PartnerBooking[];
      const today = todayInIndia();
      const tomorrow = tomorrowInIndia(today);
      const dayStart = new Date(`${today}T00:00:00+05:30`).valueOf();
      const dayEnd = new Date(`${tomorrow}T00:00:00+05:30`).valueOf();
      const now = Date.now();
      let roomsAvailable = 0;
      let totalRooms = 0;
      if (listing.data?.id) {
        const availability = await getHotelAvailability(
          listing.data.id,
          `${today}T00:00:00+05:30`,
          `${tomorrow}T00:00:00+05:30`,
        );
        roomsAvailable = availability.data.reduce(
          (total, room) => total + (room.available ?? 0),
          0,
        );
        totalRooms = availability.data.reduce(
          (total, room) => total + (room.quantity ?? 0),
          0,
        );
      }
      const reservations = bookings.filter(item =>
        item.service_type === 'hotel' &&
        ['pending', 'confirmed'].includes(item.status ?? '') &&
        Boolean(item.start_time && item.end_time) &&
        new Date(item.start_time!).valueOf() < dayEnd &&
        new Date(item.end_time!).valueOf() > dayStart,
      );
      const occupied = reservations.filter(item =>
        item.status === 'confirmed' &&
        new Date(item.start_time!).valueOf() <= now &&
        new Date(item.end_time!).valueOf() > now,
      ).length;
      const reserved = reservations.length - occupied;
      setMetrics({
        totalRooms,
        roomsAvailable,
        roomsOccupied: occupied,
        roomsReserved: reserved,
        roomsUnavailable: Math.max(0, totalRooms - roomsAvailable - occupied - reserved),
        checkIns: reservations.filter(item => indiaDate(item.start_time) === today).length,
        checkOuts: reservations.filter(item => indiaDate(item.end_time) === today).length,
        pendingRequests: bookings.filter(item => item.status === 'pending').length,
      });
      setLoaded(true);
    } catch (error) {
      capturePartnerFailure('hotel', 'load_dashboard', error);
      setMessage(error instanceof Error ? error.message : t('Could not load hotel activity.'));
    } finally {
      setBusy(false);
    }
  }, [developmentPreview, profile?.business_id, t]);

  useEffect(() => {
    load();
  }, [load]);

  if (!profile) return null;
  const hotelName = String(profile.common.business_name ?? 'Hotel / stay');
  const isKumbhMode = mode === 'KUMBH';
  const status = developmentPreview
    ? 'Development preview · not a live verification state'
    : profile.verification_status === 'APPROVED'
    ? 'KumbhGo Verified'
    : profile.verification_status.replace(/_/g, ' ');

  return (
    <Page>
      <Text style={ui.eyebrow}>{t('HOTEL / STAY PARTNER')}</Text>
      {developmentPreview ? <Text style={ui.eyebrow}>{t('DEVELOPMENT PREVIEW')}</Text> : null}
      <Heading title={hotelName} />
      <StatusBadge
        label={status}
        tone={developmentPreview ? 'info' : statusToneFor(profile.verification_status)}
      />
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      <View style={[ui.card, {backgroundColor: palette.light}]}>
        <Text style={ui.heading}>{isKumbhMode ? t('Kumbh mode') : t('Normal mode')}</Text>
        <Text style={ui.body}>
          {isKumbhMode
            ? t('Prioritizing room inventory, arrivals, departures and requests.')
            : t('Your property overview and partner tools.')}
        </Text>
        <Button
          quiet
          title={isKumbhMode ? 'Switch to normal mode' : 'Switch to Kumbh mode'}
          onPress={() => selectMode(isKumbhMode ? 'NORMAL' : 'KUMBH')}
        />
      </View>
      <Message text={developmentPreview ? '' : busy && !loaded ? t('Loading hotel activity...') : message} />
      {developmentPreview ? (
        <View style={ui.card}>
          <Text style={ui.body}>{t('Connect the backend to see live room availability, check-ins, check-outs and requests.')}</Text>
        </View>
      ) : (
        <>
          <View style={ui.card}>
            <View style={ui.row}>
              <BedDouble color={palette.orange} />
              <Text style={ui.heading}>{t('Rooms available')}</Text>
            </View>
            <Text accessibilityRole="header" style={ui.title}>{loaded ? metrics.roomsAvailable : '—'}</Text>
            <Text style={ui.body}>{t('Total')}: {loaded ? metrics.totalRooms : '?'} / {t('Occupied')}: {loaded ? metrics.roomsOccupied : '?'} / {t('Reserved')}: {loaded ? metrics.roomsReserved : '?'} / {t('Unavailable')}: {loaded ? metrics.roomsUnavailable : '?'}</Text>
          </View>
          <View style={ui.row}>
            <View style={[ui.card, ui.grow]}>
              <Text style={ui.eyebrow}>{t('Today check-ins')}</Text>
              <Text style={ui.title}>{loaded ? metrics.checkIns : '—'}</Text>
            </View>
            <View style={[ui.card, ui.grow]}>
              <Text style={ui.eyebrow}>{t('Today check-outs')}</Text>
              <Text style={ui.title}>{loaded ? metrics.checkOuts : '—'}</Text>
            </View>
          </View>
          <View style={ui.card}>
            <View style={ui.row}>
              <CalendarDays color={palette.orange} />
              <Text style={ui.heading}>{t('Pending requests')}</Text>
              <Text style={[ui.heading, ui.grow]}>{loaded ? metrics.pendingRequests : '—'}</Text>
            </View>
          </View>
        </>
      )}
      <Tile icon={Hotel} title="Property and rooms" onPress={() => nav.navigate('Services')} />
      <Tile icon={CalendarDays} title="Bookings" onPress={() => nav.navigate('Bookings')} />
      <Tile icon={FileCheck2} title="Business documents" onPress={() => nav.navigate('Documents')} />
      <Tile icon={Bell} title="Notifications" onPress={() => nav.navigate('Notifications')} />
      <Tile icon={ShieldCheck} title="Membership and account" onPress={() => nav.navigate('Profile')} />
      <View style={ui.card}>
        <View style={ui.row}>
          <CircleDollarSign color={palette.muted} />
          <Text style={ui.heading}>{t('Earnings')}</Text>
        </View>
        <Text style={ui.body}>{t('Earnings will appear when payment reporting is available.')}</Text>
      </View>
      <Button quiet title="Refresh activity" busy={busy} onPress={() => Promise.all([load(), refresh()])} />
    </Page>
  );
}
