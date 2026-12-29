/**
 * CustomDrawerContent — Complete feature showcase & navigation drawer.
 * Organizes all core knowledge, studio AI tools, and system preferences
 * with user profile header, live telemetry badges, and theme toggle.
 * Redesigned with:
 * - Tactile spring interactions via PressableScale
 * - Obsidian/Studio layered surfaces with borderSubtle
 * - Live glowing telemetry status badge
 * - Safe data access defaults (crash-proof)
 * - useNewDesign feature-flagged styling
 */
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { AppText } from './AppText';
import { BrandEmblem } from './BrandEmblem';
import { Icon, type IconName } from './Icon';
import { Avatar } from './Avatar';
import { PressableScale } from './ui/PressableScale';
import { useTheme } from '../theme/useTheme';
import { useThemeStore } from '../store/themeStore';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { useDocuments, useLocalConversations, useLocalUser, useMe, useWorkspaces } from '../hooks/useAppData';
import { radius, spacing } from '../theme/spacing';
import { tokens } from '../theme/tokens';
import { hapticFeedback } from '../services/hapticService';

interface DrawerItemConfig {
  id: string;
  label: string;
  subtitle: string;
  icon: IconName;
  screen: string;
  params?: any;
  badge?: string;
  badgeColor?: string;
  iconColor?: string;
}

