import React, { useEffect } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClientProvider } from '@tanstack/react-query';
import { NetworkProvider, queryClient } from './context/Providers';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTheme } from './theme/useTheme';
import { AppNavigator } from './navigation/RootNavigator';
import { setupChannel, ensureNotificationPermission } from './services/notificationService';
import { hydrateEmbeddingCache } from './services/embeddingCache';

// Prevent transient network/Wi-Fi switch errors from causing fatal app termination
if (typeof (global as any).ErrorUtils !== 'undefined') {
  const prevHandler = (global as any).ErrorUtils.getGlobalHandler?.();
  (global as any).ErrorUtils.setGlobalHandler((error: any, isFatal?: boolean) => {
    const msg = String(error?.message || error || '');
    const isNetErr =
      msg.includes('Network Error') ||
      msg.includes('ECONNABORTED') ||
      msg.includes('timeout') ||
      msg.includes('ETIMEDOUT') ||
      msg.includes('ENETUNREACH') ||
      msg.includes('SocketClosed');
    if (isNetErr) {
      return;
    }
    if (prevHandler) {
      prevHandler(error, isFatal);
    }
  });
}

const Inner: React.FC = () => {
  const theme = useTheme();

  useEffect(() => {
    void setupChannel();
    void ensureNotificationPermission().catch(() => undefined);

    const t = setTimeout(() => void hydrateEmbeddingCache().catch(() => undefined), 800);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar
        barStyle={theme.dark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.background}
      />
      <AppNavigator />
    </View>
  );
};

const App: React.FC = () => {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <QueryClientProvider client={queryClient}>
            <NetworkProvider>
              <ToastProvider>
                <Inner />
              </ToastProvider>
            </NetworkProvider>
          </QueryClientProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default App;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#12101E',
  },
});
