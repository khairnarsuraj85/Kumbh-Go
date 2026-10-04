import { AppearanceSettings } from '../../shared/components/AppearanceSettings';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSession } from '../../app/providers/SessionProvider';
import { useLanguage } from '../../app/providers/LanguageProvider';
import { updateProfile } from './api/profile-api';
import {
  listSavedPlaces,
  removeSavedPlace,
} from '../saved-places/api/saved-places-api';
import { cancelBooking, listBookings } from '../bookings/api/bookings-api';
import { listNotifications } from '../notifications/api/notifications-api';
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
  const { language, setLanguage, t } = useLanguage();
  const section = params?.section || 'profile';
  const [name, setName] = useState(user?.name || '');
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    if (section === 'profile') return;
    setBusy(true);
    try {
      const result =
        section === 'saved'
          ? await listSavedPlaces()
          : section === 'bookings'
            ? await listBookings()
            : await listNotifications();
      setItems(result.data);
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
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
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
            ? t('Your account')
            : section === 'saved'
              ? t('Saved places')
              : section === 'bookings'
                ? t('My bookings')
                : t('Updates for you')
        }
      />
      <Message text={message} />
      {section === 'profile' ? (
        <>
          <AppearanceSettings />
          <Field label={t('Name')} value={name} onChangeText={setName} />
          {(['en-IN', 'hi-IN', 'mr-IN'] as const).map((value, index) => (
            <Choice
              key={value}
              label={t(['English', 'हिन्दी', 'मराठी'][index])}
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
                const r = await updateProfile({ name, language });
                signIn(r.data);
                setLanguage(language);
                setMessage(t('Profile saved.'));
              } catch (e) {
                setMessage(
                  e instanceof Error ? e.message : t('Could not save profile.'),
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
              title={t('My ' + value)}
              onPress={() => nav.push('Account', { section: value })}
            />
          ))}
          <Button
            quiet
              title={t('Sign out')}
            onPress={() => {
              signOut().catch(e => setMessage(e.message));
            }}
          />
        </>
      ) : (
        <>
          {!items.length && !busy && (
            <Text style={ui.body}>{t('Nothing here yet.')}</Text>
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
                    title={t('View place')}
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
                    title={t('Remove')}
                    onPress={() =>
                      act(() => removeSavedPlace(String(item.place_id)))
                    }
                  />
                </>
              ) : section === 'bookings' &&
                ['pending', 'confirmed'].includes(String(item.status)) ? (
                <Button
                  quiet
                  title={t('Cancel booking')}
                  busy={busy}
                  onPress={() => act(() => cancelBooking(String(item.id)))}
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
