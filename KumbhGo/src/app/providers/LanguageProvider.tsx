import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Language } from '../../core/types/api';
import { SupportedLanguage, translate } from '../../shared/i18n/i18n';

const LANGUAGE_STORAGE_KEY = 'language';

type LanguageContextValue = {
  language: SupportedLanguage;
  ready: boolean;
  setLanguage: (language: SupportedLanguage) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
};

const Context = createContext<LanguageContextValue>({
  language: 'en-IN',
  ready: true,
  setLanguage: () => undefined,
  t: (key, values) => translate('en-IN', key, values),
});

function isSupportedLanguage(value: string | null): value is Language {
  return value === 'en-IN' || value === 'hi-IN' || value === 'mr-IN';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>('en-IN');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .then(value => {
        if (active && isSupportedLanguage(value)) setLanguageState(value);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((value: SupportedLanguage) => {
    setLanguageState(value);
    AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, value).catch(() => undefined);
  }, []);

  const t = useCallback(
    (key: string, values?: Record<string, string | number>) =>
      translate(language, key, values),
    [language],
  );
  const value = useMemo(
    () => ({ language, ready, setLanguage, t }),
    [language, ready, setLanguage, t],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useLanguage() {
  return useContext(Context);
}
