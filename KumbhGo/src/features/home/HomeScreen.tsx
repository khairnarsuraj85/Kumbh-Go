import { BrandLogo } from '../../shared/components/BrandLogo';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  Bell,
  Bookmark,
  Bus,
  Car,
  Compass,
  MapPin,
  ParkingCircle,
  Utensils,
  BedDouble,
  UserRound,
  ArrowRight,
} from 'lucide-react-native';
import { RootNavigation } from '../../navigation/root-types';
import { useSession } from '../../app/providers/SessionProvider';
import { useLanguage } from '../../app/providers/LanguageProvider';
import { listUpdates } from '../kumbh/api/kumbh-api';
import { KumbhUpdate } from '../kumbh/api/kumbh-api';
import {
  Page,
  Heading,
  Button,
  Tile,
  Message,
  useKit,
} from '../../shared/components/Kit';
export function HomeScreen() {
  const { palette, ui } = useKit();

  const nav = useNavigation<RootNavigation>();
  const { user } = useSession();
  const { t } = useLanguage();
  const [updates, setUpdates] = useState<KumbhUpdate[]>([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    listUpdates(3)
      .then(r => {
        if (active) setUpdates(r.data);
      })
      .catch(e => {
        if (active) setMessage(e.message);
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
      <View style={[ui.card, ui.hero]}>
        <Text style={[ui.eyebrow, ui.inverse]}>
          {t('WELCOME, {name}', { name: user?.name.toUpperCase() || '' })}
        </Text>
        <Heading
          inverse
          title={welcome}
          subtitle={t('Find your way to sacred moments and everyday essentials.')}
        />
        <View style={ui.row}>
          <Compass color={palette.onHero} size={39} strokeWidth={1.2} />
          <Text style={[ui.body, ui.grow, ui.inverse]}>
            {t('A companion for your pilgrimage.')}
          </Text>
        </View>
      </View>
      <Tile
        icon={Compass}
        title={t('Search places & services')}
        description={t('Food, stays, temples and more')}
        onPress={() => nav.navigate('Main', { screen: 'Explore' })}
      />
      <Tile
        icon={Compass}
        title={t('Plan your pilgrimage')}
        description={t('Arrival, transport, stay, food & places — bring your journey together.')}
        onPress={() => nav.navigate('Journey')}
      />
      <View style={ui.row}>
        <Text style={[ui.heading, ui.grow]}>{t('What do you need?')}</Text>
        <ArrowRight color={palette.orange} />
      </View>
      <View style={ui.wrap}>
        {[
          { title: t('Food'), category: 'restaurants', icon: Utensils },
          { title: t('Stay'), category: 'hotels', icon: BedDouble },
          { title: t('Parking'), category: 'parking', icon: ParkingCircle },
          { title: t('Bus routes'), category: 'bus/routes', icon: Bus },
        ].map(item => (
          <Pressable
            key={item.title}
            accessibilityRole="button"
            onPress={() =>
              nav.navigate('Directory', {
                category: item.category,
                title: item.title,
              })
            }
            style={[ui.card, ui.serviceTile]}
          >
            <item.icon size={26} color={palette.orange} />
            <Text style={ui.heading}>{item.title}</Text>
          </Pressable>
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
      <Text style={ui.heading}>{t('Around the Kumbh')}</Text>
      <Message text={message} />
      {updates.length
        ? updates.map(update => (
            <View key={update.id} style={ui.card}>
              <Text style={ui.eyebrow}>{t('LATEST UPDATE')}</Text>
              <Text style={ui.heading}>{update.title}</Text>
              <Text style={ui.body}>{update.description}</Text>
            </View>
          ))
        : !message && (
            <Text style={ui.body}>{t('Published updates will appear here.')}</Text>
          )}
    </Page>
  );
}
