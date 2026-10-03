import React, { useEffect, useMemo, useState } from 'react';
import { WebView } from 'react-native-webview';
import { mapHtml } from './mapHtml';
import { Linking, Text } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { request } from '../../core/api/api-client';
import { DiscoveryItem } from '../../core/types/api';
import {
  Page,
  Heading,
  Tile,
  Message,
  Button,
  useKit,
} from '../../shared/components/Kit';
export function GhatMapScreen() {
  const { ui, scheme } = useKit();

  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const r = await request<DiscoveryItem[]>('/places/nearby?category=ghat');
      setItems(r.data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load ghats.');
    }
  };
  useEffect(() => {
    load();
  }, []);
  const source = useMemo(
    () => ({ html: mapHtml(items, scheme === 'dark') }),
    [items, scheme],
  );
  return (
    <Page>
      <Heading
        eyebrow="ALONG THE SACRED RIVER"
        title="Ghat map"
        subtitle="Choose a published ghat to open its location and directions in your map app."
      />
      <WebView
        source={source}
        originWhitelist={['about:blank']}
        applicationNameForUserAgent="KumbhGo/1.0 (+https://github.com/khairnarsuraj85/Kumbh-Mitra)"
        style={ui.mapView}
        scrollEnabled={false}
        onShouldStartLoadWithRequest={value => value.url === 'about:blank'}
        onError={() =>
          setError('Map unavailable. Use the places and directions below.')
        }
      />
      <Message text={error} />
      {items.map(item => (
        <Tile
          key={item.id}
          icon={MapPin}
          title={item.name || 'Ghat'}
          description={item.address}
          onPress={() => {
            if (
              typeof item.latitude === 'number' &&
              typeof item.longitude === 'number'
            )
              Linking.openURL(
                'https://www.google.com/maps/search/?api=1&query=' +
                  item.latitude +
                  ',' +
                  item.longitude,
              ).catch(() => setError('Unable to open maps.'));
          }}
        />
      ))}
      {!items.length && !error && (
        <Text style={ui.body}>Published ghat locations will appear here.</Text>
      )}
      <Button quiet title="Refresh locations" onPress={load} />
    </Page>
  );
}