export const CustomDrawerContent: React.FC<DrawerContentComponentProps> = props => {
  const theme = useTheme();
  const isDark = theme.dark;
  const setPreference = useThemeStore(s => s.setPreference);
  const user = useAuthStore(s => s.user);
  const { data: me } = useMe();
  const { data: localUser } = useLocalUser();
  const { data: documents } = useDocuments();
  const { data: workspaces } = useWorkspaces();
  const { data: conversations } = useLocalConversations();
  const connectionStatus = useSettingsStore(s => s.connectionStatus);
  const useNewDesign = useSettingsStore(s => s.useNewDesign);

  const displayName = localUser?.name || me?.full_name || me?.name || user?.name || 'LocalMind Explorer';
  const email = localUser?.email || me?.email || user?.email || 'offline@localmind.ai';
  const isConnected = connectionStatus === 'connected';

  const docCount = documents?.length ?? 0;
  const wsCount = workspaces?.length ?? 0;
  const chatCount = conversations?.length ?? 0;

  const navigateTo = (screenName: string, params?: any) => {
    props.navigation.closeDrawer();
    const tabs = ['Home', 'Workspaces', 'Chat', 'Files'];
    if (tabs.includes(screenName)) {
      props.navigation.navigate('MainStack', {
        screen: 'MainTabs',
        params: { screen: screenName },
      });
    } else {
      props.navigation.navigate('MainStack', {
        screen: screenName,
        params,
      });
    }
  };

  const coreKnowledgeItems: DrawerItemConfig[] = [
    {
      id: 'core_home',
      label: 'Home Dashboard',
      subtitle: 'Studio overview & quick actions',
      icon: 'home-outline',
      screen: 'Home',
      iconColor: theme.colors.primary,
    },
    {
      id: 'core_workspaces',
      label: 'Studio Workspaces',
      subtitle: `${wsCount} ${wsCount === 1 ? 'notebook' : 'notebooks'} active`,
      icon: 'folder-multiple-outline',
      screen: 'Workspaces',
      badge: wsCount > 0 ? String(wsCount) : undefined,
      badgeColor: theme.colors.primary,
      iconColor: '#38BDF8',
    },
    {
      id: 'core_chat',
      label: 'AI Chat & RAG',
      subtitle: 'Stream grounded responses',
      icon: 'robot-outline',
      screen: 'Chat',
      iconColor: '#A78BFA',
    },
    {
      id: 'core_files',
      label: 'Notebook Sources',
      subtitle: `${docCount} indexed ${docCount === 1 ? 'document' : 'documents'}`,
      icon: 'file-document-outline',
      screen: 'Files',
      badge: docCount > 0 ? String(docCount) : undefined,
      badgeColor: '#10B981',
      iconColor: '#34D399',
    },
    {
      id: 'core_history',
      label: 'Conversation History',
      subtitle: `${chatCount} saved chat ${chatCount === 1 ? 'session' : 'sessions'}`,
      icon: 'history',
      screen: 'Chats',
      iconColor: '#FBBF24',
    },
  ];

  const firstDoc = documents && documents.length > 0 ? documents[0] : null;
  const firstDocId = firstDoc?.id || (firstDoc as any)?.document_id;
  const firstDocName = (firstDoc as any)?.original_filename || (firstDoc as any)?.name;

  const studioAiTools: DrawerItemConfig[] = [
    {
      id: 'tool_slides',
      label: 'AI Slides Deck',
      subtitle: 'Slides & voice narration',
      icon: 'presentation-play',
      screen: 'Slides',
      params: {
        topic: firstDocName ? `Presentation: ${firstDocName}` : 'Executive Summary & Key Insights',
        fileName: firstDocName,
        documentId: firstDocId,
      },
      badge: 'Interactive',
      badgeColor: '#8B5CF6',
      iconColor: '#8B5CF6',
    },
    {
      id: 'tool_flashcards',
      label: 'Study Flashcards & Quiz',
      subtitle: 'Recall flip cards & quizzes',
      icon: 'cards-outline',
      screen: 'Slides',
      params: {
        topic: firstDocName ? `Study Flashcards: ${firstDocName}` : 'Study Flashcards & Quick Quiz',
        fileName: firstDocName,
        documentId: firstDocId,
        flashcardMode: true,
      },
      badge: 'Recall',
      badgeColor: '#F59E0B',
      iconColor: '#F59E0B',
    },
    {
      id: 'tool_voice',
      label: 'Voice Assistant',
      subtitle: 'Hands-free voice Q&A',
      icon: 'microphone',
      screen: 'VoiceNotes',
      badge: 'Audio AI',
      badgeColor: '#10B981',
      iconColor: '#10B981',
    },
    {
      id: 'tool_research',
      label: 'Deep AI Research',
      subtitle: 'Multi-source research lab',
      icon: 'text-search',
      screen: 'Research',
      badge: 'Local AI',
      badgeColor: '#0EA5E9',
      iconColor: '#0EA5E9',
    },
    {
      id: 'tool_search',
      label: 'Universal Search',
      subtitle: 'Vector search across notes',
      icon: 'magnify',
      screen: 'Search',
      iconColor: '#6366F1',
    },
  ];

  const systemItems: DrawerItemConfig[] = [
    {
      id: 'sys_profile',
      label: 'Profile & Persona',
      subtitle: 'Account details and preferences',
      icon: 'account-circle',
      screen: 'Profile',
      iconColor: theme.colors.primary,
    },
    {
      id: 'sys_server',
      label: 'Connection Setup',
      subtitle: isConnected ? 'Connected to local server' : 'Offline Mode',
      icon: 'server-network',
      screen: 'ServerConnection',
      badge: isConnected ? 'Connected' : 'Offline',
      badgeColor: isConnected ? '#10B981' : '#F59E0B',
      iconColor: isConnected ? '#10B981' : theme.colors.textTertiary,
    },
  ];

  const renderDrawerRow = (item: DrawerItemConfig) => {
    const rowContent = (
      <>
        <View
          style={[
            styles.navIconBox,
            {
              backgroundColor: isDark
                ? 'rgba(255, 255, 255, 0.06)'
                : `${item.iconColor || theme.colors.primary}18`,
              borderColor: useNewDesign && isDark ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
              borderWidth: useNewDesign && isDark ? 1 : 0,
            },
          ]}>
          <Icon
            name={item.icon}
            size={18}
            color={isDark ? theme.colors.textPrimary : (item.iconColor || theme.colors.primary)}
          />
        </View>
        <View style={styles.navTextCol}>
          <AppText size={13} weight="bold" numberOfLines={1}>
            {item.label}
          </AppText>
          <AppText size={11} color={theme.colors.textSecondary} numberOfLines={1}>
            {item.subtitle}
          </AppText>
        </View>
        {item.badge ? (
          <View
            style={[
              styles.navBadge,
              {
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.08)'
                  : `${item.badgeColor || theme.colors.primary}20`,
                borderColor: useNewDesign && isDark ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                borderWidth: useNewDesign && isDark ? 1 : 0,
              },
            ]}>
            <AppText
              size={10}
              weight="bold"
              color={isDark ? theme.colors.textPrimary : (item.badgeColor || theme.colors.primary)}>
              {item.badge}
            </AppText>
          </View>
        ) : (
          <Icon name="chevron-right" size={16} color={theme.colors.textTertiary} />
        )}
      </>
    );

    if (useNewDesign) {
      return (
        <PressableScale
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          accessibilityHint={item.subtitle}
          onPress={() => {
            navigateTo(item.screen, item.params);
          }}
          pressScale={0.98}
          style={styles.navItem}>
          {rowContent}
        </PressableScale>
      );
    }

    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityHint={item.subtitle}
        onPress={() => {
          hapticFeedback.lightTick();
          navigateTo(item.screen, item.params);
        }}
        android_ripple={tokens.ripple(isDark, false)}
        style={({ pressed }) => [
          styles.navItem,
          {
            backgroundColor: pressed
              ? isDark
                ? 'rgba(255,255,255,0.06)'
                : 'rgba(0,0,0,0.05)'
              : 'transparent',
          },
        ]}>
        {rowContent}
      </Pressable>
    );
  };

  const headerBg = useNewDesign
    ? isDark
      ? '#0F172A'
      : '#F8FAFC'
    : isDark
      ? theme.colors.surface
      : theme.colors.surfaceVariant;

  const headerBorder = useNewDesign
    ? theme.colors.borderSubtle
    : theme.colors.divider;

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Drawer User Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: headerBg,
            borderBottomColor: headerBorder,
          },
        ]}>
        <View style={styles.headerTopRow}>
          <View style={styles.brandTitleRow}>
            <BrandEmblem size={24} />
            <AppText weight="bold" size={15} color={theme.colors.textPrimary}>
              LocalMind
            </AppText>
          </View>
          <PressableScale
            onPress={() => props.navigation.closeDrawer()}
            hitSlop={10}
            pressScale={0.92}
            style={[
              styles.closeBtn,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Close navigation drawer">
            <Icon name="close" size={18} color={theme.colors.textPrimary} />
          </PressableScale>
        </View>

        {/* User Info Block */}
        <PressableScale
          onPress={() => navigateTo('Profile')}
          pressScale={0.98}
          style={[
            styles.userInfoBlock,
            useNewDesign && {
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#FFFFFF',
              borderColor: theme.colors.borderSubtle,
              borderWidth: 1,
              padding: spacing.sm + 2,
              borderRadius: radius.lg,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Open profile">
          <Avatar name={displayName} size={38} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText weight="bold" size={14} numberOfLines={1}>
              {displayName}
            </AppText>
            <AppText size={11} color={theme.colors.textSecondary} numberOfLines={1}>
              {email}
            </AppText>
          </View>
          <Icon name="chevron-right" size={16} color={theme.colors.textTertiary} />
        </PressableScale>

        {/* Telemetry Pill */}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Connection status: ${isConnected ? 'LocalMind Ready' : 'Air-Gapped Offline'}`}
          onPress={() => navigateTo('ServerConnection')}
          pressScale={0.98}
          style={[
            styles.telemetryPill,
            {
              backgroundColor: isDark ? (useNewDesign ? 'rgba(255, 255, 255, 0.04)' : theme.colors.surfaceElevated) : '#FFFFFF',
              borderColor: isConnected
                ? isDark
                  ? 'rgba(16, 185, 129, 0.25)'
                  : 'rgba(16, 185, 129, 0.35)'
                : isDark
                  ? 'rgba(245, 158, 11, 0.25)'
                  : 'rgba(245, 158, 11, 0.35)',
            },
          ]}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: isConnected ? '#10B981' : '#F59E0B',
              },
            ]}
          />
          <AppText size={11} weight="medium" style={styles.flex} numberOfLines={1}>
            {isConnected ? 'LocalMind • Ready' : 'Air-Gapped Offline Mode'}
          </AppText>
          <Icon name="chevron-right" size={14} color={theme.colors.textTertiary} />
        </PressableScale>
      </View>

      {/* Navigation Groups List */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Group 1: Core Knowledge */}
        <View style={styles.groupHeader}>
          <AppText size={11} weight="bold" color={theme.colors.textTertiary} style={styles.groupHeaderText}>
            CORE KNOWLEDGE
          </AppText>
        </View>
        {coreKnowledgeItems.map(renderDrawerRow)}

        {/* Group 2: AI Studio Tools */}
        <View style={[styles.groupHeader, { marginTop: spacing.md }]}>
          <View style={styles.groupHeaderRow}>
            <AppText size={11} weight="bold" color={theme.colors.primary} style={styles.groupHeaderText}>
              STUDIO AI TOOLS
            </AppText>
            <View
              style={[
                styles.featureCountBadge,
                { backgroundColor: `${theme.colors.primary}15` },
              ]}>
              <AppText size={9} weight="bold" color={theme.colors.primary}>
                5 TOOLS
              </AppText>
            </View>
          </View>
        </View>
        {studioAiTools.map(renderDrawerRow)}

        {/* Group 3: System & Hardware */}
        <View style={[styles.groupHeader, { marginTop: spacing.md }]}>
          <AppText size={11} weight="bold" color={theme.colors.textTertiary} style={styles.groupHeaderText}>
            PREFERENCES & HARDWARE
          </AppText>
        </View>
        {systemItems.map(renderDrawerRow)}
      </ScrollView>

      {/* Drawer Footer */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: useNewDesign
              ? isDark
                ? '#0F172A'
                : '#F8FAFC'
              : isDark
                ? theme.colors.surface
                : '#F8FAFC',
            borderTopColor: useNewDesign ? theme.colors.borderSubtle : theme.colors.divider,
          },
        ]}>
        {/* Theme Toggle Button */}
        <PressableScale
          onPress={() => setPreference(isDark ? 'light' : 'dark')}
          pressScale={0.97}
          style={[
            styles.themeToggleRow,
            {
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
            },
          ]}>
          <View style={styles.themeToggleLeft}>
            <Icon
              name={isDark ? 'weather-sunny' : 'weather-night'}
              size={18}
              color={isDark ? '#FBBF24' : '#6366F1'}
            />
            <AppText size={12} weight="bold" style={{ marginLeft: 8 }}>
              {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            </AppText>
          </View>
          <View
            style={[
              styles.themeModePill,
              { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#EEF2FF' },
            ]}>
            <AppText size={10} weight="bold" color={isDark ? theme.colors.textPrimary : theme.colors.primary}>
              {isDark ? 'DARK' : 'LIGHT'}
            </AppText>
          </View>
        </PressableScale>

        <View style={styles.footerBrandRow}>
          <AppText size={11} weight="bold" color={theme.colors.textTertiary}>
            LocalMind • v1.0.0
          </AppText>
          <AppText size={10} color={theme.colors.textTertiary}>
            100% Privacy-First
          </AppText>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: 44,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfoBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  telemetryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  scrollContent: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: 24,
  },
  groupHeader: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  groupHeaderText: {
    letterSpacing: 0.6,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  featureCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    marginVertical: 1,
    gap: 10,
    overflow: 'hidden',
  },
  navIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTextCol: {
    flex: 1,
  },
  navBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
  },
  themeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  themeToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  themeModePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  footerBrandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 2,
  },
});
