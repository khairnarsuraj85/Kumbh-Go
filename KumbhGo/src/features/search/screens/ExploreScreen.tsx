import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { MapPin } from 'lucide-react-native';
import { RootNavigation } from '../../../navigation/root-types';
import { request } from '../../../core/api/api-client';
import { DiscoveryItem } from '../../../core/types/api';
import {
  Page,
  Heading,
  Field,
  Button,
  Tile,
  Message,
} from '../../../shared/components/Kit';
export function ExploreScreen() {
  const nav = useNavigation<RootNavigation>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<(DiscoveryItem & { group: string })[]>(
    [],
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const search = async () => {
    setBusy(true);
    try {
      const r = await request<Record<string, DiscoveryItem[]>>(
        '/search?q=' + encodeURIComponent(query.trim()),
      );
      const rows = Object.entries(r.data).flatMap(([group, items]) =>
        items.map(item => ({ ...item, group })),
      );
      setResults(rows);
      setError(rows.length ? '' : 'No matches yet. Try another search.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search is unavailable.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page>
      <Heading
        eyebrow="FOLLOW YOUR CURIOSITY"
        title="Explore Nashik"
        subtitle="Sacred places, local food, restful stays and everything in between."
      />
      <Field
        label="What are you looking for?"
        placeholder="Food, hotel, temple…"
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={search}
      />
      <Button
        title="Search"
        busy={busy}
        disabled={!query.trim()}
        onPress={search}
      />
      <Message text={error} />
      {results.map(item => (
        <Tile
          key={item.group + item.id}
          icon={MapPin}
          title={item.name || item.route_name || item.title || 'Place'}
          description={item.address}
          onPress={() =>
            nav.navigate('Detail', { category: item.group === 'bus_routes' ? 'bus/routes' : item.group, id: item.id })
          }
        />
      ))}
    </Page>
  );
}
