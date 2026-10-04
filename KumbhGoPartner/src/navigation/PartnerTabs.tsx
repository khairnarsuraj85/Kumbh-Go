import React from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  Home,
  CalendarDays,
  Store,
  Bell,
  UserRound,
} from 'lucide-react-native';
import { DashboardScreen } from '../features/dashboard/DashboardScreen';
import { BookingsScreen } from '../features/bookings/screens/BookingsScreen';
import { ServicesScreen } from '../features/services/screens/ServicesScreen';
import { NotificationsScreen } from '../features/notifications/screens/NotificationsScreen';
import { ProfileScreen } from '../features/profile/screens/ProfileScreen';
import { PartnerTabParamList } from './navigation-types';
import { useKit } from '../shared/components/Kit';
import { fonts } from '../core/theme/theme';
import { useLanguage } from '../core/i18n/LanguageProvider';
const Tabs = createBottomTabNavigator<PartnerTabParamList>();
const icons = {
  Dashboard: Home,
  Bookings: CalendarDays,
  Services: Store,
  Notifications: Bell,
  Profile: UserRound,
};
const tabIcons = Object.fromEntries(
  Object.entries(icons).map(([name, Icon]) => [
    name,
    ({ color, size }: { color: string; size: number }) => (
      <Icon color={color} size={size} />
    ),
  ]),
);
export function PartnerTabs() {
  const { palette } = useKit();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarLabel: t(route.name),
        tabBarActiveTintColor: palette.orange,
        tabBarInactiveTintColor: palette.muted,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.line,
          height: Math.max(60, 40 + 16 * fontScale) + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 6,
        },
        tabBarIcon: tabIcons[route.name],
      })}
    >
      <Tabs.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{ tabBarLabel: t('Home') }}
      />
      <Tabs.Screen name="Bookings" component={BookingsScreen} />
      <Tabs.Screen name="Services" component={ServicesScreen} />
      <Tabs.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ tabBarLabel: t('Updates') }}
      />
      <Tabs.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarLabel: t('Account') }}
      />
    </Tabs.Navigator>
  );
}
