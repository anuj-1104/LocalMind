/** Empty & Error states with retry. */
import React from 'react';
import {StyleSheet, View} from 'react-native';
import {AppText} from './AppText';
import {Button} from './Button';
import {Icon, type IconName} from './Icon';
import {useTheme} from '../theme/useTheme';
import {spacing} from '../theme/spacing';
export {LoadingView, Spinner, Skeleton, ListSkeleton} from './Loader';

export const EmptyState: React.FC<{
  title: string;
  message?: string;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
}> = ({title, message, icon = 'database-search-outline', actionLabel, onAction}) => {
  const theme = useTheme();
  return (
    <View style={styles.container} testID="empty-state">
      <View style={[styles.iconCircle, {backgroundColor: theme.colors.primaryContainer}]}>
        <Icon name={icon} size={40} color={theme.colors.primary} />
      </View>
      <AppText variant="subtitle" align="center" style={styles.title}>
        {title}
      </AppText>
      {message ? (
        <AppText color={theme.colors.textSecondary} align="center" style={styles.message}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} variant="tonal" style={styles.action} />
      ) : null}
    </View>
  );
};

export const ErrorState: React.FC<{
  message?: string;
  onRetry?: () => void;
}> = ({message, onRetry}) => {
  const theme = useTheme();
  return (
    <View style={styles.container} testID="error-state">
      <View style={[styles.iconCircle, {backgroundColor: theme.colors.errorContainer}]}>
        <Icon name="alert-circle-outline" size={40} color={theme.colors.error} />
      </View>
      <AppText variant="subtitle" align="center" style={styles.title}>
        Something went wrong
      </AppText>
      <AppText color={theme.colors.textSecondary} align="center" style={styles.message}>
        {message ?? 'Unable to load this content.'}
      </AppText>
      {onRetry ? (
        <Button title="Retry" onPress={onRetry} style={styles.action} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing['3xl'],
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {marginBottom: spacing.sm},
  message: {marginBottom: spacing.xl, maxWidth: 300},
  action: {minWidth: 160},
});
