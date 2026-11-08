import React from 'react';
import { initializeMonitoring } from './src/core/monitoring';
initializeMonitoring();
import { ThemeProvider } from './src/core/theme/ThemeProvider';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AppShell } from './src/navigation/AppShell';
import { LanguageProvider } from './src/app/providers/LanguageProvider';
import { GoogleMapsConfiguredContext } from './src/core/config/native-map-config';
import { AppErrorBoundary } from './src/shared/components/AppErrorBoundary';

function App({
  googleMapsConfigured = false,
}: {
  googleMapsConfigured?: boolean;
}) {
  return (
    <AppErrorBoundary>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider>
          <LanguageProvider>
            <GoogleMapsConfiguredContext.Provider value={googleMapsConfigured}>
              <AppShell />
            </GoogleMapsConfiguredContext.Provider>
          </LanguageProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}

export default App;
