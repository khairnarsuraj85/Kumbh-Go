import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { MapPin } from 'lucide-react-native';
import { RootNavigation } from '../../../navigation/root-types';
import { DiscoveryItem } from '../../../core/types/api';
import { search as searchPlaces } from '../api/search-api';
import { useLanguage } from '../../../app/providers/LanguageProvider';
import {
  Page,
  Heading,
  SearchField,
  SectionHeader,
  Button,
  Tile,
  Message,
  useKit,
} from '../../../shared/components/Kit';
export function ExploreScreen() {
  const nav = useNavigation<RootNavigation>();
  const { t } = useLanguage();
  const { ui } = useKit();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<(DiscoveryItem & { group: string })[]>(
    [],
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const runSearch = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await searchPlaces({ q: query.trim() });
      const rows = Object.entries(r.data).flatMap(([group, items]) =>
        items.map(item => ({ ...item, group })),
      );
      setResults(rows);
      setHasSearched(true);
    } catch (e) {
      setHasSearched(true);
      setResults([]);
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
      <SearchField
        accessibilityLabel="What are you looking for?"
        placeholder="Food, hotel, temple…"
        value={query}
        onChangeText={value => {
          setQuery(value);
          setResults([]);
          setError('');
          setHasSearched(false);
        }}
        onSubmitEditing={runSearch}
      />
      <Button
        title={t('Search')}
        busy={busy}
        disabled={!query.trim()}
        onPress={runSearch}
      />
      <Message text={error} />
      {hasSearched && !busy && !error && results.length === 0 && (
        <View style={[ui.card, ui.cardSoft]}>
          <Text style={ui.body}>{t('No matches yet. Try another search.')}</Text>
        </View>
      )}
      {results.length > 0 && <SectionHeader title={t('Search results')} />}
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
