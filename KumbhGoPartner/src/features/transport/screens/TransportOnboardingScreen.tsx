import React, { useMemo, useState } from 'react';
import { Image, Linking, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { keepLocalCopy, pick, types } from '@react-native-documents/picker';
import { launchImageLibrary } from 'react-native-image-picker';
import { CheckCircle2, FileCheck2 } from 'lucide-react-native';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { useSession } from '../../../app/providers/SessionProvider';
import { request } from '../../../core/api/api-client';
import { API_BASE_URL } from '../../../core/config/env';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import type { Partner } from '../../onboarding/types/partner';
import {
  CAB_VEHICLE_TYPES,
  getDefaultTransportDetails,
} from '../config/transport-config';
import {
  loadTransportLocalProfile,
  saveTransportDocumentPreview,
  saveTransportSupplementalDetails,
} from '../services/transport-profile-service';
import { captureTransportFailure } from '../services/transport-monitoring';
import { getCurrentLocation } from '../../../services/location/location-service';
import { PartnerSubscriptionCard } from '../../../shared/components/PartnerSubscriptionCard';
import { PartnerSubscriptionManager } from '../../subscription/PartnerSubscriptionManager';
import {
  normalizeVehicleNumber,
  getMissingRequiredTransportDocuments,
  validateTransportCommonFields,
  validateTransportDetails,
} from '../validation/transport-validation';
import type {
  TransportPartnerType,
  TransportSupplementalDetails,
} from '../types/transport';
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

function approvedBadge(profile: Partner) {
  return profile.verification_status === 'APPROVED';
}

export function TransportOnboardingScreen({
  partnerType,
}: {
  partnerType: TransportPartnerType;
}) {
  const { palette, ui } = useKit();
  const { t } = useLanguage();
  const { profile, catalog, update, refresh, developmentPreview } = useWorkspace();
  const { user, signOut } = useSession();
  const [step, setStep] = useState(0);
  const [common, setCommon] = useState<Record<string, string | number>>(
    profile?.common ?? { full_name: user?.name ?? '', phone: user?.phone ?? '' },
  );
  const [details, setDetails] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(profile?.details ?? {}).map(([key, value]) => [key, String(value)]),
    ),
  );
  const [supplemental, setSupplemental] = useState<TransportSupplementalDetails>(
    getDefaultTransportDetails(partnerType),
  );
  const [previewUris, setPreviewUris] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (!user?.id) return;
    loadTransportLocalProfile(user.id, partnerType)
      .then(saved => {
        setSupplemental(saved.supplemental);
        setPreviewUris(saved.documentPreviewUris);
      })
      .catch(error => captureTransportFailure('load_profile', error));
  }, [partnerType, user?.id]);

  const definition = catalog?.roles.find(role => role.type === partnerType);
  const editable =
    !profile ||
    ['DRAFT', 'REJECTED', 'RESUBMISSION_REQUIRED'].includes(
      profile.verification_status,
    );
  const missingRequiredDocuments = useMemo(
    () => getMissingRequiredTransportDocuments(
      definition?.documents ?? [],
      profile?.documents.map(item => item.document_type) ?? [],
    ),
    [definition?.documents, profile?.documents],
  );

  if (!catalog || !definition || !user)
    return (
      <Page withoutTabs>
        <LoadingState label="Loading your setup…" />
      </Page>
    );

  const save = async () => {
    const normalizedCommon: Record<string, string | number> = {};
    for (const field of catalog.common_fields) {
      const value = common[field.key];
      if (value === undefined || value === '') continue;
      normalizedCommon[field.key] =
        field.kind === 'latitude' || field.kind === 'longitude'
          ? Number(value)
          : value;
    }
    if (common.profile_photo) normalizedCommon.profile_photo = String(common.profile_photo);
    const normalizedDetails: Record<string, string> = {};
    for (const field of definition.fields) {
      const value = field.key === 'driver_name'
        ? String(common.full_name ?? details.driver_name ?? '')
        : details[field.key];
      if (value !== undefined) normalizedDetails[field.key] = value;
    }
    if (normalizedDetails.vehicle_number)
      normalizedDetails.vehicle_number = normalizeVehicleNumber(
        normalizedDetails.vehicle_number,
      );
    if (developmentPreview) {
      await saveTransportSupplementalDetails(user.id, partnerType, supplemental);
      setMessage('Saved in development preview on this device.');
      return profile;
    }
    const result = await request<Partner>('/partners/me', {
      method: 'PUT',
      body: JSON.stringify({
        partner_type: partnerType,
        common: normalizedCommon,
        details: normalizedDetails,
      }),
    });
    update(result.data);
    await saveTransportSupplementalDetails(user.id, partnerType, supplemental);
    await AsyncStorage.setItem('partner_type', partnerType);
    return result.data;
  };

  const run = async (operation: string, action: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      captureTransportFailure(operation, error);
      setMessage(error instanceof Error ? error.message : 'Could not save transport setup.');
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = () =>
    run('upload_photo', async () => {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.8,
      });
      if (result.didCancel) return;
      const photo = result.assets?.[0];
      if (result.errorCode || !photo?.uri)
        throw new Error('Could not select a profile photo.');
      const draft = await save();
      if (developmentPreview) {
        setMessage('Profile photo selection is available in the live account flow.');
        return;
      }
      const data = new FormData();
      data.append('purpose', 'photo');
      data.append('file', {
        uri: photo.uri,
        type: photo.type || 'image/jpeg',
        name: photo.fileName || 'transport-profile.jpg',
      } as unknown as Blob);
      const uploaded = await request<{ id: string }>('/uploads', {
        method: 'POST',
        body: data,
      });
      const fields = { ...(draft?.common ?? common), profile_photo: uploaded.data.id };
      const saved = await request<Partner>('/partners/me', {
        method: 'PUT',
        body: JSON.stringify({
          partner_type: partnerType,
          common: fields,
          details: draft?.details ?? {},
        }),
      });
      update(saved.data);
      setCommon(current => ({ ...current, profile_photo: uploaded.data.id }));
    });

  const uploadDocument = (documentType: string) =>
    run('upload_document', async () => {
      const [file] = await pick({ type: [types.pdf] });
      if (!file?.uri) return;
      const localCopy = await keepLocalCopy({
        files: [{ uri: file.uri, fileName: file.name || `${documentType}.pdf` }],
        destination: 'documentDirectory',
      });
      const copy = localCopy[0];
      if (!copy || copy.status !== 'success')
        throw new Error('Could not keep a private preview of this document.');
      const previewUri = copy.localUri;
      if (developmentPreview) {
        await saveTransportDocumentPreview(
          user.id,
          partnerType,
          documentType,
          previewUri,
        );
        setPreviewUris(current => ({ ...current, [documentType]: previewUri }));
        setMessage('Document saved in development preview only.');
        return;
      }
      const draft = await save();
      if (!draft) throw new Error('Save your transport profile before adding documents.');
      const data = new FormData();
      data.append('purpose', 'business_document');
      data.append('file', {
        uri: file.uri,
        type: file.type || 'application/pdf',
        name: file.name || `${documentType}.pdf`,
      } as unknown as Blob);
      const uploaded = await request<{ id: string }>('/uploads', {
        method: 'POST',
        body: data,
      });
      const saved = await request<Partner>(
        `/partners/me/documents/${encodeURIComponent(documentType)}`,
        { method: 'PUT', body: JSON.stringify({ upload_id: uploaded.data.id }) },
      );
      update(saved.data);
      await saveTransportDocumentPreview(user.id, partnerType, documentType, previewUri);
      setPreviewUris(current => ({ ...current, [documentType]: previewUri }));
      setMessage('Document uploaded securely.');
    });

  if (profile && !editable) {
    const subscription = profile.access.subscription;
    return (
      <Page withoutTabs>
        <View style={ui.row}>
          <FileCheck2 color={palette.orange} />
          <Text style={ui.eyebrow}>{t('TRANSPORT PARTNER')}</Text>
        </View>
        <Heading
          title={approvedBadge(profile) ? 'Your transport partner account' : 'Application under review'}
          subtitle="Your verification and subscription status comes from KumbhGo."
        />
        <View style={ui.card}>
          <Text style={ui.eyebrow}>{t('VERIFICATION')}</Text>
          <Text style={ui.heading}>{t(profile.verification_status.replace(/_/g, ' '))}</Text>
          {profile.review_note ? <Text style={ui.body}>{profile.review_note}</Text> : null}
          <Text style={ui.body}>
            {approvedBadge(profile)
              ? 'Your partner badge is active because KumbhGo approved your profile.'
              : 'A partner badge and trial access appear only after approval.'}
          </Text>
        </View>
        <PartnerSubscriptionCard subscription={subscription} />
        <PartnerSubscriptionManager />
        <Text style={ui.eyebrow}>{t('DOCUMENT CHECKLIST')}</Text>
        {definition.documents.map(document => {
          const uploaded = profile.documents.some(item => item.document_type === document.key);
          const preview = previewUris[document.key];
          return (
            <View key={document.key} style={ui.card}>
              <Text style={ui.heading}>{t(document.label)}{document.required ? ' *' : ` (${t('Optional')})`}</Text>
              <Text style={ui.body}>{uploaded ? t('Uploaded') : document.required ? t('Required · not uploaded') : t('Optional · not uploaded')}</Text>
              {preview ? <Button quiet title="Preview saved copy" onPress={() => { Linking.openURL(preview).catch(error => { captureTransportFailure('preview_document', error); setMessage('Could not open the local document preview.'); }); }} /> : null}
            </View>
          );
        })}
        <Button title="Refresh status" busy={busy} onPress={() => run('refresh_status', async () => { await refresh(); })} />
        <Button quiet title="Sign out" onPress={() => { signOut().catch(error => setMessage(error.message)); }} />
        <Message text={message} />
      </Page>
    );
  }

  const stepTitle = ['Your profile', 'Your vehicle', 'Verify your documents'][step];
  const next = () =>
    run('save_profile', async () => {
      if (step === 0) {
        const error = validateTransportCommonFields(common, catalog.common_fields);
        if (error) throw new Error(error);
      }
      if (step === 1) {
        const error = validateTransportDetails(
          partnerType,
          { ...details, driver_name: String(common.full_name ?? details.driver_name ?? '') },
          supplemental,
          definition.fields,
          supplemental.vehicleType === 'Other' ? supplemental.otherVehicleType : supplemental.vehicleType,
        );
        if (error) throw new Error(error);
      }
      if (step < 2) {
        await save();
        setStep(value => value + 1);
        return;
      }
      if (missingRequiredDocuments.length)
        throw new Error(`Upload all required documents: ${missingRequiredDocuments.map(doc => doc.label).join(', ')}.`);
      if (developmentPreview) {
        setMessage('Verification submission is unavailable in development preview.');
        return;
      }
      await save();
      const result = await request<Partner>('/partners/me/submit', { method: 'POST' });
      update(result.data);
      setMessage('Your application has been submitted for verification.');
    });

  return (
    <Page withoutTabs back={step > 0 ? () => setStep(value => value - 1) : undefined}>
      <Heading
        eyebrow={`${partnerType === 'CAB' ? 'CAB' : 'AUTO RICKSHAW'} · ${step + 1} / 3`}
        title={stepTitle}
        subtitle={step === 2
          ? 'Upload the private documents required by KumbhGo. Your review status is managed by the backend.'
          : 'Complete each step to apply for transport partner verification.'}
      />
      {developmentPreview ? <Message text="DEVELOPMENT PREVIEW: changes stay on this device and are not submitted to KumbhGo." /> : null}
      {profile?.review_note ? <Message text={profile.review_note} /> : null}
      <Message text={message} />

      {step === 0 ? (
        <>
          {catalog.common_fields.map(field => (
            <Field
              key={field.key}
              label={`${field.label}${field.required ? ' *' : ''}`}
              value={String(common[field.key] ?? '')}
              keyboardType={field.kind === 'phone' ? 'phone-pad' : field.kind === 'email' ? 'email-address' : ['latitude', 'longitude'].includes(field.kind) ? 'numbers-and-punctuation' : 'default'}
              onChangeText={value => setCommon(current => ({ ...current, [field.key]: value }))}
            />
          ))}
          <Button
            quiet
            title="Use my current location for coordinates"
            busy={busy}
            onPress={() => run('read_location', async () => {
              const location = await getCurrentLocation();
              if (!location.coordinates)
                throw new Error(location.message || 'Location is unavailable.');
              setCommon(current => ({
                ...current,
                latitude: location.coordinates!.latitude,
                longitude: location.coordinates!.longitude,
              }));
            })}
          />
          <View style={ui.card}>
            <Text style={ui.eyebrow}>{t('SERVICE HOURS')}</Text>
            <Field label="Opening time (HH:MM)" value={supplemental.operatingHoursStart} onChangeText={value => setSupplemental(current => ({ ...current, operatingHoursStart: value }))} />
            <Field label="Closing time (HH:MM)" value={supplemental.operatingHoursEnd} onChangeText={value => setSupplemental(current => ({ ...current, operatingHoursEnd: value }))} />
            <Text style={ui.caption}>Saved on this device until transport hours are supported by the partner API.</Text>
          </View>
          {common.profile_photo ? (
            <Image accessibilityLabel="Transport profile photo" source={{ uri: `${API_BASE_URL}/api/v1/uploads/${common.profile_photo}` }} style={ui.avatar} />
          ) : null}
          <Button quiet title={common.profile_photo ? 'Change profile photo' : 'Add profile photo'} busy={busy} onPress={pickPhoto} />
        </>
      ) : step === 1 ? (
        <>
          {definition.fields.filter(field => !(partnerType === 'CAB' && field.key === 'vehicle_model')).map(field => (
            <Field
              key={field.key}
              label={`${field.label}${field.required ? ' *' : ''}`}
              value={field.key === 'driver_name' ? String(common.full_name ?? details.driver_name ?? '') : details[field.key] ?? ''}
              editable={field.key !== 'driver_name'}
              autoCapitalize={field.key === 'vehicle_number' ? 'characters' : 'words'}
              onChangeText={value => setDetails(current => ({ ...current, [field.key]: value }))}
            />
          ))}
          <View style={ui.card}>
            <Text style={ui.eyebrow}>{t('VEHICLE DETAILS')}</Text>
            {partnerType === 'CAB' ? (
              <>
                <Text style={ui.body}>{t('Cab type')}</Text>
                {CAB_VEHICLE_TYPES.map(type => <Choice key={type} label={type} selected={supplemental.vehicleType === type} onPress={() => setSupplemental(current => ({ ...current, vehicleType: type }))} />)}
                {supplemental.vehicleType === 'Other' ? <Field label="Specify vehicle type" value={supplemental.otherVehicleType} onChangeText={value => setSupplemental(current => ({ ...current, otherVehicleType: value }))} /> : null}
              </>
            ) : null}
            <Field label="Vehicle model" value={supplemental.vehicleModel || details.vehicle_model || ''} onChangeText={value => { setSupplemental(current => ({ ...current, vehicleModel: value })); setDetails(current => ({ ...current, vehicle_model: value })); }} />
            <Field label="Vehicle color" value={supplemental.vehicleColor} onChangeText={value => setSupplemental(current => ({ ...current, vehicleColor: value }))} />
            <Field label="Seating capacity" keyboardType="number-pad" value={supplemental.seatingCapacity} onChangeText={value => setSupplemental(current => ({ ...current, seatingCapacity: value }))} />
            <Field label="Year of manufacture (optional)" keyboardType="number-pad" value={supplemental.yearOfManufacture} onChangeText={value => setSupplemental(current => ({ ...current, yearOfManufacture: value }))} />
            <Text style={ui.caption}>Model, color, seating, year and cab category are stored on this device when the API does not accept them.</Text>
          </View>
        </>
      ) : (
        <>
          {definition.documents.map(document => {
            const uploaded = Boolean(profile?.documents.some(item => item.document_type === document.key));
            const preview = previewUris[document.key];
            return (
              <View key={document.key} style={ui.card}>
                <View style={ui.row}>
                  {uploaded ? <CheckCircle2 color={palette.green} /> : null}
                  <Text style={[ui.heading, ui.grow]}>{t(document.label)}{document.required ? ' *' : ` (${t('Optional')})`}</Text>
                </View>
                <Text style={ui.body}>{uploaded ? t('Uploaded') : document.required ? t('Required · not uploaded') : t('Optional · not uploaded')}</Text>
                <Button quiet title={uploaded ? 'Replace PDF' : 'Upload PDF'} busy={busy} onPress={() => uploadDocument(document.key)} />
                {preview ? <Button quiet title="Preview saved copy" onPress={() => { Linking.openURL(preview).catch(error => { captureTransportFailure('preview_document', error); setMessage('Could not open the local document preview.'); }); }} /> : null}
              </View>
            );
          })}
          <View style={ui.card}>
            <Text style={ui.eyebrow}>{t('VERIFICATION')}</Text>
            <Text style={ui.body}>{profile?.verification_status ? t(profile.verification_status.replace(/_/g, ' ')) : t('Draft')}</Text>
            <Text style={ui.body}>{t('After backend approval, your ')}{catalog.plan.trial_days}{t('-day trial starts. Then ')}₹{catalog.plan.monthly_price_minor / 100}{t('/month.')}</Text>
            <Text style={ui.caption}>The app does not assign document approval or partner verification status.</Text>
          </View>
        </>
      )}

      <Button
        title={step < 2 ? 'Save & continue' : 'Submit for verification'}
        busy={busy}
        onPress={next}
      />
      <Button quiet title="Sign out" onPress={() => { signOut().catch(error => setMessage(error.message)); }} />
    </Page>
  );
}
