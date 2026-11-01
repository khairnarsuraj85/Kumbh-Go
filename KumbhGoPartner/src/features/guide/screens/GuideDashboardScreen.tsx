import React, { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Bell, CalendarDays, FileCheck2, Store, UserRound } from 'lucide-react-native';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { API_BASE_URL } from '../../../core/config/env';
import { capturePartnerFailure } from '../../../core/monitoring';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { Button, Heading, Message, Page, StatusBadge, statusToneFor, Tile, useKit } from '../../../shared/components/Kit';
import { PartnerTabParamList } from '../../../navigation/navigation-types';
import { listPartnerBookings, PartnerBooking } from '../../bookings/api/bookings-api';
import { GuideAvailability, GuideTour, getGuideAvailability, listGuideTours } from '../api/guide-api';
import { guidePreviewStorageKey } from './GuideServicesScreen';
import { PartnerSubscriptionCard } from '../../../shared/components/PartnerSubscriptionCard';

type GuidePreviewState = { tours?: GuideTour[]; availability?: GuideAvailability | null };

export function GuideDashboardScreen() {
  const { ui } = useKit();
  const { t, language } = useLanguage();
  const { profile, catalog, developmentPreview } = useWorkspace();
  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const [tours, setTours] = useState<GuideTour[]>([]);
  const [availability, setAvailability] = useState<GuideAvailability | null>(null);
  const [upcoming, setUpcoming] = useState<PartnerBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setMessage('');
    try {
      if (developmentPreview) {
        const stored = await AsyncStorage.getItem(guidePreviewStorageKey);
        const parsed = stored ? JSON.parse(stored) as GuidePreviewState : {};
        setTours(Array.isArray(parsed.tours) ? parsed.tours : []);
        setAvailability(parsed.availability ?? null);
        setUpcoming([]);
      } else {
        const [guideTours, configuredHours, bookings] = await Promise.all([
          listGuideTours(),
          getGuideAvailability(),
          profile.business_id ? listPartnerBookings(profile.business_id) : Promise.resolve({ data: [] as PartnerBooking[] }),
        ]);
        setTours(guideTours);
        setAvailability(configuredHours);
        const now = Date.now();
        setUpcoming((bookings.data ?? []).filter(item => item.status === 'confirmed' && item.start_time && new Date(item.start_time).getTime() >= now));
      }
    } catch (error) {
      capturePartnerFailure('guide', 'load_dashboard', error);
      setMessage(error instanceof Error ? error.message : t('Could not load guide dashboard details.'));
    } finally {
      setLoading(false);
    }
  }, [developmentPreview, profile, t]);

  useEffect(() => { load(); }, [load]);
  if (!profile) return null;

  const requiredCommon = catalog?.common_fields.filter(field => field.required) ?? [];
  const guideRole = catalog?.roles.find(role => role.type === 'TOUR_GUIDE');
  const requiredGuide = guideRole?.fields.filter(field => field.required) ?? [];
  const filled = [
    ...requiredCommon.map(field => profile.common[field.key]),
    ...requiredGuide.map(field => profile.details[field.key]),
    profile.documents.some(item => item.document_type === 'identity'),
  ].filter(value => Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== '').length;
  const completionTotal = requiredCommon.length + requiredGuide.length + 1;
  const completion = completionTotal ? Math.round((filled / completionTotal) * 100) : 0;
  const publishedCount = tours.filter(item => item.status === 'published').length;
  const draftCount = tours.filter(item => item.status === 'draft').length;
  const configuredCount = tours.filter(item => item.status !== 'archived').length;
  const photoId = profile.common.profile_photo;
  const photoUri = typeof photoId === 'string'
    ? photoId.startsWith('/api/') ? `${API_BASE_URL}${photoId}` : `${API_BASE_URL}/api/v1/uploads/${photoId}`
    : undefined;

  return (
    <Page>
      {developmentPreview ? <Text style={ui.eyebrow}>{t('DEVELOPMENT PREVIEW')}</Text> : null}
      <View style={ui.row}>
        {photoUri ? <Image accessibilityLabel={t('Guide profile photo')} source={{ uri: photoUri }} style={ui.avatar} /> : null}
        <View style={ui.grow}>
          <Text style={ui.eyebrow}>{t('TOURIST GUIDE / LOCAL GUIDE')}</Text>
          <Heading title={String(profile.details.guide_name || profile.common.full_name || profile.common.business_name)} subtitle={String(profile.details.operating_area || profile.common.city || '')} />
        </View>
      </View>
      <Message text={message} />
      <View style={ui.card}>
        <Text style={ui.eyebrow}>{t('PROFILE COMPLETION')}</Text>
        <Text style={ui.heading}>{completion}%</Text>
        <Text style={ui.caption}>{t('Based on required guide profile fields and identity document status.')}</Text>
        <Text style={ui.eyebrow}>{t('VERIFICATION')}</Text>
        <StatusBadge
          label={profile.verification_status.replace(/_/g, ' ')}
          tone={statusToneFor(profile.verification_status)}
        />
        {profile.review_note ? <Text style={ui.body}>{profile.review_note}</Text> : null}
      </View>
      <View style={ui.card}>
        <Text style={ui.eyebrow}>{t('TOURS')}</Text>
        <Text style={ui.heading}>{t('Configured tours')}: {configuredCount}</Text>
        <Text style={ui.body}>{t('Published')}: {publishedCount} · {t('Drafts')}: {draftCount}</Text>
        {!tours.length ? <Text style={ui.caption}>{t('No tour experiences added yet. Add a draft to get your profile ready.')}</Text> : null}
      </View>
      <View style={ui.card}>
        <Text style={ui.eyebrow}>{t('AVAILABILITY')}</Text>
        <Text style={ui.body}>{availability
          ? availability.is_paused ? t('You have paused new tour inquiries.') : t('Configured weekly hours are saved.')
          : t('No weekly availability configured yet.')}</Text>
        <Text style={ui.caption}>{t('Configured hours are not confirmed slots. Confirm each visitor request in Bookings.')}</Text>
      </View>
      {upcoming.length ? (
        <View style={ui.card}>
          <Text style={ui.eyebrow}>{t('UPCOMING CONFIRMED BOOKINGS')}</Text>
          {upcoming.slice(0, 3).map(item => <Text key={item.id} style={ui.body}>{item.name || t('Guide tour')} · {item.start_time ? new Date(item.start_time).toLocaleString(language) : ''}</Text>)}
        </View>
      ) : null}
      {loading ? <Text style={ui.caption}>{t('Refreshing your guide workspace…')}</Text> : null}
      <Button title="Refresh guide dashboard" quiet busy={loading} onPress={load} />
      <Tile icon={UserRound} title="Edit guide profile" description="Update your public introduction, languages, service areas and profile photo." onPress={() => nav.navigate('Services')} />
      <Tile icon={Store} title="Manage tours and availability" description="Edit tour details, prices, publication and configured hours." onPress={() => nav.navigate('Services')} />
      <Tile icon={FileCheck2} title="Manage verification documents" description="Review private documents and verification status." onPress={() => nav.navigate('Documents')} />
      <Tile icon={CalendarDays} title="View inquiries and bookings" description="Review requested dates and confirm availability." onPress={() => nav.navigate('Bookings')} />
      <Tile icon={Bell} title="Notifications" description="Check updates from KumbhGo." onPress={() => nav.navigate('Notifications')} />
      <Tile icon={UserRound} title="Profile and support" description="Manage account details or contact platform support." onPress={() => nav.navigate('Profile')} />
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      {loading ? null : <Text style={ui.caption}>{t('Reviews and ratings are not currently available for guide profiles.')}</Text>}
    </Page>
  );
}
