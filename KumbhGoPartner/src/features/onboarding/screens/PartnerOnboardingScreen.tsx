import React, { useEffect, useState } from 'react';
import { getCurrentLocation } from '../../../services/location/location-service';
import { Image, Text, View } from 'react-native';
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
import {
  Page,
  Heading,
  Button,
  Choice,
  Field,
  Message,
  useKit,
} from '../../../shared/components/Kit';
export function PartnerOnboardingScreen() {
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
  const [details, setDetails] = useState<Record<string, string>>(
    profile?.details || {},
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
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
        <Heading title="Loading your setup…" />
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
  if (!editable) {
    const sub = profile.access.subscription;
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
        <View style={ui.card}>
          <Text style={ui.eyebrow}>{t(sub.status.replace(/_/g, ' '))}</Text>
          <Text style={ui.heading}>
            ₹{sub.plan.monthly_price_minor / 100} / month
          </Text>
          <Text style={ui.body}>
            {sub.plan.trial_days}{t(' days free after approval. ')}
            {sub.valid_until
              ? t('Access until ') +
                new Date(sub.valid_until).toLocaleDateString() +
                '.'
              : ''}
          </Text>
          <Text style={ui.body}>
            {t(
              sub.status === 'NOT_STARTED'
                ? 'Your trial starts when verification is approved.'
                : 'Contact your KumbhGo administrator to confirm billing or reactivate your membership.',
            )}
          </Text>
        </View>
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
        eyebrow={t('PARTNER SETUP') + ' · ' + (step + 1) + ' / 4'}
        title={
          [
            'Your service',
            'Tell us about your business',
            'A few service details',
            'Verify your business',
          ][step]
        }
        subtitle={
          step === 3
            ? 'Upload clear PDF documents. These are private and visible only to you and authorized reviewers.'
            : 'Your progress is saved as you continue.'
        }
      />
      {profile?.review_note && <Message text={profile.review_note} />}
      <Message text={message} />
      {step === 0 ? (
        catalog.roles.map(item => (
          <Choice
            key={item.type}
            label={item.label}
            selected={role === item.type}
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
        definition.fields.map(field => (
          <Field
            key={field.key}
            label={field.label + ' *'}
            value={details[field.key] || ''}
            onChangeText={value =>
              setDetails(current => ({ ...current, [field.key]: value }))
            }
          />
        ))
      ) : (
        <>
          {definition.documents.map(doc => {
            const uploaded = profile?.documents.some(
              item => item.document_type === doc.key,
            );
            return (
              <View key={doc.key} style={ui.card}>
                <View style={ui.row}>
                  {uploaded && <CheckCircle2 color={palette.green} />}
                  <Text style={[ui.heading, ui.grow]}>{t(doc.label)}</Text>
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
        title={step < 3 ? 'Save & continue' : 'Submit for verification'}
        busy={busy}
        onPress={
          step < 3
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
