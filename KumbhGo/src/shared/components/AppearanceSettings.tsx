import React from 'react';
import { Text, View } from 'react-native';
import { ThemeMode } from '../../core/theme/theme';
import { Choice, Message, useKit } from './Kit';
import { useLanguage } from '../../app/providers/LanguageProvider';
export function AppearanceSettings() {
  const { mode, scheme, setMode, error, ui } = useKit();
  const { t } = useLanguage();
  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>
        {t('Appearance')}
      </Text>
      <Text style={ui.body}>
        {t('Default follows your phone. Currently {scheme}.', { scheme: t(scheme) })}
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('Theme')}
        style={ui.headingGroup}
      >
        {(['default', 'light', 'dark'] as ThemeMode[]).map(value => (
          <Choice
            key={value}
            label={
              value === 'default'
                ? t('Default (system)')
                : value === 'light'
                  ? t('Light')
                  : t('Dark')
            }
            selected={mode === value}
            onPress={() => setMode(value)}
          />
        ))}
      </View>
      <Message text={error} />
    </View>
  );
}
