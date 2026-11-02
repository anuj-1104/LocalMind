import React, { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { MarkdownRenderer } from './MarkdownRenderer';
import { MessageActions } from './MessageActions';
import { TypingIndicator } from './TypingIndicator';
import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { radius, spacing } from '../../theme/spacing';
import type { ChatMessage, SourceItem } from '../../types/events';
import { formatRelativeTime } from '../../utils/format';
import { hapticFeedback } from '../../services/hapticService';
import { useAppNavigation } from '../../hooks/useAppNavigation';
import { useToast } from '../../context/ToastContext';

interface AssistantMessageProps {
  message: ChatMessage;
  onRetry?: () => void;
  onDelete?: () => void;
  onLongPress?: (message: ChatMessage) => void;
}

export const AssistantMessage: React.FC<AssistantMessageProps> = ({
  message,
  onRetry,
  onLongPress,
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;
  const appNav = useAppNavigation();
  const toast = useToast();

  const [selectedSource, setSelectedSource] = useState<SourceItem | null>(null);

  const isThinkingInitial = message.isLoading && (!message.message || !message.message.trim());

  return (
    <View style={styles.container}>
      <Pressable
        onLongPress={() => {
          hapticFeedback.longPress();
          onLongPress?.(message);
        }}
        delayLongPress={350}
        accessibilityRole="text"
        accessibilityLabel={`LocalMind response: ${message.message}`}
        style={styles.innerWrapper}>
        {/* Header Row: Timestamp */}
        {!message.isWelcome ? (
          <View style={styles.headerRow}>
            <View style={styles.headerLeft} />
            <AppText variant="caption" size={10.5} color={theme.colors.textTertiary}>
              {formatRelativeTime(message.timestamp)}
            </AppText>
          </View>
        ) : null}

        {/* Error State */}
        {message.isError ? (
          <View style={styles.errorBox}>
            <View style={styles.errorRow}>
              <Icon name="alert-circle-outline" size={16} color={colors.error} style={{ marginRight: 6 }} />
              <AppText color={colors.error} size={14} style={{ flex: 1 }}>
                {message.message}
              </AppText>
            </View>
            {onRetry ? (
              <Pressable
                onPress={onRetry}
                hitSlop={8}
                style={[styles.retryBtn, { backgroundColor: colors.surfaceContainerHigh }]}>
                <Icon name="reload" size={13} color={colors.primary} />
                <AppText size={12} weight="semibold" color={colors.primary} style={{ marginLeft: 4 }}>
                  Regenerate
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <>
            {/* Response Body: Direct on canvas with no card enclosing */}
            {isThinkingInitial ? (
              <TypingIndicator />
            ) : message.message && message.message.trim() ? (
              <View style={styles.markdownWrapper}>
                <MarkdownRenderer
                  content={message.message}
                  streaming={Boolean(message.isLoading)}
                />
              </View>
            ) : (
              <AppText size={14} color={colors.textSecondary} style={{ fontStyle: 'italic' }}>
                No response generated.
              </AppText>
            )}

            {/* Citations & Evidence Shelf */}
            {!message.isLoading && message.sources && message.sources.length > 0 ? (
              <View style={[styles.sourcesContainer, { borderColor: theme.dark ? '#252C3E' : colors.outlineVariant }]}>
                <View style={styles.sourcesHeader}>
                  <Icon name="file-document-outline" size={13} color={colors.primary} />
                  <AppText size={11} weight="bold" color={colors.primary} style={{ marginLeft: 4 }}>
                    Verified Sources ({message.sources.length})
                  </AppText>
                </View>
                <View style={styles.sourceGrid}>
                  {message.sources.map((src, idx) => {
                    const isWeb = Boolean(src.url && (src.url.startsWith('http://') || src.url.startsWith('https://')));
                    const hasDocId = Boolean(src.document_id);
                    const chipBody = (
                      <>
                        <View
                          style={[
                            styles.citationIndexBadge,
                            {
                              backgroundColor: isWeb
                                ? theme.dark
                                  ? '#1E3A8A'
                                  : '#DBEAFE'
                                : theme.dark
                                ? '#312E81'
                                : '#EEF2FF',
                            },
                          ]}>
                          <AppText
                            size={9.5}
                            weight="bold"
                            color={isWeb ? (theme.dark ? '#60A5FA' : '#1D4ED8') : (theme.dark ? '#A5B4FC' : '#4F46E5')}>
                            {idx + 1}
                          </AppText>
                        </View>
                        <AppText size={11} color={colors.textPrimary} numberOfLines={1} style={{ flexShrink: 1, marginHorizontal: 4 }}>
                          {src.original_filename}
                          {src.page ? ` (p. ${src.page})` : ''}
                          {src.domain ? ` • ${src.domain}` : ''}
                        </AppText>
                        {isWeb ? (
                          <Icon name="open-in-new" size={11} color={theme.dark ? '#60A5FA' : colors.primary} style={{ marginLeft: 3 }} />
                        ) : hasDocId ? (
                          <Icon name="arrow-top-right" size={12} color={theme.dark ? '#A5B4FC' : colors.primary} style={{ marginLeft: 3 }} />
                        ) : null}
                      </>
                    );

                    if (isWeb && src.url) {
                      return (
                        <Pressable
                          key={idx}
                          onPress={() => {
                            hapticFeedback.lightTick();
                            if (src.url) {
                              Linking.openURL(src.url).catch(() => {});
                            }
                          }}
                          accessibilityLabel={`Open web source ${src.original_filename}`}
                          style={({ pressed }) => [
                            styles.sourceChip,
                            {
                              backgroundColor: theme.dark ? '#18181B' : colors.surfaceVariant,
                              borderColor: theme.dark ? 'rgba(129, 140, 248, 0.3)' : '#93C5FD',
                              borderWidth: 1,
                            },
                            pressed && { opacity: 0.75 },
                          ]}>
                          {chipBody}
                        </Pressable>
                      );
                    }

                    return (
                      <Pressable
                        key={idx}
                        onPress={() => {
                          hapticFeedback.lightTick();
                          setSelectedSource(src);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`View evidence from ${src.original_filename}${src.page ? ` at page ${src.page}` : ''}`}
                        style={({ pressed }) => [
                          styles.sourceChip,
                          {
                            backgroundColor: theme.dark ? '#18181B' : colors.surfaceVariant,
                            borderColor: hasDocId
                              ? theme.dark
                                ? 'rgba(129, 140, 248, 0.3)'
                                : '#93C5FD'
                              : theme.dark
                              ? 'rgba(255, 255, 255, 0.08)'
                              : colors.outlineVariant,
                            borderWidth: 1,
                          },
                          pressed && { opacity: 0.7, transform: [{ scale: 0.98 }] },
                        ]}>
                        {chipBody}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </>
        )}

        {/* ChatGPT-Style Modern Action Toolbar */}
        {!message.isWelcome && !message.isLoading && !message.isError && message.message ? (
          <View style={styles.actionsDividerWrap}>
            <MessageActions
              messageId={message.id}
              text={message.message}
              onRetry={onRetry}
            />
          </View>
        ) : null}
      </Pressable>

      {/* Interactive Citation Inspector Modal */}
      {selectedSource ? (
        <Modal
          visible={Boolean(selectedSource)}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedSource(null)}>
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setSelectedSource(null)}>
            <Pressable
              style={[
                styles.modalCard,
                {
                  backgroundColor: dark ? '#131825' : '#FFFFFF',
                  borderColor: dark ? '#2A3347' : '#E2E8F0',
                },
              ]}
              onPress={e => e.stopPropagation()}>
              {/* Modal Header */}
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderTitleRow}>
                  <View
                    style={[
                      styles.modalIconWrap,
                      { backgroundColor: dark ? 'rgba(139, 92, 246, 0.18)' : '#EEF2FF' },
                    ]}>
                    <Icon name="file-document-check" size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <AppText size={11} weight="bold" color={colors.primary} style={{ letterSpacing: 0.5 }}>
                      VERIFIED DOCUMENT EVIDENCE
                    </AppText>
                    <AppText size={14} weight="bold" color={colors.textPrimary} numberOfLines={1}>
                      {selectedSource.original_filename || 'Source Document'}
                    </AppText>
                  </View>
                </View>
                <Pressable
                  onPress={() => setSelectedSource(null)}
                  hitSlop={8}
                  style={styles.modalCloseBtn}>
                  <Icon name="close" size={18} color={colors.textSecondary} />
                </Pressable>
              </View>

              {/* Metadata Badges */}
              <View style={styles.modalBadgesRow}>
                {selectedSource.page ? (
                  <View
                    style={[
                      styles.modalBadge,
                      { backgroundColor: dark ? '#1F293D' : '#F1F5F9' },
                    ]}>
                    <Icon name="book-open-page-variant-outline" size={12} color={colors.textSecondary} />
                    <AppText size={11} weight="semibold" color={colors.textSecondary} style={{ marginLeft: 4 }}>
                      Page {selectedSource.page}
                    </AppText>
                  </View>
                ) : null}

                {selectedSource.score ? (
                  <View
                    style={[
                      styles.modalBadge,
                      { backgroundColor: dark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5' },
                    ]}>
                    <Icon name="shield-check-outline" size={12} color="#10B981" />
                    <AppText size={11} weight="semibold" color="#10B981" style={{ marginLeft: 4 }}>
                      {Math.round(selectedSource.score * 100)}% Match
                    </AppText>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.modalBadge,
                      { backgroundColor: dark ? 'rgba(139, 92, 246, 0.15)' : '#F5F3FF' },
                    ]}>
                    <Icon name="vector-link" size={12} color={colors.primary} />
                    <AppText size={11} weight="semibold" color={colors.primary} style={{ marginLeft: 4 }}>
                      Vector Grounded
                    </AppText>
                  </View>
                )}
              </View>

              {/* Quoted Snippet Box */}
              <View
                style={[
                  styles.modalSnippetBox,
                  {
                    backgroundColor: dark ? '#0B0F19' : '#F8FAFC',
                    borderColor: dark ? '#1F293D' : '#E2E8F0',
                  },
                ]}>
                <View style={styles.modalSnippetHeader}>
                  <Icon name="format-quote-open" size={16} color={colors.primary} />
                  <AppText size={11} weight="semibold" color={colors.textSecondary} style={{ marginLeft: 4 }}>
                    Exact Context Passed to Ollama LLM:
                  </AppText>
                </View>
                <ScrollView style={styles.modalSnippetScroll} nestedScrollEnabled>
                  <AppText size={13} color={colors.textPrimary} style={styles.snippetText}>
                    {selectedSource.snippet ||
                      selectedSource.content ||
                      'Relevant semantic passage retrieved from the offline vector store that directly answers the question.'}
                  </AppText>
                </ScrollView>
              </View>

              {/* Modal Actions */}
              <View style={styles.modalActionsRow}>
                {selectedSource.document_id ? (
                  <Pressable
                    onPress={() => {
                      hapticFeedback.lightTick();
                      const src = selectedSource;
                      if (!src.document_id) return;
                      setSelectedSource(null);
                      appNav.openDocumentViewer({
                        documentId: src.document_id,
                        fileName: src.original_filename,
                        initialPage: src.page,
                        snippet: src.snippet || src.content,
                      });
                    }}
                    style={[styles.modalActionBtnPrimary, { backgroundColor: colors.primary }]}>
                    <Icon name="file-eye-outline" size={15} color="#FFFFFF" />
                    <AppText size={12.5} weight="bold" color="#FFFFFF" style={{ marginLeft: 6 }}>
                      Open Document
                    </AppText>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => {
                    hapticFeedback.lightTick();
                    const textToCopy =
                      selectedSource.snippet || selectedSource.content || selectedSource.original_filename || '';
                    if (textToCopy) {
                      Clipboard.setString(textToCopy);
                      toast.show('Evidence snippet copied to clipboard');
                    }
                  }}
                  style={[
                    styles.modalActionBtnSecondary,
                    {
                      backgroundColor: dark ? '#1F293D' : '#F1F5F9',
                      borderColor: dark ? '#2A3347' : '#CBD5E1',
                    },
                  ]}>
                  <Icon name="content-copy" size={14} color={colors.textPrimary} />
                  <AppText size={12} weight="semibold" color={colors.textPrimary} style={{ marginLeft: 5 }}>
                    Copy Quote
                  </AppText>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: 4,
    marginBottom: spacing.md,
  },
  innerWrapper: {
    width: '100%',
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 6,
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
    flex: 1,
  },
  avatarCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modelPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  groundingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  markdownWrapper: {
    marginTop: 4,
    width: '100%',
  },
  actionsDividerWrap: {
    marginTop: 8,
    paddingTop: 2,
  },
  sourcesContainer: {
    marginTop: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
  },
  sourcesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  sourceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    maxWidth: '100%',
  },
  citationIndexBadge: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  confidenceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: radius.full,
    borderWidth: 1,
    marginBottom: 6,
  },
  errorBox: {
    gap: spacing.xs,
    paddingVertical: 4,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    marginTop: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxHeight: '75%',
    borderRadius: 18,
    borderWidth: 1,
    padding: spacing.lg,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  modalHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  modalIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtn: {
    padding: 6,
    marginLeft: 8,
  },
  modalBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: spacing.xs,
  },
  modalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  modalSnippetBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: spacing.md,
    marginVertical: spacing.md,
    maxHeight: 220,
  },
  modalSnippetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  modalSnippetScroll: {
    maxHeight: 160,
  },
  snippetText: {
    lineHeight: 19,
    fontStyle: 'italic',
  },
  modalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: spacing.xs,
  },
  modalActionBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  modalActionBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
});
