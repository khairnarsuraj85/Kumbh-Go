import React from 'react';
import { Text, View } from 'react-native';
import { useKit } from './Kit';
export function FeatureCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const { ui } = useKit();
  return (
    <View style={ui.card}>
      <Text style={ui.heading}>{title}</Text>
      <Text style={ui.body}>{description}</Text>
    </View>
  );
}
