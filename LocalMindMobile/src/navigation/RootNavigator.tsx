/** Root navigator — auth gate driving Splash -> Auth / Main with zero-flash overlay. */
import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { View, StyleSheet, Animated, Linking, StatusBar } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { useTheme } from '../theme/useTheme';
import { SplashScreen } from '../screens/SplashScreen';
import { AuthNavigator } from './AuthNavigator';
import { MainDrawer } from './MainDrawer';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const status          = useAuthStore(s => s.status);
  const isAuthHydrated  = useAuthStore(s => s.isHydrated);
  const hydrateAuth     = useAuthStore(s => s.hydrate);
  const refreshProfile  = useAuthStore(s => s.refreshProfile);
  const hydrateSettings = useSettingsStore(s => s.hydrate);
  const theme           = useTheme();

  // Overlay state: splash remains on top until both minimum time elapsed and auth hydrated
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const splashFadeAnim = useRef(new Animated.Value(1)).current;
  const isFading = useRef(false);
  const animDone = useRef(false);

  useEffect(() => {
    // One-time login: hydrate persisted session, silently re-validate, and auto-discover PC server
    void Promise.all([hydrateAuth(), hydrateSettings()]).then(() => {
      refreshProfile();
      void useSettingsStore.getState().probeServerConnection();
    });

    const handleConnectLink = (rawLink?: string | null) => {
      if (!rawLink || !rawLink.startsWith('localmind://connect')) return;
      const match = rawLink.match(/[?&]url=([^&]+)/i);
      if (!match?.[1]) return;
      try {
        const parsed = decodeURIComponent(match[1]).trim();
        if (parsed.startsWith('http://') || parsed.startsWith('https://')) {
          void useSettingsStore.getState().setServerUrl(parsed);
        }
      } catch {
        // Ignore malformed deep link parameters
      }
    };

    void Linking.getInitialURL().then(handleConnectLink).catch(() => undefined);
    const linkSub = Linking.addEventListener('url', ({ url }) => handleConnectLink(url));
    return () => linkSub.remove();
  }, [hydrateAuth, hydrateSettings, refreshProfile]);

  const dismissSplash = useCallback(() => {
    if (isFading.current) return;
    isFading.current = true;
    setIsFadingOut(true);

    Animated.timing(splashFadeAnim, {
      toValue: 0,
      duration: 380,
      useNativeDriver: true,
    }).start(() => {
      setShowSplashOverlay(false);
    });
  }, [splashFadeAnim]);

  // Called when animation in SplashScreen completes
  const handleAnimationComplete = useCallback(() => {
    animDone.current = true;
    if (isAuthHydrated) {
      dismissSplash();
    }
  }, [isAuthHydrated, dismissSplash]);

  // Once auth is hydrated, dismiss splash immediately for instant launch
  useEffect(() => {
    if (isAuthHydrated) {
      dismissSplash();
    }
  }, [isAuthHydrated, dismissSplash]);

  // Safety fallback: maximum 1200ms to guarantee splash is dismissed under all conditions
  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      dismissSplash();
    }, 1200);
    return () => clearTimeout(safetyTimer);
  }, [dismissSplash]);

  return (
    <View style={[styles.rootContainer, { backgroundColor: theme.colors.background }]}>
      {/*
        The navigation stack is ALWAYS mounted immediately with a dark background.
        HomeScreen renders and measures underneath while the splash overlay is visible,
        preventing any blank canvas or white flash during the transition.
      */}
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'none',
          contentStyle: { backgroundColor: theme.colors.background },
        }}>
        {status === 'authenticated' ? (
          <Stack.Screen name="Main" component={MainDrawer} />
        ) : (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        )}
      </Stack.Navigator>

      {/*
        Seamless Splash Overlay:
        Renders on top with dark background and AI typewriter animation.
        Smoothly fades opacity from 1 -> 0 to reveal HomeScreen with ZERO white flash.
      */}
      {showSplashOverlay && (
        <Animated.View
          style={[
            StyleSheet.absoluteFillObject,
            styles.overlay,
            { opacity: splashFadeAnim },
          ]}
          pointerEvents={isFadingOut ? 'none' : 'auto'}
        >
          <SplashScreen onAnimationComplete={handleAnimationComplete} />
        </Animated.View>
      )}
    </View>
  );
};

/** Top-level app export wired to NavigationContainer. */
export const AppNavigator: React.FC = () => {
  const theme = useTheme();

  const navTheme = useMemo(
    () => ({
      ...(theme.dark ? DarkTheme : DefaultTheme),
      colors: {
        ...(theme.dark ? DarkTheme.colors : DefaultTheme.colors),
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.textPrimary,
        border: theme.colors.border,
        primary: theme.colors.primary,
      },
    }),
    [theme],
  );

  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar
        barStyle={theme.dark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent={true}
      />
      <RootNavigator />
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#12101E',
  },
  overlay: {
    backgroundColor: '#12101E',
    zIndex: 9999,
    elevation: 9999,
  },
});
