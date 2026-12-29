/** App providers — React Query client + network status & foreground reconnect subscriptions. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSettingsStore } from '../store/settingsStore';

/* ------------------------------------------------------------------ */
/* Query client                                                        */
/* ------------------------------------------------------------------ */

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 60_000,
      gcTime: 1000 * 60 * 10,
    },
    mutations: {
      retry: 0,
    },
  },
});

/* ------------------------------------------------------------------ */
/* Network context (offline banner / retry awareness)                  */
/* ------------------------------------------------------------------ */

interface NetworkContextValue {
  isConnected: boolean;
  isInternetReachable: boolean | null;
}

const NetworkContext = createContext<NetworkContextValue>({
  isConnected: true,
  isInternetReachable: null,
});

export const useNetwork = () => useContext(NetworkContext);

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<NetInfoState | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const connectionStatus = useSettingsStore(s => s.connectionStatus);
  const isHydrated = useSettingsStore(s => s.isHydrated);

  useEffect(() => {
    const unsubNet = NetInfo.addEventListener(s => {
      setState(s);
      if (s.isConnected) {
        const store = useSettingsStore.getState();
        if (store.isHydrated && store.connectionStatus !== 'connected') {
          void store.probeServerConnection();
        }
        // Auto-synchronize application data upon network restoration
        void import('../services/syncService')
          .then(({ syncAppData }) => {
            void syncAppData();
          })
          .catch(() => {});
      }
    });

    const appSub = AppState.addEventListener('change', nextState => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev.match(/inactive|background/) && nextState === 'active') {
        const store = useSettingsStore.getState();
        if (store.isHydrated) {
          void store.probeServerConnection();
        }
      }
    });

    return () => {
      unsubNet();
      appSub.remove();
    };
  }, []);

  // Automatically detect and connect if the server comes online while the app is open
  useEffect(() => {
    if (!isHydrated || connectionStatus !== 'offline' || state?.isConnected === false) {
      return;
    }
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const store = useSettingsStore.getState();
      if (store.connectionStatus === 'offline') {
        void store.probeServerConnection();
      }
    }, 10_000);
    return () => clearInterval(timer);
  }, [connectionStatus, isHydrated, state?.isConnected]);

  const value: NetworkContextValue = {
    isConnected: state?.isConnected ?? true,
    isInternetReachable: state?.isInternetReachable ?? null,
  };

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export const Providers: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <NetworkProvider>{children}</NetworkProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};
