import React from 'react';
import { initializeMonitoring } from './src/core/monitoring';
initializeMonitoring();
import { ThemeProvider } from './src/core/theme/ThemeProvider';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AppShell } from './src/navigation/AppShell';

function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
