/**
 * SlidesScreen — Interactive Presentation & Study Slides Viewer.
 * Generates and presents animated slide decks from documents, workspaces, or topics.
 * Features story progress bars, swipe transitions, TTS narration, and Study Flashcard mode.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useRoute, useNavigation } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Icon, type IconName } from '../components/Icon';
import { Button } from '../components/Button';
import { PressableScale } from '../components/PressableScale';
import { AudioWaveform } from '../components/AudioWaveform';
import { SlidesService, cleanSlideText, type SlideDeck, type SlideItem } from '../services/slidesService';
import { speakText, stopSpeaking, subscribeTtsState } from '../services/tts';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';
import { useToast } from '../context/ToastContext';
import { hapticFeedback } from '../services/hapticService';
import Clipboard from '@react-native-clipboard/clipboard';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';

export const SlidesScreen: React.FC = () => {
  const { width: screenWidth } = useWindowDimensions();
  const theme = useTheme();
  const { colors } = theme;
  const nav = useNavigation();
  const route = useRoute<any>();
  const toast = useToast();
  const useNewDesign = useSettingsStore(s => s.useNewDesign);

  const rawTopic = route.params?.topic || route.params?.fileName || route.params?.documentTitle || route.params?.seedTopic || 'Document & Concept Overview';
  const initialTopic = cleanSlideText(rawTopic) || 'Document & Concept Overview';
  const initialFlashcardMode = Boolean(route.params?.flashcardMode);
  const documentId = route.params?.documentId || route.params?.id;
  const workspaceId = route.params?.workspaceId;
  const initialContext = route.params?.contextText || '';
  const [deck, setDeck] = useState<SlideDeck | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isFlashcardMode, setIsFlashcardMode] = useState(initialFlashcardMode);
  const [isAnswerRevealed, setIsAnswerRevealed] = useState(false);
  const [masteredCards, setMasteredCards] = useState<Record<number, boolean>>({});
  const [showNotes, setShowNotes] = useState(false);
  const [showSessionSummary, setShowSessionSummary] = useState(false);
  const [showNewDeckModal, setShowNewDeckModal] = useState(false);
  const [newTopicInput, setNewTopicInput] = useState('');

  // Reanimated values for card flip and transition
  const cardScale = useSharedValue(1);
  const slideOpacity = useSharedValue(1);
  const cardTranslateX = useSharedValue(0);
  const flipRotation = useSharedValue(0);
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const toggleFlashcardReveal = useCallback(
    (nextState?: boolean) => {
      const target = nextState ?? !isAnswerRevealed;
      if (target === isAnswerRevealed) return;
      hapticFeedback.lightTick();
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      flipRotation.value = withTiming(90, { duration: 150 });
      flipTimerRef.current = setTimeout(() => {
        setIsAnswerRevealed(target);
        flipRotation.value = -90;
        flipRotation.value = withTiming(0, { duration: 180 });
      }, 150);
    },
    [isAnswerRevealed, flipRotation],
  );

  useEffect(() => {
    mountedRef.current = true;
    const unsub = subscribeTtsState(state => {
      if (!state.isSpeaking) {
        setIsSpeaking(false);
      }
    });
    return () => {
      mountedRef.current = false;
      unsub();
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    };
  }, []);

  const loadOrCreateDeck = useCallback(
    async (topic: string, docId?: string, fcMode?: boolean) => {
      setLoading(true);
      stopSpeaking().catch(() => {});
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      flipRotation.value = 0;
      setIsSpeaking(false);
      setIsAnswerRevealed(false);
      setShowSessionSummary(false);
      try {
        const effectiveDocId = docId ?? documentId;
        const effectiveFcMode = fcMode ?? isFlashcardMode;
        const generated = await SlidesService.generateSlides(
          topic,
          initialContext || `Topic overview and key concepts for ${topic}`,
          effectiveDocId ? 'document' : (workspaceId ? 'workspace' : 'topic'),
          effectiveDocId,
          effectiveFcMode,
          workspaceId,
        );
        if (!mountedRef.current) return;
        setDeck(generated);
        setCurrentIndex(0);
        setMasteredCards({});
      } catch {
        if (mountedRef.current) {
          toast.error('Failed to generate slides. Using cached deck.');
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [documentId, workspaceId, isFlashcardMode, initialContext, toast, flipRotation],
  );

  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;
    void loadOrCreateDeck(initialTopic, documentId, initialFlashcardMode);
    return () => {
      stopSpeaking().catch(() => {});
    };
  }, [initialTopic, documentId, initialFlashcardMode, loadOrCreateDeck]);

  const currentSlide: SlideItem | undefined = deck?.slides[currentIndex];
  const totalSlides = deck?.slides.length ?? 0;
  const masteredCount = Object.values(masteredCards).filter(Boolean).length;

  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;
  const totalSlidesRef = useRef(totalSlides);
  totalSlidesRef.current = totalSlides;

  const goToSlide = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= totalSlides) return;
    hapticFeedback.slideChange();
    stopSpeaking().catch(() => {});
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    flipRotation.value = 0;
    setIsSpeaking(false);
    setIsAnswerRevealed(false);
    setShowSessionSummary(false);

    // Smooth transition
    slideOpacity.value = 0.3;
    cardScale.value = 0.96;
    cardTranslateX.value = 0;
    setCurrentIndex(nextIndex);
    slideOpacity.value = withTiming(1, { duration: 250 });
    cardScale.value = withSpring(1, { damping: 15, stiffness: 220 });
  };

  // Swipe PanResponder for intuitive mobile slide/card navigation
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.2;
        return isHorizontal && Math.abs(gestureState.dx) > 10;
      },
      onMoveShouldSetPanResponderCapture: (_, gestureState) => {
        const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.2;
        return isHorizontal && Math.abs(gestureState.dx) > 12;
      },
      onPanResponderGrant: () => {
        cardScale.value = withSpring(0.98, { damping: 15 });
      },
      onPanResponderMove: (_, gestureState) => {
        const isAtStart = currentIndexRef.current === 0 && gestureState.dx > 0;
        const isAtEnd = currentIndexRef.current === totalSlidesRef.current - 1 && gestureState.dx < 0;
        const resistance = isAtStart || isAtEnd ? 0.2 : 0.85;
        cardTranslateX.value = gestureState.dx * resistance;
      },
      onPanResponderRelease: (_, gestureState) => {
        cardScale.value = withSpring(1, { damping: 15 });
        const isSwipeLeft = gestureState.dx < -35 || (gestureState.dx < -15 && gestureState.vx < -0.3);
        const isSwipeRight = gestureState.dx > 35 || (gestureState.dx > 15 && gestureState.vx > 0.3);

        if (isSwipeLeft && currentIndexRef.current < totalSlidesRef.current - 1) {
          hapticFeedback.slideChange();
          cardTranslateX.value = withTiming(-screenWidth * 0.35, { duration: 100 }, () => {
            cardTranslateX.value = 0;
          });
          goToSlide(currentIndexRef.current + 1);
        } else if (isSwipeRight && currentIndexRef.current > 0) {
          hapticFeedback.slideChange();
          cardTranslateX.value = withTiming(screenWidth * 0.35, { duration: 100 }, () => {
            cardTranslateX.value = 0;
          });
          goToSlide(currentIndexRef.current - 1);
        } else {
          cardTranslateX.value = withSpring(0, { damping: 14, stiffness: 220 });
        }
      },
      onPanResponderTerminate: () => {
        cardScale.value = withSpring(1);
        cardTranslateX.value = withSpring(0);
      },
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    }),
  ).current;

  const handleToggleSpeak = async () => {
    if (!currentSlide) return;
    if (isSpeaking) {
      await stopSpeaking();
      setIsSpeaking(false);
      return;
    }

    setIsSpeaking(true);
    const textToRead = `${currentSlide.title}. ${currentSlide.subtitle || ''}. Key points: ${currentSlide.bulletPoints.join('. ')}. Key Takeaway: ${currentSlide.keyTakeaway}`;
    try {
      await speakText(textToRead, `slide_${currentSlide.id}`);
    } catch {
      setIsSpeaking(false);
    }
  };

  const handleShare = async () => {
    if (!deck) return;
    const text = `📊 Presentation Deck: ${deck.title}\n\n` +
      deck.slides.map(s => `[Slide ${s.slideNumber}] ${s.title}\n• ${s.bulletPoints.join('\n• ')}\n💡 Takeaway: ${s.keyTakeaway}\n`).join('\n');
    try {
      await Share.share({ message: text });
    } catch { }
  };

  const handleCreateNew = async () => {
    if (!newTopicInput.trim()) return;
    const topic = newTopicInput.trim();
    setShowNewDeckModal(false);
    setNewTopicInput('');
    await loadOrCreateDeck(topic);
  };

  const animatedCardStyle = useAnimatedStyle(() => ({
    opacity: slideOpacity.value,
    transform: [{ translateX: cardTranslateX.value }, { scale: cardScale.value }],
  }));

  const animatedFlipStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${flipRotation.value}deg` }],
  }));

  return (
    <UI.ErrorBoundary name="SlidesScreen">
    <Screen contentContainerStyle={styles.container}>
      {/* Top Header Controls */}
      <View style={styles.topBar}>
        {useNewDesign ? (
          <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => nav.goBack()} style={styles.iconButton}>
            <Icon name="arrow-left" size={22} color={colors.textPrimary} />
          </PressableScale>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => nav.goBack()} hitSlop={8} style={styles.iconButton}>
            <Icon name="arrow-left" size={22} color={colors.textPrimary} />
          </Pressable>
        )}

        <View style={styles.deckInfo}>
          <AppText variant="subtitle" weight="bold" numberOfLines={1} ellipsizeMode="middle">
            {deck?.title ? cleanSlideText(deck.title) : 'Loading Deck...'}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <AppText size={11} color={colors.textSecondary}>
              Slide {totalSlides > 0 ? currentIndex + 1 : 0} of {totalSlides}
            </AppText>
            {useNewDesign && isFlashcardMode && (
              <UI.Badge
                label="FLASHCARDS"
                tone="violet"
                size="sm"
              />
            )}
          </View>
        </View>

        <View style={styles.headerActions}>
          {/* Read Aloud Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Read slide presentation aloud"
            onPress={handleToggleSpeak}
            style={[
              styles.actionPill,
              {
                backgroundColor: isSpeaking ? colors.primaryContainer : colors.surfaceContainerHigh,
                borderColor: isSpeaking ? colors.primary : colors.outlineVariant,
              },
            ]}>
            <Icon
              name={isSpeaking ? 'volume-high' : 'volume-medium'}
              size={18}
              color={isSpeaking ? colors.primary : colors.textSecondary}
            />
            {isSpeaking ? (
              <View style={{ marginLeft: 4 }}>
                <AudioWaveform isActive={isSpeaking} barCount={4} maxHeight={14} barWidth={2} />
              </View>
            ) : null}
          </Pressable>

          {/* Share Deck Outline */}
          {useNewDesign ? (
            <PressableScale accessibilityRole="button" accessibilityLabel="Share slide presentation" onPress={handleShare} style={styles.iconButton}>
              <Icon name="share-variant" size={20} color={colors.textSecondary} />
            </PressableScale>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Share slide presentation" onPress={handleShare} style={styles.iconButton} hitSlop={8}>
              <Icon name="share-variant" size={20} color={colors.textSecondary} />
            </Pressable>
          )}

          {/* New Deck Plus Button */}
          {useNewDesign ? (
            <PressableScale accessibilityRole="button" accessibilityLabel="Generate new slide deck" onPress={() => setShowNewDeckModal(true)} style={styles.iconButton}>
              <Icon name="plus" size={22} color={colors.primary} />
            </PressableScale>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Generate new slide deck" onPress={() => setShowNewDeckModal(true)} style={styles.iconButton} hitSlop={8}>
              <Icon name="plus" size={22} color={colors.primary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Segmented Story Progress Bars */}
      <View style={styles.progressRow}>
        {Array.from({ length: totalSlides }).map((_, i) => (
          <Pressable
            key={i}
            onPress={() => goToSlide(i)}
            style={[
              styles.progressBarSegment,
              {
                backgroundColor:
                  i === currentIndex
                    ? colors.primary
                    : i < currentIndex
                    ? colors.primaryContainer
                    : colors.outlineVariant,
              },
            ]}
          />
        ))}
      </View>

      {/* Main Slide Presentation Stage */}
      {loading ? (
        <View style={styles.loadingStage}>
          <Icon name="presentation-play" size={48} color={colors.primary} />
          <AppText variant="subtitle" weight="bold" style={{ marginTop: 12 }}>
            Synthesizing Interactive Slides...
          </AppText>
          <AppText size={12} color={colors.textSecondary} style={{ marginTop: 4 }}>
            Extracting core arguments, key findings & speaker notes
          </AppText>
        </View>
      ) : currentSlide ? (
        <ScrollView style={styles.slideScroll} contentContainerStyle={styles.slideScrollContent}>
          <Animated.View
            {...panResponder.panHandlers}
            style={[
              styles.slideCard,
              animatedCardStyle,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
                ...elevation(3, colors.shadow),
              },
            ]}>
            {/* Active Recall Mastery Celebration Card */}
            {showSessionSummary && isFlashcardMode ? (
              <View style={styles.celebrationCard}>
                <View style={[styles.celebrationIconBox, { backgroundColor: theme.dark ? 'rgba(245, 158, 11, 0.18)' : '#FEF3C7' }]}>
                  <Icon name="trophy-award" size={44} color="#F59E0B" />
                </View>

                <AppText variant="title" weight="bold" align="center" style={{ marginTop: 12 }}>
                  Active Recall Complete!
                </AppText>

                <AppText size={13} color={colors.textSecondary} align="center" style={{ marginTop: 4 }}>
                  {`Reviewed all ${totalSlides} key takeaway cards`}
                </AppText>

                {/* Score Badge */}
                <View style={[styles.scoreBadgeBox, { backgroundColor: theme.dark ? '#1E2333' : '#EEF2FF', borderColor: colors.primary + '40' }]}>
                  <AppText size={26} weight="bold" color={colors.primary}>
                    {masteredCount} / {totalSlides}
                  </AppText>
                  <AppText size={12} weight="bold" color={colors.primary} style={{ marginTop: 2 }}>
                    {totalSlides > 0 ? Math.round((masteredCount / totalSlides) * 100) : 0}% RETENTION SCORE
                  </AppText>
                </View>

                <AppText size={13} color={colors.textSecondary} align="center" style={{ marginTop: 12, marginHorizontal: 12 }}>
                  {masteredCount === totalSlides
                    ? '🌟 Perfect score! You have completely mastered this material.'
                    : masteredCount >= Math.ceil(totalSlides * 0.7)
                    ? '🎉 Excellent retention! High understanding of key points.'
                    : '💪 Solid effort! Reviewing missed cards cements memory.'}
                </AppText>

                {/* Action Buttons */}
                <View style={styles.celebrationBtnRow}>
                  <Pressable
                    onPress={() => {
                      hapticFeedback.lightTick();
                      setMasteredCards({});
                      setCurrentIndex(0);
                      setIsAnswerRevealed(false);
                      setShowSessionSummary(false);
                    }}
                    style={[styles.celebrationBtn, { backgroundColor: colors.primary }]}>
                    <Icon name="refresh" size={16} color="#FFFFFF" />
                    <AppText size={13} weight="bold" color="#FFFFFF" style={{ marginLeft: 6 }}>
                      Practice Again
                    </AppText>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      hapticFeedback.lightTick();
                      setIsFlashcardMode(false);
                      setShowSessionSummary(false);
                      setCurrentIndex(0);
                    }}
                    style={[styles.celebrationBtn, { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.outlineVariant, borderWidth: 1 }]}>
                    <Icon name="presentation-play" size={16} color={colors.textPrimary} />
                    <AppText size={13} weight="bold" color={colors.textPrimary} style={{ marginLeft: 6 }}>
                      View Slides
                    </AppText>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                {/* Slide Header Tag & Mode Switch */}
                <View style={styles.slideTopBadgeRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={[styles.tagBadge, { backgroundColor: colors.primaryContainer }]}>
                      <Icon name={currentSlide.iconName as IconName} size={14} color={colors.primary} />
                      <AppText size={11} weight="bold" color={colors.primary} style={{ marginLeft: 4 }}>
                        {currentSlide.tag}
                      </AppText>
                    </View>
                    {isFlashcardMode && totalSlides > 0 ? (
                      <View style={[styles.tagBadge, { backgroundColor: theme.dark ? 'rgba(16, 185, 129, 0.18)' : '#D1FAE5' }]}>
                        <Icon name="check-circle" size={13} color="#10B981" />
                        <AppText size={11} weight="bold" color="#10B981" style={{ marginLeft: 4 }}>
                          {masteredCount}/{totalSlides} Mastered
                        </AppText>
                      </View>
                    ) : null}
                  </View>

                  {/* Study Mode vs Presentation Mode Toggle */}
                  <Pressable
                    onPress={() => {
                      setIsFlashcardMode(prev => !prev);
                      setIsAnswerRevealed(false);
                      setShowSessionSummary(false);
                    }}
                    style={[
                      styles.studyPill,
                      {
                        backgroundColor: isFlashcardMode
                          ? colors.secondaryContainer
                          : colors.surfaceContainerHigh,
                      },
                    ]}>
                    <Icon
                      name={isFlashcardMode ? 'cards-outline' : 'presentation-play'}
                      size={14}
                      color={isFlashcardMode ? colors.secondary : colors.textSecondary}
                    />
                    <AppText
                      size={11}
                      weight="bold"
                      color={isFlashcardMode ? colors.secondary : colors.textSecondary}
                      style={{ marginLeft: 4 }}>
                      {isFlashcardMode ? 'Study Recall' : 'Slides'}
                    </AppText>
                  </Pressable>
                </View>

                {/* Front View: Structured Presentation Bullets */}
                {!isFlashcardMode ? (
                  <Pressable
                    onLongPress={() => {
                      hapticFeedback.longPress();
                      const slideText = `${cleanSlideText(currentSlide.title)}\n${(currentSlide.bulletPoints || []).map(b => '• ' + cleanSlideText(b)).join('\n')}\nKey Takeaway: ${cleanSlideText(currentSlide.keyTakeaway)}`;
                      Clipboard.setString(slideText);
                      toast.show(`Slide ${currentIndex + 1} copied to clipboard`);
                    }}
                    delayLongPress={350}
                    accessibilityRole="text"
                    accessibilityLabel={`Slide ${currentIndex + 1}: ${cleanSlideText(currentSlide.title)}`}
                    style={{ width: '100%' }}>
                    <AppText variant="title" weight="bold" size={22} style={styles.slideTitle}>
                      {cleanSlideText(currentSlide.title)}
                    </AppText>

                    {currentSlide.subtitle ? (
                      <AppText size={14} color={colors.textSecondary} style={styles.slideSubtitle}>
                        {cleanSlideText(currentSlide.subtitle)}
                      </AppText>
                    ) : null}

                    {/* Bullets List */}
                    <View style={styles.bulletsContainer}>
                      {currentSlide.bulletPoints.map((bullet, bIdx) => (
                        <View key={bIdx} style={styles.bulletRow}>
                          <View style={[styles.bulletDot, { backgroundColor: colors.primary }]} />
                          <AppText size={14} color={colors.textPrimary} style={styles.bulletText}>
                            {cleanSlideText(bullet)}
                          </AppText>
                        </View>
                      ))}
                    </View>

                    {/* Key Takeaway Box */}
                    <View
                      style={[
                        styles.takeawayBox,
                        {
                          backgroundColor: theme.dark ? 'rgba(99, 102, 241, 0.12)' : '#EEF2FF',
                          borderColor: colors.primary + '50',
                        },
                      ]}>
                      <Icon name="lightbulb-on" size={18} color={colors.primary} />
                      <View style={{ flex: 1, marginLeft: 8 }}>
                        <AppText size={11} weight="bold" color={colors.primary}>
                          KEY TAKEAWAY
                        </AppText>
                        <AppText size={13} weight="medium" color={colors.textPrimary} style={{ marginTop: 2 }}>
                          {cleanSlideText(currentSlide.keyTakeaway)}
                        </AppText>
                      </View>
                    </View>
                  </Pressable>
                ) : (
                  /* Active Recall Flashcard Study Mode */
                  <Animated.View style={animatedFlipStyle}>
                    <UI.InteractiveTouch
                      onPress={() => {}}
                      onDoublePress={() => toggleFlashcardReveal()}
                      accessibilityHint="Double tap to flip card and reveal or hide answer"
                      containerStyle={styles.flashcardBack}>
                    <View style={[styles.flashcardIcon, { backgroundColor: colors.secondaryContainer }]}>
                      <Icon name="school" size={32} color={colors.secondary} />
                    </View>
                    <AppText size={12} weight="bold" color={colors.secondary} style={{ letterSpacing: 0.8 }}>
                      ACTIVE RECALL TEST • CARD {currentIndex + 1} OF {totalSlides}
                    </AppText>
                    {(() => {
                      const titleText = cleanSlideText(currentSlide.title);
                      const isQuestion =
                        titleText.endsWith('?') ||
                        /^(what|which|how|why|where|when|who|explain|define|does|is|can|are)\b/i.test(titleText);
                      return (
                        <AppText variant="title" weight="bold" size={18} align="center" style={{ marginTop: 8, paddingHorizontal: 4 }}>
                          {isQuestion ? titleText : `What is the key concept of "${titleText}"?`}
                        </AppText>
                      );
                    })()}

                    {currentSlide.subtitle ? (
                      <AppText size={13} color={colors.textSecondary} align="center" style={{ marginTop: 4 }}>
                        Context: {cleanSlideText(currentSlide.subtitle)}
                      </AppText>
                    ) : null}

                    {/* Hidden Answer: Active Recall Test */}
                    {!isAnswerRevealed ? (
                      <View style={[styles.recallPromptBox, { backgroundColor: colors.surfaceContainerHigh }]}>
                        <Icon name="brain" size={24} color={colors.secondary} />
                        <AppText size={13} color={colors.textSecondary} align="center" style={{ marginVertical: 8 }}>
                          Test your memory: formulate your answer before checking!
                        </AppText>
                        <PressableScale
                          onPress={() => toggleFlashcardReveal(true)}
                          style={[styles.revealBtn, { backgroundColor: colors.primary }]}>
                          <Icon name="eye-outline" size={16} color="#FFFFFF" />
                          <AppText size={13} weight="bold" color="#FFFFFF" style={{ marginLeft: 6 }}>
                            Tap to Reveal Answer
                          </AppText>
                        </PressableScale>
                      </View>
                    ) : (
                      /* Revealed Answer Box & Self-Grading */
                      <View style={{ width: '100%', marginTop: 12 }}>
                        <View style={[styles.flashcardAnswer, { backgroundColor: colors.surfaceVariant }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                            <Icon name="check-decagram" size={15} color="#10B981" />
                            <AppText size={11} weight="bold" color="#10B981" style={{ marginLeft: 5 }}>
                              EXACT ANSWER:
                            </AppText>
                          </View>
                          <AppText size={14} weight="medium" color={colors.textPrimary}>
                            {cleanSlideText(currentSlide.keyTakeaway)}
                          </AppText>

                          {currentSlide.bulletPoints &&
                          currentSlide.bulletPoints.length > 0 &&
                          cleanSlideText(currentSlide.bulletPoints[0]) !== cleanSlideText(currentSlide.keyTakeaway) ? (
                            <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: colors.outlineVariant, paddingTop: 8 }}>
                              <AppText size={11} weight="bold" color={colors.textSecondary} style={{ marginBottom: 4 }}>
                                SUPPORTING EXPLANATION:
                              </AppText>
                              {currentSlide.bulletPoints.map((pt, pIdx) => (
                                <AppText key={pIdx} size={12} color={colors.textSecondary} style={{ marginTop: 2 }}>
                                  • {cleanSlideText(pt)}
                                </AppText>
                              ))}
                            </View>
                          ) : null}
                        </View>

                        {/* Self-Assessment Grading */}
                        <View style={[styles.evaluationBox, { alignSelf: 'stretch' }]}>
                          <AppText size={12} weight="medium" color={colors.textSecondary} align="center" style={{ marginBottom: 8 }}>
                            How well did you recall this card?
                          </AppText>
                          <View style={styles.evalBtnRow}>
                            <PressableScale
                              onPress={() => {
                                hapticFeedback.lightTick();
                                setMasteredCards(prev => ({ ...prev, [currentIndex]: false }));
                                toast.show('Marked for review');
                                if (currentIndex < totalSlides - 1) {
                                  goToSlide(currentIndex + 1);
                                } else {
                                  setShowSessionSummary(true);
                                }
                              }}
                              style={[styles.evalBtn, { backgroundColor: theme.dark ? 'rgba(239, 68, 68, 0.15)' : '#FEE2E2', borderColor: '#EF4444' }]}>
                              <Icon name="refresh" size={15} color="#EF4444" />
                              <AppText size={12} weight="bold" color="#EF4444" numberOfLines={1} style={{ marginLeft: 5 }}>
                                Needs Review
                              </AppText>
                            </PressableScale>

                            <PressableScale
                              onPress={() => {
                                hapticFeedback.lightTick();
                                setMasteredCards(prev => ({ ...prev, [currentIndex]: true }));
                                toast.success('Card mastered! +1');
                                if (currentIndex < totalSlides - 1) {
                                  goToSlide(currentIndex + 1);
                                } else {
                                  setShowSessionSummary(true);
                                }
                              }}
                              style={[styles.evalBtn, { backgroundColor: theme.dark ? 'rgba(16, 185, 129, 0.15)' : '#D1FAE5', borderColor: '#10B981' }]}>
                              <Icon name="check-bold" size={15} color="#10B981" />
                              <AppText size={12} weight="bold" color="#10B981" numberOfLines={1} style={{ marginLeft: 5 }}>
                                Got It Right!
                              </AppText>
                            </PressableScale>
                          </View>
                        </View>
                      </View>
                    )}
                    </UI.InteractiveTouch>
                  </Animated.View>
                )}

                {/* Speaker Notes Toggle */}
                <Pressable
                  onPress={() => setShowNotes(prev => !prev)}
                  style={styles.notesToggle}>
                  <Icon
                    name={showNotes ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.textSecondary}
                  />
                  <AppText size={12} color={colors.textSecondary} style={{ marginLeft: 4 }}>
                    {showNotes ? 'Hide Presenter Notes' : 'View Presenter Notes'}
                  </AppText>
                </Pressable>

                {showNotes ? (
                  <View style={[styles.speakerNotesBox, { backgroundColor: colors.surfaceVariant }]}>
                    <AppText size={12} color={colors.textSecondary} style={{ fontStyle: 'italic' }}>
                      💬 &quot;{currentSlide.speakerNotes}&quot;
                    </AppText>
                  </View>
                ) : null}

                {/* Subtle swipe navigation hint */}
                <View style={styles.swipeHintRow}>
                  <Icon name="gesture-swipe-horizontal" size={14} color={colors.textTertiary} />
                  <AppText size={11} color={colors.textTertiary} style={{ marginLeft: 4 }}>
                    Swipe left or right to switch slides
                  </AppText>
                </View>
              </>
            )}
          </Animated.View>
        </ScrollView>
      ) : null}

      {/* Bottom Navigation Dock */}
      <View style={[styles.bottomDock, { backgroundColor: colors.surface, borderTopColor: colors.outlineVariant }]}>
        <PressableScale
          onPress={() => goToSlide(currentIndex - 1)}
          disabled={currentIndex === 0}
          style={[
            styles.dockBtn,
            { opacity: currentIndex === 0 ? 0.35 : 1, backgroundColor: colors.surfaceContainerHigh },
          ]}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
          <AppText size={13} weight="medium" style={{ marginLeft: 2 }}>
            Previous
          </AppText>
        </PressableScale>

        <View style={styles.dockCounter}>
          <AppText size={13} weight="bold" color={colors.textPrimary}>
            {totalSlides > 0 ? currentIndex + 1 : 0} / {totalSlides}
          </AppText>
        </View>

        <PressableScale
          onPress={() => goToSlide(currentIndex + 1)}
          disabled={totalSlides === 0 || currentIndex >= totalSlides - 1}
          style={[
            styles.dockBtn,
            styles.dockBtnPrimary,
            {
              opacity: totalSlides === 0 || currentIndex >= totalSlides - 1 ? 0.35 : 1,
              backgroundColor: colors.primary,
            },
          ]}>
          <AppText size={13} weight="bold" color={colors.onPrimary} style={{ marginRight: 2 }}>
            Next
          </AppText>
          <Icon name="chevron-right" size={22} color={colors.onPrimary} />
        </PressableScale>
      </View>

      {/* New Deck Modal */}
      <Modal
        visible={showNewDeckModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowNewDeckModal(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowNewDeckModal(false)} />
          <View style={[styles.newDeckCard, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
            <View style={styles.modalHeader}>
              <AppText variant="subtitle" weight="bold">
                Generate AI Presentation
              </AppText>
              <Pressable onPress={() => setShowNewDeckModal(false)} hitSlop={10}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <AppText size={13} color={colors.textSecondary} style={{ marginBottom: 12 }}>
              Enter any topic, book, or technical subject to synthesize an animated slide deck:
            </AppText>
            <TextInput
              value={newTopicInput}
              onChangeText={setNewTopicInput}
              placeholder="e.g. Distributed Consensus in Edge AI"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.topicInput,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.outlineVariant,
                },
              ]}
            />
            <View style={{ marginTop: 16 }}>
              <Button
                title="Generate Slide Deck"
                variant="primary"
                onPress={handleCreateNew}
                icon="creation"
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  iconButton: {
    padding: 8,
  },
  deckInfo: {
    flex: 1,
    marginHorizontal: spacing.sm,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  progressRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: 4,
  },
  progressBarSegment: {
    flex: 1,
    height: 3.5,
    borderRadius: 2,
  },
  loadingStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  slideScroll: {
    flex: 1,
  },
  slideScrollContent: {
    padding: spacing.md,
    paddingBottom: spacing['2xl'],
    alignItems: 'center',
  },
  slideCard: {
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: spacing.lg,
    minHeight: 440,
    width: '100%',
    maxWidth: 740,
    alignSelf: 'center',
  },
  slideTopBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.full,
  },
  studyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.full,
  },
  slideTitle: {
    marginBottom: 4,
  },
  slideSubtitle: {
    marginBottom: spacing.md,
  },
  bulletsContainer: {
    marginVertical: spacing.md,
    gap: spacing.sm,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
    marginRight: 10,
  },
  bulletText: {
    flex: 1,
    lineHeight: 22,
  },
  takeawayBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.md,
  },
  flashcardBack: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  flashcardIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  flashcardAnswer: {
    width: '100%',
    padding: spacing.md,
    borderRadius: radius.md,
    marginTop: spacing.md,
  },
  recallPromptBox: {
    width: '100%',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.lg,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(142, 124, 255, 0.25)',
  },
  revealBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: radius.full,
    marginTop: 8,
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  evaluationBox: {
    width: '100%',
    marginTop: spacing.md,
    paddingTop: spacing.xs,
  },
  evalBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
  },
  evalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  notesToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingTop: spacing.sm,
  },
  speakerNotesBox: {
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginTop: 6,
  },
  bottomDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    width: '100%',
    maxWidth: 740,
    alignSelf: 'center',
  },
  dockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.full,
  },
  dockBtnPrimary: {
    paddingHorizontal: 16,
  },
  dockCounter: {
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  newDeckCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  topicInput: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 14,
  },
  celebrationCard: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    width: '100%',
  },
  celebrationIconBox: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  scoreBadgeBox: {
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  celebrationBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xl,
    width: '100%',
  },
  celebrationBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.md,
  },
  swipeHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.xs,
  },
});
