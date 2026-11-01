import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { CheckCircle2 } from 'lucide-react-native';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { useKit } from '../../../shared/components/Kit';
import type { TransportPartnerType } from '../types/transport';
import { TRANSPORT_ROLE_OPTIONS } from '../config/transport-config';

export function TransportRoleCard({
  role,
  selected,
  onPress,
}: {
  role: TransportPartnerType;
  selected: boolean;
  onPress: () => void;
}) {
  const { palette, ui } = useKit();
  const { t } = useLanguage();
  const option = TRANSPORT_ROLE_OPTIONS.find(item => item.type === role)!;
  const Icon = option.icon;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={t(option.title)}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        ui.card,
        selected && { borderColor: palette.orange, borderWidth: 2 },
        pressed && ui.pressed,
      ]}
    >
      <View style={ui.row}>
        <Icon color={palette.orange} size={28} />
        <Text style={[ui.heading, ui.grow]}>{t(option.title)}</Text>
        {selected && <CheckCircle2 color={palette.orange} size={21} />}
      </View>
      <Text style={ui.body}>{t(option.description)}</Text>
    </Pressable>
  );
}
