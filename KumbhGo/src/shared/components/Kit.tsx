import React, { ReactNode, useContext } from 'react';
import {
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  LucideIcon,
} from 'lucide-react-native';
import { useAppTheme } from '../../core/theme/ThemeProvider';
import { useLanguage } from '../../app/providers/LanguageProvider';
export const useKit = useAppTheme;
export function pageInsets(
  insets: { top: number; bottom: number; left: number; right: number },
  hasTabs: boolean,
) {
  return {
    paddingTop: insets.top,
    paddingLeft: insets.left,
    paddingRight: insets.right,
    bottom: hasTabs ? 0 : insets.bottom,
  };
}
export function Page({
  children,
  back,
  withoutTabs = false,
}: {
  children: ReactNode;
  back?: () => void;
  withoutTabs?: boolean;
}) {
  const { ui, palette } = useKit();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useContext(BottomTabBarHeightContext);
  const { bottom, ...padding } = pageInsets(
    insets,
    !withoutTabs && Boolean(tabBarHeight),
  );
  return (
    <View testID="safe-page" style={[ui.page, padding]}>
      <KeyboardAvoidingView
        style={ui.grow}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          testID="page-scroll"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="never"
          scrollIndicatorInsets={{ bottom }}
          contentContainerStyle={[ui.content, { paddingBottom: 28 + bottom }]}
        >
          {back && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Back')}
              onPress={back}
              style={ui.backButton}
            >
              <ArrowLeft color={palette.ink} size={20} />
              <Text style={ui.body}>{t('Back')}</Text>
            </Pressable>
          )}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
export function Heading({
  eyebrow,
  title,
  subtitle,
  inverse = false,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  inverse?: boolean;
}) {
  const { ui } = useKit();
  return (
    <View style={ui.headingGroup}>
      {eyebrow && (
        <Text style={[ui.eyebrow, inverse && ui.inverse]}>{eyebrow}</Text>
      )}
      <Text
        accessibilityRole="header"
        style={[ui.title, inverse && ui.inverse]}
      >
        {title}
      </Text>
      {subtitle && (
        <Text style={[ui.body, inverse && ui.inverse]}>{subtitle}</Text>
      )}
    </View>
  );
}
export function Button({
  title,
  onPress,
  busy = false,
  disabled = false,
  quiet = false,
}: {
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  quiet?: boolean;
}) {
  const { ui, palette } = useKit();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        quiet && ui.quiet,
        (disabled || busy) && ui.disabled,
        pressed && ui.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={quiet ? palette.orange : palette.onPrimary} />
      ) : (
        <Text style={[ui.buttonText, quiet && ui.quietText]}>{title}</Text>
      )}
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { ui, palette, scheme } = useKit();
  return (
    <View style={ui.field}>
      <Text style={[ui.body, ui.label]}>{label}</Text>
      <TextInput
        placeholderTextColor={palette.muted}
        selectionColor={palette.orange}
        keyboardAppearance={scheme}
        accessibilityLabel={label}
        autoCapitalize="none"
        {...props}
        style={[ui.input, props.style]}
      />
    </View>
  );
}
export function Choice({
  label,
  selected,
  onPress,
  fullWidth = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  fullWidth?: boolean;
}) {
  const { ui, palette } = useKit();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[ui.chip, fullWidth && ui.choiceFull, selected && ui.selected]}
    >
      <View style={ui.choiceRow}>
        <Text style={[ui.body, ui.grow, selected && ui.selectedText]}>
          {label}
        </Text>
        {selected && (
          <CheckCircle2 color={palette.orange} size={18} />
        )}
      </View>
    </Pressable>
  );
}
export function Tile({
  title,
  description,
  icon: Icon,
  onPress,
}: {
  title: string;
  description?: string;
  icon: LucideIcon;
  onPress: () => void;
}) {
  const { ui, palette } = useKit();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [ui.card, pressed && ui.pressed]}
    >
      <View style={ui.row}>
        <Icon color={palette.orange} size={25} />
        <Text style={[ui.heading, ui.grow]}>{title}</Text>
        <ArrowUpRight color={palette.muted} size={20} />
      </View>
      {description && <Text style={ui.body}>{description}</Text>}
    </Pressable>
  );
}
export function Message({ text }: { text?: string }) {
  const { ui } = useKit();
  return text ? (
    <Text accessibilityRole="alert" style={ui.error}>
      {text}
    </Text>
  ) : null;
}
