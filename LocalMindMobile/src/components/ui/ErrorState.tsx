/**
 * LocalMind AI — Modern ErrorState UI Primitive.
 * Features:
 * - Red warning emblem with soft ambient glow
 * - Clear, empathetic error message
 * - High-visibility "Retry" action button
 */
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from '../AppText';
import { Button } from './Button';
import { Icon } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { spacing } from '../../theme/spacing';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something went wrong',
  message = 'Unable to load content right now. Please check your connection and try again.',
  onRetry,
  retryLabel = 'Retry',
  style,
  testID = 'error-state',
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;

  const auraBg = dark
    ? 'rgba(239, 68, 68, 0.15)'
    : '#FEE2E2';

  const iconColor = dark
    ? '#F87171'
    : colors.error;

  return (
    <View testID={testID} style={[styles.container, style]}>
      {/* Alert Emblem */}
      <View style={[styles.iconAura, { backgroundColor: auraBg }]}>
        <Icon name="alert-circle-outline" size={42} color={iconColor} />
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

      <AppText
        size={14}
        color={colors.textSecondary}
        align="center"
        style={styles.message}>
        {message}
      </AppText>

      {onRetry ? (
        <Button
          title={retryLabel}
          onPress={onRetry}
          variant="primary"
          icon="reload"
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
    minWidth: 150,
  },
});

