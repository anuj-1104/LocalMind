/**
 * Home Dashboard — LocalMind Sovereign AI Studio & Interactive UI.
 * Features NotebookLM-inspired design language with Studio Audio Overview,
 * grounded Sources Shelf, Studio Guide Prompts, Studio AI Supertools,
 * and Recent Conversations shelf wrapped in an ErrorBoundary with useNewDesign support.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import { Icon, type IconName } from '../components/Icon';
import { Avatar } from '../components/Avatar';
import { DocumentListSkeleton } from '../components/Loader';
import { StatusChip, docStateFromStatus } from '../components/Premium';
import { AudioWaveform } from '../components/AudioWaveform';
import { hapticFeedback } from '../services/hapticService';
import { subscribeTtsState } from '../services/tts';
import LinearGradient from 'react-native-linear-gradient';
import { BrandEmblem } from '../components/BrandEmblem';
import {
  useDocuments,
  useLocalConversations,
  useLocalFiles,
  useLocalUser,
  useMe,
  useWorkspaces,
  DEFAULT_USER_ID,
} from '../hooks/useAppData';
import { ConversationRepository, ChatRepository } from '../services/localDb';
import { useAuthStore } from '../store/authStore';
import { useAppNavigation } from '../hooks/useAppNavigation';
import { useThemeStore } from '../store/themeStore';
import { useSettingsStore } from '../store/settingsStore';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { formatBytes } from '../utils/format';
import { getFileTypeInfo } from '../utils/fileIcons';
import * as UI from '../components/ui';

interface AiToolItem {
  key: string;
  label: string;
  subtitle: string;
  icon: IconName;
  tint: string;
  badge?: string;
  onPress: () => void;
}

const HomeScreenContent: React.FC = () => {
  const theme = useTheme();
  const nav = useNavigation();
  const appNav = useAppNavigation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const isTablet = windowWidth >= 700;
  const isCompact = windowWidth < 360;
  const numColumns = windowWidth > 580 ? 3 : 2;
  const cardWidth = Math.floor((windowWidth - spacing.lg * 2 - spacing.sm * (numColumns - 1)) / numColumns);

  const user = useAuthStore(s => s.user);
  const setPreference = useThemeStore(s => s.setPreference);
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const connectionStatus = useSettingsStore(s => s.connectionStatus);

  const statusDotColor =
    connectionStatus === 'connected'
      ? '#10B981'
      : connectionStatus === 'probing'
      ? '#F59E0B'
      : '#8B5CF6';
  const nodeBadgeText =
    connectionStatus === 'connected'
      ? 'Node Connected'
      : connectionStatus === 'probing'
      ? 'Connecting...'
      : 'Offline Local Mode';

  const { data: me, refetch: refetchMe } = useMe();
  const { data: localUser, refetch: refetchLocalUser } = useLocalUser();
  const { data: remoteDocuments, isLoading: docsLoading, refetch: refetchDocs } = useDocuments();
  const { data: localFiles, refetch: refetchLocalFiles } = useLocalFiles();
  const { data: workspaces, refetch: refetchWorkspaces } = useWorkspaces();
  const { data: conversations, refetch: refetchConversations } = useLocalConversations();

  const [isAudioActive, setIsAudioActive] = useState(false);
  const [activeActivityTab, setActiveActivityTab] = useState<'chats' | 'sources'>('chats');

  React.useEffect(() => {
    const unsub = subscribeTtsState(s => {
      setIsAudioActive(s.isSpeaking);
    });
    return () => unsub();
  }, []);

  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    hapticFeedback.lightTick();
    setRefreshing(true);
    try {
      await Promise.allSettled([
        refetchDocs(),
        refetchWorkspaces(),
        refetchMe(),
        refetchLocalUser(),
        refetchLocalFiles(),
        refetchConversations(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeleteConversation = async (convId: number) => {
    try {
      await ChatRepository.deleteByConversation(convId, DEFAULT_USER_ID);
      await ConversationRepository.delete(convId, DEFAULT_USER_ID);
      void refetchConversations();
    } catch {
      // safe fallback
    }
  };

  const combinedDocs = React.useMemo(() => {
    if (remoteDocuments && remoteDocuments.length > 0) {
      return remoteDocuments;
    }
    if (localFiles && localFiles.length > 0) {
      return localFiles.map(f => ({
        id: f.backendId || String(f.id),
        document_id: f.backendId || String(f.id),
        original_filename: f.fileName,
        file_size: f.size,
        status: f.status,
        total_chunks: 14,
      }));
    }
    return [];
  }, [remoteDocuments, localFiles]);

  const recentConversations = React.useMemo(() => {
    if (!conversations || conversations.length === 0) return [];
    return conversations.slice(0, 3);
  }, [conversations]);

  const displayName = (localUser?.name || me?.full_name || me?.name || user?.name || 'User').trim();
  const firstName = displayName.split(/\s+/)[0] || 'User';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : hour < 21 ? 'Good evening' : 'Good night';
  const isDark = theme.dark;

  const toggleTheme = () => {
    hapticFeedback.lightTick();
    setPreference(isDark ? 'light' : 'dark');
  };

  /**
   * Studio AI Supertools — 5 distinct sovereign capabilities
   */
  const aiTools: AiToolItem[] = React.useMemo(
    () => [
      {
        key: 'tool_slides',
        label: 'AI Slides Deck',
        subtitle: 'Presentation & voice narration',
        icon: 'presentation-play',
        tint: isDark ? '#A78BFA' : '#6366F1',
        badge: 'Slides',
        onPress: () => {
          const firstDoc = combinedDocs && combinedDocs.length > 0 ? combinedDocs[0] : null;
          const docId = firstDoc ? (firstDoc.id || (firstDoc as any).document_id) : undefined;
          const fileName = firstDoc ? ((firstDoc as any).original_filename || (firstDoc as any).fileName) : undefined;
          appNav.openSlides({
            topic: fileName ? `Presentation: ${fileName}` : 'Executive Summary & Key Insights',
            fileName,
            documentId: docId,
          });
        },
      },
      {
        key: 'tool_flashcards',
        label: 'Study Flashcards',
        subtitle: 'Interactive recall & quiz cards',
        icon: 'cards-outline',
        tint: isDark ? '#FBBF24' : '#D97706',
        badge: 'Quiz',
        onPress: () => {
          const firstDoc = combinedDocs && combinedDocs.length > 0 ? combinedDocs[0] : null;
          const docId = firstDoc ? (firstDoc.id || (firstDoc as any).document_id) : undefined;
          const fileName = firstDoc ? ((firstDoc as any).original_filename || (firstDoc as any).fileName) : undefined;
          appNav.openSlides({
            topic: fileName ? `Study Flashcards: ${fileName}` : 'Study Flashcards & Quick Quiz',
            fileName,
            documentId: docId,
            flashcardMode: true,
          });
        },
      },
      {
        key: 'tool_voice',
        label: 'Voice Assistant',
        subtitle: 'Hands-free voice Q&A',
        icon: 'microphone',
        tint: isDark ? '#34D399' : '#059669',
        badge: 'Audio',
        onPress: () => appNav.openVoiceNotes(),
      },
      {
        key: 'tool_research',
        label: 'Deep AI Research',
        subtitle: 'Multi-perspective synthesis',
        icon: 'text-search',
        tint: isDark ? '#38BDF8' : '#0284C7',
        badge: 'Local AI',
        onPress: () => appNav.openResearch(),
      },
    ],
    [isDark, appNav, combinedDocs],
  );

  const sourceDocs = React.useMemo(() => combinedDocs.slice(0, 3), [combinedDocs]);
  const totalSourcesCount = combinedDocs.length;
  const workspacesCount = workspaces?.length ?? 0;

  return (
    <UI.AmbientBackground>
      <Screen
        scroll
        transparent
        refreshing={refreshing}
        onRefresh={handleRefresh}
        edges={['top']}
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: Math.max(insets.bottom + 128, 144),
            maxWidth: isTablet ? 980 : undefined,
            alignSelf: isTablet ? 'center' : undefined,
            width: '100%',
          },
        ]}>
        {/* Modern Top App Bar */}
        <View style={styles.header}>
          <View style={styles.headerText}>
            <View style={styles.studioHeaderRow}>
              <UI.PressableScale
                onPress={() => appNav.openDrawer()}
                hitSlop={8}
                style={[
                  styles.headerBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : theme.colors.border,
                    borderWidth: 1,
                    marginRight: 2,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Open navigation drawer">
                <Icon name="menu" size={18} color={theme.colors.textPrimary} />
              </UI.PressableScale>
              <BrandEmblem size={28} />
              <AppText variant="title" weight="bold" size={19} color={theme.colors.textPrimary} numberOfLines={1}>
                LocalMind
              </AppText>
              {!isCompact && (
                <View
                  style={[
                    styles.studioBadgePill,
                    {
                      backgroundColor: isDark ? 'rgba(133, 133, 255, 0.14)' : 'rgba(99, 102, 241, 0.12)',
                      borderColor: isDark ? 'rgba(133, 133, 255, 0.28)' : 'rgba(99, 102, 241, 0.25)',
                      borderWidth: 1,
                    },
                  ]}>
                  <AppText size={9} weight="bold" color={theme.colors.primary}>
                    STUDIO
                  </AppText>
                </View>
              )}
            </View>
          </View>

          {/* Quick Header Action Icons (Theme toggle + Profile) */}
          <View style={styles.headerActionsRow}>
            <UI.PressableScale
              onPress={toggleTheme}
              hitSlop={8}
              style={[
                styles.headerBtn,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : theme.colors.border,
                  borderWidth: 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode`}>
              <Icon
                name={isDark ? 'weather-sunny' : 'weather-night'}
                size={18}
                color={isDark ? '#FBBF24' : theme.colors.primary}
              />
            </UI.PressableScale>

            <UI.PressableScale
              onPress={() => appNav.openProfile()}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              style={[
                styles.avatarWrapper,
                useNewDesign && {
                  borderWidth: 1.5,
                  borderColor: isDark ? 'rgba(133, 133, 255, 0.35)' : 'rgba(99, 102, 241, 0.30)',
                  borderRadius: 18,
                  padding: 1,
                },
              ]}>
              <Avatar name={displayName} size={30} />
            </UI.PressableScale>
          </View>
        </View>

        {/* Intelligent Context & Greeting Banner */}
        <View style={styles.intelligentGreetingRow}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <AppText size={15} weight="bold" color={theme.colors.textPrimary} numberOfLines={1}>
              {`${greeting}, ${firstName}`}
            </AppText>
            <View style={styles.assistantStatusRow}>
              <View style={[styles.assistantStatusDot, { backgroundColor: statusDotColor }]} />
              <AppText size={11.5} color={theme.colors.textTertiary} numberOfLines={1}>
                {workspacesCount > 0
                  ? `${workspacesCount} ${workspacesCount === 1 ? 'notebook' : 'notebooks'} active • ${
                      connectionStatus === 'connected'
                        ? 'Node Connected'
                        : connectionStatus === 'probing'
                        ? 'Connecting...'
                        : 'Offline Local'
                    }`
                  : connectionStatus === 'connected'
                  ? 'Sovereign Node Ready • Zero Cloud Egress'
                  : connectionStatus === 'probing'
                  ? 'Connecting to Sovereign Node...'
                  : 'Offline Local Mode • On-Device Vault'}
              </AppText>
            </View>
          </View>

          <UI.PressableScale
            onPress={() => {
              if (workspaces && workspaces.length > 0) {
                const ws = workspaces[0];
                appNav.openWorkspaceChat({
                  workspaceId: ws.id || (ws as any)._id,
                  name: ws.name || 'Workspace',
                  docCount: ws.document_ids?.length ?? 0,
                  chunkCount: ws.total_chunks || 0,
                });
              } else {
                nav.navigate('Workspaces' as never);
              }
            }}
            style={[
              styles.quickContextChip,
              {
                backgroundColor: isDark ? 'rgba(99, 102, 241, 0.22)' : 'rgba(99, 102, 241, 0.10)',
                borderColor: isDark ? 'rgba(129, 140, 248, 0.38)' : 'rgba(99, 102, 241, 0.22)',
              },
            ]}>
            <Icon name="lightning-bolt" size={12} color={isDark ? '#C7D2FE' : theme.colors.primary} />
            <AppText size={11.5} weight="bold" color={isDark ? '#C7D2FE' : theme.colors.primary} style={{ marginLeft: 3 }}>
              {workspaces && workspaces.length > 0 ? 'Resume Chat' : 'New Notebook'}
            </AppText>
          </UI.PressableScale>
        </View>

        {/* Priority Primary Action: Universal Search Bar */}
        <UI.PressableScale
          accessibilityRole="button"
          accessibilityLabel="Search across all documents"
          onPress={() => appNav.openSearch()}
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.colors.surface,
              borderColor: isDark ? 'rgba(133, 133, 255, 0.28)' : theme.colors.border,
            },
          ]}>
          <Icon name="magnify" size={20} color={theme.colors.primary} />
          <AppText size={14} color={theme.colors.textSecondary} style={{ flex: 1, marginLeft: 10 }} numberOfLines={1}>
            {isCompact ? 'Search across sources...' : 'Search across all sources & notes...'}
          </AppText>
          <View style={[styles.searchArrowBtn, { backgroundColor: theme.colors.primary }]}>
            <Icon name="arrow-right" size={16} color={theme.colors.onPrimary} />
          </View>
        </UI.PressableScale>

        {/* Sovereign AI Spotlight Feature Card */}
        <LinearGradient
          colors={isDark ? ['#1E293B', '#0F172A'] : ['#EEF2FF', '#FFFFFF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.hero,
            {
              borderColor: isDark ? 'rgba(129, 140, 248, 0.24)' : '#E0E7FF',
            },
          ]}>
          <View style={styles.heroTopRow}>
            <View
              style={[
                styles.heroBadgePill,
                {
                  backgroundColor: isDark ? 'rgba(99, 102, 241, 0.22)' : 'rgba(99, 102, 241, 0.12)',
                  borderColor: isDark ? 'rgba(129, 140, 248, 0.35)' : 'rgba(99, 102, 241, 0.25)',
                  borderWidth: 1,
                },
              ]}>
              <Icon name="creation" size={11} color={isDark ? '#C7D2FE' : theme.colors.primary} />
              <AppText size={10} weight="bold" color={isDark ? '#C7D2FE' : theme.colors.primary}>
                SOVEREIGN AI
              </AppText>
            </View>
            <View style={styles.nodeStatusRow}>
              <View style={[styles.nodeStatusDot, { backgroundColor: statusDotColor }]} />
              <AppText size={10.5} weight="semibold" color={theme.colors.textTertiary}>
                {connectionStatus === 'connected'
                  ? totalSourcesCount > 0
                    ? `${totalSourcesCount} ${totalSourcesCount === 1 ? 'Source' : 'Sources'} Ready`
                    : 'Private Vault'
                  : nodeBadgeText}
              </AppText>
            </View>
          </View>

          <AppText
            variant="title"
            weight="bold"
            color={theme.colors.textPrimary}
            size={18}
            style={{ marginTop: 10 }}
            numberOfLines={2}>
            Audio Briefings & Slide Decks
          </AppText>

          <AppText size={12} color={theme.colors.textSecondary} numberOfLines={2} style={{ marginTop: 4, lineHeight: 17 }}>
            Ground answers with your local notes, generate deep dive discussions, or create interactive slides.
          </AppText>

          {/* Interactive Audio Overview / Deep Dive Player Card */}
          <UI.InteractiveTouch
            onPress={() => {
              if (workspaces && workspaces.length > 0) {
                const ws = workspaces[0];
                appNav.openWorkspaceChat({
                  workspaceId: ws.id || (ws as any)._id,
                  name: ws.name || 'Workspace',
                  docCount: ws.document_ids?.length ?? 0,
                  chunkCount: ws.total_chunks || 0,
                  openStudio: true,
                });
              } else {
                appNav.openSlides({ topic: 'Executive Summary & Key Insights' });
              }
            }}
            onDoublePress={() => {
              setIsAudioActive(prev => !prev);
            }}
            accessibilityHint="Tap to open studio, double-tap to toggle audio playback"
            pressScale={0.97}
            style={[
              styles.audioOverviewCard,
              {
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.92)' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
              },
            ]}>
            <View style={styles.audioOverviewLeft}>
              <View style={[styles.audioIconCircle, { backgroundColor: theme.colors.primary }]}>
                <Icon name="play" size={18} color={theme.colors.onPrimary} />
              </View>
              <View style={styles.audioTextCol}>
                <View style={styles.rowCentered}>
                  <AppText weight="bold" size={14} color={theme.colors.textPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {isCompact ? 'Audio Brief' : 'Audio Overview'}
                  </AppText>
                  <View style={[styles.liveAudioPill, { backgroundColor: 'rgba(52, 211, 153, 0.15)' }]}>
                    <AppText size={10} weight="bold" color={isDark ? '#34D399' : '#059669'}>
                      DEEP DIVE
                    </AppText>
                  </View>
                </View>
                <AppText size={12} color={theme.colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
                  {totalSourcesCount > 0
                    ? `${totalSourcesCount} ${totalSourcesCount === 1 ? 'source' : 'sources'} • Interactive deck`
                    : isCompact
                      ? 'Interactive podcast briefing'
                      : 'Interactive podcast & slide deck'}
                </AppText>
              </View>
            </View>

            <View style={styles.waveformBox}>
              <AudioWaveform
                isActive={isAudioActive}
                barCount={5}
                color={theme.colors.primary}
                maxHeight={16}
                barWidth={3}
              />
            </View>
          </UI.InteractiveTouch>
        </LinearGradient>

        {/* Complete Feature Showcase: 4 Studio AI Supertools */}
        <View style={[styles.sectionHeaderRow, { marginTop: spacing.lg }]}>
          <AppText
            variant="label"
            color={theme.colors.textSecondary}
            weight="bold"
            style={styles.sectionTitle}>
            INTELLIGENCE TOOLS
          </AppText>
          <AppText size={11} color={theme.colors.textTertiary}>
            4 Advanced Capabilities
          </AppText>
        </View>

        <View style={styles.toolsGrid}>
          {aiTools.map(item => (
            <UI.PressableScale
              key={item.key}
              onPress={item.onPress}
              containerStyle={{ width: cardWidth }}
              style={[
                styles.toolCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.border,
                },
              ]}>
              <View style={styles.toolTopRow}>
                <View style={[styles.toolIcon, { backgroundColor: `${item.tint}18` }]}>
                  <Icon name={item.icon} size={22} color={item.tint} />
                </View>
                <Icon name="chevron-right" size={18} color={theme.colors.textTertiary} />
              </View>
              <View style={{ marginTop: 10 }}>
                <AppText size={14.5} weight="bold" numberOfLines={1}>
                  {item.label}
                </AppText>
                <AppText size={12} color={theme.colors.textSecondary} numberOfLines={2} style={{ marginTop: 3, lineHeight: 16 }}>
                  {item.subtitle}
                </AppText>
              </View>
            </UI.PressableScale>
          ))}
        </View>

        {/* Segmented Activity Hub: Toggle between Recent Chats & Sources without duplicates */}
        <View style={[styles.sectionHeaderRow, { marginTop: spacing.lg }]}>
          <View style={[styles.activityTabContainer, { backgroundColor: isDark ? 'rgba(23, 26, 42, 0.90)' : '#F1F5F9' }]}>
            <UI.PressableScale
              onPress={() => {
                hapticFeedback.lightTick();
                setActiveActivityTab('chats');
              }}
              style={[
                styles.activityTabBtn,
                activeActivityTab === 'chats' && [
                  styles.activityTabBtnActive,
                  {
                    backgroundColor: isDark ? 'rgba(133, 133, 255, 0.22)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(133, 133, 255, 0.40)' : theme.colors.border,
                  },
                ],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Recent Chats (${recentConversations.length})`}>
              <Icon
                name="message-text-outline"
                size={13}
                color={activeActivityTab === 'chats' ? (isDark ? '#FBBF24' : '#D97706') : theme.colors.textTertiary}
              />
              <AppText
                size={12}
                weight="bold"
                color={activeActivityTab === 'chats' ? theme.colors.textPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 5 }}>
                {`Recent Chats (${recentConversations.length})`}
              </AppText>
            </UI.PressableScale>

            <UI.PressableScale
              onPress={() => {
                hapticFeedback.lightTick();
                setActiveActivityTab('sources');
              }}
              style={[
                styles.activityTabBtn,
                activeActivityTab === 'sources' && [
                  styles.activityTabBtnActive,
                  {
                    backgroundColor: isDark ? 'rgba(133, 133, 255, 0.22)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(133, 133, 255, 0.40)' : theme.colors.border,
                  },
                ],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Notebook Sources (${totalSourcesCount})`}>
              <Icon
                name="file-document-outline"
                size={13}
                color={activeActivityTab === 'sources' ? theme.colors.primary : theme.colors.textTertiary}
              />
              <AppText
                size={12}
                weight="bold"
                color={activeActivityTab === 'sources' ? theme.colors.textPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 5 }}>
                {`Sources (${totalSourcesCount})`}
              </AppText>
            </UI.PressableScale>
          </View>

          <Pressable
            onPress={() => (activeActivityTab === 'chats' ? appNav.openChats() : nav.navigate('Files' as never))}
            hitSlop={8}>
            <AppText color={theme.colors.primary} weight="bold" size={12}>
              {activeActivityTab === 'chats' ? 'All Chats →' : 'Manage Sources →'}
            </AppText>
          </Pressable>
        </View>

        {activeActivityTab === 'chats' ? (
          recentConversations.length === 0 ? (
            <Card
              bordered
              padding
              style={[
                styles.emptySourcesCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.border,
                },
              ]}>
              <Icon name="message-text-outline" size={32} color={theme.colors.textTertiary} />
              <AppText color={theme.colors.textPrimary} weight="bold" align="center" style={{ marginTop: 8 }}>
                No chat sessions yet
              </AppText>
              <AppText size={12} color={theme.colors.textSecondary} align="center" style={{ marginTop: 2 }}>
                Start a private, air-gapped conversation with local AI models.
              </AppText>
              <UI.PressableScale
                onPress={() => appNav.openChat()}
                style={[styles.emptyActionBtn, { backgroundColor: theme.colors.primary }]}>
                <Icon name="plus" size={15} color={theme.colors.onPrimary} />
                <AppText size={12} weight="bold" color={theme.colors.onPrimary} style={{ marginLeft: 4 }}>
                  Start First Chat
                </AppText>
              </UI.PressableScale>
            </Card>
          ) : (
            <View style={{ gap: 8 }}>
              {recentConversations.map(conv => {
                const convId = conv.id;
                const title = conv.title?.trim() || 'Chat Session';
                const lastMsg = conv.lastMessage?.trim() || 'Continue exploring insights...';

                return (
                  <UI.SwipeableRow
                    key={`conv_${convId}`}
                    onDelete={() => handleDeleteConversation(convId)}
                    deleteLabel="Delete">
                    <UI.PressableScale
                      onPress={() => appNav.openChat('', undefined, convId)}
                      pressScale={0.98}
                      style={[
                        styles.recentChatCard,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.border,
                        },
                      ]}>
                      <View style={[styles.recentChatIconBox, { backgroundColor: isDark ? 'rgba(251, 191, 36, 0.14)' : '#FFFBEB' }]}>
                        <Icon name="message-text-outline" size={18} color="#FBBF24" />
                      </View>
                      <View style={styles.flex}>
                        <AppText weight="bold" size={13.5} color={theme.colors.textPrimary} numberOfLines={1}>
                          {title}
                        </AppText>
                        <AppText size={12} color={theme.colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
                          {lastMsg}
                        </AppText>
                      </View>
                      <Icon name="arrow-right" size={16} color={theme.colors.textTertiary} />
                    </UI.PressableScale>
                  </UI.SwipeableRow>
                );
              })}
            </View>
          )
        ) : docsLoading ? (
          <DocumentListSkeleton count={3} />
        ) : sourceDocs.length === 0 ? (
          <Card
            bordered
            padding
            style={[
              styles.emptySourcesCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.border,
              },
            ]}>
            <Icon name="file-document-multiple-outline" size={36} color={theme.colors.textTertiary} />
            <AppText color={theme.colors.textPrimary} weight="bold" align="center" style={{ marginTop: 8 }}>
              No sources loaded in Notebook
            </AppText>
            <AppText size={12} color={theme.colors.textSecondary} align="center" style={{ marginTop: 2 }}>
              Upload PDFs or notes to generate Audio Overviews and grounded AI responses.
            </AppText>
            <UI.PressableScale
              onPress={() => nav.navigate('Files' as never)}
              style={[styles.emptyActionBtn, { backgroundColor: theme.colors.primary }]}>
              <Icon name="plus" size={15} color={theme.colors.onPrimary} />
              <AppText size={12} weight="bold" color={theme.colors.onPrimary} style={{ marginLeft: 4 }}>
                Add First Source
              </AppText>
            </UI.PressableScale>
          </Card>
        ) : (
          <View style={{ gap: 8 }}>
            {sourceDocs.map((doc, index) => {
              const docId = doc.document_id || doc.id || '';
              const typeInfo = getFileTypeInfo(doc.original_filename || 'document');
              const sourceIndex = index + 1;

              return (
                <UI.PressableScale
                  key={docId}
                  onPress={() =>
                    appNav.openDocumentViewer({
                      documentId: docId,
                      fileName: doc.original_filename || 'Document',
                    })
                  }
                  pressScale={0.98}
                  style={[
                    styles.sourceCard,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.border,
                    },
                  ]}>
                  <View
                    style={[
                      styles.sourceIndexBadge,
                      {
                        backgroundColor: isDark ? '#18181B' : '#F1F5F9',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : theme.colors.border,
                      },
                    ]}>
                    <AppText size={11} weight="bold" color={theme.colors.textSecondary}>
                      {`[${sourceIndex}]`}
                    </AppText>
                  </View>

                  <View style={[styles.docIconBox, { backgroundColor: typeInfo.bgColor }]}>
                    <Icon name={typeInfo.icon} size={20} color={typeInfo.color} />
                  </View>

                  <View style={styles.flex}>
                    <AppText weight="bold" size={13} numberOfLines={1}>
                      {doc.original_filename || 'Untitled Source'}
                    </AppText>
                    <View style={styles.docMetaRow}>
                      <StatusChip state={docStateFromStatus(doc.status, true)} />
                      {doc.file_size || (doc as any).file_size_bytes ? (
                        <AppText size={10} color={theme.colors.textTertiary} numberOfLines={1}>
                          • {formatBytes(doc.file_size || (doc as any).file_size_bytes || 0)}
                        </AppText>
                      ) : null}
                      {doc.total_chunks ? (
                        <AppText size={10} color={theme.colors.textTertiary} numberOfLines={1}>
                          • {doc.total_chunks} ch
                        </AppText>
                      ) : null}
                    </View>
                  </View>

                  <UI.PressableScale
                    onPress={() => appNav.openChat('', docId)}
                    hitSlop={8}
                    pressScale={0.96}
                    style={[
                      styles.docActionBtn,
                      {
                        backgroundColor: isDark ? '#18181B' : '#EEF2FF',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E0E7FF',
                        borderWidth: 1,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Ask AI about ${doc.original_filename}`}>
                    <Icon name="chat-processing-outline" size={14} color={theme.colors.primary} />
                    <AppText size={11} weight="bold" color={theme.colors.primary}>
                      Ask
                    </AppText>
                  </UI.PressableScale>
                </UI.PressableScale>
              );
            })}
          </View>
        )}
      </Screen>
    </UI.AmbientBackground>
  );
};

