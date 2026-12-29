/**
 * WelcomeScreen — Modern, production-grade landing & authentication entry for LocalMind AI.
 * Redesigned with tier-1 fluid aesthetics:
 * - Illuminated brand badge with ambient glowing backdrop
 * - Modern typography hierarchy & chip pill badges
 * - Sleek, elevated Bento feature cards with accent pill tags
 * - High-impact LinearGradient primary CTA button with tactile spring press
 * - Refined secondary glass CTA & interactive floating server connectivity chip
 * - Fully responsive & accessible (WCAG AA certified contrast)
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from '../components/AppText';
import { BrandEmblem } from '../components/BrandEmblem';
import { Icon, type IconName } from '../components/Icon';
import { PressableScale } from '../components/PressableScale';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { useSettingsStore } from '../store/settingsStore';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

interface FeatureItem {
  icon: IconName;
  tag: string;
  accentColor: string;
  badgeBgLight: string;
  badgeBgDark: string;
  title: string;
  description: string;
}

const FEATURES: FeatureItem[] = [
  {
    icon: 'cpu-64-bit',
    tag: 'LOCAL NPU',
    accentColor: '#6366F1',
    badgeBgLight: 'rgba(99, 102, 241, 0.12)',
    badgeBgDark: 'rgba(99, 102, 241, 0.22)',
    title: 'Sovereign Intelligence',
    description: 'Neural reasoning running on-device without cloud dependence',
  },
  {
    icon: 'database-search',
    tag: 'DEEP RAG',
    accentColor: '#10B981',
    badgeBgLight: 'rgba(16, 185, 129, 0.12)',
    badgeBgDark: 'rgba(16, 185, 129, 0.22)',
    title: 'Instant Document RAG',
    description: 'Grounded citations from your PDFs, Word, & workspace files',
  },
  {
    icon: 'shield-lock-outline',
    tag: '100% PRIVATE',
    accentColor: '#0EA5E9',
    badgeBgLight: 'rgba(14, 165, 233, 0.12)',
    badgeBgDark: 'rgba(14, 165, 233, 0.22)',
    title: 'Zero Cloud Tracking',
    description: 'Conversations & embeddings stay strictly on your premises',
  },
];

export const WelcomeScreen: React.FC<Props> = props => (
  <ErrorBoundary name="WelcomeScreen">
    <WelcomeScreenInner {...props} />
  </ErrorBoundary>
);

const WelcomeScreenInner: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const connectionStatus = useSettingsStore(s => s.connectionStatus);
  const connectionDetail = useSettingsStore(s => s.connectionDetail);
  const serverUrl = useSettingsStore(s => s.serverUrl);
  const isConnected = connectionStatus === 'connected';
  const isProbing = connectionStatus === 'probing';
  const { height: windowHeight } = useWindowDimensions();
  const isCompact = windowHeight < 740;

  // Staggered entry animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 45,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();

    // Subtle pulsing for the active server indicator
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.6,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );
    pulseLoop.start();

    return () => pulseLoop.stop();
  }, [fadeAnim, slideAnim, pulseAnim]);

  const statusColor = isConnected ? '#10B981' : isProbing ? '#3B82F6' : '#F59E0B';
  const statusText = isConnected
    ? `Server Online (${serverUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')})`
    : isProbing
      ? (connectionDetail || 'Connecting to Server...')
      : 'Server Offline • Tap to Connect';

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {/* ── Ambient Radial Lighting ── */}
      <View pointerEvents="none" style={styles.ambientContainer}>
        <LinearGradient
          colors={
            theme.dark
              ? ['rgba(99, 102, 241, 0.22)', 'rgba(124, 58, 237, 0.08)', 'transparent']
              : ['rgba(99, 102, 241, 0.12)', 'rgba(199, 210, 254, 0.25)', 'transparent']
          }
          style={styles.ambientGlow}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + (isCompact ? 8 : 16),
            paddingBottom: Math.max(insets.bottom + 16, 28),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}>
        <Animated.View
          style={[
            styles.container,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}>
          {/* ── Top Hero & Brand Badge ── */}
          <View style={styles.heroSection}>
            {/* Pill Tag */}
            <View
              style={[
                styles.brandPill,
                {
                  backgroundColor: theme.dark
                    ? 'rgba(99, 102, 241, 0.14)'
                    : 'rgba(99, 102, 241, 0.08)',
                  borderColor: theme.dark
                    ? 'rgba(142, 124, 255, 0.3)'
                    : 'rgba(99, 102, 241, 0.22)',
                },
              ]}>
              <Icon
                name="star-four-points"
                size={isCompact ? 12 : 13}
                color={theme.dark ? '#A5B4FC' : '#4F46E5'}
              />
              <AppText
                size={isCompact ? 11 : 12}
                weight="bold"
                color={theme.dark ? '#A5B4FC' : '#4F46E5'}
                style={styles.brandPillText}>
                SOVEREIGN AI WORKSPACE
              </AppText>
            </View>

            {/* Illuminated Brand Logo Badge */}
            <View style={[styles.logoShieldWrapper, isCompact && styles.logoShieldWrapperCompact]}>
              <BrandEmblem size={isCompact ? 56 : 68} glow />
            </View>

            {/* Title & Tagline */}
            <AppText
              style={[styles.brandTitle, isCompact && styles.brandTitleCompact]}
              weight="bold"
              color={theme.colors.textPrimary}>
              LocalMind
            </AppText>

            <AppText
              style={[styles.heroHeadline, isCompact && styles.heroHeadlineCompact]}
              weight="bold"
              align="center"
              color={theme.colors.textPrimary}>
              Private AI Assistant
            </AppText>

            <AppText
              style={[styles.heroSubhead, isCompact && styles.heroSubheadCompact]}
              weight="medium"
              align="center"
              color={theme.colors.textSecondary}>
              Runs securely on your own hardware. Zero data leaks.
            </AppText>
          </View>

          {/* ── Feature Highlights ── */}
          <View style={[styles.featuresContainer, isCompact && styles.featuresContainerCompact]}>
            {FEATURES.map(feat => {
              const badgeBg = theme.dark ? feat.badgeBgDark : feat.badgeBgLight;
              return (
                <View
                  key={feat.title}
                  style={[
                    styles.featureCard,
                    isCompact && styles.featureCardCompact,
                    {
                      backgroundColor: theme.dark ? '#161622' : '#FFFFFF',
                      borderColor: theme.dark
                        ? 'rgba(255, 255, 255, 0.08)'
                        : 'rgba(226, 232, 240, 0.85)',
                    },
                  ]}>
                  {/* Glowing Icon Square */}
                  <View
                    style={[
                      styles.featureIconBox,
                      isCompact && styles.iconBoxCompact,
                      { backgroundColor: badgeBg },
                    ]}>
                    <Icon name={feat.icon} size={isCompact ? 18 : 20} color={feat.accentColor} />
                  </View>

                  {/* Feature Text & Tag */}
                  <View style={styles.featureTextCol}>
                    <View style={styles.featureTitleRow}>
                      <AppText
                        size={isCompact ? 13 : 14}
                        weight="bold"
                        color={theme.colors.textPrimary}>
                        {feat.title}
                      </AppText>
                      <View
                        style={[
                          styles.miniTag,
                          {
                            backgroundColor: theme.dark
                              ? 'rgba(255, 255, 255, 0.06)'
                              : 'rgba(99, 102, 241, 0.08)',
                          },
                        ]}>
                        <AppText
                          size={10}
                          weight="bold"
                          color={theme.dark ? '#A1A1AA' : '#4F46E5'}>
                          {feat.tag}
                        </AppText>
                      </View>
                    </View>
                    <AppText
                      size={isCompact ? 11 : 12}
                      color={theme.colors.textSecondary}
                      style={styles.featureDesc}>
                      {feat.description}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>

          {/* ── Bottom Action Shelf ── */}
          <View style={[styles.actionShelf, isCompact && styles.actionShelfCompact]}>
            {/* Primary Action Button (Gradient) */}
            <PressableScale
              onPress={() => navigation.navigate('Login')}
              containerStyle={styles.primaryCtaWrapper}
              accessibilityRole="button"
              accessibilityLabel="Log In to Workspace">
              <LinearGradient
                colors={['#4F46E5', '#7C3AED']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.primaryGradientBtn, isCompact && styles.ctaCompact]}>
                <AppText
                  size={isCompact ? 14 : 15}
                  weight="bold"
                  color="#FFFFFF"
                  style={styles.primaryBtnText}>
                  Log In to Workspace
                </AppText>
                <View style={styles.arrowCircle}>
                  <Icon name="arrow-right" size={15} color="#4F46E5" />
                </View>
              </LinearGradient>
            </PressableScale>

            {/* Secondary Action Button */}
            <PressableScale
              onPress={() => navigation.navigate('Register')}
              style={[
                styles.secondaryCta,
                isCompact && styles.ctaCompact,
                {
                  backgroundColor: theme.dark ? '#181924' : '#FFFFFF',
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.12)' : '#CBD5E1',
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Create Local Account">
              <Icon
                name="account-plus-outline"
                size={17}
                color={theme.colors.textPrimary}
                style={{ marginRight: 8 }}
              />
              <AppText size={isCompact ? 14 : 15} weight="bold" color={theme.colors.textPrimary}>
                Create Local Account
              </AppText>
            </PressableScale>

            {/* Server Connection Chip */}
            <PressableScale
              onPress={() => navigation.navigate('ServerConnection')}
              style={[
                styles.serverChip,
                isCompact && styles.serverChipCompact,
                {
                  backgroundColor: theme.dark ? '#14141E' : '#F1F5F9',
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
                },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel={`Server ${isConnected ? 'online' : isProbing ? 'connecting' : 'offline'}, configure connection`}>
              <Animated.View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: statusColor,
                    opacity: isProbing || isConnected ? pulseAnim : 1,
                  },
                ]}
              />
              <AppText
                size={12}
                weight="medium"
                color={theme.colors.textSecondary}
                numberOfLines={1}
                ellipsizeMode="middle"
                style={styles.serverStatusText}>
                {statusText}
              </AppText>
              <Icon
                name="chevron-right"
                size={16}
                color={theme.colors.textTertiary}
                style={{ marginLeft: 4 }}
              />
            </PressableScale>

            {/* Replay Onboarding Tour Link */}
            <PressableScale
              onPress={() => navigation.navigate('Onboarding')}
              style={styles.tourLink}
              hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Replay intro features tour">
              <Icon
                name="compass-outline"
                size={14}
                color={theme.colors.textTertiary}
                style={{ marginRight: 6 }}
              />
              <AppText size={12} weight="semibold" color={theme.colors.textSecondary}>
                Replay Feature Tour
              </AppText>
            </PressableScale>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  ambientContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 380,
    overflow: 'hidden',
  },
  ambientGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 380,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },

  /* ── Hero Section ── */
  heroSection: {
    alignItems: 'center',
    paddingTop: 4,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 13,
    borderRadius: radius.full,
    borderWidth: 1,
    marginBottom: 16,
  },
  brandPillText: {
    letterSpacing: 0.6,
  },
  logoShieldWrapper: {
    marginBottom: 14,
    borderRadius: 24,
  },
  logoShieldWrapperCompact: {
    marginBottom: 10,
  },
  logoShield: {
    width: 76,
    height: 76,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
  },
  logoShieldCompact: {
    width: 62,
    height: 62,
    borderRadius: 18,
  },
  logoImage: {},
  logoImageNormal: {
    width: 44,
    height: 44,
  },
  logoImageCompact: {
    width: 36,
    height: 36,
  },
  brandTitle: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    marginBottom: 2,
  },
  brandTitleCompact: {
    fontSize: 24,
    lineHeight: 28,
    marginBottom: 2,
  },
  heroHeadline: {
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  heroHeadlineCompact: {
    fontSize: 16,
    lineHeight: 21,
  },
  heroSubhead: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  heroSubheadCompact: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },

  /* ── Features List ── */
  featuresContainer: {
    gap: 10,
    marginVertical: 14,
  },
  featuresContainerCompact: {
    gap: 8,
    marginVertical: 10,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.xl,
    borderWidth: 1,
    gap: 12,
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  featureCardCompact: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  featureIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxCompact: {
    width: 34,
    height: 34,
    borderRadius: 10,
  },
  featureTextCol: {
    flex: 1,
    gap: 2,
  },
  featureTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  featureDesc: {
    lineHeight: 16,
  },

  /* ── Action Shelf ── */
  actionShelf: {
    gap: 10,
    paddingTop: 6,
  },
  actionShelfCompact: {
    gap: 8,
  },
  primaryCtaWrapper: {
    width: '100%',
    borderRadius: radius.full,
    elevation: 5,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.32,
    shadowRadius: 10,
  },
  primaryGradientBtn: {
    height: 52,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  primaryBtnText: {
    letterSpacing: 0.2,
  },
  arrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  secondaryCta: {
    height: 50,
    borderRadius: radius.full,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  ctaCompact: {
    height: 46,
  },
  serverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: radius.full,
    borderWidth: 1,
    alignSelf: 'center',
    marginTop: 2,
  },
  serverChipCompact: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  serverStatusText: {
    maxWidth: 240,
  },
  tourLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    alignSelf: 'center',
    marginTop: 2,
  },
});
