import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { API_BASE_URL } from '../../../core/config/env';
import { capturePartnerFailure } from '../../../core/monitoring';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { useKit, Page, Heading, Button, Choice, Field, Message, LoadingState } from '../../../shared/components/Kit';
import { uploadPartnerPhoto } from '../../media/api/media-api';
import {
  archiveGuideTour,
  getGuideAvailability,
  GuideAvailability,
  GuidePricingUnit,
  GuideTour,
  listGuideTours,
  saveGuideAvailability,
  saveGuideProfile,
  saveGuideTour,
} from '../api/guide-api';

const tourCategories = ['pilgrimage', 'local_sightseeing', 'cultural_history', 'walking_tour', 'customized'];
const tourTypes = ['private', 'group', 'walking', 'customized'];
const pricingUnits: GuidePricingUnit[] = ['per_hour', 'per_tour', 'per_person', 'per_group', 'custom_quote'];
const languages = ['en-IN', 'hi-IN', 'mr-IN', 'other'];
const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const serviceLocations = ['nashik', 'trimbakeshwar', 'other'];
const guideSpecializations = ['pilgrimage', 'nashik_sightseeing', 'trimbakeshwar_area', 'cultural_history', 'family_friendly', 'group_tours', 'senior_friendly', 'walking_tours'];
export const guidePreviewStorageKey = 'guide.preview.services.v1';
const styles = StyleSheet.create({
  lockedCard: { opacity: 0.7 },
});

type GuideProfileForm = {
  guide_name: string;
  introduction: string;
  biography: string;
  operating_area: string;
  service_locations: string[];
  languages: string[];
  years_experience: string;
  specializations: string[];
  service_categories: string[];
};

function profileFormFrom(details?: Record<string, string | number | string[]>): GuideProfileForm {
  const list = (key: string) => Array.isArray(details?.[key])
    ? (details?.[key] as string[]).filter((item): item is string => typeof item === 'string')
    : [];
  return {
    guide_name: String(details?.guide_name ?? ''),
    introduction: String(details?.introduction ?? ''),
    biography: String(details?.biography ?? ''),
    operating_area: String(details?.operating_area ?? ''),
    service_locations: list('service_locations'),
    languages: list('languages'),
    years_experience: String(details?.years_experience ?? ''),
    specializations: list('specializations'),
    service_categories: list('service_categories'),
  };
}

type TourForm = {
  title: string;
  short_description: string;
  description: string;
  category: string;
  start_location: string;
  meeting_point: string;
  end_location: string;
  itinerary: string;
  duration_minutes: string;
  languages: string[];
  min_group_size: string;
  max_group_size: string;
  tour_type: string;
  accessibility_info: string;
  family_friendly: boolean;
  senior_friendly: boolean;
  included_services: string;
  excluded_services: string;
  visitor_instructions: string;
  cancellation_policy: string;
  cover_photo_id: string;
  photos: string[];
  pricing_unit: GuidePricingUnit;
  price_rupees: string;
  is_starting_price: boolean;
  additional_fees: string;
  is_kumbh_tour: boolean;
  service_start_date: string;
  service_end_date: string;
  walking_distance_km: string;
  status: GuideTour['status'];
};

const blankTour = (): TourForm => ({
  title: '', short_description: '', description: '', category: 'local_sightseeing',
  start_location: '', meeting_point: '', end_location: '', itinerary: '',
  duration_minutes: '120', languages: ['en-IN'], min_group_size: '1', max_group_size: '',
  tour_type: 'private', accessibility_info: '', family_friendly: false,
  senior_friendly: false, included_services: '', excluded_services: '',
  visitor_instructions: '', cancellation_policy: '', cover_photo_id: '', photos: [],
  pricing_unit: 'per_tour', price_rupees: '', is_starting_price: false,
  additional_fees: '', is_kumbh_tour: false, service_start_date: '',
  service_end_date: '', walking_distance_km: '', status: 'draft',
});

const splitLines = (value: string) => value.split(/\n|,/).map(item => item.trim()).filter(Boolean);
const joinLines = (value?: string[]) => (value ?? []).join('\n');
const languageName: Record<string, string> = {
  'en-IN': 'English', 'hi-IN': 'Hindi', 'mr-IN': 'Marathi', other: 'Other',
};

