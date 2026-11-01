import { NativeStackNavigationProp } from '@react-navigation/native-stack';
export type RootParams = {
  Main:
    | { screen: 'Home' | 'Ghat Map' | 'Explore' | 'Services' | 'Help' }
    | undefined;
  Journey: undefined;
  Directory: { category: string; title: string };
  Detail: { category: string; id: string };
  Account:
    | { section?: 'profile' | 'saved' | 'bookings' | 'orders' | 'notifications' }
    | undefined;
  LostFound: undefined;
  Ride: undefined;
};
export type RootNavigation = NativeStackNavigationProp<RootParams>;
