/**
 * LocalMind AI — Modern React Error Boundary.
 * Catches unhandled UI tree exceptions, preserves error reporting,
 * and presents a graceful recovery card with a Retry action.
 */
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card } from './Card';
import { Button } from './Button';
import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { logger } from '../../utils/logger';
import { useTheme } from '../../theme/useTheme';
import { spacing } from '../../theme/spacing';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onReset?: () => void;
  name?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error(this.props.name || 'ErrorBoundary', 'Unhandled UI Exception caught by boundary:', error, errorInfo);
  }

  handleReset = () => {
    this.props.onReset?.();
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return <ErrorFallback error={this.state.error} onRetry={this.handleReset} />;
    }

    return this.props.children;
  }
}

const ErrorFallback: React.FC<{ error: Error | null; onRetry: () => void }> = ({
  error,
  onRetry,
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Card elevated bordered style={styles.card}>
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: dark ? 'rgba(239, 68, 68, 0.15)' : '#FEE2E2' },
          ]}>
          <Icon name="alert-circle-outline" size={32} color={colors.error} />
        </View>

        <AppText variant="subtitle" size={17} weight="bold" color={colors.textPrimary} style={styles.title}>
          Something interrupted this view
        </AppText>

        <AppText size={13} color={colors.textSecondary} align="center" style={styles.message}>
          {error?.message || 'An unexpected rendering error occurred. Tap below to reload.'}
        </AppText>

        <Button
          title="Reload Screen"
          icon="reload"
          onPress={onRetry}
          variant="primary"
          style={styles.retryBtn}
        />
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    padding: spacing['2xl'],
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    marginBottom: 6,
    textAlign: 'center',
  },
  message: {
    marginBottom: spacing.xl,
    lineHeight: 20,
  },
  retryBtn: {
    minWidth: 160,
  },
});