function toTourForm(tour: GuideTour): TourForm {
  return {
    ...blankTour(),
    ...tour,
    cover_photo_id: tour.cover_photo_id ?? '',
    itinerary: joinLines(tour.itinerary),
    languages: tour.languages,
    included_services: joinLines(tour.included_services),
    excluded_services: joinLines(tour.excluded_services),
    price_rupees: tour.price_rupees === null ? '' : String(tour.price_rupees),
    duration_minutes: String(tour.duration_minutes),
    min_group_size: String(tour.min_group_size),
    max_group_size: tour.max_group_size === null ? '' : String(tour.max_group_size),
    service_start_date: tour.service_start_date ?? '',
    service_end_date: tour.service_end_date ?? '',
    walking_distance_km: tour.walking_distance_km === null ? '' : String(tour.walking_distance_km),
  };
}

function toTourPayload(form: TourForm) {
  return {
    ...form,
    itinerary: splitLines(form.itinerary),
    included_services: splitLines(form.included_services),
    excluded_services: splitLines(form.excluded_services),
    duration_minutes: Number(form.duration_minutes),
    min_group_size: Number(form.min_group_size),
    max_group_size: form.max_group_size ? Number(form.max_group_size) : null,
    price_rupees: form.pricing_unit === 'custom_quote' ? null : Number(form.price_rupees),
    service_start_date: form.service_start_date || null,
    service_end_date: form.service_end_date || null,
    walking_distance_km: form.walking_distance_km ? Number(form.walking_distance_km) : null,
  };
}

function label(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, character => character.toUpperCase());
}

