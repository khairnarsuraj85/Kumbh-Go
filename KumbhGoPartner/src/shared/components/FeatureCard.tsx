import React from 'react';
import { Text, View } from 'react-native';
import { useKit } from './Kit';
import { useLanguage } from '../../core/i18n/LanguageProvider';
export function FeatureCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const { ui } = useKit();
  const { t } = useLanguage();
  return (
    <View style={ui.card}>
      <Text style={ui.heading}>{t(title)}</Text>
      <Text style={ui.body}>{t(description)}</Text>
    </View>
  );
}
