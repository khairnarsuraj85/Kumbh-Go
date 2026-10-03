import React, { useEffect, useState } from 'react';
import { DateField } from '../../../shared/components/DateField';
import { Linking, Text, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { MapPin } from 'lucide-react-native';
import { RootNavigation, RootParams } from '../../../navigation/root-types';
import { request } from '../../../core/api/api-client';
import { DiscoveryItem } from '../../../core/types/api';
import {
  Page,
  Heading,
  Button,
  Field,
  Message,
  Tile,
  useKit,
} from '../../../shared/components/Kit';
export function DirectoryScreen() {
  const nav = useNavigation<RootNavigation>();
  const { params } = useRoute<RouteProp<RootParams, 'Directory'>>();
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const load = async (next = 1) => {
    setBusy(true);
    setMessage('');
    try {
      const r = await request<DiscoveryItem[]>(
        '/' +
          params.category +
          '?page=' +
          next +
          '&q=' +
          encodeURIComponent(search),
      );
      setItems(current => (next === 1 ? r.data : [...current, ...r.data]));
      setPage(next);
      setMore(next < (r.pagination?.total_pages || 1));
      if (!r.data.length && next === 1)
        setMessage('No places found. Try a different search.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load places.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, [params.category]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page back={() => nav.goBack()}>
      <Heading eyebrow="EXPLORE AT YOUR PACE" title={params.title} />
      <Field
        label="Search this category"
        value={search}
        onChangeText={setSearch}
        onSubmitEditing={() => load()}
      />
      <Button title="Search" busy={busy} onPress={() => load()} />
      <Message text={message} />
      {items.map(item => (
        <Tile
          key={item.id}
          icon={MapPin}
          title={item.name || item.route_name || item.title || 'Local service'}
          description={item.address || item.description}
          onPress={() =>
            nav.navigate('Detail', {
              category:
                params.category === 'places/nearby'
                  ? 'places'
                  : params.category,
              id: item.id,
            })
          }
        />
      ))}
      {more && (
        <Button
          quiet
          title="Load more"
          busy={busy}
          onPress={() => load(page + 1)}
        />
      )}
    </Page>
  );
}
export function DetailScreen() {
  const { ui } = useKit();

  const nav = useNavigation<RootNavigation>();
  const { params } = useRoute<RouteProp<RootParams, 'Detail'>>();
  const [item, setItem] = useState<DiscoveryItem>();
  const [extra, setExtra] = useState<DiscoveryItem[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [room, setRoom] = useState('');
  const [serviceMessage, setServiceMessage] = useState('');
  const load = async () => {
    setBusy(true);
    try {
      setItem(
        (await request<DiscoveryItem>('/' + params.category + '/' + params.id))
          .data,
      );
      if (['hotels', 'restaurants'].includes(params.category))
        setExtra(
          (
            await request<DiscoveryItem[]>(
              '/' +
                params.category +
                '/' +
                params.id +
                (params.category === 'hotels' ? '/rooms' : '/menu'),
            )
          ).data,
        );
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load this place.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, [params.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const action = async (kind: 'save' | 'book') => {
    setBusy(true);
    try {
      const type = (
        {
          hotels: 'hotel',
          restaurants: 'restaurant',
          places: 'place',
          parking: 'parking',
        } as Record<string, string>
      )[params.category];
      if (kind === 'save') {
        await request('/users/me/saved-places', {
          method: 'POST',
          body: JSON.stringify({ place_id: params.id, place_type: type }),
        });
        setMessage('Place saved.');
      } else {
        if (!start || !end)
          throw new Error('Enter start and end times, including timezone.');
        await request('/bookings', {
          method: 'POST',
          body: JSON.stringify({
            service_type: type,
            service_id: type === 'hotel' ? room : params.id,
            start_time: start,
            end_time: end,
            metadata:
              type === 'hotel'
                ? { room_id: room, quantity: 1 }
                : { vehicle_type: 'car' },
          }),
        });
        setMessage('Booking requested. View its status in My bookings.');
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title={item?.name || item?.route_name || item?.title || 'Place details'}
        subtitle={item?.address}
      />
      <Message text={message} />
      {item ? (
        <>
          <Text style={ui.body}>{item.description}</Text>
          {params.category === 'partner-services' &&
            ['CAB', 'OTHER'].includes(String(item.partner_type)) && (
              <View style={ui.card}>
                <Text style={ui.heading}>Contact this partner</Text>
                <Text style={ui.body}>
                  Describe your request. The partner will confirm price and
                  availability separately.
                </Text>
                <Field
                  label="Your request"
                  value={serviceMessage}
                  onChangeText={setServiceMessage}
                />
                <Button
                  title={
                    item.available ? 'Send request' : 'Currently unavailable'
                  }
                  busy={busy}
                  disabled={!item.available || !serviceMessage.trim()}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      await request(
                        '/partner-services/' + item.id + '/requests',
                        {
                          method: 'POST',
                          body: JSON.stringify({ message: serviceMessage }),
                        },
                      );
                      setServiceMessage('');
                      setMessage('Request sent. Follow it in My bookings.');
                    } catch (e) {
                      setMessage(
                        e instanceof Error
                          ? e.message
                          : 'Could not send request.',
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </View>
            )}
          {typeof item.phone === 'string' && (
            <Button
              quiet
              title={'Call ' + item.phone}
              onPress={() => {
                Linking.openURL('tel:' + item.phone).catch(() =>
                  setMessage('Could not open the dialler.'),
                );
              }}
            />
          )}
          {typeof item.latitude === 'number' &&
            typeof item.longitude === 'number' && (
              <Button
                quiet
                title="Open map & directions"
                onPress={() => {
                  Linking.openURL(
                    'https://www.google.com/maps/search/?api=1&query=' +
                      item.latitude +
                      ',' +
                      item.longitude,
                  ).catch(() => setMessage('Could not open maps.'));
                }}
              />
            )}
          {['hotels', 'restaurants', 'parking', 'places'].includes(
            params.category,
          ) && (
            <Button
              quiet
              title="Save this place"
              busy={busy}
              onPress={() => action('save')}
            />
          )}
          {extra.map(entry => (
            <View key={entry.id} style={ui.card}>
              <Text style={ui.heading}>{entry.name}</Text>
              <Text style={ui.body}>{entry.description}</Text>
              {entry.price !== undefined && (
                <Text style={ui.body}>₹{String(entry.price)}</Text>
              )}
              {params.category === 'hotels' && (
                <Button
                  quiet
                  title={
                    room === entry.id ? 'Room selected' : 'Choose this room'
                  }
                  onPress={() => setRoom(entry.id)}
                />
              )}
            </View>
          ))}
          {['hotels', 'parking'].includes(params.category) && (
            <View style={ui.card}>
              <Text style={ui.heading}>Request a booking</Text>
              <Text style={ui.body}>
                Confirmed only after availability is checked. Choose the start
                and end of your visit.
              </Text>
              <DateField
                label="Start date & time"
                value={start}
                onChange={setStart}
              />
              <DateField
                label="End date & time"
                value={end}
                onChange={setEnd}
              />
              <Button
                title="Request booking"
                busy={busy}
                disabled={params.category === 'hotels' && !room}
                onPress={() => action('book')}
              />
            </View>
          )}
        </>
      ) : (
        <Button title="Retry" busy={busy} onPress={load} />
      )}
    </Page>
  );
}
