/**
 * Deep Document Search — High-Fidelity Semantic Retrieval across Local Knowledge.
 * Inspired by Google NotebookLM Studio & Perplexity Pro:
 *  - Dedicated top app bar with navigation back button and Air-Gapped badge
 *  - Multi-source semantic vector retrieval with instant feedback
 *  - Quick confidence and document type filter pills
 *  - Read aloud (TTS) with live animated waveform indicator
 *  - 1-tap passage copying and direct chat bridge
 *  - 100% responsive across compact screens, emulators, and tablets
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { SearchBar } from '../components/Misc';
import { EmptyState, ErrorState } from '../components/States';
import { ListSkeleton } from '../components/Loader';
import { AudioWaveform } from '../components/AudioWaveform';
import { PressableScale } from '../components/PressableScale';
import { SearchApi } from '../api';
import { toUserFacingError } from '../api/client';
import { showToast } from '../services/notificationService';
import { hapticFeedback } from '../services/hapticService';
import { speakText, stopSpeaking, subscribeTtsState } from '../services/tts';
import { useAppNavigation } from '../hooks/useAppNavigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';
import type { MainStackParamList } from '../navigation/MainStack';
import type { SearchResult } from '../types/api-models';

type Route = RouteProp<MainStackParamList, 'Search'>;
type FilterType = 'all' | 'high_match' | 'pdf' | 'notes';

const SUGGESTED_QUERIES = [
  'Artificial intelligence architecture',
  'Vector search and embeddings',
  'Local offline processing benchmarks',
  'System privacy guarantees',
];

export const SearchScreen: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const appNav = useAppNavigation();
  const route = useRoute<Route>();
  const isDark = theme.dark;
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const PressableComp: any = useNewDesign ? UI.PressableScale : Pressable;

  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 380;
  const isTablet = windowWidth >= 700;

  const [query, setQuery] = useState(route.params?.initialQuery ?? '');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [speakingChunkId, setSpeakingChunkId] = useState<string | null>(null);

  // Keep speakingChunkId synchronized with TTS completion and stop on blur
  useFocusEffect(
    useCallback(() => {
      const unsub = subscribeTtsState(state => {
        if (!state.isSpeaking) {
          setSpeakingChunkId(null);
        }
      });
      return () => {
        unsub();
        stopSpeaking().catch(() => {});
        setSpeakingChunkId(null);
      };
    }, []),
  );

  const run = async (q?: string) => {
    const text = (q ?? query).trim();
    if (!text) return;
    setLoading(true);
    setError(null);
    setSearched(true);
    hapticFeedback.mediumClick();
    try {
      const res = await SearchApi.globalSearch(text);
      setResults(res.results ?? []);
      hapticFeedback.responseComplete();
    } catch (e) {
      setError(toUserFacingError(e));
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPassage = (text: string) => {
    Clipboard.setString(text);
    hapticFeedback.lightTick();
    showToast('Passage copied to clipboard.');
  };

  const handleToggleSpeakPassage = async (chunkId: string, text: string) => {
    if (speakingChunkId === chunkId) {
      await stopSpeaking();
      setSpeakingChunkId(null);
    } else {
      await stopSpeaking();
      setSpeakingChunkId(chunkId);
      try {
        await speakText(text, `search_${chunkId}`);
      } catch {
        setSpeakingChunkId(null);
      }
    }
  };

  // Filtered results
  const filteredResults = useMemo(() => {
    if (activeFilter === 'high_match') {
      return results.filter(r => r.score >= 0.7);
    }
    if (activeFilter === 'pdf') {
      return results.filter(r => r.document_name?.toLowerCase().endsWith('.pdf'));
    }
    if (activeFilter === 'notes') {
      return results.filter(
        r =>
          r.document_name?.toLowerCase().endsWith('.txt') ||
          r.document_name?.toLowerCase().endsWith('.md') ||
          !r.document_name?.includes('.'),
      );
    }
    return results;
  }, [results, activeFilter]);

  return (
    <UI.ErrorBoundary name="SearchScreen">
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {/* ── Studio Top Header Bar ── */}
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: isDark ? '#242B3D' : theme.colors.divider,
            paddingTop: Math.max(insets.top, 14),
          },
        ]}>
        <PressableComp
          onPress={() => navigation.goBack()}
          hitSlop={10}
          style={[styles.headerIconBtn, { backgroundColor: isDark ? '#1C212E' : '#F1F5F9' }]}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <Icon name="arrow-left" size={20} color={theme.colors.textPrimary} />
        </PressableComp>

        <View style={styles.headerTitleCol}>
          <View style={styles.headerBadgeRow}>
            <AppText weight="bold" size={isCompact ? 15 : 17} numberOfLines={1}>
              Deep Search
            </AppText>
            {useNewDesign ? (
              <UI.Badge
                label="AIR-GAPPED"
                tone="success"
                size="sm"
              />
            ) : (
              <View style={[styles.headerPill, { backgroundColor: isDark ? 'rgba(52, 211, 153, 0.16)' : '#D1FAE5' }]}>
                <View style={styles.statusDot} />
                <AppText size={9.5} weight="bold" color="#10B981" style={{ marginLeft: 3 }}>
                  AIR-GAPPED
                </AppText>
              </View>
            )}
          </View>
          <AppText size={11} color={theme.colors.textSecondary} numberOfLines={1}>
            Semantic Retrieval across All Documents
          </AppText>
        </View>

        {results.length > 0 ? (
          useNewDesign ? (
            <UI.Badge
              label={`${results.length} hits`}
              tone="info"
              size="sm"
            />
          ) : (
            <View style={[styles.resultCountBadge, { backgroundColor: `${theme.colors.primary}18` }]}>
              <AppText size={11} weight="bold" color={theme.colors.primary}>
                {results.length} hits
              </AppText>
            </View>
          )
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      {/* ── Search Input Console ── */}
      <View style={[styles.searchWrap, { backgroundColor: theme.colors.surface }]}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search concepts, passages, topics..."
          onSearch={() => void run()}
        />

        {/* Filter Pills Bar */}
        {searched && results.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScroll}>
            <PressableScale
              onPress={() => setActiveFilter('all')}
              style={[
                styles.filterPill,
                activeFilter === 'all'
                  ? { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }
                  : { backgroundColor: isDark ? '#1C2230' : '#F1F5F9', borderColor: theme.colors.border },
              ]}>
              <AppText
                size={11.5}
                weight="bold"
                color={activeFilter === 'all' ? '#FFFFFF' : theme.colors.textSecondary}>
                All Results ({results.length})
              </AppText>
            </PressableScale>

            <PressableScale
              onPress={() => setActiveFilter('high_match')}
              style={[
                styles.filterPill,
                activeFilter === 'high_match'
                  ? { backgroundColor: '#10B981', borderColor: '#10B981' }
                  : { backgroundColor: isDark ? '#1C2230' : '#F1F5F9', borderColor: theme.colors.border },
              ]}>
              <Icon
                name="shield-check"
                size={13}
                color={activeFilter === 'high_match' ? '#FFFFFF' : '#10B981'}
              />
              <AppText
                size={11.5}
                weight="bold"
                color={activeFilter === 'high_match' ? '#FFFFFF' : theme.colors.textSecondary}
                style={{ marginLeft: 3 }}>
                High Match (≥ 70%)
              </AppText>
            </PressableScale>

            <PressableScale
              onPress={() => setActiveFilter('pdf')}
              style={[
                styles.filterPill,
                activeFilter === 'pdf'
                  ? { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }
                  : { backgroundColor: isDark ? '#1C2230' : '#F1F5F9', borderColor: theme.colors.border },
              ]}>
              <Icon
                name="file-pdf-box"
                size={13}
                color={activeFilter === 'pdf' ? '#FFFFFF' : '#EF4444'}
              />
              <AppText
                size={11.5}
                weight="bold"
                color={activeFilter === 'pdf' ? '#FFFFFF' : theme.colors.textSecondary}
                style={{ marginLeft: 3 }}>
                PDFs
              </AppText>
            </PressableScale>

            <PressableScale
              onPress={() => setActiveFilter('notes')}
              style={[
                styles.filterPill,
                activeFilter === 'notes'
                  ? { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }
                  : { backgroundColor: isDark ? '#1C2230' : '#F1F5F9', borderColor: theme.colors.border },
              ]}>
              <Icon
                name="file-document-outline"
                size={13}
                color={activeFilter === 'notes' ? '#FFFFFF' : '#38BDF8'}
              />
              <AppText
                size={11.5}
                weight="bold"
                color={activeFilter === 'notes' ? '#FFFFFF' : theme.colors.textSecondary}
                style={{ marginLeft: 3 }}>
                Notes & Text
              </AppText>
            </PressableScale>
          </ScrollView>
        ) : null}
      </View>

      {/* ── Search Results List ── */}
      <View style={styles.flex}>
        {loading ? (
          <ListSkeleton />
        ) : error ? (
          useNewDesign ? (
            <UI.ErrorState message={error} onRetry={() => void run()} />
          ) : (
            <ErrorState message={error} onRetry={() => void run()} />
          )
        ) : !searched ? (
          <ScrollView
            contentContainerStyle={[
              styles.emptyWrap,
              { paddingBottom: Math.max(insets.bottom + 84, 100) },
            ]}>
            <View style={[styles.emptyIconCircle, { backgroundColor: isDark ? '#1C2232' : '#EEF2FF' }]}>
              <Icon name="feature-search-outline" size={38} color={theme.colors.primary} />
            </View>
            <AppText variant="title" weight="bold" size={19} align="center" style={{ marginTop: 12 }}>
              Deep Semantic Search
            </AppText>
            <AppText
              size={13}
              color={theme.colors.textSecondary}
              align="center"
              style={{ marginTop: 4, marginHorizontal: 24, lineHeight: 19 }}>
              Search across all indexed PDF research papers, technical notes, and transcripts using local neural embeddings.
            </AppText>

            {/* Deep Research Studio Quick Bridge */}
            <PressableScale
              onPress={() => {
                hapticFeedback.lightTick();
                appNav.openResearch();
              }}
              style={[
                styles.researchBridgeCard,
                {
                  backgroundColor: isDark ? 'rgba(56, 189, 248, 0.10)' : '#F0F9FF',
                  borderColor: isDark ? 'rgba(56, 189, 248, 0.30)' : '#BAE6FD',
                },
              ]}>
              <View style={[styles.researchBridgeIcon, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.20)' : '#E0F2FE' }]}>
                <Icon name="brain" size={20} color={isDark ? '#38BDF8' : '#0284C7'} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <AppText weight="bold" size={13.5} color={theme.colors.textPrimary}>
                    Deep AI Research Studio
                  </AppText>
                  <View style={[styles.studioTagPill, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.2)' : '#E0F2FE' }]}>
                    <AppText size={9} weight="bold" color={isDark ? '#38BDF8' : '#0284C7'}>
                      PRO LAB
                    </AppText>
                  </View>
                </View>
                <AppText size={11.5} color={theme.colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
                  Autonomous multi-step research & comprehensive reports
                </AppText>
              </View>
              <Icon name="chevron-right" size={18} color={isDark ? '#38BDF8' : '#0284C7'} />
            </PressableScale>

            {/* Quick Suggested Queries */}
            <View style={styles.suggestionsCard}>
              <AppText size={11.5} weight="bold" color={theme.colors.textSecondary} style={{ marginBottom: 8 }}>
                POPULAR TOPIC SEARCHES
              </AppText>
              <View style={styles.suggestedGrid}>
                {SUGGESTED_QUERIES.map(item => (
                  <PressableScale
                    key={item}
                    onPress={() => {
                      hapticFeedback.lightTick();
                      setQuery(item);
                      void run(item);
                    }}
                    style={[
                      styles.suggestedChip,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: isDark ? '#273145' : theme.colors.outlineVariant,
                      },
                    ]}>
                    <Icon name="magnify" size={13} color={theme.colors.primary} />
                    <AppText size={12} weight="medium" color={theme.colors.textPrimary} style={{ marginLeft: 5 }}>
                      {item}
                    </AppText>
                  </PressableScale>
                ))}
              </View>
            </View>
          </ScrollView>
        ) : filteredResults.length === 0 ? (
          useNewDesign ? (
            <UI.EmptyState
              title="No matches found"
              message={
                activeFilter !== 'all'
                  ? `No passages matched filter "${activeFilter.replace('_', ' ')}". Try selecting All Results.`
                  : 'Try broader search keywords or verify your uploaded documents.'
              }
              icon="magnify-close"
              actionLabel="Reset Search"
              onAction={() => {
                setActiveFilter('all');
                setQuery('');
                setSearched(false);
              }}
            />
          ) : (
            <EmptyState
              title="No matches found"
              message={
                activeFilter !== 'all'
                  ? `No passages matched filter "${activeFilter.replace('_', ' ')}". Try selecting All Results.`
                  : 'Try broader search keywords or verify your uploaded documents.'
              }
              icon="magnify-close"
              actionLabel="Reset Search"
              onAction={() => {
                setActiveFilter('all');
                setQuery('');
                setSearched(false);
              }}
            />
          )
        ) : (
          <FlatList
            data={filteredResults}
            keyExtractor={r => r.chunk_id || `${r.document_id}-${r.chunk_index}`}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
            contentContainerStyle={[
              styles.list,
              {
                paddingBottom: Math.max(insets.bottom + 84, 110),
                maxWidth: isTablet ? 840 : undefined,
                alignSelf: isTablet ? 'center' : undefined,
                width: '100%',
              },
            ]}
            renderItem={({ item }) => {
              const chunkKey = item.chunk_id || `${item.document_id}-${item.chunk_index}`;
              const isSpeakingThis = speakingChunkId === chunkKey;
              const isHighMatch = item.score >= 0.7;
              const isPdf = item.document_name?.toLowerCase().endsWith('.pdf');

              return (
                <Card
                  elevated
                  bordered
                  style={[
                    styles.card,
                    {
                      borderColor: isHighMatch
                        ? isDark
                          ? 'rgba(16, 185, 129, 0.4)'
                          : '#A7F3D0'
                        : isDark
                        ? '#273145'
                        : theme.colors.outlineVariant,
                    },
                  ]}>
                  {/* Card Header: Doc name & match score */}
                  <View style={styles.cardHeader}>
                    <View style={styles.docNameCol}>
                      <Icon
                        name={isPdf ? 'file-pdf-box' : 'file-document-outline'}
                        size={16}
                        color={isPdf ? '#EF4444' : theme.colors.primary}
                      />
                      <AppText weight="bold" size={13.5} numberOfLines={1} style={{ flex: 1, marginLeft: 6 }}>
                        {item.document_name}
                      </AppText>
                    </View>

                    <View
                      style={[
                        styles.matchScoreBadge,
                        {
                          backgroundColor: isHighMatch
                            ? isDark
                              ? 'rgba(16, 185, 129, 0.16)'
                              : '#ECFDF5'
                            : isDark
                            ? 'rgba(56, 189, 248, 0.16)'
                            : '#F0F9FF',
                          borderColor: isHighMatch ? '#10B981' : '#38BDF8',
                        },
                      ]}>
                      <Icon
                        name={isHighMatch ? 'shield-check' : 'radar'}
                        size={11}
                        color={isHighMatch ? '#10B981' : '#0284C7'}
                      />
                      <AppText
                        size={10.5}
                        weight="bold"
                        color={isHighMatch ? '#10B981' : '#0284C7'}
                        style={{ marginLeft: 3 }}>
                        {Math.round(item.score * 100)}% MATCH
                      </AppText>
                    </View>
                  </View>

                  {/* Passage excerpt */}
                  <View
                    style={[
                      styles.passageBox,
                      { backgroundColor: isDark ? theme.colors.surfaceElevated : '#F8FAFC' },
                    ]}>
                    <AppText
                      size={13}
                      color={theme.colors.textPrimary}
                      numberOfLines={5}
                      style={{ lineHeight: 20 }}>
                      {item.text_preview}
                    </AppText>
                  </View>

                  {/* Card Footer: Actions */}
                  <View style={styles.cardFooter}>
                    <View style={styles.footerActionRow}>
                      <PressableScale
                        onPress={() => handleCopyPassage(item.text_preview)}
                        style={[
                          styles.cardActionBtn,
                          { backgroundColor: isDark ? '#1C2230' : '#F1F5F9' },
                        ]}
                        accessibilityLabel="Copy passage">
                        <Icon name="content-copy" size={13} color={theme.colors.textSecondary} />
                        <AppText size={11} weight="medium" color={theme.colors.textSecondary} style={{ marginLeft: 4 }}>
                          Copy
                        </AppText>
                      </PressableScale>

                      <PressableScale
                        onPress={() => void handleToggleSpeakPassage(chunkKey, item.text_preview)}
                        style={[
                          styles.cardActionBtn,
                          {
                            backgroundColor: isSpeakingThis
                              ? theme.colors.primaryContainer
                              : (isDark ? '#1C2230' : '#F1F5F9'),
                            borderColor: isSpeakingThis ? theme.colors.primary : 'transparent',
                            borderWidth: isSpeakingThis ? 1 : 0,
                          },
                        ]}
                        accessibilityLabel="Read passage aloud">
                        <Icon
                          name={isSpeakingThis ? 'volume-high' : 'volume-medium'}
                          size={14}
                          color={isSpeakingThis ? theme.colors.primary : theme.colors.textSecondary}
                        />
                        <AppText
                          size={11}
                          weight="bold"
                          color={isSpeakingThis ? theme.colors.primary : theme.colors.textSecondary}
                          style={{ marginLeft: 4 }}>
                          {isSpeakingThis ? 'Speaking' : 'Read'}
                        </AppText>
                        {isSpeakingThis ? (
                          <View style={{ marginLeft: 3 }}>
                            <AudioWaveform isActive barCount={3} maxHeight={11} barWidth={2} />
                          </View>
                        ) : null}
                      </PressableScale>
                    </View>

                    <PressableScale
                      onPress={() =>
                        item.document_id &&
                        appNav.openChat(`About "${item.document_name}":

${item.text_preview}`, item.document_id)
                      }
                      style={[
                        styles.openChatBtn,
                        { backgroundColor: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF' },
                      ]}>
                      <AppText size={11.5} color={theme.colors.primary} weight="bold">
                        Open in Chat →
                      </AppText>
                    </PressableScale>
                  </View>
                </Card>
              );
            }}
          />
        )}
      </View>
    </View>
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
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
    flexShrink: 0,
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
  statusDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#10B981' },
  resultCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  searchWrap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150, 150, 150, 0.2)',
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  filterScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    paddingBottom: 2,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionsCard: {
    width: '100%',
    marginTop: spacing.xl,
  },
  suggestedGrid: {
    gap: 8,
  },
  suggestedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  card: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  docNameCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  matchScoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    flexShrink: 0,
  },
  passageBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: radius.md,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.2)',
    flexWrap: 'wrap',
    gap: 6,
  },
  footerActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
  },
  openChatBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
  },
  researchBridgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    width: '100%',
    gap: 10,
  },
  researchBridgeIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  studioTagPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.full,
  },
});
