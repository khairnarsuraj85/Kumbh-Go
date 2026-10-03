import React, { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LifeBuoy } from 'lucide-react-native';
import { RootNavigation } from '../../../navigation/root-types';
import { request } from '../../../core/api/api-client';
import {
  Page,
  Heading,
  Button,
  Tile,
  Message,
  useKit,
} from '../../../shared/components/Kit';
export function HelpScreen() {
  const { ui } = useKit();

  const nav = useNavigation<RootNavigation>();
  const [items, setItems] = useState<
    { id: string; name: string; phone: string; address: string }[]
  >([]);
  const [error, setError] = useState('');
  const load = async () => {
    try {
      setItems(
        (
          await request<
            { id: string; name: string; phone: string; address: string }[]
          >('/emergency')
        ).data,
      );
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load contacts.');
    }
  };
  useEffect(() => {
    load();
  }, []);
  return (
    <Page>
      <Heading
        eyebrow="HERE WHEN YOU NEED US"
        title="Help & support"
        subtitle="Find published contacts and reconnect with what matters."
      />
      <Tile
        icon={LifeBuoy}
        title="Lost & found"
        description="Browse reports or report a lost or found item."
        onPress={() => nav.navigate('LostFound')}
      />
      <Message text={error} />
      {items.map(item => (
        <View key={item.id} style={ui.card}>
          <Text style={ui.heading}>{item.name}</Text>
          <Text style={ui.body}>{item.address}</Text>
          <Button
            title={'Call ' + item.phone}
            onPress={() => {
              Linking.openURL('tel:' + item.phone).catch(() =>
                setError('Unable to open the dialler.'),
              );
            }}
          />
        </View>
      ))}
      {!items.length && !error && (
        <Text style={ui.body}>
          No emergency contacts have been published yet.
        </Text>
      )}
      <Button quiet title="Refresh contacts" onPress={load} />
    </Page>
  );
}
