import { AppearanceSettings } from '../../shared/components/AppearanceSettings';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { request } from '../../core/api/api-client';
import { useSession } from '../../app/providers/SessionProvider';
import { RootNavigation, RootParams } from '../../navigation/root-types';
import {
  Page,
  Heading,
  Field,
  Button,
  Choice,
  Message,
  useKit,
} from '../../shared/components/Kit';
export function AccountScreen() {
  const { ui } = useKit();

  const nav = useNavigation<RootNavigation>();
  const { params } = useRoute<RouteProp<RootParams, 'Account'>>();
  const { user, signIn, signOut } = useSession();
  const section = params?.section || 'profile';
  const [name, setName] = useState(user?.name || '');
  const [language, setLanguage] = useState(user?.language || 'en-IN');
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const paths = {
    saved: '/users/me/saved-places',
    bookings: '/bookings',
    notifications: '/notifications',
  };
  const load = async () => {
    if (section === 'profile') return;
    setBusy(true);
    try {
      setItems((await request<Record<string, unknown>[]>(paths[section])).data);
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load your items.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (path: string, method: string, body?: unknown) => {
    setBusy(true);
    try {
      await request(path, {
        method,
        body: body ? JSON.stringify(body) : undefined,
      });
      await load();
      setMessage('Updated.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title={
          section === 'profile'
            ? 'Your account'
            : section === 'saved'
              ? 'Saved places'
              : section === 'bookings'
                ? 'My bookings'
                : 'Updates for you'
        }
      />
      <Message text={message} />
      {section === 'profile' ? (
        <>
          <AppearanceSettings />
          <Field label="Name" value={name} onChangeText={setName} />
          {(['en-IN', 'hi-IN', 'mr-IN'] as const).map((value, index) => (
            <Choice
              key={value}
              label={['English', 'हिन्दी', 'मराठी'][index]}
              selected={language === value}
              onPress={() => setLanguage(value)}
            />
          ))}
          <Button
            title="Save profile"
            busy={busy}
            onPress={async () => {
              setBusy(true);
              try {
                const r = await request<NonNullable<typeof user>>('/users/me', {
                  method: 'PATCH',
                  body: JSON.stringify({ name, language }),
                });
                signIn(r.data);
                setMessage('Profile saved.');
              } catch (e) {
                setMessage(
                  e instanceof Error ? e.message : 'Could not save profile.',
                );
              } finally {
                setBusy(false);
              }
            }}
          />
          {(['bookings', 'saved', 'notifications'] as const).map(value => (
            <Button
              key={value}
              quiet
              title={'My ' + value}
              onPress={() => nav.push('Account', { section: value })}
            />
          ))}
          <Button
            quiet
            title="Sign out"
            onPress={() => {
              signOut().catch(e => setMessage(e.message));
            }}
          />
        </>
      ) : (
        <>
          {!items.length && !busy && (
            <Text style={ui.body}>Nothing here yet.</Text>
          )}
          {items.map(item => (
            <View key={String(item.id)} style={ui.card}>
              <Text style={ui.heading}>
                {String(
                  item.title ||
                    item.service_type ||
                    item.place_type ||
                    'Update',
                )}
              </Text>
              <Text style={ui.body}>
                {String(
                  item.message || item.body || item.status || 'Saved for later',
                )}
              </Text>
              {section === 'saved' ? (
                <>
                  <Button
                    quiet
                    title="View place"
                    onPress={() =>
                      nav.navigate('Detail', {
                        category: (
                          {
                            restaurant: 'restaurants',
                            hotel: 'hotels',
                            parking: 'parking',
                            place: 'places',
                          } as Record<string, string>
                        )[String(item.place_type)],
                        id: String(item.place_id),
                      })
                    }
                  />
                  <Button
                    quiet
                    title="Remove"
                    onPress={() =>
                      act('/users/me/saved-places/' + item.place_id, 'DELETE')
                    }
                  />
                </>
              ) : section === 'bookings' &&
                ['pending', 'confirmed'].includes(String(item.status)) ? (
                <Button
                  quiet
                  title="Cancel booking"
                  busy={busy}
                  onPress={() =>
                    act('/bookings/' + item.id + '/cancel', 'POST')
                  }
                />
              ) : null}
            </View>
          ))}
          <Button quiet title="Refresh" busy={busy} onPress={load} />
        </>
      )}
    </Page>
  );
}
