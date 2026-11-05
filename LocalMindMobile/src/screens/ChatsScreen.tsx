/**
 * Chats history — modern conversation list with search, long-press actions,
 * and server-backed delete (DELETE /api/chat/sessions/{id}) when the
 * conversation is synced to the backend.
 * Fortified with ErrorBoundary and useNewDesign support.
 */
import React, { useMemo, useState } from 'react';
import { FlatList, Platform, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { ConfirmDialog } from '../components/Misc';
import { ListSkeleton } from '../components/Loader';
import { ActionSheet } from '../components/Premium';
import { ConversationRepository, ChatRepository } from '../services/localDb';
import { ConversationApi } from '../api';
import { DEFAULT_USER_ID } from '../constants/storage';
import { useAppNavigation } from '../hooks/useAppNavigation';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { formatRelativeTime } from '../utils/format';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ConversationEntity } from '../types/entities';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';
import { hapticFeedback } from '../services/hapticService';

const ChatsScreenContent: React.FC = () => {
  const theme = useTheme();
  const appNav = useAppNavigation();
  const insets = useSafeAreaInsets();
  const useNewDesign = useSettingsStore(s => s.useNewDesign);

  const [conversations, setConversations] = useState<ConversationEntity[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<ConversationEntity | null>(null);
  const [actionTarget, setActionTarget] = useState<ConversationEntity | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      void ConversationRepository.getAllNonWorkspace(DEFAULT_USER_ID).then(rows => {
        setConversations(rows ?? []);
        setLoading(false);
      });
    }, []),
  );

  const filtered = useMemo(() => {
    if (!query.trim()) return conversations;
    const q = query.toLowerCase();
    return conversations.filter(
      c => c.title?.toLowerCase().includes(q) || c.lastMessage?.toLowerCase().includes(q),
    );
  }, [conversations, query]);

  /** Deletes locally AND calls the server session-delete endpoint (if synced). */
  const del = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);

    // 1. Server-side delete: DELETE /api/chat/sessions/{session_id}
    if (target.sessionId) {
      try {
        await ConversationApi.delete(target.sessionId);
      } catch (e) {
        // Offline or already gone — local cleanup still proceeds
      }
    }

    // 2. Local delete
    await ChatRepository.deleteByConversation(target.id, DEFAULT_USER_ID);
    await ConversationRepository.delete(target.id, DEFAULT_USER_ID);
    setConversations(prev => prev.filter(c => c.id !== target.id));
  };

  return (
    <Screen contentContainerStyle={styles.container}>
      {/* Modern Header Row */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <AppText variant="subtitle" weight="bold" size={20} color={theme.colors.textPrimary}>
              Chat History
            </AppText>
            {conversations.length > 0 && (
              <View
                style={[
                  styles.countBadge,
                  {
                    backgroundColor: theme.dark ? 'rgba(133, 133, 255, 0.15)' : 'rgba(99, 102, 241, 0.12)',
                    borderColor: theme.dark ? 'rgba(133, 133, 255, 0.3)' : 'rgba(99, 102, 241, 0.25)',
                    borderWidth: 1,
                  },
                ]}>
                <AppText size={11} weight="bold" color={theme.colors.primary}>
                  {conversations.length}
                </AppText>
              </View>
            )}
          </View>
          <AppText size={12} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>
            Multi-turn discussions & local sovereign sessions
          </AppText>
        </View>

        <UI.PressableScale
          onPress={() => {
            hapticFeedback.lightTick();
            appNav.openChat();
          }}
          style={[styles.headerBtn, { backgroundColor: theme.colors.primary }]}
          accessibilityRole="button"
          accessibilityLabel="Start new chat">
          <Icon name="plus" size={20} color={theme.colors.onPrimary} />
        </UI.PressableScale>
      </View>

      {/* Modern Input / Search */}
      <View style={styles.searchWrapper}>
        <UI.Input
          label=""
          value={query}
          onChangeText={setQuery}
          placeholder="Search conversation history..."
          leftIcon="magnify"
          clearable
          testID="chats-search-input"
        />
      </View>

      <View style={styles.flex}>
        {loading ? (
          <ListSkeleton />
        ) : filtered.length === 0 ? (
          <UI.EmptyState
            title={query ? 'No matching chats' : 'No chats yet'}
            message={
              query
                ? 'Try a different search keyword.'
                : 'Start a new conversation with your private sovereign AI assistant.'
            }
            icon="message-text-outline"
            actionLabel="Start New Chat"
            onAction={() => appNav.openChat()}
          />
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={c => String(c.id)}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom + 84, 100) }]}
            renderItem={({ item }) => {
              const initial = (item.title || item.lastMessage || 'C').charAt(0).toUpperCase();

              return (
                <UI.PressableScale
                  onPress={() => {
                    hapticFeedback.lightTick();
                    appNav.openChat(undefined, undefined, item.id);
                  }}
                  onLongPress={() => {
                    hapticFeedback.longPress();
                    setActionTarget(item);
                  }}
                  accessibilityLabel={`Chat: ${item.title || item.lastMessage} (long press for options)`}
                  pressScale={0.98}
                  style={[
                    styles.card,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.border,
                    },
                    useNewDesign && {
                      shadowColor: theme.colors.primary,
                      shadowOpacity: theme.dark ? 0.08 : 0.04,
                      shadowRadius: 6,
                      elevation: 1,
                    },
                  ]}>
                  <View style={styles.row}>
                    <View
                      style={[
                        styles.icon,
                        {
                          backgroundColor: theme.dark ? 'rgba(133, 133, 255, 0.16)' : '#EEF2FF',
                          borderColor: theme.dark ? 'rgba(133, 133, 255, 0.25)' : 'rgba(99, 102, 241, 0.15)',
                          borderWidth: 1,
                        },
                      ]}>
                      <AppText weight="bold" size={16} color={theme.colors.primary}>
                        {initial}
                      </AppText>
                    </View>
                    <View style={styles.body}>
                      <AppText weight="bold" size={14.5} color={theme.colors.textPrimary} numberOfLines={1}>
                        {item.title || item.lastMessage || 'Untitled Chat'}
                      </AppText>
                      {item.lastMessage ? (
                        <AppText size={12.5} color={theme.colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
                          {item.lastMessage}
                        </AppText>
                      ) : null}
                      <View style={styles.metaRow}>
                        <Icon name="clock-outline" size={12} color={theme.colors.textTertiary} />
                        <AppText size={11} color={theme.colors.textTertiary}>
                          {formatRelativeTime(item.timestamp)}
                        </AppText>
                        {item.sessionId ? (
                          <View style={styles.syncedBadge}>
                            <View style={styles.syncedDot} />
                            <AppText size={10} weight="bold" color="#10B981">
                              synced
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <Icon name="chevron-right" size={18} color={theme.colors.textTertiary} />
                  </View>
                </UI.PressableScale>
              );
            }}
          />
        )}
      </View>

      <ActionSheet
        visible={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={actionTarget?.title || 'Conversation'}
        subtitle={actionTarget?.lastMessage}
        headerIcon={{
          icon: 'chat-outline',
          color: theme.colors.primary,
          bg: theme.colors.primaryContainer,
        }}
        actions={[
          {
            key: 'open',
            icon: 'open-in-new',
            iconColor: theme.colors.primary,
            iconBg: `${theme.colors.primary}18`,
            label: 'Open Conversation',
            description: 'Continue chatting in this conversation',
            onPress: () => {
              const c = actionTarget;
              setActionTarget(null);
              if (c) appNav.openChat(undefined, undefined, c.id);
            },
          },
          {
            key: 'delete',
            icon: 'trash-can-outline',
            iconColor: theme.colors.error,
            iconBg: 'rgba(239,68,68,0.12)',
            label: 'Delete Chat',
            description: 'Remove from device and server (endpoint)',
            destructive: true,
            onPress: () => {
              const c = actionTarget;
              setActionTarget(null);
              if (c) setPendingDelete(c);
            },
          },
        ]}
      />

      <ConfirmDialog
        visible={!!pendingDelete}
        title="Delete Chat"
        message="Are you sure you want to delete this conversation and its messages (device + server)?"
        destructive
        onConfirm={() => void del()}
        onCancel={() => setPendingDelete(null)}
      />
    </Screen>
  );
};

export const ChatsScreen: React.FC = () => {
  return (
    <UI.ErrorBoundary name="ChatsScreen">
      <ChatsScreenContent />
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, width: '100%', maxWidth: 800, alignSelf: 'center' },
  flex: { flex: 1, marginTop: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countBadge: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: radius.full },
  headerBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  searchWrapper: { marginTop: spacing.xs },
  list: { paddingBottom: spacing['3xl'] },
  card: {
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  syncedBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 2 },
  syncedDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#10B981' },
});
