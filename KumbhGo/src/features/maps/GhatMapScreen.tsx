import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { WebView } from 'react-native-webview';
import { mapHtml } from './mapHtml';
import { Linking, Text } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { listNearbyGhats } from '../discovery/api/discovery-api';
import { useLanguage } from '../../app/providers/LanguageProvider';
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
  const { t } = useLanguage();

  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await listNearbyGhats();
      setItems(r.data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not load ghats.'));
    }
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);
  const source = useMemo(
    () => ({ html: mapHtml(items, scheme === 'dark') }),
    [items, scheme],
  );
  return (
    <Page>
      <Heading
        eyebrow={t('ALONG THE SACRED RIVER')}
        title={t('Ghat map')}
        subtitle={t('Choose a published ghat to open its location and directions in your map app.')}
      />
      <WebView
        source={source}
        originWhitelist={['about:blank']}
        applicationNameForUserAgent="KumbhGo/1.0 (+https://github.com/khairnarsuraj85/Kumbh-Mitra)"
        style={ui.mapView}
        scrollEnabled={false}
        onShouldStartLoadWithRequest={value => value.url === 'about:blank'}
        onError={() =>
          setError(t('Map unavailable. Use the places and directions below.'))
        }
      />
      <Message text={error} />
      {items.map(item => (
        <Tile
          key={item.id}
          icon={MapPin}
          title={item.name || t('Ghat')}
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
              ).catch(() => setError(t('Unable to open maps.')));
          }}
        />
      ))}
      {!items.length && !error && (
        <Text style={ui.body}>{t('Published ghat locations will appear here.')}</Text>
      )}
      <Button quiet title={t('Refresh locations')} onPress={load} />
    </Page>
  );
}