export function GuideManagementPanel({ setupMode = false }: { setupMode?: boolean }) {
  const { ui, palette } = useKit();
  const { t } = useLanguage();
  const { developmentPreview, profile, update } = useWorkspace();
  const [tours, setTours] = useState<GuideTour[]>([]);
  const [availability, setAvailability] = useState<GuideAvailability | null>(null);
  const [form, setForm] = useState<TourForm>(blankTour);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [previewId, setPreviewId] = useState<string | undefined>();
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [unavailableDates, setUnavailableDates] = useState('');
  const [dailyLimit, setDailyLimit] = useState('');
  const [maxParticipants, setMaxParticipants] = useState('');
  const [serviceStartDate, setServiceStartDate] = useState('');
  const [serviceEndDate, setServiceEndDate] = useState('');
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [profileForm, setProfileForm] = useState<GuideProfileForm>(() => profileFormFrom(profile?.details));
  const activeTours = useMemo(() => tours.filter(item => item.status !== 'archived'), [tours]);
  const managementLocked = !developmentPreview && (
    !profile || (
      !['DRAFT', 'REJECTED', 'RESUBMISSION_REQUIRED'].includes(profile.verification_status) &&
      !(profile.verification_status === 'APPROVED' && profile.access.allowed)
    )
  );

  const applyAvailability = useCallback((item: GuideAvailability | null) => {
    setAvailability(item);
    if (!item) return;
    const configuredDays = Object.keys(item.weekly_hours ?? {}).filter(day => (item.weekly_hours[day] ?? []).length);
    setSelectedDays(configuredDays);
    const firstRange = configuredDays.length ? item.weekly_hours[configuredDays[0]][0] : undefined;
    if (firstRange) {
      setStartTime(firstRange[0]);
      setEndTime(firstRange[1]);
    }
    setUnavailableDates((item.unavailable_dates ?? []).join(', '));
    setDailyLimit(item.daily_tour_limit ? String(item.daily_tour_limit) : '');
    setMaxParticipants(item.max_participants ? String(item.max_participants) : '');
    setServiceStartDate(item.service_start_date ?? '');
    setServiceEndDate(item.service_end_date ?? '');
    setPaused(item.is_paused);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setMessage('');
    try {
      if (developmentPreview) {
        const stored = await AsyncStorage.getItem(guidePreviewStorageKey);
        const parsed = stored ? JSON.parse(stored) as { tours?: GuideTour[]; availability?: GuideAvailability | null; profile?: GuideProfileForm } : {};
        const rows = Array.isArray(parsed.tours) ? parsed.tours : [];
        setTours(rows);
        applyAvailability(parsed.availability ?? null);
        if (parsed.profile) setProfileForm(parsed.profile);
      } else {
        const [rows, configured] = await Promise.all([listGuideTours(), getGuideAvailability()]);
        setTours(rows);
        applyAvailability(configured);
      }
    } catch (error) {
      capturePartnerFailure('guide', 'load_services', error);
      setMessage(error instanceof Error ? error.message : t('Could not load guide services.'));
    } finally {
      setLoading(false);
    }
  }, [applyAvailability, developmentPreview, t]);

  useEffect(() => { load(); }, [load]);

  async function persistPreview(nextTours: GuideTour[], nextAvailability = availability, nextProfile = profileForm) {
    setTours(nextTours);
    setAvailability(nextAvailability);
    await AsyncStorage.setItem(guidePreviewStorageKey, JSON.stringify({ tours: nextTours, availability: nextAvailability, profile: nextProfile }));
  }

  function setProfileField<K extends keyof GuideProfileForm>(key: K, value: GuideProfileForm[K]) {
    setProfileForm(current => ({ ...current, [key]: value }));
  }

  async function saveProfile() {
    if (profile?.verification_status === 'APPROVED' && (
      !profileForm.introduction.trim() || !profileForm.operating_area.trim() ||
      !profileForm.service_locations.length || !profileForm.languages.length ||
      !profileForm.specializations.length || !profileForm.service_categories.length
    )) {
      setMessage(t('Complete the required public guide profile fields before saving.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      if (developmentPreview) {
        await persistPreview(tours, availability, profileForm);
        if (profile) update({ ...profile, details: { ...profile.details, ...profileForm } });
        setMessage(t('Guide profile saved on this device as a development preview.'));
      } else {
        const saved = await saveGuideProfile({ details: profileForm });
        update(saved);
        setMessage(t('Guide profile saved.'));
      }
    } catch (error) {
      capturePartnerFailure('guide', 'save_profile', error);
      setMessage(error instanceof Error ? error.message : t('Could not save your guide profile.'));
    } finally {
      setBusy(false);
    }
  }

  async function uploadProfilePhoto() {
    if (developmentPreview) {
      setMessage(t('Profile photo upload is unavailable in development preview.'));
      return;
    }
    try {
      const selected = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        maxWidth: 1800,
        maxHeight: 1800,
        quality: 0.8,
      });
      if (selected.didCancel) return;
      const photo = selected.assets?.[0];
      if (selected.errorCode || !photo?.uri) {
        setMessage(selected.errorMessage || t('Could not select a photo.'));
        return;
      }
      setBusy(true);
      setMessage('');
      const uploaded = await uploadPartnerPhoto({
        uri: photo.uri,
        type: photo.type || 'image/jpeg',
        name: photo.fileName || 'guide-profile.jpg',
      });
      const saved = await saveGuideProfile({ profile_photo: uploaded.data.id });
      update(saved);
      setMessage(t('Guide profile photo saved.'));
    } catch (error) {
      capturePartnerFailure('guide', 'upload_profile_photo', error);
      setMessage(error instanceof Error ? error.message : t('Could not save your profile photo.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveTour(nextStatus = form.status) {
    if (!form.title.trim() || !form.short_description.trim() || !form.start_location.trim() || !form.meeting_point.trim()) {
      setMessage(t('Add a title, short description, starting location and meeting point.'));
      return;
    }
    if (!form.languages.length || !Number(form.duration_minutes) || Number(form.duration_minutes) < 1) {
      setMessage(t('Choose at least one language and a valid tour duration.'));
      return;
    }
    if (form.pricing_unit !== 'custom_quote' && (!form.price_rupees || Number(form.price_rupees) < 0)) {
      setMessage(t('Enter a valid rupee price or choose custom quotation.'));
      return;
    }
    const values = { ...toTourPayload(form), status: nextStatus };
    setBusy(true);
    setMessage('');
    try {
      if (developmentPreview) {
        const current = tours.find(item => item.id === editingId);
        const draft = {
          ...values,
          id: editingId ?? `preview-guide-tour-${Date.now()}`,
          partner_id: profile?.id ?? 'development-guide',
          status: nextStatus,
          created_at: current?.created_at ?? new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as GuideTour;
        const updated = editingId ? tours.map(item => item.id === editingId ? draft : item) : [draft, ...tours];
        await persistPreview(updated);
        setMessage(t('Saved on this device as a development preview.'));
      } else {
        const saved = await saveGuideTour(values, editingId);
        setTours(current => editingId ? current.map(item => item.id === saved.id ? saved : item) : [saved, ...current]);
        setMessage(t(nextStatus === 'published' ? 'Tour published.' : 'Tour draft saved.'));
      }
      setEditingId(undefined);
      setForm(blankTour());
    } catch (error) {
      capturePartnerFailure('guide', 'save_tour', error);
      setMessage(error instanceof Error ? error.message : t('Could not save this tour.'));
    } finally {
      setBusy(false);
    }
  }

  function editTour(tour: GuideTour) {
    setEditingId(tour.id);
    setForm(toTourForm(tour));
    setPreviewId(undefined);
  }

  async function changeStatus(tour: GuideTour) {
    const status = tour.status === 'published' ? 'draft' : 'published';
    setBusy(true);
    setMessage('');
    try {
      const saved = await saveGuideTour({ ...toTourPayload(toTourForm(tour)), status }, tour.id);
      setTours(current => current.map(item => item.id === saved.id ? saved : item));
      setMessage(t(status === 'published' ? 'Tour published.' : 'Tour unpublished.'));
    } catch (error) {
      capturePartnerFailure('guide', 'change_tour_status', error);
      setMessage(error instanceof Error ? error.message : t('Could not update this tour.'));
    } finally {
      setBusy(false);
    }
  }

  function confirmArchive(tour: GuideTour) {
    Alert.alert(t('Archive this tour?'), t('It will be hidden from public guide discovery and remain in your records.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Archive'), style: 'destructive', onPress: () => archive(tour) },
    ]);
  }

  async function archive(tour: GuideTour) {
    setBusy(true);
    setMessage('');
    try {
      if (developmentPreview) {
        await persistPreview(tours.map(item => item.id === tour.id ? { ...item, status: 'archived' } : item));
      } else {
        await archiveGuideTour(tour.id);
        setTours(current => current.map(item => item.id === tour.id ? { ...item, status: 'archived' } : item));
      }
      setMessage(t('Tour archived.'));
    } catch (error) {
      capturePartnerFailure('guide', 'archive_tour', error);
      setMessage(error instanceof Error ? error.message : t('Could not archive this tour.'));
    } finally {
      setBusy(false);
    }
  }

  async function uploadTourPhoto(cover: boolean) {
    setBusy(true);
    setMessage('');
    try {
      const selected = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1, maxWidth: 1800, maxHeight: 1800, quality: 0.8 });
      if (selected.didCancel) return;
      const photo = selected.assets?.[0];
      if (selected.errorCode || !photo?.uri) throw new Error(selected.errorMessage || 'Could not select a photo.');
      if (developmentPreview) throw new Error(t('Photo uploads are available when connected to the configured API.'));
      const upload = await uploadPartnerPhoto({ uri: photo.uri, type: photo.type || 'image/jpeg', name: photo.fileName || 'guide-tour.jpg' });
      setForm(current => cover
        ? { ...current, cover_photo_id: upload.data.id }
        : { ...current, photos: [...current.photos, upload.data.id] });
      setMessage(t('Photo uploaded. Save the tour to attach it.'));
    } catch (error) {
      capturePartnerFailure('guide', 'upload_tour_photo', error);
      setMessage(error instanceof Error ? error.message : t('Photo upload failed.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveAvailabilityConfig() {
    if (selectedDays.length && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || startTime >= endTime)) {
      setMessage(t('Enter a valid daily start and end time.'));
      return;
    }
    const dates = unavailableDates.split(',').map(value => value.trim()).filter(Boolean);
    if (dates.some(value => !/^\d{4}-\d{2}-\d{2}$/.test(value))) {
      setMessage(t('Use YYYY-MM-DD for unavailable dates.'));
      return;
    }
    const weekly_hours = Object.fromEntries(selectedDays.map(day => [day, [[startTime, endTime]]])) as GuideAvailability['weekly_hours'];
    const values: GuideAvailability = {
      weekly_hours,
      unavailable_dates: dates,
      daily_tour_limit: dailyLimit ? Number(dailyLimit) : null,
      max_participants: maxParticipants ? Number(maxParticipants) : null,
      service_start_date: serviceStartDate || null,
      service_end_date: serviceEndDate || null,
      is_paused: paused,
    };
    if ([dailyLimit, maxParticipants].some(value => value && (!/^\d+$/.test(value) || Number(value) < 1))) {
      setMessage(t('Daily limit and participant limit must be positive whole numbers.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      if (developmentPreview) {
        await persistPreview(tours, values);
        setMessage(t('Availability saved on this device as a development preview.'));
      } else {
        const saved = await saveGuideAvailability(values);
        applyAvailability(saved);
        setMessage(t('Configured availability saved. Visitors must still confirm with you.'));
      }
    } catch (error) {
      capturePartnerFailure('guide', 'save_availability', error);
      setMessage(error instanceof Error ? error.message : t('Could not save configured availability.'));
    } finally {
      setBusy(false);
    }
  }

  function setFormField<K extends keyof TourForm>(key: K, value: TourForm[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  if (loading) return <LoadingState label="Loading guide services…" />;

  return (
    <View>
      {developmentPreview ? <Text style={ui.eyebrow}>{t('DEVELOPMENT PREVIEW · saved on this device')}</Text> : null}
      {setupMode ? (
        <>
          <Heading title="Add your first tour experience" subtitle="Tour drafts and configured hours do not confirm a booking. You can manage these again from Services." />
          <Text style={ui.body}>{t('You can skip tour setup and add experiences later. Published tours require verification and an active partner subscription.')}</Text>
        </>
      ) : (
        <>
          <Heading title="Manage tour experiences" subtitle="Create clear listings, configure your guiding hours and review inquiries in Bookings." />
          <Button quiet title="Refresh guide services" busy={busy} onPress={load} />
        </>
      )}
      {managementLocked ? <Text style={ui.caption}>{t('Guide profile changes are locked while verification is under review or partner access is unavailable.')}</Text> : null}
      <Message text={message} />

      <View style={[ui.card, managementLocked && styles.lockedCard]} pointerEvents={managementLocked ? 'none' : 'auto'}>
        <Text style={ui.heading}>{t('Guide profile')}</Text>
        <Text style={ui.caption}>{t('These details appear on your public guide listing. Contact details and verification documents remain private.')}</Text>
        {(() => {
          const photoId = profile?.common.profile_photo;
          const photoUri = typeof photoId === 'string'
            ? photoId.startsWith('/api/') ? `${API_BASE_URL}${photoId}` : `${API_BASE_URL}/api/v1/uploads/${photoId}`
            : undefined;
          return photoUri ? <Image accessibilityLabel={t('Guide profile photo')} source={{ uri: photoUri }} style={ui.avatar} /> : null;
        })()}
        {!developmentPreview && !managementLocked ? <Button quiet title="Replace profile photo" busy={busy} onPress={uploadProfilePhoto} /> : null}
        <Field label="Professional guide name (if different)" value={profileForm.guide_name} onChangeText={value => setProfileField('guide_name', value)} maxLength={120} />
        <Field label="Short introduction *" value={profileForm.introduction} onChangeText={value => setProfileField('introduction', value)} multiline numberOfLines={3} maxLength={1000} />
        <Field label="Detailed biography" value={profileForm.biography} onChangeText={value => setProfileField('biography', value)} multiline numberOfLines={5} maxLength={1000} />
        <Field label="Primary operating area *" value={profileForm.operating_area} onChangeText={value => setProfileField('operating_area', value)} maxLength={255} />
        <Field label="Years of guiding experience" value={profileForm.years_experience} keyboardType="number-pad" onChangeText={value => setProfileField('years_experience', value)} maxLength={2} />
        <Text style={ui.body}>{t('Service locations')}</Text>
        <View style={ui.wrap}>{serviceLocations.map(value => <Choice key={value} label={label(value)} selectionMode="multiple" selected={profileForm.service_locations.includes(value)} onPress={() => setProfileField('service_locations', profileForm.service_locations.includes(value) ? profileForm.service_locations.filter(item => item !== value) : [...profileForm.service_locations, value])} />)}</View>
        <Text style={ui.body}>{t('Languages spoken')}</Text>
        <View style={ui.wrap}>{languages.map(value => <Choice key={value} label={languageName[value]} selectionMode="multiple" selected={profileForm.languages.includes(value)} onPress={() => setProfileField('languages', profileForm.languages.includes(value) ? profileForm.languages.filter(item => item !== value) : [...profileForm.languages, value])} />)}</View>
        <Text style={ui.body}>{t('Guide specializations')}</Text>
        <View style={ui.wrap}>{guideSpecializations.map(value => <Choice key={value} label={label(value)} selectionMode="multiple" selected={profileForm.specializations.includes(value)} onPress={() => setProfileField('specializations', profileForm.specializations.includes(value) ? profileForm.specializations.filter(item => item !== value) : [...profileForm.specializations, value])} />)}</View>
        <Text style={ui.body}>{t('Available service categories')}</Text>
        <View style={ui.wrap}>{tourCategories.map(value => <Choice key={value} label={label(value)} selectionMode="multiple" selected={profileForm.service_categories.includes(value)} onPress={() => setProfileField('service_categories', profileForm.service_categories.includes(value) ? profileForm.service_categories.filter(item => item !== value) : [...profileForm.service_categories, value])} />)}</View>
        {!managementLocked ? <Button title="Save guide profile" busy={busy} onPress={saveProfile} /> : null}
      </View>

      <View style={[ui.card, managementLocked && styles.lockedCard]} pointerEvents={managementLocked ? 'none' : 'auto'}>
        <Text style={ui.heading}>{t(editingId ? 'Edit tour' : 'Add a tour experience')}</Text>
        <Field label="Tour title *" value={form.title} onChangeText={value => setFormField('title', value)} maxLength={160} />
        <Field label="Short description *" value={form.short_description} onChangeText={value => setFormField('short_description', value)} maxLength={280} />
        <Field label="Detailed description" value={form.description} multiline numberOfLines={4} onChangeText={value => setFormField('description', value)} />
        <Text style={ui.body}>{t('Tour category')}</Text>
        <View style={ui.wrap}>{tourCategories.map(value => <Choice key={value} label={label(value)} selected={form.category === value} onPress={() => setFormField('category', value)} />)}</View>
        <Field label="Starting location *" value={form.start_location} onChangeText={value => setFormField('start_location', value)} />
        <Field label="Meeting point *" value={form.meeting_point} onChangeText={value => setFormField('meeting_point', value)} />
        <Field label="End location" value={form.end_location} onChangeText={value => setFormField('end_location', value)} />
        <Field label="Stops or itinerary (one per line)" value={form.itinerary} multiline numberOfLines={4} onChangeText={value => setFormField('itinerary', value)} />
        <Field label="Duration in minutes *" value={form.duration_minutes} keyboardType="number-pad" onChangeText={value => setFormField('duration_minutes', value)} />
        <Text style={ui.body}>{t('Available languages')}</Text>
        <View style={ui.wrap}>{languages.map(value => <Choice key={value} label={languageName[value]} selectionMode="multiple" selected={form.languages.includes(value)} onPress={() => setFormField('languages', form.languages.includes(value) ? form.languages.filter(item => item !== value) : [...form.languages, value])} />)}</View>
        <Text style={ui.body}>{t('Tour type')}</Text>
        <View style={ui.wrap}>{tourTypes.map(value => <Choice key={value} label={label(value)} selected={form.tour_type === value} onPress={() => setFormField('tour_type', value)} />)}</View>
        <Field label="Minimum group size" value={form.min_group_size} keyboardType="number-pad" onChangeText={value => setFormField('min_group_size', value)} />
        <Field label="Maximum group size (optional)" value={form.max_group_size} keyboardType="number-pad" onChangeText={value => setFormField('max_group_size', value)} />
        <Text style={ui.body}>{t('Pricing unit')}</Text>
        <View style={ui.wrap}>{pricingUnits.map(value => <Choice key={value} label={label(value)} selected={form.pricing_unit === value} onPress={() => setFormField('pricing_unit', value)} />)}</View>
        {form.pricing_unit !== 'custom_quote' ? <Field label="Price in Indian rupees *" value={form.price_rupees} keyboardType="number-pad" onChangeText={value => setFormField('price_rupees', value)} /> : null}
        {form.pricing_unit !== 'custom_quote' ? <Choice label="Show this as a starting price" selected={form.is_starting_price} onPress={() => setFormField('is_starting_price', !form.is_starting_price)} /> : null}
        <Field label="Additional fees (only if applicable)" value={form.additional_fees} onChangeText={value => setFormField('additional_fees', value)} maxLength={500} />
        <Field label="Included services (one per line)" value={form.included_services} multiline onChangeText={value => setFormField('included_services', value)} />
        <Field label="Excluded services (one per line)" value={form.excluded_services} multiline onChangeText={value => setFormField('excluded_services', value)} />
        <Field label="Accessibility information" value={form.accessibility_info} multiline onChangeText={value => setFormField('accessibility_info', value)} />
        <Choice label="Suitable for families" selected={form.family_friendly} onPress={() => setFormField('family_friendly', !form.family_friendly)} />
        <Choice label="Suitable for older visitors" selected={form.senior_friendly} onPress={() => setFormField('senior_friendly', !form.senior_friendly)} />
        <Field label="Visitor preparation instructions" value={form.visitor_instructions} multiline numberOfLines={3} onChangeText={value => setFormField('visitor_instructions', value)} />
        <Field label="Cancellation policy (if supported)" value={form.cancellation_policy} multiline onChangeText={value => setFormField('cancellation_policy', value)} />
        <Field label="Service start date (YYYY-MM-DD, optional)" value={form.service_start_date} onChangeText={value => setFormField('service_start_date', value)} />
        <Field label="Service end date (YYYY-MM-DD, optional)" value={form.service_end_date} onChangeText={value => setFormField('service_end_date', value)} />
        <Choice label="Kumbh Mela-related tour" selected={form.is_kumbh_tour} onPress={() => setFormField('is_kumbh_tour', !form.is_kumbh_tour)} />
        <Field label="Walking distance in kilometres (optional)" value={form.walking_distance_km} keyboardType="decimal-pad" onChangeText={value => setFormField('walking_distance_km', value)} />
        {!managementLocked ? <Button quiet title={form.cover_photo_id ? 'Replace cover photo' : 'Upload cover photo'} busy={busy} onPress={() => uploadTourPhoto(true)} /> : null}
        {form.photos.length ? <Text style={ui.caption}>{t('Additional tour photos uploaded')}: {form.photos.length}</Text> : null}
        {!managementLocked ? <Button quiet title="Add another tour photo" busy={busy} onPress={() => uploadTourPhoto(false)} /> : null}
        {!developmentPreview && profile?.verification_status === 'APPROVED' && profile.access.allowed ? (
          <View style={ui.wrap}>
            <Button title={editingId && form.status === 'published' ? 'Save published tour' : 'Save tour draft'} busy={busy} onPress={() => saveTour(form.status === 'published' ? 'published' : 'draft')} />
            <Button quiet title={form.status === 'published' ? 'Unpublish' : 'Publish'} busy={busy} onPress={() => saveTour(form.status === 'published' ? 'draft' : 'published')} />
          </View>
        ) : !managementLocked ? (
          <Button title="Save tour draft" busy={busy} onPress={() => saveTour('draft')} />
        ) : null}
        {editingId && !managementLocked ? <Button quiet title="Cancel editing" disabled={busy} onPress={() => { setEditingId(undefined); setForm(blankTour()); }} /> : null}
      </View>

      <View style={[ui.card, managementLocked && styles.lockedCard]} pointerEvents={managementLocked ? 'none' : 'auto'}>
        <Text style={ui.heading}>{t('Configured availability')}</Text>
        <Text style={ui.caption}>{t('This is your schedule configuration only. Visitors must confirm a date with you; no live slots or reservations are shown.')}</Text>
        <Text style={ui.body}>{t('Available days')}</Text>
        <View style={ui.wrap}>{weekdays.map(day => <Choice key={day} label={label(day)} selectionMode="multiple" selected={selectedDays.includes(day)} onPress={() => setSelectedDays(current => current.includes(day) ? current.filter(item => item !== day) : [...current, day])} />)}</View>
        <View style={ui.row}>
          <View style={ui.grow}>
            <Field label="Start time (HH:MM)" value={startTime} onChangeText={setStartTime} />
          </View>
          <View style={ui.grow}>
            <Field label="End time (HH:MM)" value={endTime} onChangeText={setEndTime} />
          </View>
        </View>
        <Field label="Unavailable dates (comma separated YYYY-MM-DD)" value={unavailableDates} onChangeText={setUnavailableDates} />
        <Field label="Daily tour limit (optional)" value={dailyLimit} keyboardType="number-pad" onChangeText={setDailyLimit} />
        <Field label="Maximum participants per tour (optional)" value={maxParticipants} keyboardType="number-pad" onChangeText={setMaxParticipants} />
        <Field label="Service start date (YYYY-MM-DD, optional)" value={serviceStartDate} onChangeText={setServiceStartDate} />
        <Field label="Service end date (YYYY-MM-DD, optional)" value={serviceEndDate} onChangeText={setServiceEndDate} />
        <Text style={ui.body}>{t('Pause new tour inquiries')}</Text>
        <View style={ui.wrap}>
          <Choice label="Accept inquiries" selected={!paused} onPress={() => setPaused(false)} />
          <Choice label="Temporarily paused" selected={paused} onPress={() => setPaused(true)} />
        </View>
        {!managementLocked ? <Button title="Save availability settings" busy={busy} onPress={saveAvailabilityConfig} /> : null}
        {availability ? <Text style={ui.caption}>{t('Saved. This configuration does not confirm a booking.')}</Text> : <Text style={ui.caption}>{t('No availability schedule configured yet.')}</Text>}
      </View>

      <Heading title={`Your tours (${activeTours.length})`} subtitle="Published tours appear publicly only after guide approval and an active subscription." />
      {!activeTours.length ? <Text style={ui.body}>{t('No tours added yet. Start with one experience that you can describe clearly.')}</Text> : null}
      {activeTours.map(tour => (
        <View key={tour.id} style={ui.card}>
          <Text style={ui.heading}>{tour.title}</Text>
          <Text style={ui.eyebrow}>{t(label(tour.status))} · {t(label(tour.tour_type))}</Text>
          <Text style={ui.body}>{tour.short_description}</Text>
          <Text style={ui.body}>{tour.duration_minutes} {t('minutes')} · {tour.pricing_unit === 'custom_quote' ? t('Custom quotation') : `₹${tour.price_rupees} ${t(label(tour.pricing_unit))}`}</Text>
          <Text style={ui.caption}>{t('Meeting point')}: {tour.meeting_point}</Text>
          <View style={ui.row}>
            <Button quiet title="Preview" onPress={() => setPreviewId(previewId === tour.id ? undefined : tour.id)} />
            {!managementLocked ? <Button quiet title="Edit" onPress={() => editTour(tour)} /> : null}
            {!developmentPreview && profile?.verification_status === 'APPROVED' && profile.access.allowed ? <Button quiet title={tour.status === 'published' ? 'Unpublish' : 'Publish'} busy={busy} onPress={() => changeStatus(tour)} /> : null}
            {!managementLocked ? <Button quiet title="Archive" busy={busy} onPress={() => confirmArchive(tour)} /> : null}
          </View>
          {previewId === tour.id ? <View style={[ui.cardInset, { backgroundColor: palette.light }]}>
            <Text style={ui.body}>{tour.description}</Text>
            {tour.itinerary.map((stop, index) => <Text key={`${tour.id}-stop-${index}`} style={ui.caption}>{index + 1}. {stop}</Text>)}
            <Text style={ui.caption}>{t('Languages')}: {tour.languages.map(item => languageName[item] ?? item).join(', ')}</Text>
            <Text style={ui.caption}>{t('Configured availability is not a confirmed booking.')}</Text>
          </View> : null}
        </View>
      ))}
    </View>
  );
}

export function GuideServicesScreen() {
  return (
    <Page>
      <GuideManagementPanel />
    </Page>
  );
}
