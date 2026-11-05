/**
 * SplashScreen — Flagship Modern Application Opening Experience for LocalMind AI.
 * Redesigned with tier-1 fluid aesthetics:
 * - Pure vector brand emblem (zero PNG bounding box artifacts)
 * - Immersive ambient radial aurora & breathing neural pulse glow
 * - Illuminated luxury gradient shield with spring-scale entrance
 * - Modern typography hierarchy & luminous status pill
 * - Smooth gradient shimmer neural activity bar
 * - Bottom sovereign security badge
 * - Seamless zoom-through exit handoff
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

const BG = '#08080E';
const ACCENT = '#6366F1';
const WHITE = '#FFFFFF';
const MUTED = '#94A3B8';
const BRAND_BADGE_TEXT = '#C7D2FE';
const STATUS_GREEN = '#10B981';

export interface SplashScreenProps {
  onAnimationComplete?: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = props => (
  <ErrorBoundary name="SplashScreen">
    <SplashScreenInner {...props} />
  </ErrorBoundary>
);

const SplashScreenInner: React.FC<SplashScreenProps> = ({ onAnimationComplete }) => {
  const { height } = useWindowDimensions();
  const isCompact = height < 740;

  // Entrance animations for logo
  const logoScale = useRef(new Animated.Value(0.85)).current;
  const logoOpacity = useRef(new Animated.Value(1)).current;

  // Ambient aura & expanding neural ripple
  const rippleScale = useRef(new Animated.Value(0.85)).current;
  const rippleOpacity = useRef(new Animated.Value(0.7)).current;
  const glowScale = useRef(new Animated.Value(0.95)).current;

  // Shimmer progress bar
  const shimmerTranslateX = useRef(new Animated.Value(-80)).current;

  // Master exit animation: signature zoom-through into the app
  const exitScale = useRef(new Animated.Value(1)).current;
  const exitOpacity = useRef(new Animated.Value(1)).current;

  const onDoneRef = useRef(onAnimationComplete);
  useEffect(() => {
    onDoneRef.current = onAnimationComplete;
  }, [onAnimationComplete]);

  useEffect(() => {
    // 1. Entrance spring for brand emblem
    Animated.spring(logoScale, {
      toValue: 1,
      friction: 5.5,
      tension: 60,
      useNativeDriver: true,
    }).start();

    // 2. Ambient neural ripple loop
    const rippleLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(rippleScale, {
            toValue: 1.65,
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
            toValue: 0.7,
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
          toValue: 1.18,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glowScale, {
          toValue: 0.95,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    glowLoop.start();

    // 4. Shimmer loader sweep loop
    const shimmerLoop = Animated.loop(
      Animated.timing(shimmerTranslateX, {
        toValue: 90,
        duration: 950,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    shimmerLoop.start();

    // 5. Signature outro transition
    const outroTimer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(exitScale, {
          toValue: 1.07,
          duration: 300,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(exitOpacity, {
          toValue: 0,
          duration: 300,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
          useNativeDriver: true,
        }),
      ]).start(() => {
        onDoneRef.current?.();
      });
    }, 1800);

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
  ]);

  return (
    <View style={styles.container} accessibilityLabel="LocalMind AI Splash">
      <StatusBar barStyle="light-content" backgroundColor={BG} translucent={true} />

      {/* ── Ambient Radial Glow Backdrop ── */}
      <View pointerEvents="none" style={styles.ambientBackdrop}>
        <LinearGradient
          colors={['rgba(99, 102, 241, 0.32)', 'rgba(124, 58, 237, 0.12)', 'transparent']}
          style={styles.ambientGradient}
          start={{ x: 0.5, y: 0.35 }}
          end={{ x: 0.5, y: 0.85 }}
        />
      </View>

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
        <View style={[styles.logoStack, isCompact && styles.logoStackCompact]}>
          {/* Subtle outer breathing ring */}
          <Animated.View
            style={[
              styles.outerRing,
              isCompact && styles.outerRingCompact,
              {
                transform: [{ scale: glowScale }],
              },
            ]}
          />

          {/* Expanding neural ripple ring */}
          <Animated.View
            style={[
              styles.rippleRing,
              isCompact && styles.rippleRingCompact,
              {
                opacity: rippleOpacity,
                transform: [{ scale: rippleScale }],
              },
            ]}
          />

          {/* Logo Card with LinearGradient and Radiant Vector Brain Emblem */}
          <Animated.View
            style={[
              styles.logoCardWrapper,
              isCompact && styles.logoCardWrapperCompact,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}>
            <LinearGradient
              colors={['#4F46E5', '#7C3AED']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.logoCard, isCompact && styles.logoCardCompact]}>
              <Icon
                name="brain"
                size={isCompact ? 44 : 52}
                color="#FFFFFF"
              />
            </LinearGradient>
          </Animated.View>
        </View>

        {/* ── Brand Wordmark & Tagline ── */}
        <View style={styles.textSection}>
          <AppText style={[styles.brandTitle, isCompact && styles.brandTitleCompact]} weight="bold">
            LocalMind
          </AppText>

          {/* Sovereign Intelligence Badge */}
          <View style={styles.badge}>
            <View style={styles.statusDot} />
            <AppText style={styles.badgeText} weight="bold">
              SOVEREIGN NEURAL WORKSPACE
            </AppText>
          </View>

          {/* Sleek Modern Indeterminate Shimmer Loader */}
          <View style={styles.shimmerTrack}>
            <Animated.View
              style={[
                styles.shimmerThumbWrapper,
                {
                  transform: [{ translateX: shimmerTranslateX }],
                },
              ]}>
              <LinearGradient
                colors={['#6366F1', '#A855F7']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.shimmerThumb}
              />
            </Animated.View>
          </View>

          <AppText style={styles.captionText} weight="medium">
            Initializing private neural engine...
          </AppText>
        </View>
      </Animated.View>

      {/* ── Bottom Security Stamp ── */}
      <View style={styles.footerWrapper}>
        <Icon name="shield-check" size={14} color="#6366F1" style={{ marginRight: 6 }} />
        <AppText style={styles.footerText} weight="semibold">
          100% On-Device & Air-Gapped
        </AppText>
      </View>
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
  ambientBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ambientGradient: {
    width: '100%',
    height: '100%',
  },
  contentWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 24,
  },
  logoStack: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  logoStackCompact: {
    width: 150,
    height: 150,
    marginBottom: 16,
  },
  outerRing: {
    position: 'absolute',
    width: 172,
    height: 172,
    borderRadius: 86,
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.25)',
  },
  outerRingCompact: {
    width: 142,
    height: 142,
    borderRadius: 71,
  },
  rippleRing: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.5)',
  },
  rippleRingCompact: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  logoCardWrapper: {
    borderRadius: 28,
    elevation: 16,
    shadowColor: ACCENT,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
  },
  logoCardWrapperCompact: {
    borderRadius: 24,
  },
  logoCard: {
    width: 98,
    height: 98,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: 'rgba(199, 210, 254, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCardCompact: {
    width: 82,
    height: 82,
    borderRadius: 24,
  },
  textSection: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 32,
    lineHeight: 38,
    color: WHITE,
    letterSpacing: -0.6,
    marginBottom: 10,
  },
  brandTitleCompact: {
    fontSize: 26,
    lineHeight: 32,
    marginBottom: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(142, 124, 255, 0.38)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 18,
    marginBottom: 24,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: STATUS_GREEN,
    marginRight: 8,
  },
  badgeText: {
    fontSize: 10.5,
    color: BRAND_BADGE_TEXT,
    letterSpacing: 1.2,
  },
  shimmerTrack: {
    width: 140,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
    marginBottom: 12,
  },
  shimmerThumbWrapper: {
    width: 54,
    height: 4,
  },
  shimmerThumb: {
    width: 54,
    height: 4,
    borderRadius: 2,
  },
  captionText: {
    fontSize: 12.5,
    color: MUTED,
    letterSpacing: 0.3,
  },
  footerWrapper: {
    position: 'absolute',
    bottom: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerText: {
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.45)',
    letterSpacing: 0.4,
  },
});
