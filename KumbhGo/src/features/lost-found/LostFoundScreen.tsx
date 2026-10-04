import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { createReport, listReports, LostFoundItem } from './api/lost-found-api';
import { useLanguage } from '../../app/providers/LanguageProvider';
import {
  Page,
  Heading,
  Button,
  Choice,
  Field,
  Message,
  useKit,
} from '../../shared/components/Kit';
export function LostFoundScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();

  const nav = useNavigation();
  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [kind, setKind] = useState<'lost' | 'found'>('lost');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setItems((await listReports()).data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not load reports.'));
    }
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title={t('Lost & found')}
        subtitle={t('Describe the item without sharing sensitive personal details.')}
      />
      <Message text={error} />
      <View style={ui.row}>
        {(['lost', 'found'] as const).map(value => (
          <Choice
            key={value}
            label={t(value === 'lost' ? 'I lost something' : 'I found something')}
            selected={kind === value}
            onPress={() => setKind(value)}
          />
        ))}
      </View>
      <Field
        label={t('Description')}
        value={description}
        onChangeText={setDescription}
      />
      <Field
        label={t('Last known location')}
        value={location}
        onChangeText={setLocation}
      />
      <Field
        label={t('Contact method (visible on your report)')}
        value={contact}
        onChangeText={setContact}
      />
      <Button
        title={t('Publish report')}
        busy={busy}
        disabled={!description.trim() || !location.trim() || !contact.trim()}
        onPress={async () => {
          setBusy(true);
          try {
            await createReport({
              kind,
              description,
              location,
              contact_method: contact,
              date_time: new Date().toISOString(),
            });
            setDescription('');
            setError(t('Report published.'));
            await load();
          } catch (e) {
            setError(
              e instanceof Error ? e.message : t('Could not publish report.'),
            );
          } finally {
            setBusy(false);
          }
        }}
      />
      <Text style={ui.heading}>{t('Recent reports')}</Text>
      {items.map(item => (
        <View key={item.id} style={ui.card}>
          <Text style={ui.eyebrow}>{t(item.item_type)}</Text>
          <Text style={ui.body}>{item.description}</Text>
          <Text style={ui.body}>{item.location}</Text>
        </View>
      ))}
    </Page>
  );
}
