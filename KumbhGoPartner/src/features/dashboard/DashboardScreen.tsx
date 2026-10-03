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
  useKit,
} from '../../shared/components/Kit';
export function DashboardScreen() {
  const { palette, ui } = useKit();

  const nav = useNavigation<BottomTabNavigationProp<PartnerTabParamList>>();
  const { profile, catalog, refresh } = useWorkspace();
  if (!profile) return null;
  const role = catalog?.roles.find(item => item.type === profile.partner_type);
  const subscription = profile.access.subscription;
  return (
    <Page>
      <BrandLogo />
      <Text style={ui.eyebrow}>
        KUMBHGO PARTNER · {role?.label.toUpperCase()}
      </Text>
      <Heading
        title={'Welcome, ' + profile.common.full_name}
        subtitle={String(profile.common.business_name)}
      />
      <View style={[ui.card, { backgroundColor: palette.light }]}>
        <View style={ui.row}>
          <ShieldCheck color={palette.green} />
          <Text style={ui.heading}>Verified partner</Text>
        </View>
        <Text style={ui.body}>
          {subscription.status} · until{' '}
          {subscription.valid_until
            ? new Date(subscription.valid_until).toLocaleDateString()
            : '—'}
        </Text>
        <Text style={ui.body}>
          ₹{subscription.plan.monthly_price_minor / 100}/month after your{' '}
          {subscription.plan.trial_days}-day trial.
        </Text>
      </View>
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
