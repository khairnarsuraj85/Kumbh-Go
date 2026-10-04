import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { MapPin } from 'lucide-react-native';
import { RootNavigation } from '../../../navigation/root-types';
import { DiscoveryItem } from '../../../core/types/api';
import { search as searchPlaces } from '../api/search-api';
import { useLanguage } from '../../../app/providers/LanguageProvider';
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
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<(DiscoveryItem & { group: string })[]>(
    [],
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const runSearch = async () => {
    setBusy(true);
    try {
      const r = await searchPlaces({ q: query.trim() });
      const rows = Object.entries(r.data).flatMap(([group, items]) =>
        items.map(item => ({ ...item, group })),
      );
      setResults(rows);
      setError(rows.length ? '' : t('No matches yet. Try another search.'));
    } catch (e) {
        setError(e instanceof Error ? e.message : t('Search is unavailable.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page>
      <Heading
        eyebrow={t('FOLLOW YOUR CURIOSITY')}
        title={t('Explore Nashik')}
        subtitle={t('Sacred places, local food, restful stays and everything in between.')}
      />
      <Field
        label={t('What are you looking for?')}
        placeholder={t('Food, hotel, temple…')}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={runSearch}
      />
      <Button
        title={t('Search')}
        busy={busy}
        disabled={!query.trim()}
        onPress={runSearch}
      />
      <Message text={error} />
      {results.map(item => (
        <Tile
          key={item.group + item.id}
          icon={MapPin}
          title={item.name || item.route_name || item.title || t('Place')}
          description={item.address}
          onPress={() =>
            nav.navigate('Detail', { category: item.group === 'bus_routes' ? 'bus/routes' : item.group, id: item.id })
          }
        />
      ))}
    </Page>
  );
}
