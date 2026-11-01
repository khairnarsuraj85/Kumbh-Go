import { BrandLogo } from '../../shared/components/BrandLogo';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import {
  ArrowRight,
  Bell,
  Bookmark,
  Bus,
  Car,
  Compass,
  MapPin,
  ParkingCircle,
  Utensils,
  BedDouble,
  Landmark,
  UserRoundCheck,
  UserRound,
} from 'lucide-react-native';
import { RootNavigation } from '../../navigation/root-types';
import { useSession } from '../../app/providers/SessionProvider';
import { useLanguage } from '../../app/providers/LanguageProvider';
import { listUpdates } from '../kumbh/api/kumbh-api';
import { KumbhUpdate } from '../kumbh/api/kumbh-api';
import {
  Page,
  Button,
  Tile,
  CategoryTile,
  SearchEntry,
  SectionHeader,
  Message,
  useKit,
} from '../../shared/components/Kit';
import { SacredMotionScene } from '../../shared/components/SacredMotionScene';

const styles = StyleSheet.create({
  heroCard: {
    minHeight: 260,
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
  },
  heroScene: {
    position: 'absolute',
    top: 24,
    right: -42,
    opacity: 0.76,
  },
  heroCopy: { maxWidth: '76%', gap: 8 },
  heroTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 31,
    lineHeight: 38,
    maxWidth: '76%',
  },
  heroSubtitle: { opacity: 0.88, maxWidth: '76%' },
  heroAction: {
    alignSelf: 'flex-start',
    minHeight: 46,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 16,
  },
  heroActionText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
  },
});

export function HomeScreen() {
  const { palette, ui } = useKit();

  const nav = useNavigation<RootNavigation>();
  const isFocused = useIsFocused();
  const { user } = useSession();
  const { t } = useLanguage();
  const [updates, setUpdates] = useState<KumbhUpdate[]>([]);
  const [message, setMessage] = useState('');
  const [updatesBusy, setUpdatesBusy] = useState(true);
  useEffect(() => {
    let active = true;
    listUpdates(3)
      .then(r => {
        if (active) setUpdates(r.data);
      })
      .catch(e => {
        if (active) setMessage(e.message);
      })
      .finally(() => {
        if (active) setUpdatesBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const welcome = t('Every journey begins\nwith a little faith.');
  return (
    <Page>
      <View style={ui.row}>
        <BrandLogo size={56} />
        <View style={ui.grow}>
          <Text style={ui.eyebrow}>{t('KUMBHGO')}</Text>
          <View style={ui.row}>
            <MapPin size={14} color={palette.orange} />
            <Text style={ui.body}>{t('Nashik · Trimbakeshwar')}</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Notifications')}
          style={ui.iconButton}
          onPress={() => nav.navigate('Account', { section: 'notifications' })}
        >
          <Bell color={palette.ink} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Profile')}
          style={ui.iconButton}
          onPress={() => nav.navigate('Account', { section: 'profile' })}
        >
          <UserRound color={palette.ink} />
        </Pressable>
      </View>
      <View style={[ui.card, ui.hero, styles.heroCard]}>
        <View style={styles.heroScene}>
          <SacredMotionScene active={isFocused} size={202} />
        </View>
        <Text style={[ui.eyebrow, ui.inverse]}>
          {t('WELCOME, {name}', { name: user?.name.toUpperCase() || '' })}
        </Text>
        <View style={styles.heroCopy}>
          <Text accessibilityRole="header" style={[styles.heroTitle, { color: palette.onHero }]}>
            {welcome}
          </Text>
          <Text style={[ui.body, styles.heroSubtitle, { color: palette.onHero }]}>
            {t('Find your way to sacred moments and everyday essentials.')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Explore nearby')}
          onPress={() => nav.navigate('Main', { screen: 'Explore' })}
          style={({ pressed }) => [styles.heroAction, pressed && ui.pressed]}
        >
          <Text style={[styles.heroActionText, { color: palette.onHero }]}>{t('Explore nearby')}</Text>
          <ArrowRight color={palette.onHero} size={18} />
        </Pressable>
      </View>
      <SearchEntry
        label={t('Search food, stays, transport and places')}
        onPress={() => nav.navigate('Main', { screen: 'Explore' })}
      />
      <Tile
        icon={Compass}
        title={t('Plan your pilgrimage')}
        description={t('Arrival, transport, stay, food & places — bring your journey together.')}
        onPress={() => nav.navigate('Journey')}
      />
      <SectionHeader title={t('What do you need?')} />
      <View style={ui.wrap}>
        {[
          { title: 'Food', category: 'restaurants', icon: Utensils },
          { title: 'Stay', category: 'hotels', icon: BedDouble },
          { title: 'Parking', category: 'parking', icon: ParkingCircle },
          { title: 'Bus routes', category: 'bus/routes', icon: Bus },
          { title: 'Tourist guides', category: 'guides', icon: UserRoundCheck },
          { title: 'Places to explore', category: 'places/nearby', icon: Landmark },
          { title: 'Cabs & local partners', category: 'partner-services', icon: Car },
        ].map(item => (
          <CategoryTile
            key={item.title}
            title={item.title}
            icon={item.icon}
            onPress={() =>
              nav.navigate('Directory', {
                category: item.category,
                title: t(item.title),
              })
            }
          />
        ))}
      </View>
      <View style={ui.row}>
        <View style={ui.grow}>
          <Button
            quiet
            title={t('Find an auto')}
            onPress={() => nav.navigate('Ride')}
          />
        </View>
        <Car color={palette.orange} />
      </View>
      <Tile
        icon={Bookmark}
        title={t('Your saved places')}
        description={t('Keep the places you want to come back to.')}
        onPress={() => nav.navigate('Account', { section: 'saved' })}
      />
      <SectionHeader title={t('Around the Kumbh')} />
      <Message text={message} />
      {updates.length
        ? updates.map(update => (
            <View key={update.id} style={ui.card}>
              <Text style={ui.eyebrow}>{t('LATEST UPDATE')}</Text>
              <Text style={ui.heading}>{update.title}</Text>
              <Text style={ui.body}>{update.description}</Text>
            </View>
          ))
        : updatesBusy ? (
            <ActivityIndicator accessibilityLabel={t('Loading updates')} color={palette.orange} />
          ) : !message && (
            <Text style={ui.body}>{t('Published updates will appear here.')}</Text>
          )}
    </Page>
  );
}
