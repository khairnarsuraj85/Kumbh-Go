import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { request } from '../../core/api/api-client';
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

  const nav = useNavigation();
  const [items, setItems] = useState<
    { id: string; item_type: string; description: string; location: string }[]
  >([]);
  const [kind, setKind] = useState('lost');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      setItems(
        (
          await request<
            {
              id: string;
              item_type: string;
              description: string;
              location: string;
            }[]
          >('/lost-found')
        ).data,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load reports.');
    }
  };
  useEffect(() => {
    load();
  }, []);
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title="Lost & found"
        subtitle="Describe the item without sharing sensitive personal details."
      />
      <Message text={error} />
      <View style={ui.row}>
        {['lost', 'found'].map(value => (
          <Choice
            key={value}
            label={value === 'lost' ? 'I lost something' : 'I found something'}
            selected={kind === value}
            onPress={() => setKind(value)}
          />
        ))}
      </View>
      <Field
        label="Description"
        value={description}
        onChangeText={setDescription}
      />
      <Field
        label="Last known location"
        value={location}
        onChangeText={setLocation}
      />
      <Field
        label="Contact method (visible on your report)"
        value={contact}
        onChangeText={setContact}
      />
      <Button
        title="Publish report"
        busy={busy}
        disabled={!description.trim() || !location.trim() || !contact.trim()}
        onPress={async () => {
          setBusy(true);
          try {
            await request('/lost-found/' + kind, {
              method: 'POST',
              body: JSON.stringify({
                description,
                location,
                contact_method: contact,
                date_time: new Date().toISOString(),
              }),
            });
            setDescription('');
            setError('Report published.');
            await load();
          } catch (e) {
            setError(
              e instanceof Error ? e.message : 'Could not publish report.',
            );
          } finally {
            setBusy(false);
          }
        }}
      />
      <Text style={ui.heading}>Recent reports</Text>
      {items.map(item => (
        <View key={item.id} style={ui.card}>
          <Text style={ui.eyebrow}>{item.item_type}</Text>
          <Text style={ui.body}>{item.description}</Text>
          <Text style={ui.body}>{item.location}</Text>
        </View>
      ))}
    </Page>
  );
}