export const HomeScreen: React.FC = () => {
  return (
    <UI.ErrorBoundary name="HomeScreen">
      <HomeScreenContent />
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  content: { padding: spacing.lg, width: '100%', maxWidth: 860, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    flexWrap: 'nowrap',
    overflow: 'hidden',
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  studioHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'nowrap',
  },
  studioBadgePill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: spacing.md,
    borderWidth: 1,
    minHeight: 52,
  },
  searchArrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityTabContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: radius.lg,
    gap: 4,
  },
  activityTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.md,
  },
  activityTabBtnActive: {
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  nodeStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  nodeStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10B981',
  },
  hero: {
    marginTop: spacing.md,
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: spacing.lg,
    borderWidth: 1,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
    maxWidth: '100%',
  },
  audioOverviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    marginTop: spacing.md,
  },
  audioOverviewLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  audioTextCol: {
    flex: 1,
    minWidth: 0,
  },
  audioIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowCentered: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'nowrap',
    overflow: 'hidden',
  },
  liveAudioPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  waveformBox: {
    paddingLeft: 6,
    justifyContent: 'center',
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    letterSpacing: 0.5,
  },
  sourceCountBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  recentChatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
  },
  recentChatIconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.pill,
    marginTop: 12,
  },
  emptySourcesCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    borderRadius: radius.lg,
  },
  sourceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  sourceIndexBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    flexShrink: 0,
  },
  docIconBox: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  docMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  docActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  toolsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  toolCard: {
    padding: 14,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    minHeight: 120,
  },
  toolTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toolIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1, minWidth: 0 },
  intelligentGreetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  assistantStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    gap: 5,
  },
  assistantStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  quickContextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
