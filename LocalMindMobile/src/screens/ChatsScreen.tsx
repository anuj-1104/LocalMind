/**
 * Chats history — modern conversation list with search, long-press actions,
 * and server-backed delete (DELETE /api/chat/sessions/{id}) when the
 * conversation is synced to the backend.
 * Fortified with ErrorBoundary and useNewDesign support.
 */
import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { ConfirmDialog } from '../components/Misc';
import { ListSkeleton } from '../components/Loader';
import { ActionSheet } from '../components/Premium';
import { ConversationRepository, ChatRepository } from '../services/localDb';
import { ConversationApi } from '../api';
import { DEFAULT_USER_ID } from '../constants/storage';
import { useAppNavigation } from '../hooks/useAppNavigation';
import { useTheme } from '../theme/useTheme';
import { elevation, radius, spacing } from '../theme/spacing';
import { formatRelativeTime } from '../utils/format';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ConversationEntity } from '../types/entities';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';
import { hapticFeedback } from '../services/hapticService';
import { showToast } from '../services/notificationService';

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
  const [renameTarget, setRenameTarget] = useState<ConversationEntity | null>(null);
  const [renameInput, setRenameInput] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      let isMounted = true;
      void ConversationRepository.getAllNonWorkspace(DEFAULT_USER_ID).then(rows => {
        if (isMounted) {
          setConversations(rows ?? []);
          setLoading(false);
        }
      });
      return () => {
        isMounted = false;
      };
    }, []),
  );

  const handleExportChat = async (conv: ConversationEntity) => {
    setActionTarget(null);
    hapticFeedback.lightTick();
    try {
      const messages = await ChatRepository.getAllMessages(conv.id, DEFAULT_USER_ID);
      const title = conv.title || conv.lastMessage || 'LocalMind AI Chat';
      const formattedDate = new Date(conv.timestamp || Date.now()).toLocaleDateString();

      let markdown = `# ${title}\n*Exported from LocalMind Sovereign AI on ${new Date().toLocaleString()} (Session: ${formattedDate})*\n\n---\n\n`;
      if (messages.length === 0) {
        markdown += '*(No recorded messages in this session)*\n';
      } else {
        messages.forEach(m => {
          const role = m.isUser ? '👤 User' : '🤖 LocalMind AI';
          const time = new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          markdown += `### ${role} (${time})\n\n${m.message.trim()}\n\n---\n\n`;
        });
      }

      await Share.share({
        title: `Transcript: ${title}`,
        message: markdown,
      });
    } catch {
      // safe fallback
    }
  };

  const handleStartRename = (conv: ConversationEntity) => {
    setActionTarget(null);
    setRenameTarget(conv);
    setRenameInput(conv.title || '');
  };

  const handleSaveRename = async () => {
    if (!renameTarget || !renameInput.trim()) return;
    const updated: ConversationEntity = { ...renameTarget, title: renameInput.trim() };
    await ConversationRepository.update(updated);
    setConversations(prev => prev.map(c => (c.id === renameTarget.id ? updated : c)));
    setRenameTarget(null);
    hapticFeedback.lightTick();
    showToast('Conversation renamed.');
  };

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
    <Screen edges={['bottom']} contentContainerStyle={styles.container}>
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
                <UI.SwipeableRow
                  key={item.id}
                  onDelete={() => setPendingDelete(item)}
                  deleteLabel="Delete"
                  style={{ marginBottom: spacing.sm }}>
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
                        marginBottom: 0,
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
                </UI.SwipeableRow>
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
            key: 'rename',
            icon: 'pencil-outline',
            iconColor: theme.colors.textPrimary,
            iconBg: theme.colors.surfaceContainerHigh,
            label: 'Rename Chat',
            description: 'Edit conversation title',
            onPress: () => {
              const c = actionTarget;
              if (c) handleStartRename(c);
            },
          },
          {
            key: 'export',
            icon: 'share-variant-outline',
            iconColor: theme.colors.primary,
            iconBg: `${theme.colors.primary}18`,
            label: 'Export / Share Transcript',
            description: 'Share formatted Markdown transcript with other apps',
            onPress: () => {
              const c = actionTarget;
              if (c) void handleExportChat(c);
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

      {/* Rename Conversation Dialog */}
      <Modal
        visible={Boolean(renameTarget)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setRenameTarget(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setRenameTarget(null)}>
          <Pressable
            style={[
              styles.modalContent,
              {
                backgroundColor: theme.colors.surfaceElevated,
                borderColor: theme.colors.outlineVariant,
                ...elevation(3, theme.colors.shadow),
              },
            ]}
            onPress={e => e.stopPropagation()}>
            <AppText weight="bold" size={16} color={theme.colors.textPrimary}>
              Rename Conversation
            </AppText>
            <AppText size={12.5} color={theme.colors.textSecondary} style={{ marginTop: 4, marginBottom: 14 }}>
              Enter a custom title for this chat session:
            </AppText>
            <TextInput
              style={[
                styles.renameInput,
                {
                  color: theme.colors.textPrimary,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                },
              ]}
              value={renameInput}
              onChangeText={setRenameInput}
              placeholder="e.g. Quantum Computing Overview"
              placeholderTextColor={theme.colors.textTertiary}
              autoFocus
              selectTextOnFocus
              maxLength={80}
            />
            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="tonal"
                onPress={() => setRenameTarget(null)}
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                title="Save"
                variant="primary"
                onPress={() => void handleSaveRename()}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalContent: {
    width: '100%',
    maxWidth: 340,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  renameInput: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: spacing.lg,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
