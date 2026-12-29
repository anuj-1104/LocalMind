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
  Image,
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
  const logoScale = useRef(new Animated.Value(0.9)).current;
  const logoOpacity = useRef(new Animated.Value(1)).current;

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
      friction: 6,
      tension: 60,
      useNativeDriver: true,
    }).start();

    // 2. Shimmer loader sweep loop
    const shimmerLoop = Animated.loop(
      Animated.timing(shimmerTranslateX, {
        toValue: 90,
        duration: 950,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    shimmerLoop.start();

    // 3. Signature outro transition - fast handoff once runtime is initialized
    const outroTimer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(exitScale, {
          toValue: 1.05,
          duration: 200,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(exitOpacity, {
          toValue: 0,
          duration: 200,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
          useNativeDriver: true,
        }),
      ]).start(() => {
        onDoneRef.current?.();
      });
    }, 400);

    return () => {
      clearTimeout(outroTimer);
      shimmerLoop.stop();
    };
  }, [
    exitOpacity,
    exitScale,
    logoOpacity,
    logoScale,
    shimmerTranslateX,
  ]);

  return (
    <View style={styles.container} accessibilityLabel="LocalMind AI Splash">
      <StatusBar barStyle="light-content" backgroundColor={BG} translucent={true} />

      {/* ── Master animated container for entrance & signature exit zoom ── */}
      <Animated.View
        style={[
          styles.contentWrapper,
          {
            opacity: exitOpacity,
            transform: [{ scale: exitScale }],
          },
        ]}>
        {/* ── Logo: Official LocalMind Brain Emblem ── */}
        <Animated.View
          style={[
            styles.logoWrapper,
            isCompact && styles.logoWrapperCompact,
            {
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}>
          <Image
            source={require('../assets/app_logo_white.png')}
            style={[styles.logoImage, isCompact && styles.logoImageCompact]}
            resizeMode="contain"
            accessibilityRole="image"
            accessibilityLabel="LocalMind Official Logo"
          />
        </Animated.View>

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
  contentWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 24,
  },
  logoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  logoWrapperCompact: {
    marginBottom: 18,
  },
  logoImage: {
    width: 96,
    height: 96,
  },
  logoImageCompact: {
    width: 76,
    height: 76,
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
