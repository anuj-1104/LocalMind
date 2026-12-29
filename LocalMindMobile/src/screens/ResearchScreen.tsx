/**
 * Deep Research Studio — Modern AI Research Lab
 * Inspired by Google NotebookLM Studio & Perplexity Pro.
 * Features:
 * - Ambient illuminated hero banner
 * - Interactive visual depth mode selector (Quick / Comprehensive / Deep)
 * - Live autonomous stepper & radar during synthesis
 * - Segmented 4-tab studio result explorer (Briefing, Sources, Perspectives, Detailed Report)
 * - Integrated Audio Waveform narration (TTS)
 * - 1-Click Studio Bridges: Chat in Studio, Create AI Slides Deck, Copy Markdown, Share
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Icon, type IconName } from '../components/Icon';
import { PressableScale } from '../components/PressableScale';
import { AudioWaveform } from '../components/AudioWaveform';
import { Markdown } from '../components/Markdown';
import { AiApi } from '../api';
import { toUserFacingError } from '../api/client';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';
import { showToast } from '../services/notificationService';
import { hapticFeedback } from '../services/hapticService';
import { speakText, stopSpeaking, subscribeTtsState } from '../services/tts';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';
import type { ResearchResponse, ResearchSource } from '../types/api-models';

const QUICK_TOPICS = [
  {
    label: '⚡ 4-Bit SLM Quantization',
    query: 'Recent breakthroughs in 4-bit SLM quantization, GGUF/AWQ performance on mobile NPUs',
  },
  {
    label: '🛡️ Air-Gapped Local RAG',
    query: 'Architectural benchmarks for privacy-first air-gapped vector search and local RAG pipelines',
  },
  {
    label: '🚀 Mobile NPU Acceleration',
    query: 'Hardware acceleration benchmarks comparing mobile NPU vs GPU for real-time local inference',
  },
  {
    label: '🧠 Neural Knowledge Distillation',
    query: 'Modern techniques in transferring reasoning capabilities from frontier models into compact SLMs',
  },
];

type ResearchDepth = 'quick' | 'comprehensive' | 'deep';

interface DepthOption {
  key: ResearchDepth;
  title: string;
  subtitle: string;
  duration: string;
  icon: IconName;
  badge?: string;
}

const DEPTH_OPTIONS: DepthOption[] = [
  {
    key: 'quick',
    title: 'Quick Insight',
    subtitle: 'Fast executive synthesis & instant takeaways',
    duration: '~3-5s',
    icon: 'lightning-bolt',
  },
  {
    key: 'comprehensive',
    title: 'Comprehensive',
    subtitle: 'Multi-source citations, key findings & authority scoring',
    duration: '~8-12s',
    icon: 'layers-outline',
    badge: 'POPULAR',
  },
  {
    key: 'deep',
    title: 'Deep Autonomous',
    subtitle: 'Multi-perspective debate, trade-offs & exhaustive report',
    duration: '~15-20s',
    icon: 'brain',
    badge: 'STUDIO PRO',
  },
];

type ResultTab = 'briefing' | 'sources' | 'tradeoffs' | 'report';

export const ResearchScreen: React.FC = () => {
  const theme = useTheme();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const isDark = theme.dark;
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 380;
  const isTablet = windowWidth >= 700;
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const PressableComp: any = useNewDesign ? UI.PressableScale : Pressable;

  const [query, setQuery] = useState('');
  const [depth, setDepth] = useState<ResearchDepth>('comprehensive');
  const [result, setResult] = useState<ResearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeTab, setActiveTab] = useState<ResultTab>('briefing');

  // Radar pulse animation for loading state
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  // Stop TTS on screen unmount or navigation change
  useFocusEffect(
    useCallback(() => {
      const unsub = subscribeTtsState(state => {
        if (!state.isSpeaking) {
          setIsSpeaking(false);
        }
      });
      return () => {
        unsub();
        stopSpeaking().catch(() => {});
        setIsSpeaking(false);
      };
    }, []),
  );

  useEffect(() => {
    let animLoop: Animated.CompositeAnimation | null = null;
    let stepTimer: NodeJS.Timeout | null = null;

    if (loading) {
      animLoop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(pulseAnim, {
              toValue: 1.25,
              duration: 900,
              easing: Easing.out(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(pulseAnim, {
              toValue: 1,
              duration: 900,
              easing: Easing.in(Easing.ease),
              useNativeDriver: true,
            }),
          ]),
          Animated.timing(rotateAnim, {
            toValue: 1,
            duration: 3000,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ]),
      );
      animLoop.start();

      // Step sequencer simulation for rich visual feedback
      setActiveStep(0);
      stepTimer = setInterval(() => {
        setActiveStep(prev => (prev < 3 ? prev + 1 : prev));
      }, 2500);
    } else {
      pulseAnim.setValue(1);
      rotateAnim.setValue(0);
    }

    return () => {
      if (animLoop) animLoop.stop();
      if (stepTimer) clearInterval(stepTimer);
    };
  }, [loading, pulseAnim, rotateAnim]);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const handleStartResearch = async () => {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      setError('Please enter a research topic or select a prompt.');
      hapticFeedback.lightTick();
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    hapticFeedback.mediumClick();

    try {
      const res = await AiApi.runResearch(cleanQuery, depth);
      setResult(res);
      setActiveTab('briefing');
      hapticFeedback.responseComplete();
    } catch (e) {
      setError(toUserFacingError(e));
      hapticFeedback.lightTick();
    } finally {
      setLoading(false);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await Clipboard.getString();
      if (text) {
        setQuery(text.trim());
        hapticFeedback.lightTick();
        showToast('Pasted from clipboard');
      }
    } catch {}
  };

  const handleToggleSpeak = async () => {
    if (!result) return;
    if (isSpeaking) {
      await stopSpeaking();
      setIsSpeaking(false);
    } else {
      setIsSpeaking(true);
      const spokenText = [
        `Executive Summary for research on ${result.query}:`,
        result.executive_summary,
        result.key_findings?.length ? `Key Findings: ${result.key_findings.join('. ')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      try {
        await speakText(spokenText, `research_${Date.now()}`);
      } catch {
        setIsSpeaking(false);
      }
    }
  };

  const copyFullReport = () => {
    if (!result) return;
    const reportText = [
      `# Deep Research Report: ${result.query}`,
      `\n## Executive Summary\n${result.executive_summary}`,
      `\n## Key Findings\n` + result.key_findings.map(f => `- ${f}`).join('\n'),
      result.conflicting_viewpoints?.length
        ? `\n## Trade-Offs & Conflicting Perspectives\n` +
          result.conflicting_viewpoints.map(cv => `- ${cv}`).join('\n')
        : '',
      result.sources?.length
        ? `\n## Verified Sources & Evidence\n` +
          result.sources.map(s => `- [${s.title}](${s.url}) (${s.domain}) — ${s.key_takeaway || ''}`).join('\n')
        : '',
      `\n## Analytical Report\n${result.detailed_report}`,
    ]
      .filter(Boolean)
      .join('\n');

    Clipboard.setString(reportText);
    hapticFeedback.lightTick();
    showToast('Full Markdown report copied to clipboard');
  };

  const shareFullReport = async () => {
    if (!result) return;
    hapticFeedback.lightTick();
    try {
      const reportText = [
        `# Deep Research: ${result.query}\n`,
        result.executive_summary ? `## Executive Summary\n${result.executive_summary}\n` : '',
        result.key_findings?.length
          ? `## Key Findings\n` + result.key_findings.map(f => `- ${f}`).join('\n') + '\n'
          : '',
        `## Analytical Report\n${result.detailed_report}`,
      ]
        .filter(Boolean)
        .join('\n');

      await Share.share({
        title: `Research: ${result.query}`,
        message: reportText,
      });
    } catch {}
  };

  const handleChatAboutReport = () => {
    if (!result) return;
    const prompt = `Let's deep-dive into our research on "${result.query}":\n\nExecutive Summary: ${result.executive_summary}`;
    navigation.navigate('Chat', { initialPrompt: prompt, autoSend: true });
  };

  const handleCreateSlidesFromReport = () => {
    if (!result) return;
    navigation.navigate('Slides', {
      topic: `Research: ${result.query}`,
      contextText: `${result.executive_summary}\n\nKey Insights:\n${result.key_findings.join('\n')}`,
      flashcardMode: false,
    });
  };

  const researchSteps = [
    { title: 'Query Decomposition', desc: 'Formulating multi-angle research hypothesis' },
    { title: 'Vector Retrieval', desc: 'Scanning indexed notes and knowledge embeddings' },
    { title: 'Evidence Cross-Checking', desc: 'Evaluating source authority and credibility' },
    { title: 'Synthesis & Debate', desc: 'Generating structured briefing and trade-offs' },
  ];

  return (
    <UI.ErrorBoundary name="ResearchScreen">
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {/* ── Studio Top Header Bar ── */}
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: isDark ? '#242B3D' : theme.colors.divider,
            paddingTop: Math.max(insets.top, 12),
          },
        ]}>
        <PressableComp
          onPress={() => navigation.goBack()}
          hitSlop={8}
          style={[styles.headerIconBtn, { backgroundColor: isDark ? '#1C212E' : '#F1F5F9' }]}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <Icon name="arrow-left" size={20} color={theme.colors.textPrimary} />
        </PressableComp>

        <View style={styles.headerTitleCol}>
          <View style={styles.headerBadgeRow}>
            <AppText weight="bold" size={16} numberOfLines={1}>
              Deep Research Studio
            </AppText>
            {useNewDesign ? (
              <UI.Badge
                label="PRO LAB"
                tone="cyan"
                size="sm"
              />
            ) : (
              <View style={[styles.headerPill, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.18)' : '#E0F2FE' }]}>
                <Icon name="auto-fix" size={11} color={isDark ? '#38BDF8' : '#0284C7'} />
                <AppText size={9.5} weight="bold" color={isDark ? '#38BDF8' : '#0284C7'} style={{ marginLeft: 3 }}>
                  PRO LAB
                </AppText>
              </View>
            )}
          </View>
          <AppText size={11} color={theme.colors.textSecondary} numberOfLines={1}>
            Multi-Source Synthesis • Fact-Checked Reasoning
          </AppText>
        </View>

        {result ? (
          <PressableComp
            onPress={() => {
              setResult(null);
              setQuery('');
              hapticFeedback.lightTick();
            }}
            hitSlop={8}
            style={[styles.headerIconBtn, { backgroundColor: isDark ? '#1C212E' : '#F1F5F9' }]}
            accessibilityRole="button"
            accessibilityLabel="New Research Query">
            <Icon name="plus" size={20} color={theme.colors.primary} />
          </PressableComp>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      <Screen
        scroll
        edges={[]}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: !result && !loading ? 24 : Math.max(insets.bottom + 84, 110),
            maxWidth: isTablet ? 860 : undefined,
            alignSelf: isTablet ? 'center' : undefined,
            width: '100%',
          },
        ]}>
        {/* ── Ambient Studio Spotlight Banner ── */}
        {!result && !loading ? (
          <LinearGradient
            colors={
              isDark
                ? ['#181924', '#14141B', '#0B0B0F']
                : ['#1E1B4B', '#312E81', '#4338CA']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.heroBanner,
              isDark && { borderColor: theme.colors.outlineVariant, borderWidth: 1 },
            ]}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <Icon name="creation" size={12} color="#FFFFFF" />
                <AppText size={10.5} weight="bold" color="#FFFFFF" style={{ marginLeft: 5 }}>
                  AUTONOMOUS INTELLIGENCE ENGINE
                </AppText>
              </View>
              <View style={styles.sovereignDot}>
                <View style={styles.greenPulseDot} />
                <AppText size={10} weight="bold" color="#34D399">
                  LOCAL AIR-GAPPED
                </AppText>
              </View>
            </View>

            <AppText variant="title" weight="bold" color="#FFFFFF" size={22} style={{ marginTop: 10 }}>
              Deep Multi-Source Research
            </AppText>

            <AppText size={12.5} color="rgba(255,255,255,0.8)" style={{ marginTop: 4, lineHeight: 18 }}>
              Formulate comprehensive intelligence briefings by fusing local notebook embeddings with multi-perspective critical debate.
            </AppText>

            {/* Quick Metrics Shelf (Responsive 3-Column Grid) */}
            <View style={styles.heroMetricsShelf}>
              <View style={styles.heroMetricItem}>
                <Icon name="shield-check" size={13} color="#38BDF8" />
                <AppText size={isCompact ? 10 : 11} weight="medium" color="#FFFFFF" style={{ marginLeft: 3 }} numberOfLines={1}>
                  Verified
                </AppText>
              </View>
              <View style={styles.metricSeparator} />
              <View style={styles.heroMetricItem}>
                <Icon name="scale-balance" size={13} color="#FBBF24" />
                <AppText size={isCompact ? 10 : 11} weight="medium" color="#FFFFFF" style={{ marginLeft: 3 }} numberOfLines={1}>
                  Trade-Offs
                </AppText>
              </View>
              <View style={styles.metricSeparator} />
              <View style={styles.heroMetricItem}>
                <Icon name="file-document-outline" size={13} color="#34D399" />
                <AppText size={isCompact ? 10 : 11} weight="medium" color="#FFFFFF" style={{ marginLeft: 3 }} numberOfLines={1}>
                  Synthesis
                </AppText>
              </View>
            </View>
          </LinearGradient>
        ) : null}

        {/* ── Research Input Console (When no active result) ── */}
        {!result && !loading ? (
          <View style={styles.inputSection}>
            <View
              style={[
                styles.consoleCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: isDark ? '#2B354C' : theme.colors.outlineVariant,
                  ...elevation(2, theme.colors.shadow),
                },
              ]}>
              <View style={styles.consoleHeader}>
                <Icon name="text-search" size={18} color={theme.colors.primary} />
                <AppText weight="bold" size={13} style={{ marginLeft: 6, color: theme.colors.textPrimary }}>
                  RESEARCH QUESTION OR TOPIC
                </AppText>
              </View>

              <TextInput
                style={[
                  styles.consoleInput,
                  { color: theme.colors.textPrimary },
                ]}
                placeholder="Ask any complex topic (e.g. Breakthroughs in 4-bit SLM quantization on mobile NPU)..."
                placeholderTextColor={theme.colors.textTertiary}
                multiline
                value={query}
                onChangeText={t => {
                  setQuery(t);
                  if (error) setError(null);
                }}
                textAlignVertical="top"
              />

              {/* Console Bottom Action Bar */}
              <View style={styles.consoleFooter}>
                <PressableScale
                  onPress={handlePasteClipboard}
                  style={[
                    styles.consoleActionPill,
                    { backgroundColor: isDark ? '#1C2230' : theme.colors.surfaceContainerHigh },
                  ]}>
                  <Icon name="content-paste" size={13} color={theme.colors.textSecondary} />
                  <AppText size={11} weight="medium" color={theme.colors.textSecondary} style={{ marginLeft: 4 }}>
                    Paste
                  </AppText>
                </PressableScale>

                {query.length > 0 ? (
                  <PressableScale
                    onPress={() => setQuery('')}
                    style={[
                      styles.consoleActionPill,
                      { backgroundColor: isDark ? '#1C2230' : theme.colors.surfaceContainerHigh },
                    ]}>
                    <Icon name="close" size={13} color={theme.colors.textSecondary} />
                    <AppText size={11} weight="medium" color={theme.colors.textSecondary} style={{ marginLeft: 4 }}>
                      Clear
                    </AppText>
                  </PressableScale>
                ) : null}

                <View style={{ flex: 1 }} />
                <AppText size={10} color={theme.colors.textTertiary}>
                  {query.length} chars
                </AppText>
              </View>
            </View>

            {/* Curated Suggestion Chips */}
            <View style={styles.suggestionsContainer}>
              <AppText size={11.5} weight="bold" color={theme.colors.textSecondary} style={{ marginBottom: 6 }}>
                RECOMMENDED PROMPTS
              </AppText>
              <View style={styles.suggestionGrid}>
                {QUICK_TOPICS.map(item => (
                  <PressableScale
                    key={item.label}
                    onPress={() => {
                      hapticFeedback.lightTick();
                      setQuery(item.query);
                      setError(null);
                    }}
                    style={[
                      styles.quickChip,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: isDark ? '#273145' : theme.colors.outlineVariant,
                      },
                    ]}>
                    <AppText size={12} weight="medium" color={theme.colors.textPrimary}>
                      {item.label}
                    </AppText>
                  </PressableScale>
                ))}
              </View>
            </View>

            {/* Depth Selector Cards */}
            <View style={{ marginTop: spacing.md }}>
              <AppText size={11.5} weight="bold" color={theme.colors.textSecondary} style={{ marginBottom: 8 }}>
                SYNTHESIS DEPTH MODE
              </AppText>
              <View style={styles.depthList}>
                {DEPTH_OPTIONS.map(opt => {
                  const isSelected = depth === opt.key;
                  return (
                    <PressableScale
                      key={opt.key}
                      onPress={() => {
                        hapticFeedback.lightTick();
                        setDepth(opt.key);
                      }}
                      style={[
                        styles.depthCard,
                        {
                          backgroundColor: isSelected
                            ? (isDark ? 'rgba(99, 102, 241, 0.16)' : '#EEF2FF')
                            : theme.colors.surface,
                          borderColor: isSelected
                            ? theme.colors.primary
                            : (isDark ? '#273145' : theme.colors.outlineVariant),
                          borderWidth: isSelected ? 1.5 : 1,
                        },
                      ]}>
                      <View style={styles.depthLeft}>
                        <View
                          style={[
                            styles.depthIconBox,
                            {
                              backgroundColor: isSelected
                                ? theme.colors.primary
                                : (isDark ? '#1C2230' : theme.colors.surfaceContainerHigh),
                            },
                          ]}>
                          <Icon
                            name={opt.icon}
                            size={18}
                            color={isSelected ? '#FFFFFF' : theme.colors.primary}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <AppText weight="bold" size={14} color={theme.colors.textPrimary}>
                              {opt.title}
                            </AppText>
                            {opt.badge ? (
                              <View
                                style={[
                                  styles.depthPillBadge,
                                  {
                                    backgroundColor:
                                      opt.badge === 'POPULAR'
                                        ? '#10B98122'
                                        : `${theme.colors.primary}22`,
                                    borderColor:
                                      opt.badge === 'POPULAR'
                                        ? '#10B98155'
                                        : `${theme.colors.primary}55`,
                                  },
                                ]}>
                                <AppText
                                  size={9}
                                  weight="bold"
                                  color={opt.badge === 'POPULAR' ? '#10B981' : theme.colors.primary}>
                                  {opt.badge}
                                </AppText>
                              </View>
                            ) : null}
                          </View>
                          <AppText size={11.5} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>
                            {opt.subtitle}
                          </AppText>
                        </View>
                      </View>

                      <View style={styles.depthRight}>
                        <AppText size={11} weight="bold" color={theme.colors.textTertiary}>
                          {opt.duration}
                        </AppText>
                        <Icon
                          name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
                          size={20}
                          color={isSelected ? theme.colors.primary : theme.colors.textTertiary}
                          style={{ marginTop: 4 }}
                        />
                      </View>
                    </PressableScale>
                  );
                })}
              </View>
            </View>
          </View>
        ) : null}

        {/* ── Autonomous Progress Stepper & Radar (Loading State) ── */}
        {loading ? (
          <View style={styles.loadingStage}>
            {/* Animated Concentric Radar Scanner */}
            <View style={styles.radarWrapper}>
              <Animated.View
                style={[
                  styles.radarPulseRing,
                  {
                    borderColor: `${theme.colors.primary}50`,
                    transform: [{ scale: pulseAnim }],
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.radarCore,
                  {
                    backgroundColor: `${theme.colors.primary}20`,
                    borderColor: theme.colors.primary,
                    transform: [{ rotate: spin }],
                  },
                ]}>
                <Icon name="auto-fix" size={32} color={theme.colors.primary} />
              </Animated.View>
            </View>

            <AppText variant="title" weight="bold" size={20} align="center" style={{ marginTop: 18 }}>
              Autonomous Research Active
            </AppText>
            <AppText size={13} color={theme.colors.textSecondary} align="center" style={{ marginTop: 4, marginHorizontal: 20 }}>
              Analyzing topic: "{query}"
            </AppText>

            {/* Live Step Progress List */}
            <View
              style={[
                styles.stepperContainer,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: isDark ? '#273145' : theme.colors.outlineVariant,
                },
              ]}>
              {researchSteps.map((step, idx) => {
                const isPassed = activeStep > idx;
                const isCurrent = activeStep === idx;
                return (
                  <View key={step.title} style={styles.stepItemRow}>
                    <View style={styles.stepIconBox}>
                      {isPassed ? (
                        <View style={[styles.stepDot, { backgroundColor: '#10B981' }]}>
                          <Icon name="check" size={12} color="#FFFFFF" />
                        </View>
                      ) : isCurrent ? (
                        <ActivityIndicator size="small" color={theme.colors.primary} />
                      ) : (
                        <View
                          style={[
                            styles.stepDot,
                            { backgroundColor: isDark ? '#242B3D' : '#E2E8F0' },
                          ]}
                        />
                      )}
                      {idx < researchSteps.length - 1 ? (
                        <View
                          style={[
                            styles.stepLine,
                            {
                              backgroundColor: isPassed
                                ? '#10B981'
                                : (isDark ? '#242B3D' : '#E2E8F0'),
                            },
                          ]}
                        />
                      ) : null}
                    </View>

                    <View style={{ flex: 1, paddingBottom: idx < researchSteps.length - 1 ? 14 : 0 }}>
                      <AppText
                        weight="bold"
                        size={13}
                        color={
                          isCurrent
                            ? theme.colors.primary
                            : isPassed
                            ? theme.colors.textPrimary
                            : theme.colors.textTertiary
                        }>
                        {step.title}
                      </AppText>
                      <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>
                        {step.desc}
                      </AppText>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* ── Studio Result Explorer (When research is generated) ── */}
        {result && !loading ? (
          <View style={styles.resultContainer}>
            {/* Research Header Card */}
            <View
              style={[
                styles.resultHeroCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: isDark ? '#293245' : theme.colors.outlineVariant,
                  ...elevation(2, theme.colors.shadow),
                },
              ]}>
              <View style={styles.resultHeroTop}>
                <View style={[styles.resultIconCircle, { backgroundColor: `${theme.colors.primary}18` }]}>
                  <Icon name="check-decagram" size={24} color={theme.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="subtitle" weight="bold" size={17} numberOfLines={2}>
                    {result.query}
                  </AppText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                    <View style={styles.badgeSuccessPill}>
                      <AppText size={9.5} weight="bold" color="#10B981">
                        SYNTHESIS COMPLETE
                      </AppText>
                    </View>
                    <AppText size={11} color={theme.colors.textSecondary}>
                      • {depth.toUpperCase()} Mode
                    </AppText>
                  </View>
                </View>
              </View>

              {/* Studio Quick Action Dock (Horizontally Scrollable) */}
              <View style={styles.actionDockContainer}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.actionDockScroll}>
                <PressableScale
                  onPress={handleToggleSpeak}
                  style={[
                    styles.dockBtn,
                    {
                      backgroundColor: isSpeaking
                        ? theme.colors.primaryContainer
                        : (isDark ? '#1F2536' : theme.colors.surfaceContainerHigh),
                      borderColor: isSpeaking ? theme.colors.primary : 'transparent',
                      borderWidth: isSpeaking ? 1 : 0,
                    },
                  ]}>
                  <Icon
                    name={isSpeaking ? 'volume-high' : 'volume-medium'}
                    size={16}
                    color={isSpeaking ? theme.colors.primary : theme.colors.textSecondary}
                  />
                  <AppText
                    size={11.5}
                    weight="bold"
                    color={isSpeaking ? theme.colors.primary : theme.colors.textSecondary}
                    style={{ marginLeft: 4 }}>
                    {isSpeaking ? 'Listening' : 'Read Aloud'}
                  </AppText>
                  {isSpeaking ? (
                    <View style={{ marginLeft: 4 }}>
                      <AudioWaveform isActive barCount={4} maxHeight={12} barWidth={2} />
                    </View>
                  ) : null}
                </PressableScale>

                <PressableScale
                  onPress={handleChatAboutReport}
                  style={[
                    styles.dockBtn,
                    { backgroundColor: isDark ? '#1F2536' : theme.colors.surfaceContainerHigh },
                  ]}>
                  <Icon name="chat-processing-outline" size={16} color={theme.colors.primary} />
                  <AppText size={11.5} weight="bold" color={theme.colors.primary} style={{ marginLeft: 4 }}>
                    Chat Report
                  </AppText>
                </PressableScale>

                <PressableScale
                  onPress={handleCreateSlidesFromReport}
                  style={[
                    styles.dockBtn,
                    { backgroundColor: isDark ? '#1F2536' : theme.colors.surfaceContainerHigh },
                  ]}>
                  <Icon name="presentation-play" size={16} color="#8B5CF6" />
                  <AppText size={11.5} weight="bold" color="#8B5CF6" style={{ marginLeft: 4 }}>
                    Make Slides
                  </AppText>
                </PressableScale>

                <PressableScale
                  onPress={copyFullReport}
                  style={[
                    styles.dockBtn,
                    { backgroundColor: isDark ? '#1F2536' : theme.colors.surfaceContainerHigh },
                  ]}>
                  <Icon name="content-copy" size={15} color={theme.colors.textSecondary} />
                  <AppText size={11.5} weight="medium" color={theme.colors.textSecondary} style={{ marginLeft: 4 }}>
                    Copy
                  </AppText>
                </PressableScale>

                <PressableScale
                  onPress={shareFullReport}
                  style={[
                    styles.dockBtn,
                    { backgroundColor: isDark ? '#1F2536' : theme.colors.surfaceContainerHigh },
                  ]}>
                  <Icon name="share-variant" size={15} color={theme.colors.textSecondary} />
                  <AppText size={11.5} weight="medium" color={theme.colors.textSecondary} style={{ marginLeft: 4 }}>
                    Share
                  </AppText>
                </PressableScale>
                </ScrollView>
              </View>
            </View>

            {/* Segmented Tab Bar */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled={true}
              contentContainerStyle={styles.tabBarScroll}>
              <PressableScale
                onPress={() => {
                  hapticFeedback.lightTick();
                  setActiveTab('briefing');
                }}
                style={[
                  styles.segmentTab,
                  activeTab === 'briefing' && {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.primary,
                  },
                ]}>
                <Icon
                  name="lightbulb-on-outline"
                  size={15}
                  color={activeTab === 'briefing' ? '#FFFFFF' : theme.colors.textSecondary}
                />
                <AppText
                  size={12}
                  weight="bold"
                  color={activeTab === 'briefing' ? '#FFFFFF' : theme.colors.textSecondary}
                  style={{ marginLeft: 5 }}>
                  Executive Briefing
                </AppText>
              </PressableScale>

              <PressableScale
                onPress={() => {
                  hapticFeedback.lightTick();
                  setActiveTab('sources');
                }}
                style={[
                  styles.segmentTab,
                  activeTab === 'sources' && {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.primary,
                  },
                ]}>
                <Icon
                  name="shield-check-outline"
                  size={15}
                  color={activeTab === 'sources' ? '#FFFFFF' : theme.colors.textSecondary}
                />
                <AppText
                  size={12}
                  weight="bold"
                  color={activeTab === 'sources' ? '#FFFFFF' : theme.colors.textSecondary}
                  style={{ marginLeft: 5 }}>
                  Sources ({result.sources?.length ?? 0})
                </AppText>
              </PressableScale>

              <PressableScale
                onPress={() => {
                  hapticFeedback.lightTick();
                  setActiveTab('tradeoffs');
                }}
                style={[
                  styles.segmentTab,
                  activeTab === 'tradeoffs' && {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.primary,
                  },
                ]}>
                <Icon
                  name="scale-balance"
                  size={15}
                  color={activeTab === 'tradeoffs' ? '#FFFFFF' : theme.colors.textSecondary}
                />
                <AppText
                  size={12}
                  weight="bold"
                  color={activeTab === 'tradeoffs' ? '#FFFFFF' : theme.colors.textSecondary}
                  style={{ marginLeft: 5 }}>
                  Trade-offs ({result.conflicting_viewpoints?.length ?? 0})
                </AppText>
              </PressableScale>

              <PressableScale
                onPress={() => {
                  hapticFeedback.lightTick();
                  setActiveTab('report');
                }}
                style={[
                  styles.segmentTab,
                  activeTab === 'report' && {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.primary,
                  },
                ]}>
                <Icon
                  name="file-document-outline"
                  size={15}
                  color={activeTab === 'report' ? '#FFFFFF' : theme.colors.textSecondary}
                />
                <AppText
                  size={12}
                  weight="bold"
                  color={activeTab === 'report' ? '#FFFFFF' : theme.colors.textSecondary}
                  style={{ marginLeft: 5 }}>
                  Detailed Report
                </AppText>
              </PressableScale>
            </ScrollView>

            {/* ── TAB 1: EXECUTIVE BRIEFING ── */}
            {activeTab === 'briefing' ? (
              <View style={styles.tabContent}>
                {/* Executive Summary Card */}
                {result.executive_summary ? (
                  <View
                    style={[
                      styles.briefingCard,
                      {
                        backgroundColor: isDark ? 'rgba(56, 189, 248, 0.08)' : '#F0F9FF',
                        borderColor: isDark ? 'rgba(56, 189, 248, 0.28)' : '#BAE6FD',
                      },
                    ]}>
                    <View style={styles.cardHeaderRow}>
                      <Icon name="auto-fix" size={18} color="#0284C7" />
                      <AppText variant="label" weight="bold" color={isDark ? '#38BDF8' : '#0369A1'}>
                        EXECUTIVE SUMMARY
                      </AppText>
                    </View>
                    <AppText size={13.5} color={theme.colors.textPrimary} style={{ marginTop: 8, lineHeight: 21 }}>
                      {result.executive_summary}
                    </AppText>
                  </View>
                ) : null}

                {/* Key Findings List */}
                {result.key_findings && result.key_findings.length > 0 ? (
                  <View
                    style={[
                      styles.sectionCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: isDark ? '#273145' : theme.colors.outlineVariant,
                      },
                    ]}>
                    <View style={styles.cardHeaderRow}>
                      <Icon name="lightbulb-on" size={18} color={theme.colors.primary} />
                      <AppText variant="label" weight="bold" color={theme.colors.textSecondary}>
                        CORE FINDINGS & DISCOVERIES ({result.key_findings.length})
                      </AppText>
                    </View>
                    <View style={{ marginTop: 10, gap: 10 }}>
                      {result.key_findings.map((f, i) => (
                        <View
                          key={i}
                          style={[
                            styles.findingCard,
                            {
                              backgroundColor: isDark ? '#19202F' : '#F8FAFC',
                              borderColor: isDark ? '#283347' : theme.colors.outlineVariant,
                            },
                          ]}>
                          <View
                            style={[
                              styles.findingNumberBadge,
                              { backgroundColor: `${theme.colors.primary}22` },
                            ]}>
                            <AppText size={11} weight="bold" color={theme.colors.primary}>
                              {i + 1}
                            </AppText>
                          </View>
                          <AppText size={13} color={theme.colors.textPrimary} style={{ flex: 1, lineHeight: 19 }}>
                            {f}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* ── TAB 2: SOURCES & EVIDENCE ── */}
            {activeTab === 'sources' ? (
              <View style={styles.tabContent}>
                {result.sources && result.sources.length > 0 ? (
                  <View style={{ gap: 10 }}>
                    {result.sources.map((src: ResearchSource, i: number) => (
                      <PressableScale
                        key={i}
                        onPress={() => {
                          if (src.url) {
                            Linking.openURL(src.url).catch(() => {});
                          }
                        }}
                        style={[
                          styles.sourceFullCard,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: isDark ? '#273145' : theme.colors.outlineVariant,
                          },
                        ]}>
                        <View style={styles.sourceTop}>
                          <View style={[styles.sourceDomainPill, { backgroundColor: isDark ? '#1E2638' : '#E2E8F0' }]}>
                            <Icon name="web" size={12} color={theme.colors.primary} />
                            <AppText size={10.5} weight="bold" color={theme.colors.primary} style={{ marginLeft: 4 }}>
                              {src.domain || 'source'}
                            </AppText>
                          </View>

                          {src.authority_score ? (
                            <View style={styles.authorityPill}>
                              <Icon name="certificate-outline" size={12} color="#10B981" />
                              <AppText size={10.5} weight="bold" color="#10B981" style={{ marginLeft: 4 }}>
                                {Math.round(src.authority_score * 100)}% Authority
                              </AppText>
                            </View>
                          ) : null}
                        </View>

                        <AppText weight="bold" size={14} color={theme.colors.textPrimary} style={{ marginTop: 6 }}>
                          {src.title}
                        </AppText>

                        {src.key_takeaway ? (
                          <View
                            style={[
                              styles.takeawaySnippet,
                              { backgroundColor: isDark ? '#171D2B' : '#F1F5F9' },
                            ]}>
                            <Icon name="format-quote-close" size={14} color={theme.colors.textTertiary} />
                            <AppText size={12} color={theme.colors.textSecondary} style={{ flex: 1, marginLeft: 6 }}>
                              {src.key_takeaway}
                            </AppText>
                          </View>
                        ) : null}

                        {src.url ? (
                          <View style={styles.sourceLinkRow}>
                            <AppText size={11} color={theme.colors.primary} numberOfLines={1} style={{ flex: 1 }}>
                              {src.url}
                            </AppText>
                            <Icon name="open-in-new" size={14} color={theme.colors.primary} />
                          </View>
                        ) : null}
                      </PressableScale>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyTabCard}>
                    <Icon name="file-question-outline" size={36} color={theme.colors.textTertiary} />
                    <AppText size={13} color={theme.colors.textSecondary} style={{ marginTop: 8 }}>
                      No direct web citations were attached to this report.
                    </AppText>
                  </View>
                )}
              </View>
            ) : null}

            {/* ── TAB 3: TRADEOFFS & PERSPECTIVES ── */}
            {activeTab === 'tradeoffs' ? (
              <View style={styles.tabContent}>
                {result.conflicting_viewpoints && result.conflicting_viewpoints.length > 0 ? (
                  <View
                    style={[
                      styles.sectionCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: isDark ? '#273145' : theme.colors.outlineVariant,
                      },
                    ]}>
                    <View style={styles.cardHeaderRow}>
                      <Icon name="scale-balance" size={18} color="#F59E0B" />
                      <AppText variant="label" weight="bold" color="#F59E0B">
                        TRADE-OFFS & CONFLICTING PERSPECTIVES
                      </AppText>
                    </View>
                    <View style={{ marginTop: 10, gap: 10 }}>
                      {result.conflicting_viewpoints.map((cv, i) => (
                        <View
                          key={i}
                          style={[
                            styles.findingCard,
                            {
                              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.08)' : '#FFFBEB',
                              borderColor: isDark ? 'rgba(245, 158, 11, 0.25)' : '#FDE68A',
                            },
                          ]}>
                          <Icon name="alert-circle-outline" size={16} color="#D97706" style={{ marginTop: 2 }} />
                          <AppText size={12.5} color={theme.colors.textPrimary} style={{ flex: 1, lineHeight: 18 }}>
                            {cv}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : (
                  <View style={styles.emptyTabCard}>
                    <Icon name="check-circle-outline" size={36} color="#10B981" />
                    <AppText size={13} color={theme.colors.textSecondary} style={{ marginTop: 8 }}>
                      Consensus reached. No critical trade-offs or conflicting viewpoints detected.
                    </AppText>
                  </View>
                )}
              </View>
            ) : null}

            {/* ── TAB 4: DETAILED REPORT ── */}
            {activeTab === 'report' ? (
              <View style={styles.tabContent}>
                <View
                  style={[
                    styles.reportCard,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: isDark ? '#273145' : theme.colors.outlineVariant,
                    },
                  ]}>
                  <Markdown content={result.detailed_report} />
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
      </Screen>

      {!result && !loading ? (
        <View
          style={[
            styles.stickyFooter,
            {
              backgroundColor: theme.colors.surface,
              borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : theme.colors.divider,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}>
          <View style={styles.stickyFooterInner}>
            {error ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: theme.colors.errorContainer,
                    borderColor: `${theme.colors.error}40`,
                    marginBottom: 8,
                  },
                ]}>
                <Icon name="alert-circle-outline" size={18} color={theme.colors.error} />
                <AppText size={13} color={theme.colors.onErrorContainer} style={{ flex: 1, marginLeft: 8 }}>
                  {error}
                </AppText>
              </View>
            ) : null}

            <PressableScale
              onPress={handleStartResearch}
              accessibilityRole="button"
              accessibilityLabel="Start Deep Research"
              style={[
                styles.launchBtn,
                { backgroundColor: theme.colors.primary, ...elevation(3, theme.colors.primary) },
              ]}>
              <Icon name="lightning-bolt" size={18} color="#FFFFFF" />
              <AppText size={15} weight="bold" color="#FFFFFF" style={{ marginLeft: 6 }}>
                Start Deep Research
              </AppText>
            </PressableScale>
          </View>
        </View>
      ) : null}
    </View>
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleCol: { flex: 1, marginLeft: 10 },
  headerBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  scrollContent: { padding: spacing.lg, width: '100%', maxWidth: 860, alignSelf: 'center' },
  heroBanner: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  sovereignDot: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(52, 211, 153, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    gap: 4,
  },
  greenPulseDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34D399' },
  heroMetricsShelf: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    marginTop: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    justifyContent: 'space-between',
  },
  heroMetricItem: { flexDirection: 'row', alignItems: 'center', flex: 1, justifyContent: 'center' },
  metricSeparator: { width: 1, height: 14, backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  inputSection: { gap: spacing.md },
  consoleCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  consoleHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  consoleInput: {
    minHeight: 88,
    fontSize: 14.5,
    lineHeight: 21,
    padding: 0,
    includeFontPadding: false,
  },
  consoleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.2)',
    paddingTop: 10,
    marginTop: 6,
    gap: 8,
  },
  consoleActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  suggestionsContainer: { marginTop: spacing.xs },
  suggestionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  depthList: { gap: 8 },
  depthCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  depthLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10, marginRight: 8 },
  depthIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depthPillBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
  },
  depthRight: { alignItems: 'flex-end', marginLeft: 6, flexShrink: 0 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    width: '100%',
  },
  stickyFooterInner: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  launchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  loadingStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  radarWrapper: {
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarPulseRing: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
  },
  radarCore: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperContainer: {
    width: '100%',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginTop: spacing.xl,
  },
  stepItemRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepIconBox: { alignItems: 'center', width: 26, marginRight: 10 },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: { width: 2, flex: 1, marginVertical: 3 },
  resultContainer: { gap: spacing.md },
  resultHeroCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  resultHeroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  resultIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeSuccessPill: {
    backgroundColor: '#10B98118',
    borderColor: '#10B98144',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  actionDockContainer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.2)',
  },
  actionDockScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  dockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  tabBarScroll: { gap: 8, paddingVertical: 4 },
  segmentTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabContent: { marginTop: spacing.xs, gap: spacing.md },
  briefingCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  sectionCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  findingCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 8,
  },
  findingNumberBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceFullCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 12,
  },
  sourceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sourceDomainPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  authorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10B98118',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  takeawaySnippet: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 8,
    borderRadius: 6,
    marginTop: 6,
  },
  sourceLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 4,
  },
  emptyTabCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    borderRadius: radius.lg,
  },
  reportCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
});
