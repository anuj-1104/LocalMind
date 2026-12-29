/**
 * Onboarding Screen — Modern, immersive 3-step carousel introducing LocalMind's core superpowers.
 * Redesigned with tier-1 fluid aesthetics:
 * - Rich hero card with glowing core squircle and floating status pills
 * - High-contrast modern typography & luminous pill badges
 * - Feature chip highlight pill tags for instant scannability
 * - Smooth expanding pagination pill indicators (interactive tap-to-switch)
 * - Dynamic LinearGradient action CTA button with tactile spring feedback
 * - Backward navigation between slides to prevent accidental skipping
 * - Persists completion and cleanly routes forward
 */
import React, { useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { BrandEmblem } from '../components/BrandEmblem';
import { Icon, type IconName } from '../components/Icon';
import { PressableScale } from '../components/PressableScale';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { useSettingsStore } from '../store/settingsStore';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

type Props = {
  navigation: any;
  route?: any;
};

interface Slide {
  id: string;
  icon: IconName;
  badge: string;
  cardTag: string;
  title: string;
  description: string;
  chips: [string, string, string];
  accent: string;
  gradient: [string, string];
}

const SLIDES: Slide[] = [
  {
    id: '1',
    icon: 'robot',
    badge: '100% PRIVATE & OFFLINE',
    cardTag: 'SOVEREIGN',
    title: 'Server-Powered AI Assistant',
    description:
      'Interact with intelligent neural models hosted securely on your server. Chat, create, and reason with zero cloud leakage.',
    chips: ['⚡ Local NPU', '🔒 Zero Cloud', '✦ 100% Private'],
    accent: '#6366F1',
    gradient: ['#4F46E5', '#7C3AED'],
  },
  {
    id: '2',
    icon: 'database-search',
    badge: 'DEEP KNOWLEDGE BASE',
    cardTag: 'SMART RAG',
    title: 'Document Intelligence',
    description:
      'Store PDFs, notes, and documents on your secure server. High-speed vector search delivers instant citations and grounded answers.',
    chips: ['📄 Smart RAG', '⚡ Fast Search', '🎯 Grounded'],
    accent: '#10B981',
    gradient: ['#059669', '#10B981'],
  },
  {
    id: '3',
    icon: 'server-network',
    badge: 'HIGH PERFORMANCE',
    cardTag: 'REAL-TIME',
    title: 'Seamless Server Inference',
    description:
      'Connect directly to your private backend for real-time document indexing, streaming tokens, and sovereign hardware acceleration.',
    chips: ['⚡ Streaming', '🔗 Auto-Discovery', '🛡️ Sovereign'],
    accent: '#8B5CF6',
    gradient: ['#7C3AED', '#A855F7'],
  },
];

export const OnboardingScreen: React.FC<Props> = props => (
  <ErrorBoundary name="OnboardingScreen">
    <OnboardingScreenInner {...props} />
  </ErrorBoundary>
);

const OnboardingScreenInner: React.FC<Props> = ({ navigation, route }) => {
  const { width, height } = useWindowDimensions();
  const theme = useTheme();
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const setCompletedOnboarding = useSettingsStore(s => s.setCompletedOnboarding);
  const isCompact = height < 740;
  const isPreview = Boolean(route?.params?.previewMode);

  const handleFinish = async () => {
    if (isPreview) {
      if (navigation.canGoBack?.()) {
        navigation.goBack();
      } else {
        navigation.navigate('Profile');
      }
      return;
    }
    await setCompletedOnboarding(true);
    navigation.navigate('Welcome');
  };

  const handleNext = () => {
    if (currentIndex < SLIDES.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
    } else {
      handleFinish().catch(() => {});
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      flatListRef.current?.scrollToIndex({ index: currentIndex - 1, animated: true });
    }
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / width);
    if (index !== currentIndex && index >= 0 && index < SLIDES.length) {
      setCurrentIndex(index);
    }
  };

  const activeSlide = SLIDES[currentIndex] || SLIDES[0];

  return (
    <Screen style={styles.container}>
      {/* ── Ambient Radial Lighting ── */}
      <View pointerEvents="none" style={styles.ambientWrapper}>
        <LinearGradient
          colors={
            theme.dark
              ? ['rgba(99, 102, 241, 0.18)', 'transparent']
              : ['rgba(99, 102, 241, 0.08)', 'transparent']
          }
          style={styles.ambientGlow}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      </View>

      {/* ── Top Bar with Logo & Skip Chip ── */}
      <View style={[styles.topBar, isCompact && styles.topBarCompact]}>
        <View style={styles.logoRow}>
          {currentIndex > 0 ? (
            <PressableScale
              onPress={handlePrev}
              style={[
                styles.backBtn,
                {
                  backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Previous slide">
              <Icon name="arrow-left" size={18} color={theme.colors.textPrimary} />
            </PressableScale>
          ) : (
            <BrandEmblem size={28} />
          )}
          <AppText weight="bold" size={17} color={theme.colors.textPrimary} style={styles.logoText}>
            LocalMind
          </AppText>
        </View>

        {/* Step Indicator Badge */}
        <View
          style={[
            styles.stepBadge,
            {
              backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.04)',
              borderColor: theme.dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
            },
          ]}>
          <View style={[styles.stepDot, { backgroundColor: activeSlide.accent }]} />
          <AppText size={11} weight="bold" color={theme.colors.textSecondary}>
            {`Step ${currentIndex + 1} of ${SLIDES.length}`}
          </AppText>
        </View>

        {currentIndex < SLIDES.length - 1 ? (
          <PressableScale
            onPress={handleFinish}
            style={[
              styles.skipBtn,
              {
                backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.04)',
                borderColor: theme.dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Skip onboarding">
            <AppText size={13} weight="semibold" color={theme.colors.textSecondary}>
              Skip
            </AppText>
          </PressableScale>
        ) : (
          <View style={{ width: 52 }} />
        )}
      </View>

      {/* ── Slides Carousel with safe layout measurement ── */}
      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={item => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        onScrollToIndexFailed={info => {
          flatListRef.current?.scrollToOffset({
            offset: info.index * width,
            animated: true,
          });
        }}
        renderItem={({ item }) => (
          <View
            style={[
              styles.slide,
              { width },
              isCompact && styles.slideCompact,
            ]}>
            {/* ── Modern Hero Artwork Showcase Card ── */}
            <View
              style={[
                styles.heroCard,
                isCompact && styles.heroCardCompact,
                {
                  backgroundColor: theme.dark ? '#161622' : '#FFFFFF',
                  borderColor: theme.dark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(226, 232, 240, 0.9)',
                  shadowColor: item.accent,
                },
              ]}>
              {/* Subtle background ambient mesh */}
              <LinearGradient
                colors={
                  theme.dark
                    ? ['rgba(99, 102, 241, 0.12)', 'rgba(0, 0, 0, 0.2)']
                    : ['rgba(99, 102, 241, 0.06)', 'rgba(255, 255, 255, 0.1)']
                }
                style={StyleSheet.absoluteFillObject}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              />

              {/* Concentric rings halo */}
              <View
                style={[
                  styles.outerHalo,
                  isCompact && styles.outerHaloCompact,
                  {
                    borderColor: theme.dark
                      ? 'rgba(255, 255, 255, 0.08)'
                      : 'rgba(99, 102, 241, 0.15)',
                    backgroundColor: theme.dark
                      ? 'rgba(255, 255, 255, 0.02)'
                      : 'rgba(99, 102, 241, 0.04)',
                  },
                ]}>
                <View
                  style={[
                    styles.middleHalo,
                    isCompact && styles.middleHaloCompact,
                    {
                      backgroundColor: theme.dark
                        ? 'rgba(99, 102, 241, 0.12)'
                        : 'rgba(99, 102, 241, 0.08)',
                    },
                  ]}>
                  {/* Glowing Core Squircle */}
                  <LinearGradient
                    colors={item.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.coreSquircle,
                      isCompact && styles.coreSquircleCompact,
                      {
                        shadowColor: item.accent,
                      },
                    ]}>
                    <Icon name={item.icon} size={isCompact ? 40 : 48} color="#FFFFFF" />
                  </LinearGradient>
                </View>
              </View>

              {/* Floating Top-Right Pill */}
              <View
                style={[
                  styles.cardCornerBadge,
                  {
                    backgroundColor: theme.dark ? '#1F2030' : '#FFFFFF',
                    borderColor: theme.dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                    shadowColor: item.accent,
                  },
                ]}>
                <Icon name="star-four-points" size={11} color={item.accent} />
                <AppText size={10} weight="bold" color={item.accent} style={{ marginLeft: 4 }}>
                  {item.cardTag}
                </AppText>
              </View>
            </View>

            {/* ── Pill Tag Badge ── */}
            <View
              style={[
                styles.pillBadge,
                isCompact && styles.pillBadgeCompact,
                {
                  backgroundColor: theme.dark
                    ? 'rgba(99, 102, 241, 0.14)'
                    : 'rgba(99, 102, 241, 0.08)',
                  borderColor: theme.dark
                    ? 'rgba(142, 124, 255, 0.3)'
                    : 'rgba(99, 102, 241, 0.22)',
                },
              ]}>
              <Icon name="star-four-points" size={12} color={item.accent} style={{ marginRight: 6 }} />
              <AppText size={11} weight="bold" color={item.accent} style={styles.pillBadgeText}>
                {item.badge}
              </AppText>
            </View>

            {/* ── Slide Title ── */}
            <AppText
              weight="bold"
              align="center"
              color={theme.colors.textPrimary}
              style={[styles.title, isCompact && styles.titleCompact]}>
              {item.title}
            </AppText>

            {/* ── Slide Description ── */}
            <AppText
              size={isCompact ? 13 : 14}
              align="center"
              color={theme.colors.textSecondary}
              style={[styles.description, isCompact && styles.descriptionCompact]}>
              {item.description}
            </AppText>

            {/* ── Micro Feature Chips ── */}
            <View style={[styles.chipsRow, isCompact && styles.chipsRowCompact]}>
              {item.chips.map((chip: string, idx: number) => (
                <View
                  key={idx}
                  style={[
                    styles.featureChip,
                    {
                      backgroundColor: theme.dark
                        ? 'rgba(255, 255, 255, 0.06)'
                        : 'rgba(241, 245, 249, 0.9)',
                      borderColor: theme.dark
                        ? 'rgba(255, 255, 255, 0.08)'
                        : 'rgba(226, 232, 240, 0.9)',
                    },
                  ]}>
                  <AppText
                    size={isCompact ? 10 : 11}
                    weight="semibold"
                    color={theme.colors.textSecondary}>
                    {chip}
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        )}
      />

      {/* ── Bottom Controls ── */}
      <View style={[styles.bottomBar, isCompact && styles.bottomBarCompact]}>
        {/* Dynamic Expanding Pagination Dots with Direct Tap Navigation */}
        <View style={styles.dotsRow}>
          {SLIDES.map((slide, i) => {
            const isActive = i === currentIndex;
            return (
              <PressableScale
                key={slide.id}
                onPress={() => {
                  flatListRef.current?.scrollToIndex({ index: i, animated: true });
                }}
                accessibilityRole="button"
                accessibilityLabel={`Go to slide ${i + 1}`}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: isActive
                        ? activeSlide.accent
                        : theme.dark
                          ? 'rgba(255, 255, 255, 0.16)'
                          : '#CBD5E1',
                      width: isActive ? 28 : 8,
                    },
                  ]}
                />
              </PressableScale>
            );
          })}
        </View>

        {/* Primary Action Button (Gradient with arrow circle) */}
        <PressableScale
          onPress={handleNext}
          containerStyle={styles.actionBtnWrapper}
          accessibilityRole="button"
          accessibilityLabel={
            currentIndex === SLIDES.length - 1
              ? isPreview
                ? 'Finish tour'
                : 'Get Started'
              : 'Next slide'
          }>
          <LinearGradient
            colors={activeSlide.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[styles.actionBtn, isCompact && styles.actionBtnCompact]}>
            <AppText size={isCompact ? 14 : 15} weight="bold" color="#FFFFFF" style={styles.btnText}>
              {currentIndex === SLIDES.length - 1
                ? isPreview
                  ? 'Done'
                  : 'Get Started'
                : 'Continue'}
            </AppText>
            <View style={styles.arrowCircle}>
              <Icon
                name={currentIndex === SLIDES.length - 1 ? 'arrow-right' : 'chevron-right'}
                size={16}
                color={activeSlide.accent}
              />
            </View>
          </LinearGradient>
        </PressableScale>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  ambientWrapper: {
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

  /* ── Top Bar ── */
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    height: 54,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  topBarCompact: {
    height: 46,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  stepBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  stepDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  logoText: {
    letterSpacing: -0.4,
  },
  skipBtn: {
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
  },

  /* ── Slides ── */
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.sm,
  },
  slideCompact: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 0,
  },

  /* ── Hero Artwork Card ── */
  heroCard: {
    width: '100%',
    maxWidth: 340,
    height: 190,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    overflow: 'hidden',
    position: 'relative',
    elevation: 3,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
  },
  heroCardCompact: {
    height: 160,
    marginBottom: 14,
  },
  outerHalo: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerHaloCompact: {
    width: 118,
    height: 118,
    borderRadius: 59,
  },
  middleHalo: {
    width: 114,
    height: 114,
    borderRadius: 57,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middleHaloCompact: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  coreSquircle: {
    width: 80,
    height: 80,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
  },
  coreSquircleCompact: {
    width: 66,
    height: 66,
    borderRadius: 20,
    elevation: 5,
  },
  cardCornerBadge: {
    position: 'absolute',
    top: 10,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    elevation: 2,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },

  /* ── Content ── */
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    marginBottom: 12,
  },
  pillBadgeCompact: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  pillBadgeText: {
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 23,
    lineHeight: 29,
    letterSpacing: -0.5,
    marginBottom: 8,
    maxWidth: 320,
  },
  titleCompact: {
    fontSize: 19,
    lineHeight: 24,
    marginBottom: 6,
    maxWidth: 290,
  },
  description: {
    lineHeight: 20,
    maxWidth: 320,
    marginBottom: 14,
  },
  descriptionCompact: {
    lineHeight: 18,
    maxWidth: 290,
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipsRowCompact: {
    gap: 6,
  },
  featureChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },

  /* ── Bottom Bar ── */
  bottomBar: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  bottomBarCompact: {
    paddingBottom: spacing.md,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  dot: {
    height: 7,
    borderRadius: radius.pill,
  },
  actionBtnWrapper: {
    width: '100%',
    borderRadius: radius.full,
    elevation: 6,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.32,
    shadowRadius: 10,
  },
  actionBtn: {
    height: 52,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  actionBtnCompact: {
    height: 48,
  },
  btnText: {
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
});
