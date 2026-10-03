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
import { request } from '../../core/api/api-client';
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
  const [updates, setUpdates] = useState<
    { id: string; title: string; description: string }[]
  >([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    request<typeof updates>('/kumbh/updates?limit=3')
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
  const welcome =
    user?.language === 'hi-IN'
      ? 'आपकी यात्रा,\nहमारा साथ।'
      : user?.language === 'mr-IN'
        ? 'तुमचा प्रवास,\nआमची साथ.'
        : 'Every journey begins\nwith a little faith.';
  return (
    <Page>
      <View style={ui.row}>
        <BrandLogo size={56} />
        <View style={ui.grow}>
          <Text style={ui.eyebrow}>KUMBHGO</Text>
          <View style={ui.row}>
            <MapPin size={14} color={palette.orange} />
            <Text style={ui.body}>Nashik · Trimbakeshwar</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={ui.iconButton}
          onPress={() => nav.navigate('Account', { section: 'notifications' })}
        >
          <Bell color={palette.ink} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Profile"
          style={ui.iconButton}
          onPress={() => nav.navigate('Account', { section: 'profile' })}
        >
          <UserRound color={palette.ink} />
        </Pressable>
      </View>
      <View style={[ui.card, ui.hero]}>
        <Text style={[ui.eyebrow, ui.inverse]}>
          WELCOME, {user?.name.toUpperCase()}
        </Text>
        <Heading
          inverse
          title={welcome}
          subtitle="Find your way to sacred moments and everyday essentials."
        />
        <View style={ui.row}>
          <Compass color={palette.onHero} size={39} strokeWidth={1.2} />
          <Text style={[ui.body, ui.grow, ui.inverse]}>
            A companion for your pilgrimage.
          </Text>
        </View>
      </View>
      <Tile
        icon={Compass}
        title="Search places & services"
        description="Food, stays, temples and more"
        onPress={() => nav.navigate('Main', { screen: 'Explore' })}
      />
      <Tile
        icon={Compass}
        title="Plan your pilgrimage"
        description="Arrival, transport, stay, food & places — bring your journey together."
        onPress={() => nav.navigate('Journey')}
      />
      <View style={ui.row}>
        <Text style={[ui.heading, ui.grow]}>What do you need?</Text>
        <ArrowRight color={palette.orange} />
      </View>
      <View style={ui.wrap}>
        {[
          { title: 'Food', category: 'restaurants', icon: Utensils },
          { title: 'Stay', category: 'hotels', icon: BedDouble },
          { title: 'Parking', category: 'parking', icon: ParkingCircle },
          { title: 'Bus routes', category: 'bus/routes', icon: Bus },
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
            title="Find an auto"
            onPress={() => nav.navigate('Ride')}
          />
        </View>
        <Car color={palette.orange} />
      </View>
      <Tile
        icon={Bookmark}
        title="Your saved places"
        description="Keep the places you want to come back to."
        onPress={() => nav.navigate('Account', { section: 'saved' })}
      />
      <Text style={ui.heading}>Around the Kumbh</Text>
      <Message text={message} />
      {updates.length
        ? updates.map(update => (
            <View key={update.id} style={ui.card}>
              <Text style={ui.eyebrow}>LATEST UPDATE</Text>
              <Text style={ui.heading}>{update.title}</Text>
              <Text style={ui.body}>{update.description}</Text>
            </View>
          ))
        : !message && (
            <Text style={ui.body}>Published updates will appear here.</Text>
          )}
    </Page>
  );
}
