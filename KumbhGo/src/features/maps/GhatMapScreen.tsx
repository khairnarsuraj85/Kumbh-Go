import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MapPin } from 'lucide-react-native';
import { listNearbyGhats } from '../discovery/api/discovery-api';
import { useLanguage } from '../../app/providers/LanguageProvider';
import { DiscoveryItem } from '../../core/types/api';
import { GoogleMapsConfiguredContext } from '../../core/config/native-map-config';
import {
  Page,
  Heading,
  Tile,
  Message,
  Button,
  useKit,
} from '../../shared/components/Kit';

const NASHIK_REGION = {
  latitude: 19.9975,
  longitude: 73.7898,
  latitudeDelta: 0.09,
  longitudeDelta: 0.09,
};
const MAP_PADDING = { top: 24, right: 24, bottom: 24, left: 24 };
const GOOGLE_GHATS_URL =
  'https://www.google.com/maps/search/?api=1&query=ghats%20Nashik%20Trimbakeshwar';
type LocatedGhat = DiscoveryItem & { latitude: number; longitude: number };

function hasCoordinates(item: DiscoveryItem): item is LocatedGhat {
  return (
    typeof item.latitude === 'number' &&
    Number.isFinite(item.latitude) &&
    Math.abs(item.latitude) <= 90 &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.longitude) &&
    Math.abs(item.longitude) <= 180
  );
}

const styles = StyleSheet.create({
  mapFrame: { overflow: 'hidden' },
  map: StyleSheet.absoluteFill,
});

export function GhatMapScreen() {
  const { ui, scheme, palette } = useKit();
  const { t } = useLanguage();
  const configured = useContext(GoogleMapsConfiguredContext);
  const map = useRef<MapView>(null);
  const requestId = useRef(0);
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [mapLayout, setMapLayout] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapSlow, setMapSlow] = useState(false);
  const [mapVersion, setMapVersion] = useState(0);
  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    try {
      const r = await listNearbyGhats();
      if (currentRequest !== requestId.current) return;
      setItems(r.data);
      setError('');
    } catch (e) {
      if (currentRequest === requestId.current)
        setError(e instanceof Error ? e.message : t('Could not load ghats.'));
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [t]);
  useEffect(() => {
    load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const locations = useMemo(() => items.filter(hasCoordinates), [items]);
  useEffect(() => {
    // Android requires both a laid-out map and onMapReady before fitting bounds.
    if (!mapReady || !mapLayout || !locations.length) return;
    if (locations.length === 1) {
      map.current?.animateToRegion(
        {
          latitude: locations[0].latitude,
          longitude: locations[0].longitude,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        },
        0,
      );
    } else {
      map.current?.fitToCoordinates(
        locations.map(item => ({
          latitude: item.latitude,
          longitude: item.longitude,
        })),
        { edgePadding: MAP_PADDING, animated: false },
      );
    }
  }, [locations, mapLayout, mapReady]);
  useEffect(() => {
    if (!configured || mapLoaded) return;
    // Readiness does not prove Google's tiles loaded or the key was authorized.
    const timer = setTimeout(() => setMapSlow(true), 15000);
    return () => clearTimeout(timer);
  }, [configured, mapLoaded, mapVersion]);

  const openMap = useCallback(
    (url: string) => {
      Linking.openURL(url).catch(() => setError(t('Unable to open maps.')));
    },
    [t],
  );
  const openDirections = (item: LocatedGhat) =>
    openMap(
      'https://www.google.com/maps/dir/?api=1&destination=' +
        encodeURIComponent(`${item.latitude},${item.longitude}`),
    );

  return (
    <Page>
      <Heading
        eyebrow={t('ALONG THE SACRED RIVER')}
        title={t('Ghat map')}
        subtitle={t(
          'Explore published ghats on Google Maps. Tap a marker or choose a location below for directions.',
        )}
      />
      {configured ? (
        <View style={[ui.mapView, styles.mapFrame]}>
          <MapView
            key={mapVersion}
            ref={map}
            provider={PROVIDER_GOOGLE}
            initialRegion={NASHIK_REGION}
            style={styles.map}
            userInterfaceStyle={scheme}
            mapPadding={MAP_PADDING}
            showsUserLocation={false}
            showsMyLocationButton={false}
            toolbarEnabled={false}
            onLayout={() => setMapLayout(true)}
            onMapReady={() => setMapReady(true)}
            onMapLoaded={() => {
              setMapLoaded(true);
              setMapSlow(false);
            }}
          >
            {locations.map(item => (
              <Marker
                key={item.id}
                identifier={item.id}
                coordinate={{
                  latitude: item.latitude,
                  longitude: item.longitude,
                }}
                title={item.name || t('Ghat')}
                description={[item.address, t('Tap for directions')]
                  .filter(Boolean)
                  .join('\n')}
                pinColor={palette.orange}
                onCalloutPress={() => openDirections(item)}
              />
            ))}
          </MapView>
        </View>
      ) : (
        <View style={ui.card}>
          <Text style={ui.body}>
            {t(
              'Google Maps is unavailable here. You can still open directions below.',
            )}
          </Text>
        </View>
      )}
      {configured && !mapLoaded && !mapSlow && (
        <View style={ui.row}>
          <ActivityIndicator color={palette.orange} />
          <Text style={ui.body}>{t('Loading Google Maps…')}</Text>
        </View>
      )}
      {mapSlow && (
        <View style={ui.card}>
          <Text style={ui.body}>
            {t(
              'Google Maps is taking longer to load. Check your connection or open directions below.',
            )}
          </Text>
          <Button
            quiet
            title={t('Retry map')}
            onPress={() => {
              setMapReady(false);
              setMapLayout(false);
              setMapLoaded(false);
              setMapSlow(false);
              setMapVersion(value => value + 1);
            }}
          />
        </View>
      )}
      <Button
        quiet
        title={t('Open Google Maps')}
        onPress={() => openMap(GOOGLE_GHATS_URL)}
      />
      <Message text={error} />
      {loading && (
        <ActivityIndicator
          accessibilityLabel={t('Loading ghats')}
          color={palette.orange}
        />
      )}
      {items.map(item =>
        hasCoordinates(item) ? (
          <Tile
            key={item.id}
            icon={MapPin}
            title={item.name || t('Ghat')}
            description={item.address}
            onPress={() => openDirections(item)}
          />
        ) : (
          <View key={item.id} style={ui.card}>
            <Text style={ui.heading}>{item.name || t('Ghat')}</Text>
            {item.address ? <Text style={ui.body}>{item.address}</Text> : null}
            <Text style={ui.caption}>
              {t('Location coordinates are unavailable.')}
            </Text>
          </View>
        ),
      )}
      {!loading && !items.length && !error && (
        <Text style={ui.body}>
          {t('Published ghat locations will appear here.')}
        </Text>
      )}
      <Button
        quiet
        title={t('Refresh locations')}
        busy={loading}
        onPress={load}
      />
    </Page>
  );
}
