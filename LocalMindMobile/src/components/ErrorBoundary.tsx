/**
 * Global React Error Boundary.
 * Catches unexpected UI tree exceptions and provides a friendly, non-technical recovery screen.
 */
import React, {Component, ErrorInfo, ReactNode} from 'react';
import {StyleSheet, View} from 'react-native';
import {AppText} from './AppText';
import {Button} from './Button';
import {Icon} from './Icon';
import {Card} from './Card';
import {logger} from '../utils/logger';
import {useTheme} from '../theme/useTheme';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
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
    return {hasError: true, error};
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('ErrorBoundary', 'Unhandled UI Exception caught by boundary:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({hasError: false, error: null});
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return <ErrorFallback onRetry={this.handleReset} />;
    }

    return this.props.children;
  }
}

/** Theme-aware fallback UI (matches light/dark mode instead of hardcoded navy). */
const ErrorFallback: React.FC<{onRetry: () => void}> = ({onRetry}) => {
  const theme = useTheme();
  return (
    <View style={[styles.container, {backgroundColor: theme.colors.background}]}>
      <Card elevated bordered style={styles.card}>
        <View style={[styles.iconCircle, {backgroundColor: theme.colors.errorContainer}]}>
          <Icon name="alert-circle-outline" size={44} color={theme.colors.error} />
        </View>
        <AppText variant="title" weight="bold" align="center" style={styles.title}>
          Something went wrong
        </AppText>
        <AppText
          size={14}
          color={theme.colors.textSecondary}
          align="center"
          style={styles.message}>
          An unexpected error occurred in the application. Your local data and files remain safe.
        </AppText>
        <View style={styles.actionRow}>
          <Button
            title="Try Again"
            variant="primary"
            onPress={onRetry}
            style={styles.btn}
          />
        </View>
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    marginBottom: 8,
  },
  message: {
    marginBottom: 24,
    lineHeight: 20,
  },
  actionRow: {
    width: '100%',
  },
  btn: {
    width: '100%',
  },
});
