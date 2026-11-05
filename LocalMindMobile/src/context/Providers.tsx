/** App providers — React Query client + network status subscription. */
import React, { createContext, useContext, useEffect, useState } from 'react';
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

  useEffect(() => {
    const unsub = NetInfo.addEventListener(s => {
      setState(s);
      if (s.isConnected) {
        if (useSettingsStore.getState().connectionStatus !== 'connected') {
          void useSettingsStore.getState().probeServerConnection();
        }
        // Auto-synchronize application data upon network restoration
        void import('../services/syncService')
          .then(({ syncAppData }) => {
            void syncAppData();
          })
          .catch(() => {});
      }
    });
    return unsub;
  }, []);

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
