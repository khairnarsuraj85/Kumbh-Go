import React from 'react';
import { initializeMonitoring } from './src/core/monitoring';
initializeMonitoring();
import { LanguageProvider } from './src/core/i18n/LanguageProvider';
import { ThemeProvider } from './src/core/theme/ThemeProvider';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AppShell } from './src/navigation/AppShell';

function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <LanguageProvider>
        <ThemeProvider>
          <AppShell />
        </ThemeProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

export default App;
