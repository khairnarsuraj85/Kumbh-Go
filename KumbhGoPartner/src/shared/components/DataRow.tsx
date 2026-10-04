import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { spacing, typography } from '../../core/theme/theme';
import { useAppTheme } from '../../core/theme/ThemeProvider';
import { useLanguage } from '../../core/i18n/LanguageProvider';

export function DataRow({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const styles = makeStyles(colors);
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{t(label)}</Text>
      <Text style={styles.value}>{t(value)}</Text>
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    row: {
      borderBottomColor: colors.border,
      borderBottomWidth: 1,
      paddingVertical: spacing.sm,
    },
    label: { ...typography.caption, color: colors.muted },
    value: {
      color: colors.ink,
      fontFamily: 'PlusJakartaSans-Bold',
      fontSize: 15,
      marginTop: 2,
    },
  });
