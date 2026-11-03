/**
 * Badge — Compact Status and Metric Badge.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';

export interface BadgeProps {
  label: string;
  tone?: 'success' | 'warning' | 'error' | 'info' | 'neutral';
}

export const Badge: React.FC<BadgeProps> = ({
  label,
  tone = 'info',
}) => {
  const theme = useTheme();

  const tones = {
    success: { bg: theme.colors.successContainer, text: theme.colors.success },
    warning: { bg: theme.colors.warningContainer, text: theme.dark ? '#FBBF24' : '#78350F' },
    error: { bg: theme.colors.errorContainer, text: theme.colors.error },
    info: { bg: theme.colors.primaryContainer, text: theme.colors.primary },
    neutral: { bg: theme.colors.surfaceVariant, text: theme.colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: tones.bg }]}>
      <AppText size={11} weight="bold" color={tones.text}>
        {label}
      </AppText>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
});

