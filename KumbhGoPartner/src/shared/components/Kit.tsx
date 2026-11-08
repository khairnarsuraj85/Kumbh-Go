import React, { ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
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
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Clock3,
  Info,
  Search,
  X,
  Check,
  LucideIcon,
} from 'lucide-react-native';
import { useAppTheme } from '../../core/theme/ThemeProvider';
import { useLanguage } from '../../core/i18n/LanguageProvider';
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
  const entrance = useRef(new Animated.Value(1)).current;
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => {
        if (mounted) setReduceMotion(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  useEffect(() => {
    if (reduceMotion) {
      entrance.stopAnimation();
      entrance.setValue(1);
      return;
    }
    entrance.setValue(0);
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, reduceMotion]);
  const { bottom, ...padding } = pageInsets(
    insets,
    !withoutTabs && Boolean(tabBarHeight),
  );
  const entranceStyle = useMemo(
    () => ({
      opacity: reduceMotion ? 1 : entrance,
      transform: [
        {
          translateY: reduceMotion
            ? 0
            : entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [10, 0],
              }),
        },
      ],
    }),
    [entrance, reduceMotion],
  );
  return (
    <View testID="safe-page" style={[ui.page, padding]}>
      <Animated.View
        style={[ui.grow, entranceStyle]}
      >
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
      </Animated.View>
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
  const { t } = useLanguage();
  return (
    <View style={ui.headingGroup}>
      {eyebrow && (
        <Text style={[ui.eyebrow, inverse && ui.inverse]}>{t(eyebrow)}</Text>
      )}
      <Text
        accessibilityRole="header"
        style={[ui.title, inverse && ui.inverse]}
      >
        {t(title)}
      </Text>
      {subtitle && (
        <Text style={[ui.body, inverse && ui.inverse]}>{t(subtitle)}</Text>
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
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(title)}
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
        <Text style={[ui.buttonText, quiet && ui.quietText]}>{t(title)}</Text>
      )}
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { ui, palette, scheme } = useKit();
  const { t } = useLanguage();
  const [focused, setFocused] = useState(false);
  const { onFocus, onBlur, ...inputProps } = props;
  const translatedLabel = label.endsWith(' *')
    ? `${t(label.slice(0, -2))} *`
    : t(label);
  return (
    <View style={ui.field}>
      <Text style={ui.label}>{translatedLabel}</Text>
      <TextInput
        placeholderTextColor={palette.muted}
        selectionColor={palette.orange}
        keyboardAppearance={scheme}
        accessibilityLabel={translatedLabel}
        autoCapitalize="none"
        onFocus={event => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={event => {
          setFocused(false);
          onBlur?.(event);
        }}
        {...inputProps}
        style={[ui.input, focused && ui.inputFocused, props.style]}
      />
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  clearAccessibilityLabel = 'Clear search',
  onSubmitEditing,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  clearAccessibilityLabel?: string;
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
}) {
  const { ui, palette, scheme } = useKit();
  const { t } = useLanguage();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[ui.searchField, focused && ui.inputFocused]}>
      <Search color={palette.muted} size={20} />
      <TextInput
        accessibilityLabel={t(accessibilityLabel)}
        placeholder={t(placeholder)}
        placeholderTextColor={palette.muted}
        selectionColor={palette.orange}
        keyboardAppearance={scheme}
        returnKeyType="search"
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={ui.searchInput}
      />
      {value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(clearAccessibilityLabel)}
          hitSlop={4}
          onPress={() => onChangeText('')}
          style={({ pressed }) => [ui.searchClear, pressed && ui.pressed]}
        >
          <X color={palette.muted} size={19} />
        </Pressable>
      )}
    </View>
  );
}

export function SectionHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  const { ui } = useKit();
  const { t } = useLanguage();
  return (
    <View style={ui.sectionHeader}>
      <Text accessibilityRole="header" style={[ui.heading, ui.grow]}>
        {t(title)}
      </Text>
      {action}
    </View>
  );
}

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

