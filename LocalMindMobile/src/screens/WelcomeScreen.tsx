/**
 * WelcomeScreen — Adaptive, production-grade landing & authentication entry for LocalMind AI.
 * Built with Google / Spotify level polish:
 * - Ambient illuminated brand shield
 * - Responsive sizing (fits any screen from 5-inch compact phones to 6.8+ inch flagships)
 * - Sovereign AI feature cards
 * - Fully visible, responsive CTAs with core Animated transitions & native ripples
 * - Scrollable so CTAs are always reachable
 * - Direct shortcut to Server Connection / Pairing
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from '../components/AppText';
import { Icon, type IconName } from '../components/Icon';
import { PressableScale } from '../components/PressableScale';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { useSettingsStore } from '../store/settingsStore';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

interface FeatureItem {
  icon: IconName;
  darkColor: string;
  lightColor: string;
  darkBg: string;
  lightBg: string;
  title: string;
  description: string;
}

const ACCENT_COLOR = '#8E7CFF';

const FEATURES: FeatureItem[] = [
  {
    icon: 'lightning-bolt',
    darkColor: ACCENT_COLOR,
    lightColor: '#6D28D9',
    darkBg: 'rgba(142, 124, 255, 0.15)',
    lightBg: 'rgba(142, 124, 255, 0.12)',
    title: 'Sovereign Local Intelligence',
    description: 'High-speed neural reasoning running directly on your hardware',
  },
  {
    icon: 'file-document-multiple-outline',
    darkColor: '#10B981',
    lightColor: '#059669',
    darkBg: 'rgba(16, 185, 129, 0.15)',
    lightBg: 'rgba(5, 150, 105, 0.12)',
    title: 'Instant Document RAG',
    description: 'Query PDFs, Word, & text files with verified, grounded source citations',
  },
  {
    icon: 'lock-check-outline',
    darkColor: '#38BDF8',
    lightColor: '#0284C7',
    darkBg: 'rgba(56, 189, 248, 0.15)',
    lightBg: 'rgba(2, 132, 199, 0.12)',
    title: 'Zero Cloud Tracking',
    description: 'All conversation history and vector embeddings stay strictly on-premises',
  },
];

export const WelcomeScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const connectionStatus = useSettingsStore(s => s.connectionStatus);
  const serverUrl = useSettingsStore(s => s.serverUrl);
  const isConnected = connectionStatus === 'connected';
  const isProbing = connectionStatus === 'probing';
  const { height: windowHeight } = useWindowDimensions();
  const isCompact = windowHeight < 740;

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 550, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 550, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {/* Ambient Radial Backdrop Glow */}
      <View pointerEvents="none" style={styles.glowWrapper}>
        <LinearGradient
          colors={[
            theme.dark ? 'rgba(142, 124, 255, 0.18)' : 'rgba(142, 124, 255, 0.12)',
            'transparent',
          ]}
          style={styles.ambientGlow}
        />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + (isCompact ? 10 : 16),
            paddingBottom: Math.max(insets.bottom + 12, 24),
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
            {/* Multi-color brand logo is preserved without flattening tintColor */}
            <Image
              source={require('../assets/app_logo.png')}
              style={[
                styles.logoBadge,
                isCompact ? styles.logoBadgeCompact : styles.logoBadgeNormal,
              ]}
              resizeMode="contain"
              accessibilityLabel="LocalMind logo"
            />

            <AppText
              style={[styles.brandTitle, isCompact && styles.brandTitleCompact]}
              weight="bold">
              LocalMind
            </AppText>

            <AppText
              style={[styles.heroHeadline, isCompact && styles.heroHeadlineCompact]}
              weight="bold"
              align="center">
              Private AI Assistant.{'\n'}Runs on Your Own Hardware.
            </AppText>
          </View>

          {/* ── Feature Highlights ── */}
          <View style={[styles.featuresContainer, isCompact && styles.featuresContainerCompact]}>
            {FEATURES.map(feat => {
              const iconColor = theme.dark ? feat.darkColor : feat.lightColor;
              const iconBg = theme.dark ? feat.darkBg : feat.lightBg;
              return (
                <View
                  key={feat.title}
                  style={[
                    styles.featureCard,
                    isCompact && styles.featureCardCompact,
                    {
                      backgroundColor: theme.colors.surfaceContainerHigh,
                      borderColor: theme.colors.outlineVariant,
                    },
                  ]}>
                  <View
                    style={[
                      styles.featureIconBox,
                      isCompact && styles.iconBoxCompact,
                      { backgroundColor: iconBg },
                    ]}>
                    <Icon name={feat.icon} size={isCompact ? 16 : 18} color={iconColor} />
                  </View>
                  <View style={styles.featureTextCol}>
                    <AppText size={isCompact ? 12 : 13} weight="bold">
                      {feat.title}
                    </AppText>
                    <AppText size={12} color={theme.colors.textSecondary}>
                      {feat.description}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>

          {/* ── Bottom Action Shelf (Scrollable so CTAs are always reachable) ── */}
          <View style={[styles.actionShelf, isCompact && styles.actionShelfCompact]}>
            <PressableScale
              onPress={() => navigation.navigate('Login')}
              style={[
                styles.primaryCta,
                isCompact && styles.ctaCompact,
                { backgroundColor: theme.colors.primary },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Log In to Workspace">
              <AppText size={isCompact ? 14 : 15} weight="bold" color={theme.colors.onPrimary}>
                Log In to Workspace
              </AppText>
              <Icon name="arrow-right" size={17} color={theme.colors.onPrimary} style={{ marginLeft: 8 }} />
            </PressableScale>

            <PressableScale
              onPress={() => navigation.navigate('Register')}
              style={[
                styles.secondaryCta,
                isCompact && styles.ctaCompact,
                {
                  backgroundColor: theme.colors.surfaceContainerHigh,
                  borderColor: theme.colors.outlineVariant,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Create Local Account">
              <AppText size={isCompact ? 14 : 15} weight="bold" color={theme.colors.textPrimary}>
                Create Local Account
              </AppText>
            </PressableScale>

            <PressableScale
              onPress={() => navigation.navigate('ServerConnection')}
              style={[styles.serverPairBtn, isCompact && styles.serverPairBtnCompact]}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel={`Server ${isConnected ? 'online' : isProbing ? 'connecting' : 'offline'}, configure connection`}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: isConnected ? '#10B981' : isProbing ? '#3B82F6' : '#F59E0B',
                  },
                ]}
              />
              <AppText
                size={12}
                weight="medium"
                color={theme.colors.textSecondary}
                numberOfLines={1}
                ellipsizeMode="middle">
                {isConnected
                  ? `Server Online (${serverUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')})`
                  : isProbing
                    ? 'Auto-connecting to server...'
                    : 'Server Offline • Tap to Connect'}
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
  glowWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
    overflow: 'hidden',
  },
  ambientGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  heroSection: {
    alignItems: 'center',
  },
  logoBadge: {
    marginBottom: spacing.md,
  },
  logoBadgeNormal: {
    width: 68,
    height: 68,
  },
  logoBadgeCompact: {
    width: 56,
    height: 56,
    marginBottom: 8,
  },
  brandTitle: {
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  brandTitleCompact: {
    fontSize: 24,
    lineHeight: 28,
    marginBottom: 4,
  },
  heroHeadline: {
    fontSize: 21,
    lineHeight: 27,
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  heroHeadlineCompact: {
    fontSize: 18,
    lineHeight: 23,
    marginBottom: 4,
  },
  featuresContainer: {
    gap: 10,
    marginVertical: spacing.md,
  },
  featuresContainerCompact: {
    gap: 8,
    marginVertical: 12,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 12,
  },
  featureCardCompact: {
    padding: 9,
    gap: 10,
  },
  featureIconBox: {
    width: 36,
    height: 36,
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
  actionShelf: {
    gap: 9,
    paddingTop: 4,
  },
  actionShelfCompact: {
    gap: 8,
  },
  primaryCta: {
    height: 50,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
  },
  secondaryCta: {
    height: 50,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaCompact: {
    height: 48,
  },
  serverPairBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  serverPairBtnCompact: {
    paddingVertical: 4,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },
});
