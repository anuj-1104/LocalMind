/**
 * LocalMind AI — Modern EmptyState UI Primitive.
 * Features:
 * - Subtle ambient circular aura behind icon
 * - Clean typography hierarchy
 * - Optional primary/tonal action CTA with spring scale
 */
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from '../AppText';
import { Button } from './Button';
import { Icon, type IconName } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { spacing } from '../../theme/spacing';

export interface EmptyStateProps {
  title: string;
  message?: string;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  message,
  icon = 'database-search-outline',
  actionLabel,
  onAction,
  style,
  testID = 'empty-state',
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;

  const auraColor = dark
    ? 'rgba(99, 102, 241, 0.14)'
    : '#EEF2FF';

  const iconColor = dark
    ? '#818CF8'
    : colors.primary;

  return (
    <View testID={testID} style={[styles.container, style]}>
      {/* Illuminated Icon Container */}
      <View style={[styles.iconAura, { backgroundColor: auraColor }]}>
        <Icon name={icon} size={42} color={iconColor} />
      </View>

      <AppText
        variant="subtitle"
        size={18}
        weight="bold"
        color={colors.textPrimary}
        align="center"
        style={styles.title}>
        {title}
      </AppText>

      {message ? (
        <AppText
          size={14}
          color={colors.textSecondary}
          align="center"
          style={styles.message}>
          {message}
        </AppText>
      ) : null}

      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          onPress={onAction}
          variant="tonal"
          fullWidth={false}
          style={styles.actionBtn}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    paddingHorizontal: spacing.xl,
    width: '100%',
  },
  iconAura: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    marginBottom: 6,
  },
  message: {
    marginBottom: spacing.xl,
    maxWidth: 320,
    lineHeight: 22,
  },
  actionBtn: {
    minWidth: 160,
  },
});