export function statusToneFor(value: string): StatusTone {
  const status = value.trim().toUpperCase();
  if (['APPROVED', 'ACTIVE', 'COMPLETED', 'PAID', 'VERIFIED'].includes(status))
    return 'success';
  if (status === 'TRIAL') return 'info';
  if (['REJECTED', 'FAILED', 'EXPIRED', 'CANCELLED', 'SUSPENDED'].includes(status))
    return 'error';
  if (['PENDING', 'REVIEW_PENDING', 'UNDER_REVIEW', 'NOT_STARTED', 'INCOMPLETE', 'PAST_DUE', 'DRAFT', 'RESUBMISSION_REQUIRED'].includes(status))
    return 'warning';
  return 'neutral';
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: StatusTone;
}) {
  const { ui, palette } = useKit();
  const { t } = useLanguage();
  const variants = {
    success: { color: palette.green, backgroundColor: palette.greenSoft, Icon: CheckCircle2 },
    warning: { color: palette.warning, backgroundColor: palette.warningSoft, Icon: Clock3 },
    error: { color: palette.error, backgroundColor: palette.errorSoft, Icon: AlertCircle },
    info: { color: palette.info, backgroundColor: palette.infoSoft, Icon: Info },
    neutral: { color: palette.muted, backgroundColor: palette.light, Icon: Circle },
  };
  const { color, backgroundColor, Icon } = variants[tone];
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t(label)}
      style={[ui.statusBadge, { backgroundColor }]}
    >
      <Icon color={color} size={15} />
      <Text style={[ui.statusText, { color }]}>{t(label)}</Text>
    </View>
  );
}

export function SearchEntry({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { ui, palette } = useKit();
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      onPress={onPress}
      style={({ pressed }) => [ui.searchEntry, pressed && ui.pressed]}
    >
      <Search color={palette.muted} size={20} />
      <Text style={ui.searchEntryText}>{t(label)}</Text>
      <ArrowUpRight color={palette.muted} size={19} />
    </Pressable>
  );
}

export function CategoryTile({
  title,
  icon: Icon,
  onPress,
}: {
  title: string;
  icon: LucideIcon;
  onPress: () => void;
}) {
  const { ui, palette } = useKit();
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(title)}
      onPress={onPress}
      style={({ pressed }) => [ui.card, ui.serviceTile, pressed && ui.pressed]}
    >
      <Icon color={palette.orange} size={25} />
      <Text style={ui.heading}>{t(title)}</Text>
    </Pressable>
  );
}

export function Choice({
  label,
  selected,
  onPress,
  fullWidth = false,
  compact = false,
  selectionMode = 'single',
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  fullWidth?: boolean;
  compact?: boolean;
  selectionMode?: 'single' | 'multiple';
}) {
  const { ui, palette } = useKit();
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole={selectionMode === 'multiple' ? 'checkbox' : 'radio'}
      accessibilityLabel={t(label)}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        ui.chip,
        compact && ui.compactChip,
        fullWidth && ui.choiceFull,
        selected && ui.selected,
        pressed && ui.pressed,
      ]}
    >
      <View style={ui.choiceContent}>
        <Text style={[ui.body, ui.grow, selected && ui.selectedText]}>{t(label)}</Text>
        {selected && (selectionMode === 'multiple'
          ? <Check color={palette.orange} size={18} />
          : <CheckCircle2 color={palette.orange} size={18} />)}
      </View>
    </Pressable>
  );
}

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  const { palette, ui } = useKit();
  const { t } = useLanguage();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t(label)}
      style={ui.loadingState}
    >
      <ActivityIndicator color={palette.orange} />
      <Text style={ui.body}>{t(label)}</Text>
    </View>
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
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(title)}
      onPress={onPress}
      style={({ pressed }) => [ui.card, pressed && ui.pressed]}
    >
      <View style={ui.row}>
        <Icon color={palette.orange} size={25} />
        <Text style={[ui.heading, ui.grow]}>{t(title)}</Text>
        <ArrowUpRight color={palette.muted} size={20} />
      </View>
      {description && <Text style={ui.body}>{t(description)}</Text>}
    </Pressable>
  );
}
export function Message({ text }: { text?: string }) {
  const { ui } = useKit();
  const { t } = useLanguage();
  return text ? (
    <Text accessibilityRole="alert" style={ui.error}>
      {t(text)}
    </Text>
  ) : null;
}
