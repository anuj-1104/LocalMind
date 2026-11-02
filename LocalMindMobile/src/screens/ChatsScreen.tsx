/** Chats history — modern conversation list with search, long-press actions,
 *  and server-backed delete (DELETE /api/chat/sessions/{id}) when the
 *  conversation is synced to the backend. */
import React, {useMemo, useState} from 'react';
import { Platform,FlatList, StyleSheet, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {Screen} from '../components/Screen';
import {AppText} from '../components/AppText';
import {Icon} from '../components/Icon';
import {SearchBar, ConfirmDialog} from '../components/Misc';
import {EmptyState} from '../components/States';
import {ListSkeleton} from '../components/Loader';
import {PressableScale, ActionSheet} from '../components/Premium';
import {ConversationRepository, ChatRepository} from '../services/localDb';
import {ConversationApi} from '../api';
import {DEFAULT_USER_ID} from '../constants/storage';
import {useAppNavigation} from '../hooks/useAppNavigation';
import {useTheme} from '../theme/useTheme';
import {radius, spacing} from '../theme/spacing';
import {formatRelativeTime} from '../utils/format';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {ConversationEntity} from '../types/entities';

export const ChatsScreen: React.FC = () => {
  const theme = useTheme();
  const appNav = useAppNavigation();
  const insets = useSafeAreaInsets();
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
      <View style={styles.headerRow}>
        <View style={{flex: 1}}>
          <AppText variant="subtitle" weight="bold">
            History
          </AppText>
          <AppText size={12} color={theme.colors.textSecondary}>
            {conversations.length} conversations
          </AppText>
        </View>
        <PressableScale
          onPress={() => appNav.openChat()}
          style={[styles.headerBtn, {backgroundColor: theme.colors.primary}]}
          accessibilityRole="button"
          accessibilityLabel="Start new chat">
          <Icon name="plus" size={20} color={theme.colors.onPrimary} />
        </PressableScale>
      </View>

      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search conversation history..."
      />

      <View style={styles.flex}>
        {loading ? (
          <ListSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={query ? 'No matching chats' : 'No chats yet'}
            message={
              query
                ? 'Try a different search keyword.'
                : 'Start a new conversation with your private assistant.'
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
            contentContainerStyle={[styles.list, {paddingBottom: Math.max(insets.bottom + 84, 100)}]}
            renderItem={({item}) => (
              <PressableScale
                onPress={() => appNav.openChat(undefined, undefined, item.id)}
                onLongPress={() => setActionTarget(item)}
                accessibilityLabel={`Chat: ${item.title || item.lastMessage} (long press for options)`}
                style={[styles.card, {backgroundColor: theme.colors.surfaceContainer, borderColor: theme.colors.border}]}>
                <View style={styles.row}>
                  <View style={[styles.icon, {backgroundColor: theme.colors.primaryContainer}]}>
                    <AppText weight="bold" size={15} color={theme.colors.primary}>
                      {(item.title || item.lastMessage || 'C').charAt(0).toUpperCase()}
                    </AppText>
                  </View>
                  <View style={styles.body}>
                    <AppText weight="bold" numberOfLines={1}>
                      {item.title || item.lastMessage}
                    </AppText>
                    {item.lastMessage ? (
                      <AppText size={12} color={theme.colors.textSecondary} numberOfLines={1}>
                        {item.lastMessage}
                      </AppText>
                    ) : null}
                    <View style={styles.metaRow}>
                      <Icon name="clock-outline" size={12} color={theme.colors.textTertiary} />
                      <AppText size={11} color={theme.colors.textTertiary}>
                        {formatRelativeTime(item.timestamp)}
                      </AppText>
                      {item.sessionId ? (<AppText size={10} weight="bold" color="#10B981">• synced</AppText>) : null}
                    </View>
                  </View>
                  <Icon name="chevron-right" size={18} color={theme.colors.textTertiary} />
                </View>
              </PressableScale>
            )}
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

const styles = StyleSheet.create({
  container: {flex: 1, padding: spacing.lg, width: '100%', maxWidth: 800, alignSelf: 'center'},
  flex: {flex: 1, marginTop: spacing.md},
  headerRow: {flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm},
  headerBtn: {width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center'},
  list: {paddingBottom: spacing['3xl']},
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {flex: 1},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3},
});
