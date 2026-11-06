/**
 * LocalMind AI — Modern Badge UI Primitive.
 * Features:
 * - Subtle translucent tints with high-contrast foreground text
 * - Tone support: success, warning, error, info, neutral, violet, cyan
 * - Pill shape with optical padding
 */
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from '../AppText';
import { useTheme } from '../../theme/useTheme';
import { radius, spacing } from '../../theme/spacing';

export interface BadgeProps {
  label: string;
  tone?: 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'violet' | 'cyan';
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  label,
  tone = 'info',
  style,
  size = 'md',
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;

  const tones = {
    success: {
      bg: dark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
      text: dark ? '#34D399' : '#059669',
      border: dark ? 'rgba(16, 185, 129, 0.3)' : '#A7F3D0',
    },
    warning: {
      bg: dark ? 'rgba(251, 191, 36, 0.16)' : '#FEF3C7',
      text: dark ? '#FBBF24' : '#B45309',
      border: dark ? 'rgba(251, 191, 36, 0.3)' : '#FDE68A',
    },
    error: {
      bg: dark ? 'rgba(239, 68, 68, 0.16)' : '#FEE2E2',
      text: dark ? '#F87171' : '#DC2626',
      border: dark ? 'rgba(239, 68, 68, 0.3)' : '#FECACA',
    },
    info: {
      bg: dark ? 'rgba(99, 102, 241, 0.16)' : '#EEF2FF',
      text: dark ? '#818CF8' : '#4F46E5',
      border: dark ? 'rgba(99, 102, 241, 0.3)' : '#C7D2FE',
    },
    neutral: {
      bg: dark ? '#1E2230' : '#F1F5F9',
      text: colors.textSecondary,
      border: dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
    },
    violet: {
      bg: dark ? 'rgba(139, 92, 246, 0.18)' : '#F5F3FF',
      text: dark ? '#A78BFA' : '#7C3AED',
      border: dark ? 'rgba(139, 92, 246, 0.3)' : '#DDD6FE',
    },
    cyan: {
      bg: dark ? 'rgba(6, 182, 212, 0.16)' : '#ECFEFF',
      text: dark ? '#22D3EE' : '#0891B2',
      border: dark ? 'rgba(6, 182, 212, 0.3)' : '#A5F3FC',
    },
  }[tone];

  const sizeStyles = {
    sm: { paddingHorizontal: 6, paddingVertical: 2, fontSize: 10 },
    md: { paddingHorizontal: spacing.sm, paddingVertical: 3.5, fontSize: 11 },
  }[size];

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.badge,
        {
          backgroundColor: tones.bg,
          borderColor: tones.border,
          paddingHorizontal: sizeStyles.paddingHorizontal,
          paddingVertical: sizeStyles.paddingVertical,
        },
        style,
      ]}>
      <AppText
        size={sizeStyles.fontSize}
        weight="bold"
        color={tones.text}
        style={styles.label}>
        {label}
      </AppText>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    letterSpacing: 0.2,
    includeFontPadding: false,
  },
});

