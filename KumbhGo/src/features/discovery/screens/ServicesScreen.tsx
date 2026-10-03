import React from 'react';
import { useNavigation } from '@react-navigation/native';
import {
  BedDouble,
  Utensils,
  ParkingCircle,
  Bus,
  Car,
  Compass,
} from 'lucide-react-native';
import { RootNavigation } from '../../../navigation/root-types';
import { Page, Heading, Tile } from '../../../shared/components/Kit';
export function ServicesScreen() {
  const nav = useNavigation<RootNavigation>();
  return (
    <Page>
      <Heading
        eyebrow="EVERYDAY ESSENTIALS"
        title="A smoother journey"
        subtitle="Find local services around Nashik and Trimbakeshwar."
      />
      {[
        {
          title: 'Food & restaurants',
          category: 'restaurants',
          icon: Utensils,
        },
        { title: 'Hotels & stays', category: 'hotels', icon: BedDouble },
        { title: 'Parking', category: 'parking', icon: ParkingCircle },
        { title: 'Bus routes', category: 'bus/routes', icon: Bus },
        {
          title: 'Places to explore',
          category: 'places/nearby',
          icon: Compass,
        },
        {title: 'Cabs, buses & local partners', category: 'partner-services', icon: Car},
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
        title="Auto rickshaw"
        icon={Car}
        onPress={() => nav.navigate('Ride')}
      />
    </Page>
  );
}
