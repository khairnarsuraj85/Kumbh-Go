import React, { useEffect, useState } from 'react';
import { getCurrentLocation } from '../../../services/location/location-service';
import { Alert, Image, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { pick, types } from '@react-native-documents/picker';
import { launchImageLibrary } from 'react-native-image-picker';
import { CheckCircle2, FileCheck2 } from 'lucide-react-native';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { useSession } from '../../../app/providers/SessionProvider';
import { request } from '../../../core/api/api-client';
import { API_BASE_URL } from '../../../core/config/env';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { Partner, PartnerType } from '../types/partner';
import { TransportOnboardingScreen } from '../../transport/screens/TransportOnboardingScreen';
import { isTransportPartnerType } from '../../transport/config/transport-config';
import { BusOperationsPanel } from '../../transport/screens/BusOperationsScreen';
import { GuideManagementPanel } from '../../guide/screens/GuideServicesScreen';
import type { BusInventoryCounts } from '../../transport/types/bus';
import { capturePartnerFailure } from '../../../core/monitoring';
import { deletePartnerPhoto, uploadPartnerPhoto } from '../../media/api/media-api';
import { PartnerSubscriptionCard } from '../../../shared/components/PartnerSubscriptionCard';
import { PartnerSubscriptionManager } from '../../subscription/PartnerSubscriptionManager';
import {
  Page,
  Heading,
  Button,
  Choice,
  Field,
  Message,
  LoadingState,
  useKit,
} from '../../../shared/components/Kit';
function LegacyPartnerOnboardingScreen() {
  const { palette, ui } = useKit();
  const { t } = useLanguage();

  const { profile, catalog, update, refresh } = useWorkspace();
  const { user, signOut } = useSession();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<PartnerType>(
    profile?.partner_type || 'HOTEL',
  );
  const [common, setCommon] = useState<Record<string, string | number>>(
    profile?.common || {
      full_name: user?.name || '',
      phone: user?.phone || '',
    },
  );
  const [details, setDetails] = useState<Record<string, string | number | string[]>>(
    profile?.details || {},
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [parkingPhotoCategory, setParkingPhotoCategory] = useState('entrance');
  const [busSetupCounts, setBusSetupCounts] = useState<BusInventoryCounts>({
    services: 0,
    routes: 0,
    vehicles: 0,
    trips: 0,
  });
  const finalStep = role === 'BUS' || role === 'TOUR_GUIDE' ? 4 : 3;
  const stepTitles = role === 'BUS'
    ? ['Your service', 'Tell us about your business', 'Operator profile', 'Services, routes & vehicles', 'Verify operator']
    : role === 'TOUR_GUIDE'
      ? ['Your service', 'Guide contact and operating area', 'Guide profile', 'Tour experiences and availability', 'Verify your guide profile']
      : ['Your service', 'Tell us about your business', 'A few service details', 'Verify your business'];
  useEffect(() => {
    if (!profile)
      AsyncStorage.getItem('partner_type').then(value => {
        if (value && catalog?.roles.some(r => r.type === value))
          setRole(value as PartnerType);
      });
  }, [profile, catalog]);
  const definition = catalog?.roles.find(r => r.type === role);
  if (!catalog || !definition)
    return (
      <Page>
        <LoadingState label="Loading your setup…" />
      </Page>
    );
  const editable =
    !profile ||
    ['DRAFT', 'REJECTED', 'RESUBMISSION_REQUIRED'].includes(
      profile.verification_status,
    );
  const save = async () => {
    const normalized = { ...common };
    for (const key of ['latitude', 'longitude']) {
      if (normalized[key] !== undefined && normalized[key] !== '')
        normalized[key] = Number(normalized[key]);
      else delete normalized[key];
    }
    const r = await request<Partner>('/partners/me', {
      method: 'PUT',
      body: JSON.stringify({ partner_type: role, common: normalized, details }),
    });
    update(r.data);
    return r.data;
  };
  async function next() {
    if (role === 'BUS' && step === 3 && (
      busSetupCounts.services < 1 ||
      busSetupCounts.routes < 1 ||
      busSetupCounts.vehicles < 1
    )) {
      setMessage('Add at least one service, route and vehicle before continuing.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await save();
      setStep(current => current + 1);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save setup.');
    } finally {
      setBusy(false);
    }
  }
  async function upload(documentType?: string) {
    setBusy(true);
    setMessage('');
    try {
      let file: { uri: string; type: string; name: string };
      if (documentType) {
        const [selected] = await pick({ type: [types.pdf] });
        file = {
          uri: selected.uri,
          type: selected.type || 'application/pdf',
          name: selected.name || 'document.pdf',
        };
      } else {
        const selected = await launchImageLibrary({
          mediaType: 'photo',
          selectionLimit: 1,
          maxWidth: 1800,
          maxHeight: 1800,
          quality: 0.8,
        });
        if (selected.didCancel) return;
        if (selected.errorCode || !selected.assets?.[0]?.uri)
          throw new Error('Could not select a photo.');
        const photo = selected.assets[0];
        file = {
          uri: photo.uri!,
          type: photo.type || 'image/jpeg',
          name: photo.fileName || 'photo.jpg',
        };
      }
      const draft = await save();
      const data = new FormData();
      data.append('purpose', documentType ? 'business_document' : 'photo');
      data.append('file', file as unknown as Blob);
      const uploaded = await request<{ id: string; url: string }>('/uploads', {
        method: 'POST',
        body: data,
      });
      if (documentType) {
        const r = await request<Partner>(
          '/partners/me/documents/' + documentType,
          {
            method: 'PUT',
            body: JSON.stringify({ upload_id: uploaded.data.id }),
          },
        );
        update(r.data);
      } else {
        const updated = { ...draft.common, profile_photo: uploaded.data.id };
        setCommon(updated);
        const r = await request<Partner>('/partners/me', {
          method: 'PUT',
          body: JSON.stringify({
            partner_type: role,
            common: updated,
            details,
          }),
        });
        update(r.data);
      }
      setMessage('Upload saved.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }
  async function addParkingFacilityPhoto(category: string) {
    let uploadedUrl = '';
    setBusy(true);
    setMessage('');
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
      if (selected.errorCode || !photo?.uri)
        throw new Error(selected.errorMessage || 'Could not select a photo.');
      const draft = await save();
      const result = await uploadPartnerPhoto({
        uri: photo.uri,
        type: photo.type || 'image/jpeg',
        name: photo.fileName || 'parking-facility.jpg',
      });
      uploadedUrl = result.data.url;
      const current = Array.isArray(draft.details.facility_photos)
        ? draft.details.facility_photos.filter((value): value is string => typeof value === 'string')
        : [];
      const nextDetails = {
        ...draft.details,
        facility_photos: [...current, `${category}::${uploadedUrl}`],
      };
      const saved = await request<Partner>('/partners/me', {
        method: 'PUT',
        body: JSON.stringify({partner_type: role, common: draft.common, details: nextDetails}),
      });
      setDetails(nextDetails);
      update(saved.data);
      setMessage('Facility photo added to your saved application.');
    } catch (error) {
      if (uploadedUrl) await deletePartnerPhoto(uploadedUrl).catch(() => undefined);
      capturePartnerFailure('parking', 'upload_facility_photo', error);
      setMessage(error instanceof Error ? error.message : 'Could not save the facility photo.');
    } finally {
      setBusy(false);
    }
  }
  function confirmRemoveParkingPhoto(value: string) {
    const [, url] = value.split('::', 2);
    Alert.alert(t('Remove this facility photo?'), t('The photo will be removed from your saved application.'), [
      {text: t('Keep photo'), style: 'cancel'},
      {
        text: t('Remove'),
        style: 'destructive',
        onPress: () => {
          (async () => {
            setBusy(true);
            setMessage('');
            try {
              const current = Array.isArray(details.facility_photos)
                ? details.facility_photos.filter((item): item is string => typeof item === 'string')
                : [];
              const nextDetails = {...details, facility_photos: current.filter(item => item !== value)};
              const result = await request<Partner>('/partners/me', {
                method: 'PUT',
                body: JSON.stringify({partner_type: role, common, details: nextDetails}),
              });
              setDetails(nextDetails);
              update(result.data);
              await deletePartnerPhoto(url);
              setMessage('Facility photo removed.');
            } catch (error) {
              capturePartnerFailure('parking', 'remove_facility_photo', error);
              setMessage(error instanceof Error ? error.message : 'Could not remove this facility photo.');
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  }
  if (!editable) {
    return (
      <Page>
        <View style={ui.row}>
          <FileCheck2 color={palette.orange} />
          <Text style={ui.eyebrow}>{t('KUMBHGO PARTNER')}</Text>
        </View>
        <Heading
          title={
            profile.verification_status === 'APPROVED'
              ? 'Your partner membership'
              : 'Your application is with us'
          }
          subtitle="We’ll keep your status here up to date."
        />
        <View style={ui.card}>
          <Text style={ui.eyebrow}>{t('VERIFICATION')}</Text>
          <Text style={ui.heading}>
            {t(profile.verification_status.replace(/_/g, ' '))}
          </Text>
          {!!profile.review_note && (
            <Text style={ui.body}>{profile.review_note}</Text>
          )}
        </View>
        <PartnerSubscriptionCard subscription={profile.access.subscription} />
        <PartnerSubscriptionManager />
        <Button
          title="Refresh status"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            await refresh();
            setBusy(false);
          }}
        />
        <Button
          quiet
          title="Sign out"
          onPress={() => {
            signOut().catch(e => setMessage(e.message));
          }}
        />
        <Message text={message} />
      </Page>
    );
  }
  return (
    <Page back={step > 0 ? () => setStep(step - 1) : undefined}>
      <Heading
        eyebrow={t('PARTNER SETUP') + ' · ' + (step + 1) + ' / ' + (finalStep + 1)}
        title={stepTitles[step]}
        subtitle={
          step === finalStep
            ? 'Upload clear PDF documents. These are private and visible only to you and authorized reviewers.'
            : role === 'BUS' && step === 3
              ? 'Add your first service, route and vehicle. Trips can be scheduled after setup.'
              : role === 'TOUR_GUIDE' && step === 3
                ? 'Add tour drafts and configured guiding hours. Date requests still need your confirmation.'
              : 'Your progress is saved as you continue.'
        }
      />
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={t('Partner setup progress')}
        accessibilityValue={{
          min: 1,
          max: finalStep + 1,
          now: step + 1,
          text: `${step + 1} of ${finalStep + 1}`,
        }}
        style={ui.progressTrack}
      >
        <View
          style={[
            ui.progressFill,
            { width: `${((step + 1) / (finalStep + 1)) * 100}%` },
          ]}
        />
      </View>
      {profile?.review_note && <Message text={profile.review_note} />}
      <Message text={message} />
      {step === 0 ? (
        catalog.roles.map(item => (
          <Choice
            key={item.type}
            label={item.label}
            selected={role === item.type}
            fullWidth
            onPress={() => {
              setRole(item.type);
              setDetails({});
            }}
          />
        ))
      ) : step === 1 ? (
        <>
          <Button
            quiet
            title="Use my business location"
            busy={busy}
            onPress={async () => {
              setBusy(true);
              try {
                const result = await getCurrentLocation();
                if (result.coordinates)
                  setCommon(v => ({
                    ...v,
                    latitude: result.coordinates!.latitude,
                    longitude: result.coordinates!.longitude,
                  }));
                else setMessage(result.message || 'Location unavailable.');
              } finally {
                setBusy(false);
              }
            }}
          />
          {catalog.common_fields.map(field => (
            <Field
              key={field.key}
              label={field.label + (field.required ? ' *' : '')}
              value={String(common[field.key] ?? '')}
              keyboardType={
                ['latitude', 'longitude'].includes(field.kind)
                  ? 'numbers-and-punctuation'
                  : field.kind === 'phone'
                    ? 'phone-pad'
                    : field.kind === 'email'
                      ? 'email-address'
                      : 'default'
              }
              onChangeText={value =>
                setCommon(current => ({ ...current, [field.key]: value }))
              }
            />
          ))}
          {common.profile_photo && (
            <Image
              accessibilityLabel="Business profile photo"
              source={{
                uri: API_BASE_URL + '/api/v1/uploads/' + common.profile_photo,
              }}
              style={ui.avatar}
            />
          )}
          <Button
            quiet
            title={
              common.profile_photo
                ? 'Change profile photo'
                : 'Add profile photo'
            }
            busy={busy}
            onPress={() => upload()}
          />
        </>
      ) : step === 2 ? (
        definition.fields.map(field => {
          if (role === 'PARKING' && ['pricing', 'facility_photos'].includes(field.key)) return null;
          if (
            role === 'PARKING' &&
            (field.key.endsWith('_capacity') || field.key.includes('_rate_')) &&
            !((details.vehicle_types as string[] | undefined) ?? []).includes(
              field.key.replace(/_(capacity|rate_.*)$/, ''),
            )
          ) return null;
          const value = details[field.key];
          const options = field.options ?? [];
          const display = (option: string) =>
            option
              .replace(/_/g, ' ')
              .replace(/\b\w/g, character => character.toUpperCase());
          if (field.kind === 'select' || field.kind === 'multiselect') {
            const selected = Array.isArray(value)
              ? value
              : typeof value === 'string' && value
                ? value.split(',').map(item => item.trim())
                : [];
            return (
              <View key={field.key} style={ui.card}>
                <Text style={ui.heading}>
                  {t(field.label)}{field.required ? ' *' : ''}
                </Text>
                {options.map(option => (
                  <Choice
                    key={option}
                    label={display(option)}
                    fullWidth
                    selectionMode={field.kind === 'multiselect' ? 'multiple' : 'single'}
                    selected={
                      field.kind === 'select'
                        ? value === option
                        : selected.includes(option)
                    }
                    onPress={() =>
                      setDetails(current => {
                        if (field.kind === 'select')
                          return { ...current, [field.key]: option };
                        const currentItems = Array.isArray(current[field.key])
                          ? (current[field.key] as string[])
                          : [];
                        return {
                          ...current,
                          [field.key]: currentItems.includes(option)
                            ? currentItems.filter(item => item !== option)
                            : [...currentItems, option],
                        };
                      })
                    }
                  />
                ))}
              </View>
            );
          }
          return (
            <Field
              key={field.key}
              label={field.label + (field.required ? ' *' : '')}
              multiline={field.kind === 'multiline'}
              numberOfLines={field.kind === 'multiline' ? 4 : 1}
              keyboardType={
                role === 'PARKING' &&
                (field.key.endsWith('_capacity') || field.key.endsWith('_rate_amount') || field.key.endsWith('_rate_duration'))
                  ? 'number-pad'
                  : 'default'
              }
              value={String(value ?? '')}
              onChangeText={text =>
                setDetails(current => ({ ...current, [field.key]: text }))
              }
            />
          );
        })
      ) : step === 3 && role === 'BUS' ? (
        <BusOperationsPanel setupMode onInventoryChange={setBusSetupCounts} />
      ) : step === 3 && role === 'TOUR_GUIDE' ? (
        <GuideManagementPanel setupMode />
      ) : (
        <>
          {role === 'PARKING' ? (() => {
            const categories = definition.media_categories ?? [];
            const selectedCategory = categories.includes(parkingPhotoCategory)
              ? parkingPhotoCategory
              : categories[0] ?? 'other';
            const photos = Array.isArray(details.facility_photos)
              ? details.facility_photos.filter((item): item is string => typeof item === 'string')
              : [];
            return (
              <View style={ui.card}>
                <Text style={ui.heading}>{t('Parking facility photos')}</Text>
                <Text style={ui.body}>{t('These public photos show your facility. Keep private verification documents in the document upload section.')}</Text>
                <View style={ui.wrap}>
                  {categories.map(category => (
                    <Choice
                      key={category}
                      label={category.replace(/_/g, ' ')}
                      selected={selectedCategory === category}
                      onPress={() => setParkingPhotoCategory(category)}
                    />
                  ))}
                </View>
                <Button title="Add facility photo" busy={busy} onPress={() => addParkingFacilityPhoto(selectedCategory)} />
                {photos.map(value => {
                  const [category, url] = value.split('::', 2);
                  return (
                    <View key={value} style={ui.card}>
                      <Image
                        accessibilityLabel={`${category} facility photo`}
                        source={{uri: url.startsWith('http') ? url : API_BASE_URL + url}}
                        style={ui.mediaImageCompact}
                        resizeMode="cover"
                      />
                      <Text style={ui.body}>{t(category.replace(/_/g, ' '))}</Text>
                      <Button quiet title="Remove photo" busy={busy} onPress={() => confirmRemoveParkingPhoto(value)} />
                    </View>
                  );
                })}
                {!photos.length ? <Text style={ui.caption}>{t('No facility photos added yet.')}</Text> : null}
              </View>
            );
          })() : null}
          {definition.documents.map(doc => {
            const uploaded = profile?.documents.some(
              item => item.document_type === doc.key,
            );
            return (
              <View key={doc.key} style={ui.card}>
                <View style={ui.row}>
                  {uploaded && <CheckCircle2 color={palette.green} />}
                  <Text style={[ui.heading, ui.grow]}>
                    {t(doc.label)}{doc.required ? '' : ` · ${t('Optional where applicable')}`}
                  </Text>
                </View>
                <Button
                  quiet
                  title={uploaded ? 'Replace PDF' : 'Upload PDF'}
                  busy={busy}
                  onPress={() => upload(doc.key)}
                />
              </View>
            );
          })}
          <Text style={ui.body}>
            {t('After approval, your ')}
            {catalog.plan.trial_days}
            {t('-day trial starts. Then ')}₹
            {catalog.plan.monthly_price_minor / 100}
            {t('/month. Uploading documents does not charge you.')}
          </Text>
        </>
      )}
      <Button
        title={step < finalStep ? 'Save & continue' : 'Submit for verification'}
        busy={busy}
        onPress={
          step < finalStep
            ? next
            : async () => {
                setBusy(true);
                setMessage('');
                try {
                  await save();
                  const r = await request<Partner>('/partners/me/submit', {
                    method: 'POST',
                  });
                  update(r.data);
                } catch (e) {
                  setMessage(
                    e instanceof Error
                      ? e.message
                      : 'Could not submit application.',
                  );
                } finally {
                  setBusy(false);
                }
              }
        }
      />
      <Button
        quiet
        title="Sign out"
        onPress={() => {
          signOut().catch(e => setMessage(e.message));
        }}
      />
    </Page>
  );
}

export function PartnerOnboardingScreen() {
  const { profile } = useWorkspace();
  const [transportRole, setTransportRole] = useState<
    'AUTO_RICKSHAW' | 'CAB' | null
  >(isTransportPartnerType(profile?.partner_type) ? profile.partner_type : null);
  const [resolved, setResolved] = useState(Boolean(profile));

  useEffect(() => {
    if (profile) {
      setTransportRole(
        isTransportPartnerType(profile.partner_type) ? profile.partner_type : null,
      );
      setResolved(true);
      return;
    }
    let active = true;
    AsyncStorage.getItem('partner_type').then(value => {
      if (!active) return;
      setTransportRole(isTransportPartnerType(value) ? value : null);
      setResolved(true);
    }).catch(() => {
      if (active) setResolved(true);
    });
    return () => {
      active = false;
    };
  }, [profile]);

  if (!resolved) {
    return (
      <Page withoutTabs>
        <LoadingState label="Loading your setup…" />
      </Page>
    );
  }
  return transportRole ? (
    <TransportOnboardingScreen partnerType={transportRole} />
  ) : (
    <LegacyPartnerOnboardingScreen />
  );
}
