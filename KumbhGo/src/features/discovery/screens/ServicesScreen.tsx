import React from 'react';
import { useNavigation } from '@react-navigation/native';
import {
  BedDouble,
  Utensils,
  ParkingCircle,
  Bus,
  Car,
  Compass,
  UserRound,
} from 'lucide-react-native';
import { RootNavigation } from '../../../navigation/root-types';
import { useLanguage } from '../../../app/providers/LanguageProvider';
import { Page, Heading, Tile } from '../../../shared/components/Kit';
export function ServicesScreen() {
  const nav = useNavigation<RootNavigation>();
  const { t } = useLanguage();
  return (
    <Page>
      <Heading
        eyebrow={t('EVERYDAY ESSENTIALS')}
        title={t('A smoother journey')}
        subtitle={t('Find local services around Nashik and Trimbakeshwar.')}
      />
      {[
        {
          title: t('Food & restaurants'),
          category: 'restaurants',
          icon: Utensils,
        },
        { title: t('Hotels & stays'), category: 'hotels', icon: BedDouble },
        { title: t('Tourist guides & experiences'), category: 'guides', icon: UserRound },
        { title: t('Parking'), category: 'parking', icon: ParkingCircle },
        { title: t('Bus routes'), category: 'bus/routes', icon: Bus },
        { title: t('Bus operator schedules'), category: 'bus/partner-routes', icon: Bus },
        {
          title: t('Places to explore'),
          category: 'places/nearby',
          icon: Compass,
        },
        {title: t('Cabs, buses & local partners'), category: 'partner-services', icon: Car},
      ].map(item => (
        <Tile
          key={item.title}
          title={item.title}
          icon={item.icon}
          onPress={() =>
            nav.navigate('Directory', {
              title: item.title,
              category: item.category,
            })
          }
        />
      ))}
      <Tile
        title={t('Auto rickshaw')}
        icon={Car}
        onPress={() => nav.navigate('Ride')}
      />
    </Page>
  );
}
