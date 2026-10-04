import React, { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeMode } from '../../core/theme/theme';
import { Button, Choice, Heading, Message, Page, useKit } from './Kit';
import { useLanguage } from '../../core/i18n/LanguageProvider';
export function AppearanceSettings() {
  const { mode, scheme, setMode, error, ui } = useKit();
  const { t } = useLanguage();
  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>
        {t('Appearance')}
      </Text>
      <Text style={ui.body}>
        {t('Default follows your phone. Currently')}{' '}
        {t(scheme === 'light' ? 'Light' : 'Dark')}.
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
                ? 'Default (system)'
                : value === 'light'
                  ? 'Light'
                  : 'Dark'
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
export function AppearanceControl() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button quiet title="Appearance" onPress={() => setOpen(true)} />
      <Modal
        visible={open}
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaProvider>
          <Page withoutTabs>
            <Heading
              title="Make it yours"
              subtitle="Comfortable colors, wherever your journey takes you."
            />
            <AppearanceSettings />
            <Button title="Done" onPress={() => setOpen(false)} />
          </Page>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
