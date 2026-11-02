/**
 * Onboarding Screen — 3-step modern carousel introducing LocalMind's core superpowers.
 * Persists completion and routes user forward cleanly.
 */
import React, { useRef, useState } from 'react';
import {
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Icon, type IconName } from '../components/Icon';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { useSettingsStore } from '../store/settingsStore';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Onboarding'>;

interface Slide {
  id: string;
  icon: IconName;
  badge: string;
  title: string;
  description: string;
  accent: string;
}

const SLIDES: Slide[] = [
  {
    id: '1',
    icon: 'robot',
    badge: '100% PRIVATE',
    title: 'Server-Powered AI Assistant',
    description:
      'Interact with intelligent models hosted securely on your server. Chat, ask questions, and summarize thoughts with zero cloud leakage.',
    accent: '#8E7CFF',
  },
  {
    id: '2',
    icon: 'file-document-multiple',
    badge: 'KNOWLEDGE BASE',
    title: 'Document Intelligence',
    description:
      'Store PDFs, notes, and text files on your secure server. Semantic vector search lets you query your documents in milliseconds.',
    accent: '#34D399',
  },
  {
    id: '3',
    icon: 'server-network',
    badge: 'HIGH SPEED',
    title: 'Seamless Server Inference',
    description:
      'Connect directly to your private FastAPI backend for real-time document RAG and streaming responses.',
    accent: '#A78BFA',
  },
];

export const OnboardingScreen: React.FC<Props> = ({ navigation }) => {
  const { width, height } = useWindowDimensions();
  const theme = useTheme();
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const setCompletedOnboarding = useSettingsStore(s => s.setCompletedOnboarding);

  const handleFinish = async () => {
    await setCompletedOnboarding(true);
    navigation.replace('Welcome');
  };

  const handleNext = () => {
    if (currentIndex < SLIDES.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
    } else {
      handleFinish().catch(() => { });
    }
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / width);
    if (index !== currentIndex && index >= 0 && index < SLIDES.length) {
      setCurrentIndex(index);
    }
  };

  return (
    <Screen style={styles.container}>
      {/* Top bar with Skip button */}
      <View style={styles.topBar}>
        <View style={styles.logoRow}>
          <Image
            source={require('../assets/app_logo.png')}
            style={{ width: 28, height: 28, marginRight: 8, tintColor: theme.colors.textPrimary }}
            resizeMode="contain"
          />
          <AppText weight="bold" size={16} color={theme.colors.textPrimary} style={styles.logoText}>
            Localmind
          </AppText>
        </View>
        {currentIndex < SLIDES.length - 1 ? (
          <Pressable onPress={handleFinish} hitSlop={12} style={styles.skipBtn}>
            <AppText size={14} weight="medium" color={theme.colors.textSecondary}>
              Skip
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {/* Slides list */}
      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={item => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }, height < 740 && { paddingBottom: spacing.sm }]}>
            <View
              style={[
                styles.iconContainer,
                height < 740 && { width: 96, height: 96, borderRadius: 48, marginBottom: spacing.md },
                {
                  backgroundColor: theme.dark ? 'rgba(75, 155, 255, 0.12)' : 'rgba(103, 80, 164, 0.1)',
                  borderColor: item.accent,
                },
              ]}>
              <Icon name={item.icon} size={height < 740 ? 46 : 64} color={item.accent} />
            </View>

            <View style={[styles.badgeContainer, height < 740 && { marginBottom: spacing.xs }, { backgroundColor: 'rgba(75, 155, 255, 0.15)' }]}>
              <AppText size={11} weight="bold" color={item.accent}>
                {item.badge}
              </AppText>
            </View>

            <AppText
              variant={height < 740 ? 'title' : 'display'}
              weight="bold"
              align="center"
              color={theme.colors.textPrimary}
              style={[styles.title, height < 740 && { marginBottom: spacing.xs, lineHeight: 28 }]}>
              {item.title}
            </AppText>

            <AppText
              size={height < 740 ? 13 : 15}
              align="center"
              color={theme.colors.textSecondary}
              style={[styles.description, height < 740 && { lineHeight: 19 }]}>
              {item.description}
            </AppText>
          </View>
        )}
      />

      {/* Bottom controls */}
      <View style={styles.bottomBar}>
        {/* Pagination Dots */}
        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    i === currentIndex ? theme.colors.primary : theme.colors.outlineVariant,
                  width: i === currentIndex ? 24 : 8,
                },
              ]}
            />
          ))}
        </View>

        {/* Action button */}
        <Button
          title={currentIndex === SLIDES.length - 1 ? 'Get Started' : 'Next'}
          variant="primary"
          size="lg"
          onPress={handleNext}
          style={styles.actionBtn}
        />
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    height: 52,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoText: {
    marginLeft: spacing.xs + 2,
  },
  skipBtn: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing.xl,
  },
  iconContainer: {
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  badgeContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    marginBottom: spacing.md,
  },
  title: {
    marginBottom: spacing.md,
    lineHeight: 34,
  },
  description: {
    lineHeight: 22,
    maxWidth: 320,
  },
  bottomBar: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing['2xl'],
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
    gap: spacing.xs + 2,
  },
  dot: {
    height: 8,
    borderRadius: radius.pill,
  },
  actionBtn: {
    width: '100%',
  },
});
