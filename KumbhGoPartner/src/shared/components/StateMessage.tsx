import React from 'react';
import { Text, View } from 'react-native';
import { useKit } from './Kit';
export function StateMessage({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const { ui } = useKit();
  return (
    <View style={ui.card}>
      <Text style={ui.heading}>{title}</Text>
      <Text style={ui.body}>{message}</Text>
    </View>
  );
}
