import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Appearance, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkTheme, DefaultTheme, Theme } from '@react-navigation/native';
import {
  createUI,
  darkPalette,
  fonts,
  lightPalette,
  ThemeMode,
  themeColors,
} from './theme';
export const THEME_STORAGE_KEY = 'kumbhgo.appearance.v1';
export function resolveTheme(
  mode: ThemeMode,
  system: string | null | undefined,
) {
  return mode === 'default' ? (system === 'dark' ? 'dark' : 'light') : mode;
}
function themeValue(mode: ThemeMode, system: string | null | undefined) {
  const scheme = resolveTheme(mode, system);
  const palette = scheme === 'dark' ? darkPalette : lightPalette;
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme: Theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.orange,
      background: palette.bg,
      card: palette.surface,
      text: palette.ink,
      border: palette.line,
      notification: palette.orange,
    },
    fonts: {
      regular: { fontFamily: fonts.regular, fontWeight: '400' },
      medium: { fontFamily: fonts.medium, fontWeight: '500' },
      bold: { fontFamily: fonts.bold, fontWeight: '700' },
      heavy: { fontFamily: fonts.bold, fontWeight: '700' },
    },
  };
  return {
    mode,
    scheme,
    palette,
    colors: themeColors(palette),
    ui: createUI(palette),
    navigationTheme,
  };
}
type ThemeState = ReturnType<typeof themeValue> & {
  ready: boolean;
  error: string;
  setMode: (mode: ThemeMode) => void;
};
const Context = createContext<ThemeState | null>(null);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('default');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    Appearance.setColorScheme(mode === 'default' ? 'auto' : mode);
  }, [mode]);
  const changed = useRef(false);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then(value => {
        if (
          active &&
          !changed.current &&
          (value === 'light' || value === 'dark' || value === 'default')
        )
          setModeState(value);
      })
      .catch(() => {
        if (active) setError('Could not restore your appearance preference.');
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const setMode = useCallback((value: ThemeMode) => {
    changed.current = true;
    setModeState(value);
    setError('');
    writes.current = writes.current
      .catch(() => {})
      .then(() => AsyncStorage.setItem(THEME_STORAGE_KEY, value))
      .catch(() =>
        setError(
          'Appearance changed, but could not be saved. Select it again to retry.',
        ),
      );
  }, []);
  const value = useMemo(
    () => ({ ...themeValue(mode, system), ready, error, setMode }),
    [mode, system, ready, error, setMode],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAppTheme() {
  const value = useContext(Context);
  if (!value) throw new Error('ThemeProvider is required');
  return value;
}
