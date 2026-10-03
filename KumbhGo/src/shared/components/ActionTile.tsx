import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { spacing } from '../../core/theme/theme';
import { useAppTheme } from '../../core/theme/ThemeProvider';

type Props = {
  title: string;
  description: string;
  onPress: () => void;
  tone?: 'warm' | 'cool';
};

export function ActionTile({
  title,
  description,
  onPress,
  tone = 'warm',
}: Props) {
  const { colors } = useAppTheme();
  const styles = makeStyles(colors);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        tone === 'cool' && styles.cool,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.icon, tone === 'cool' && styles.coolIcon]}>
        <Text style={styles.iconText}>{title.slice(0, 1)}</Text>
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const makeStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    tile: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: 16,
      borderWidth: 1,
      flexGrow: 1,
      minHeight: 132,
      padding: spacing.md,
      width: '46%',
    },
    cool: { backgroundColor: colors.primarySoft, borderColor: colors.border },
    pressed: { opacity: 0.72 },
    icon: {
      alignItems: 'center',
      backgroundColor: colors.primarySoft,
      borderRadius: 12,
      height: 38,
      justifyContent: 'center',
      marginBottom: spacing.sm,
      width: 38,
    },
    coolIcon: { backgroundColor: colors.primarySoft },
    iconText: {
      color: colors.primary,
      fontSize: 17,
      fontFamily: 'PlusJakartaSans-Bold',
    },
    title: {
      color: colors.ink,
      fontFamily: 'PlusJakartaSans-Bold',
      fontSize: 15,
    },
    description: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 4,
    },
    arrow: {
      color: colors.primary,
      fontSize: 22,
      position: 'absolute',
      right: spacing.md,
      top: spacing.md,
    },
  });
