import { useKit, Page } from '../shared/components/Kit';
import { NavigationBar } from '@zoontek/react-native-navigation-bar';
import React from 'react';
import { StatusBar, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { PartnerSessionProvider } from '../app/providers/PartnerSessionProvider';
import { RootNavigation } from './RootNavigation';
import { useLanguage } from '../core/i18n/LanguageProvider';

export function AppShell() {
  const { navigationTheme, scheme, ready, palette } = useKit();
  const { ready: languageReady } = useLanguage();
  return (
    <PartnerSessionProvider>
      <NavigationContainer theme={navigationTheme}>
        <StatusBar
          barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
        />
        <NavigationBar
          barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
        />
        {ready && languageReady ? (
          <RootNavigation />
        ) : (
          <Page>
            <ActivityIndicator color={palette.orange} />
          </Page>
        )}
      </NavigationContainer>
    </PartnerSessionProvider>
  );
}
