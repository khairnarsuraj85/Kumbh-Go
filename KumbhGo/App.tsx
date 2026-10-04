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

function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <LanguageProvider>
          <AppShell />
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
