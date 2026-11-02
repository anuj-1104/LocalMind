/**
 * SplashScreen — Flagship Modern Application Opening Animation.
 * Designed with a premium aesthetic inspired by top AI and modern mobile apps:
 *  - Ethereal ambient neural pulse aura & expanding ripple ring
 *  - Crisp glowing white brand mark with spring-scale entrance
 *  - Frosted squircle logo badge with restrained indigo glow
 *  - Crisp brand wordmark reveal with air-gapped status indicator
 *  - Indeterminate micro-shimmer neural activity bar
 *  - Signature zoom-through outro transition for a seamless, flicker-free handoff
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '../components/AppText';

const BG = '#0A0D14';
const ACCENT = '#6366F1';
const WHITE = '#FFFFFF';
const MUTED = '#94A3B8';
const BRAND_BADGE_TEXT = '#A5B4FC';
const STATUS_GREEN = '#10B981';

export interface SplashScreenProps {
  onAnimationComplete?: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onAnimationComplete }) => {
  // Entrance animations for logo
  const logoScale = useRef(new Animated.Value(0.72)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;

  // Ambient aura & expanding neural ripple
  const rippleScale = useRef(new Animated.Value(0.85)).current;
  const rippleOpacity = useRef(new Animated.Value(0.6)).current;

  const glowScale = useRef(new Animated.Value(0.95)).current;

  // Text & badge slide-up animations
  const textTranslateY = useRef(new Animated.Value(14)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;

  // Indeterminate shimmer progress bar
  const shimmerTranslateX = useRef(new Animated.Value(-60)).current;

  // Master exit animation: signature zoom-through into the app
  const exitScale = useRef(new Animated.Value(1)).current;
  const exitOpacity = useRef(new Animated.Value(1)).current;

  // Store completion callback in ref to prevent stale closures
  const onDoneRef = useRef(onAnimationComplete);
  useEffect(() => {
    onDoneRef.current = onAnimationComplete;
  }, [onAnimationComplete]);

  useEffect(() => {
    // 1. Entrance sequence: Logo springs in + text glides up
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6.5,
        tension: 55,
        useNativeDriver: true,
      }),
      // Delayed typography entrance
      Animated.sequence([
        Animated.delay(180),
        Animated.parallel([
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 380,
            useNativeDriver: true,
          }),
          Animated.timing(textTranslateY, {
            toValue: 0,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();

    // 2. Ambient neural ripple loop
    const rippleLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(rippleScale, {
            toValue: 1.55,
            duration: 1800,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(rippleScale, {
            toValue: 0.85,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(rippleOpacity, {
            toValue: 0,
            duration: 1800,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(rippleOpacity, {
            toValue: 0.6,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    rippleLoop.start();

    // 3. Gentle ambient breathing glow behind logo
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowScale, {
          toValue: 1.15,
          duration: 1250,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glowScale, {
          toValue: 0.95,
          duration: 1250,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    glowLoop.start();

    // 4. Shimmer loader sweep loop
    const shimmerLoop = Animated.loop(
      Animated.timing(shimmerTranslateX, {
        toValue: 60,
        duration: 950,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    shimmerLoop.start();

    // 5. Signature outro: Smooth zoom-through handoff
    const outroTimer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(exitScale, {
          toValue: 1.07,
          duration: 280,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(exitOpacity, {
          toValue: 0,
          duration: 280,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
          useNativeDriver: true,
        }),
      ]).start(() => {
        onDoneRef.current?.();
      });
    }, 1900);

    return () => {
      clearTimeout(outroTimer);
      rippleLoop.stop();
      glowLoop.stop();
      shimmerLoop.stop();
    };
  }, [
    exitOpacity,
    exitScale,
    glowScale,
    logoOpacity,
    logoScale,
    rippleOpacity,
    rippleScale,
    shimmerTranslateX,
    textOpacity,
    textTranslateY,
  ]);

  return (
    <View style={styles.container} accessibilityLabel="LocalMind AI Splash">
      <StatusBar barStyle="light-content" backgroundColor={BG} translucent={false} />

      {/* ── Master animated container for entrance & signature exit zoom ── */}
      <Animated.View
        style={[
          styles.contentWrapper,
          {
            opacity: exitOpacity,
            transform: [{ scale: exitScale }],
          },
        ]}>
        
        {/* ── Logo Stack with Ambient Aura & Expanding Neural Ripple ── */}
        <View style={styles.logoStack}>
          {/* Subtle outer breathing ring */}
          <Animated.View
            style={[
              styles.outerRing,
              {
                transform: [{ scale: glowScale }],
              },
            ]}
          />

          {/* Expanding neural ripple ring */}
          <Animated.View
            style={[
              styles.rippleRing,
              {
                opacity: rippleOpacity,
                transform: [{ scale: rippleScale }],
              },
            ]}
          />

          {/* Logo Card with Spring Entrance & Crisp White Brand Emblem */}
          <Animated.View
            style={[
              styles.logoCard,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}>
            <Image
              source={require('../assets/app_logo.png')}
              style={[styles.logoImage, { tintColor: WHITE }]}
              resizeMode="contain"
              accessibilityLabel="LocalMind Logo"
            />
          </Animated.View>
        </View>

        {/* ── Brand Wordmark & Tagline (Smooth Slide-Up) ── */}
        <Animated.View
          style={[
            styles.textSection,
            {
              opacity: textOpacity,
              transform: [{ translateY: textTranslateY }],
            },
          ]}>
          <AppText style={styles.brandTitle} weight="bold">
            LocalMind
          </AppText>

          {/* Air-Gapped Intelligence Badge */}
          <View style={styles.badge}>
            <View style={styles.statusDot} />
            <AppText style={styles.badgeText} weight="bold">
              AIR-GAPPED INTELLIGENCE
            </AppText>
          </View>

          {/* Minimal Modern Indeterminate Shimmer Loader */}
          <View style={styles.shimmerTrack}>
            <Animated.View
              style={[
                styles.shimmerThumb,
                {
                  transform: [{ translateX: shimmerTranslateX }],
                },
              ]}
            />
          </View>

          <AppText style={styles.captionText} weight="medium">
            Initializing private neural engine...
          </AppText>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 24,
  },
  logoStack: {
    width: 170,
    height: 170,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  outerRing: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.22)',
  },
  rippleRing: {
    position: 'absolute',
    width: 126,
    height: 126,
    borderRadius: 63,
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.42)',
  },
  logoCard: {
    width: 96,
    height: 96,
    borderRadius: 26,
    backgroundColor: 'rgba(22, 27, 34, 0.95)',
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ACCENT,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  logoImage: {
    width: 58,
    height: 58,
  },
  textSection: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 28,
    lineHeight: 34,
    color: WHITE,
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.28)',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 16,
    marginBottom: 20,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: STATUS_GREEN,
    marginRight: 7,
  },
  badgeText: {
    fontSize: 10.5,
    color: BRAND_BADGE_TEXT,
    letterSpacing: 1.2,
  },
  shimmerTrack: {
    width: 100,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
    marginBottom: 10,
  },
  shimmerThumb: {
    width: 36,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#818CF8',
  },
  captionText: {
    fontSize: 12.5,
    color: MUTED,
    letterSpacing: 0.3,
  },
});
