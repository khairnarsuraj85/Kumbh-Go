import React from 'react';
import { Text, View } from 'react-native';
import { useKit } from './Kit';
import { useLanguage } from '../../core/i18n/LanguageProvider';
export function StateMessage({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const { ui } = useKit();
  const { t } = useLanguage();
  return (
    <View style={ui.card}>
      <Text style={ui.heading}>{t(title)}</Text>
      <Text style={ui.body}>{t(message)}</Text>
    </View>
  );
}
