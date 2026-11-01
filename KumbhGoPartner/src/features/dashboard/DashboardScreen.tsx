import { BrandLogo } from '../../shared/components/BrandLogo';
import React from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CalendarDays, ShieldCheck, Store } from 'lucide-react-native';
import { PartnerTabParamList } from '../../navigation/navigation-types';
import { useWorkspace } from '../../app/providers/PartnerWorkspaceProvider';
import {
  Page,
  Heading,
  Button,
  Tile,
  StatusBadge,
  statusToneFor,
  useKit,
} from '../../shared/components/Kit';
import { useLanguage } from '../../core/i18n/LanguageProvider';
import { TransportDashboard } from '../transport/screens/TransportDashboard';
import { HotelDashboardScreen } from '../hotel/screens/HotelDashboardScreen';
import { RestaurantDashboardScreen } from '../restaurant/screens/RestaurantDashboardScreen';
import { ParkingDashboardScreen } from '../parking/screens/ParkingDashboardScreen';
import { BusDashboardScreen } from '../transport/screens/BusDashboardScreen';
import { GuideDashboardScreen } from '../guide/screens/GuideDashboardScreen';
import { PartnerSubscriptionCard } from '../../shared/components/PartnerSubscriptionCard';
export function DashboardScreen() {
  const { ui } = useKit();

  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const { t } = useLanguage();
  const { profile, catalog, refresh, developmentPreview } = useWorkspace();
  if (!profile) return null;
  if (profile.partner_type === 'AUTO_RICKSHAW' || profile.partner_type === 'CAB')
    return <TransportDashboard />;
  if (profile.partner_type === 'HOTEL') return <HotelDashboardScreen />;
  if (profile.partner_type === 'RESTAURANT') return <RestaurantDashboardScreen />;
  if (profile.partner_type === 'PARKING') return <ParkingDashboardScreen />;
  if (profile.partner_type === 'BUS') return <BusDashboardScreen />;
  if (profile.partner_type === 'TOUR_GUIDE') return <GuideDashboardScreen />;
  const role = catalog?.roles.find(item => item.type === profile.partner_type);
  return (
    <Page>
      <BrandLogo />
      {developmentPreview && (
        <Text style={ui.eyebrow}>{t('DEVELOPMENT PREVIEW')}</Text>
      )}
      <Text style={ui.eyebrow}>
        {t('KUMBHGO PARTNER')} · {t(role?.label ?? '')}
      </Text>
      <Heading
        title={t('Welcome, ') + profile.common.full_name}
        subtitle={String(profile.common.business_name)}
      />
      <View style={ui.card}>
        <Text style={ui.eyebrow}>{t('BUSINESS STATUS')}</Text>
        <View style={ui.wrap}>
          <StatusBadge
            label={profile.verification_status.replace(/_/g, ' ')}
            tone={statusToneFor(profile.verification_status)}
          />
        </View>
      </View>
      <PartnerSubscriptionCard subscription={profile.access.subscription} />
      {role?.features.map(feature => (
        <Tile
          key={feature}
          title={feature}
          icon={
            feature.includes('Booking') || feature.includes('request')
              ? CalendarDays
              : Store
          }
          onPress={() =>
            nav.navigate(
              feature === 'Bookings' ||
                (feature === 'Ride requests' &&
                  profile.partner_type === 'CAB') ||
                feature === 'Requests'
                ? 'Bookings'
                : 'Services',
            )
          }
        />
      ))}
      <Tile
        icon={ShieldCheck}
        title="Membership & account"
        onPress={() => nav.navigate('Profile')}
      />
      <Button quiet title="Refresh workspace" onPress={refresh} />
    </Page>
  );
}
