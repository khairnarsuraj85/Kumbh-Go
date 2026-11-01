import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { typography } from '../core/theme/theme';
import { NavigationBar } from '@zoontek/react-native-navigation-bar';
import React from 'react';
import {
  ActivityIndicator,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, Map, Compass, Grid2X2, LifeBuoy } from 'lucide-react-native';
import { SessionProvider, useSession } from '../app/providers/SessionProvider';
import { useLanguage } from '../app/providers/LanguageProvider';
import { WelcomeAuthScreen } from '../features/auth/screens/WelcomeAuthScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { ExploreScreen } from '../features/search/screens/ExploreScreen';
import { ServicesScreen } from '../features/discovery/screens/ServicesScreen';
import {
  DirectoryScreen,
  DetailScreen,
} from '../features/discovery/screens/DirectoryScreen';
import { HelpScreen } from '../features/emergency/screens/HelpScreen';
import { JourneyScreen } from '../features/journey/JourneyScreen';
import { GhatMapScreen } from '../features/maps/GhatMapScreen';
import { AccountScreen } from '../features/profile/AccountScreen';
import { LostFoundScreen } from '../features/lost-found/LostFoundScreen';
import { RideScreen } from '../features/rickshaw/RideScreen';
import {
  Page,
  Heading,
  Button,
  Message,
  useKit,
} from '../shared/components/Kit';
import { RootParams } from './root-types';
const Stack = createNativeStackNavigator<RootParams>();
const Tabs = createBottomTabNavigator();
const icons = {
  Home,
  'Ghat Map': Map,
  Explore: Compass,
  Services: Grid2X2,
  Help: LifeBuoy,
};
const tabIcons = Object.fromEntries(
  Object.entries(icons).map(([name, Icon]) => [
    name,
    ({ color, size }: { color: string; size: number }) => (
      <Icon color={color} size={size} />
    ),
  ]),
);
function MainTabs() {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const { palette } = useKit();
  const { t } = useLanguage();

  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: palette.orange,
        tabBarInactiveTintColor: palette.muted,
        tabBarLabel: t(route.name),
        tabBarStyle: {
          backgroundColor: palette.surface,
          height: Math.max(64, 48 + 16 * fontScale) + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 8,
          borderTopWidth: 1,
          elevation: 0,
          borderTopColor: palette.line,
        },
        tabBarLabelStyle: typography.tab,
        tabBarHideOnKeyboard: true,
        tabBarIcon: tabIcons[route.name],
      })}
    >
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Ghat Map" component={GhatMapScreen} />
      <Tabs.Screen name="Explore" component={ExploreScreen} />
      <Tabs.Screen name="Services" component={ServicesScreen} />
      <Tabs.Screen name="Help" component={HelpScreen} />
    </Tabs.Navigator>
  );
}
function Root() {
  const { palette } = useKit();
  const { t } = useLanguage();

  const { user, ready, error, retry } = useSession();
  if (!ready)
    return (
      <Page>
        <ActivityIndicator color={palette.orange} />
      </Page>
    );
  if (error)
    return (
      <Page>
        <Heading title={t('Let’s reconnect')} />
        <Message text={error} />
        <Button title={t('Retry')} onPress={retry} />
      </Page>
    );
  if (!user) return <WelcomeAuthScreen />;
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: palette.bg },
      }}
    >
      <Stack.Screen name="Main" component={MainTabs} />
      <Stack.Screen name="Journey" component={JourneyScreen} />
      <Stack.Screen name="Directory" component={DirectoryScreen} />
      <Stack.Screen name="Detail" component={DetailScreen} />
      <Stack.Screen name="Account" component={AccountScreen} />
      <Stack.Screen name="LostFound" component={LostFoundScreen} />
      <Stack.Screen name="Ride" component={RideScreen} />
    </Stack.Navigator>
  );
}
export function AppShell() {
  const { navigationTheme, scheme, ready, palette } = useKit();
  const { ready: languageReady } = useLanguage();
  return (
    <SessionProvider>
      <NavigationContainer theme={navigationTheme}>
        <StatusBar
          barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
        />
        <NavigationBar
          barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
        />
        {ready && languageReady ? (
          <Root />
        ) : (
          <Page>
            <ActivityIndicator color={palette.orange} />
          </Page>
        )}
      </NavigationContainer>
    </SessionProvider>
  );
}
