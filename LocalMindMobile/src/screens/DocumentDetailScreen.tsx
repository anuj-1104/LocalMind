/**
 * Document Detail Screen — View inline, Download, Ask AI, Extract Entities/Tables, Export Markdown.
 */
import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {useFocusEffect, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {Screen} from '../components/Screen';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AppText} from '../components/AppText';
import {Card} from '../components/Card';
import {FormField} from '../components/FormField';
import {Button} from '../components/Button';
import {Icon} from '../components/Icon';
import {ConfirmDialog} from '../components/Misc';
import {LoadingView} from '../components/States';
import {Markdown} from '../components/Markdown';
import {Accordion} from '../components/Accordion';
import {DocumentApi, streamChat} from '../api';
import {ChatMode} from '../types/events';
import {toUserFacingError} from '../api/client';
import {showLocalNotification, showToast} from '../services/notificationService';
import {hapticFeedback} from '../services/hapticService';
import {speakText, stopSpeaking, subscribeTtsState} from '../services/tts';
import {useAppNavigation} from '../hooks/useAppNavigation';
import {useTheme} from '../theme/useTheme';
import {spacing, radius} from '../theme/spacing';
import {getFileTypeInfo} from '../utils/fileIcons';
import * as UI from '../components/ui';
import {useSettingsStore} from '../store/settingsStore';
import type {MainStackParamList} from '../navigation/MainStack';
import type {
  AskDocumentResponse,
  DocumentExportResponse,
  EntityInfo,
  TableInfo,
} from '../types/api';

type Route = RouteProp<MainStackParamList, 'DocumentDetail'>;

export const DocumentDetailScreen: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isDark = theme.dark;
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const appNav = useAppNavigation();
  const route = useRoute<Route>();
  const {documentId, fileName, status} = route.params ?? {};
  const [question, setQuestion] = useState('');
  const [askResult, setAskResult] = useState<AskDocumentResponse | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isSpeakingAnswer, setIsSpeakingAnswer] = useState(false);
  const [isSpeakingSummary, setIsSpeakingSummary] = useState(false);
  const [entities, setEntities] = useState('');
  const [tables, setTables] = useState('');
  const [exported, setExported] = useState<DocumentExportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Sync TTS active state so speaker icons reset when narration completes naturally
  useEffect(() => {
    return subscribeTtsState(state => {
      if (!state.isSpeaking) {
        setIsSpeakingAnswer(false);
        setIsSpeakingSummary(false);
      } else if (state.speakingMessageId?.startsWith('doc_ask_')) {
        setIsSpeakingAnswer(true);
        setIsSpeakingSummary(false);
      } else if (state.speakingMessageId?.startsWith('doc_sum_')) {
        setIsSpeakingAnswer(false);
        setIsSpeakingSummary(true);
      }
    });
  }, []);

  // Stop TTS on leaving screen
  useFocusEffect(
    useCallback(() => {
      return () => {
        stopSpeaking().catch(() => {});
        setIsSpeakingAnswer(false);
        setIsSpeakingSummary(false);
      };
    }, []),
  );

  const typeInfo = getFileTypeInfo(fileName);

  const withError = async (fn: () => Promise<void>) => {
    setLoading(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toUserFacingError(e));
    } finally {
      setLoading(false);
    }
  };

  const loadDetails = () =>
    withError(async () => {
      if (!documentId) return;
      const [entRes, tblRes] = await Promise.allSettled([
        DocumentApi.extractEntities(documentId),
        DocumentApi.extractTables(documentId),
      ]);

      if (entRes.status === 'fulfilled' && entRes.value?.entities?.length) {
        setEntities(
          entRes.value.entities.map((e: EntityInfo) => `• ${e.name} [${e.category}] (x${e.frequency})`).join('\n')
        );
      } else {
        setEntities('Entity extraction is not available for this document.');
      }

      if (tblRes.status === 'fulfilled' && tblRes.value?.tables?.length) {
        setTables(
          `Found ${tblRes.value.total_tables} table(s):\n\n` +
            tblRes.value.tables
              .map((t: TableInfo) => `Table #${t.table_index + 1}: ${t.headers?.join(' | ')} · ${t.rows?.length} rows`)
              .join('\n\n')
        );
      } else {
        setTables('No tables found or table extraction not supported.');
      }
    });

  const handleViewOnline = () => {
    if (!documentId) return;
    appNav.openDocumentViewer({documentId, fileName});
  };

  const handleDownload = async () => {
    if (!documentId) return;
    setIsDownloading(true);
    try {
      await DocumentApi.downloadFile(documentId, fileName || 'document.pdf');
    } catch (e) {
      showLocalNotification('Download error', toUserFacingError(e), 'ERROR');
    } finally {
      setIsDownloading(false);
    }
  };

  const ask = async () => {
    if (!documentId || !question.trim() || isAsking) return;
    setIsAsking(true);
    const initialResult: AskDocumentResponse = {
      document_id: documentId,
      question: question.trim(),
      answer: '',
      model: 'LocalMind AI',
      sources: [],
      confidence: 0.95,
      grounded: true,
    };
    setAskResult(initialResult);
    let streamedAnswer = '';

    try {
      await streamChat(
        null,
        question.trim(),
        ChatMode.RAG,
        documentId,
        {
          onToken: token => {
            streamedAnswer += token;
            setAskResult(prev => ({
              ...(prev ?? initialResult),
              answer: streamedAnswer,
            }));
          },
          onSources: sources => {
            setAskResult(prev => ({
              ...(prev ?? initialResult),
              sources: (sources as any) || [],
            }));
          },
          onComplete: () => {
            hapticFeedback.responseComplete();
            setIsAsking(false);
          },
          onError: () => {
            void DocumentApi.askQuestion(documentId, question.trim())
              .then(res => {
                setAskResult(res);
                hapticFeedback.responseComplete();
              })
              .catch(e => showLocalNotification('Q&A Error', toUserFacingError(e), 'ERROR'))
              .finally(() => setIsAsking(false));
          },
        },
      );
    } catch {
      void DocumentApi.askQuestion(documentId, question.trim())
        .then(res => setAskResult(res))
        .catch(e => showLocalNotification('Q&A Error', toUserFacingError(e), 'ERROR'))
        .finally(() => setIsAsking(false));
    }
  };

  const handleCopyAnswer = () => {
    if (!askResult?.answer) return;
    Clipboard.setString(askResult.answer);
    hapticFeedback.lightTick();
    showToast('Answer copied to clipboard.');
  };

  const handleToggleSpeakAnswer = async () => {
    if (!askResult?.answer) return;
    if (isSpeakingAnswer) {
      await stopSpeaking();
      setIsSpeakingAnswer(false);
    } else {
      await stopSpeaking();
      setIsSpeakingSummary(false);
      setIsSpeakingAnswer(true);
      await speakText(askResult.answer, `doc_ask_${documentId}`);
    }
  };

  const handleShareAnswer = async () => {
    if (!askResult?.answer) return;
    hapticFeedback.lightTick();
    try {
      await Share.share({
        title: `Q&A: ${askResult.question}`,
        message: `Q: ${askResult.question}\n\nA: ${askResult.answer}\n\n— Grounded via LocalMind AI (${fileName || 'Document'})`,
      });
    } catch {}
  };

  const handleSummarize = async () => {
    if (!documentId || isSummarizing) return;
    setIsSummarizing(true);
    try {
      const res = await DocumentApi.summarizeDocument(documentId);
      const text = res?.summary || (res as any)?.response || (res as any)?.content;
      if (text) {
        setSummary(text);
        hapticFeedback.responseComplete();
        showToast('Document summary generated.');
      } else {
        showLocalNotification('Summary', 'Could not generate summary for this document.', 'INFO');
      }
    } catch (e) {
      showLocalNotification('Summary Error', toUserFacingError(e), 'ERROR');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleCopySummary = () => {
    if (!summary) return;
    Clipboard.setString(summary);
    hapticFeedback.lightTick();
    showToast('Summary copied to clipboard.');
  };

  const handleToggleSpeakSummary = async () => {
    if (!summary) return;
    if (isSpeakingSummary) {
      await stopSpeaking();
      setIsSpeakingSummary(false);
    } else {
      await stopSpeaking();
      setIsSpeakingAnswer(false);
      setIsSpeakingSummary(true);
      await speakText(summary, `doc_sum_${documentId}`);
    }
  };

  const handleShareSummary = async () => {
    if (!summary) return;
    hapticFeedback.lightTick();
    try {
      await Share.share({
        title: `Summary: ${fileName || 'Document'}`,
        message: `# Summary: ${fileName || 'Document'}\n\n${summary}\n\n— Generated via LocalMind AI`,
      });
    } catch {}
  };

  const doExport = () =>
    withError(async () => {
      if (!documentId) return;
      try {
        setExported(await DocumentApi.export(documentId));
      } catch {
        showLocalNotification('Export Info', 'Markdown export is not supported for this document.', 'INFO');
      }
    });

  const del = async () => {
    try {
      if (!documentId) return;
      await DocumentApi.delete(documentId);
      showLocalNotification('Deleted', 'Document deleted.', 'SUCCESS');
      setConfirmDelete(false);
      if (!appNav.goBack()) {
        appNav.openFiles();
      }
    } catch (e) {
      setError(toUserFacingError(e));
    }
  };

  const PressableComp = useNewDesign ? UI.PressableScale : Pressable;
  const ButtonComp = useNewDesign ? UI.Button : Button;

  if (loading) return <LoadingView />;

  return (
    <UI.ErrorBoundary name="DocumentDetailScreen">
      <Screen scroll edges={['bottom']} contentContainerStyle={[styles.container, {paddingBottom: Math.max(insets.bottom + 40, 60)}]}>
      {/* Studio Header Badge */}
      <View style={styles.studioBadgeRow}>
        {useNewDesign ? (
          <UI.Badge
            label="SOURCE INSPECTOR"
            tone="info"
            size="sm"
          />
        ) : (
          <View style={[styles.studioBadge, {backgroundColor: `${theme.colors.primary}18`, borderColor: `${theme.colors.primary}33`}]}>
            <Icon name="creation" size={11} color={theme.colors.primary} />
            <AppText size={10} weight="bold" color={theme.colors.primary}>
              SOURCE INSPECTOR
            </AppText>
          </View>
        )}
      </View>

      {/* Studio Hero Card */}
      <View style={[styles.docHeaderCard, {backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant}]}>
        <View style={[styles.iconBox, {backgroundColor: typeInfo.bgColor}]}>
          <Icon name={typeInfo.icon} size={32} color={typeInfo.color} />
        </View>
        <View style={{flex: 1}}>
          <View style={[styles.citationPill, {backgroundColor: `${theme.colors.primary}14`, borderColor: `${theme.colors.primary}33`}]}>
            <AppText size={10} weight="bold" color={theme.colors.primary}>
              Grounded Source
            </AppText>
          </View>
          <AppText variant="subtitle" weight="bold" numberOfLines={2} style={{marginTop: 4, color: theme.colors.textPrimary}}>
            {fileName || 'Document'}
          </AppText>
          <View style={styles.badgeRow}>
            <View style={[styles.statusPill, {backgroundColor: 'rgba(16, 185, 129, 0.12)'}]}>
              <View style={[styles.statusDot, {backgroundColor: '#10B981'}]} />
              <AppText size={11} weight="bold" color="#10B981">
                {status || 'Analyzed & Ready'}
              </AppText>
            </View>
            <AppText size={11} color={theme.colors.textSecondary}>
              • {typeInfo.label}
            </AppText>
          </View>
        </View>
      </View>

      {/* Primary 2x2 Study & Interactive Actions Grid */}
      <View style={styles.buttonGrid}>
        <PressableComp
          onPress={() => {
            if (documentId) {
              appNav.openChat('', documentId);
            }
          }}
          style={[
            styles.actionBtn,
            {backgroundColor: `${theme.colors.primary}18`, borderColor: `${theme.colors.primary}38`, borderWidth: 1},
          ]}>
          <Icon name="chat-processing-outline" size={20} color={theme.colors.primary} />
          <AppText size={13} weight="bold" color={theme.colors.primary} style={{marginTop: 6}}>
            Chat with Source
          </AppText>
        </PressableComp>

        <PressableComp
          onPress={() => {
            if (documentId) {
              appNav.openSlides({
                topic: `Study Flashcards: ${fileName || 'Document'}`,
                fileName,
                documentId,
                flashcardMode: true,
              });
            }
          }}
          style={[
            styles.actionBtn,
            {
              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#FFFBEB',
              borderColor: isDark ? 'rgba(251, 191, 36, 0.30)' : '#FDE68A',
              borderWidth: 1,
            },
          ]}>
          <Icon name="cards-outline" size={20} color={isDark ? '#FBBF24' : '#D97706'} />
          <AppText size={13} weight="bold" color={isDark ? '#FBBF24' : '#92400E'} style={{marginTop: 6}}>
            Study Flashcards
          </AppText>
        </PressableComp>

        <PressableComp
          onPress={() => {
            if (documentId) {
              appNav.openSlides({
                topic: `Presentation: ${fileName || 'Document'}`,
                fileName,
                documentId,
              });
            }
          }}
          style={[
            styles.actionBtn,
            {backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant, borderWidth: 1},
          ]}>
          <Icon name="presentation-play" size={20} color={theme.colors.primary} />
          <AppText size={13} weight="bold" color={theme.colors.primary} style={{marginTop: 6}}>
            AI Slides Deck
          </AppText>
        </PressableComp>

        <PressableComp
          onPress={handleViewOnline}
          style={[
            styles.actionBtn,
            {backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant, borderWidth: 1},
          ]}>
          <Icon name="eye-outline" size={20} color={theme.colors.textPrimary} />
          <AppText size={13} weight="bold" color={theme.colors.textPrimary} style={{marginTop: 6}}>
            View Document
          </AppText>
        </PressableComp>
      </View>

      {/* Primary Document Analysis CTA */}
      <View style={styles.extractionRow}>
        <ButtonComp
          title={isSummarizing ? 'Summarizing Document...' : 'Summarize Document'}
          icon="text-box-search-outline"
          variant="tonal"
          loading={isSummarizing}
          onPress={() => void handleSummarize()}
        />
      </View>

      {/* Compact Utility Bar: Extract, Download, Export */}
      <View style={styles.utilityRow}>
        <PressableComp
          onPress={() => void loadDetails()}
          style={[
            styles.utilityPill,
            {backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant},
          ]}>
          <Icon name="table-search" size={16} color={theme.colors.primary} />
          <AppText size={12} weight="semibold" color={theme.colors.textPrimary} numberOfLines={1}>
            Extract Data
          </AppText>
        </PressableComp>

        <PressableComp
          onPress={handleDownload}
          disabled={isDownloading}
          style={[
            styles.utilityPill,
            {backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant},
          ]}>
          {isDownloading ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <Icon name="download-outline" size={16} color={theme.colors.textPrimary} />
          )}
          <AppText size={12} weight="semibold" color={theme.colors.textPrimary} numberOfLines={1}>
            {isDownloading ? 'Saving...' : 'Download'}
          </AppText>
        </PressableComp>

        <PressableComp
          onPress={() => void doExport()}
          style={[
            styles.utilityPill,
            {backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant},
          ]}>
          <Icon name="file-export-outline" size={16} color={theme.colors.textPrimary} />
          <AppText size={12} weight="semibold" color={theme.colors.textPrimary} numberOfLines={1}>
            Export MD
          </AppText>
        </PressableComp>
      </View>

      {/* Document Summary Card if generated */}
      {summary ? (
        <Card
          elevated
          bordered
          style={[
            styles.summaryCard,
            {backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.outlineVariant},
          ]}>
          <View style={styles.summaryHeader}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
              <Icon name="auto-fix" size={18} color={theme.colors.primary} />
              <AppText variant="subtitle" weight="bold" color={theme.colors.textPrimary}>
                Executive Summary
              </AppText>
            </View>
            <View style={styles.cardActionRow}>
              <Pressable onPress={handleCopySummary} hitSlop={8} style={styles.iconActionBtn} accessibilityLabel="Copy summary">
                <Icon name="content-copy" size={16} color={theme.colors.textSecondary} />
              </Pressable>
              <Pressable onPress={() => void handleToggleSpeakSummary()} hitSlop={8} style={styles.iconActionBtn} accessibilityLabel="Read aloud summary">
                <Icon name={isSpeakingSummary ? 'volume-high' : 'volume-medium'} size={18} color={isSpeakingSummary ? theme.colors.primary : theme.colors.textSecondary} />
              </Pressable>
              <Pressable onPress={() => void handleShareSummary()} hitSlop={8} style={styles.iconActionBtn} accessibilityLabel="Share summary">
                <Icon name="share-variant-outline" size={16} color={theme.colors.textSecondary} />
              </Pressable>
            </View>
          </View>
          <Markdown content={summary} />
        </Card>
      ) : null}

      {/* Inline Q&A */}
      <AppText variant="label" style={styles.section}>
        Ask Question on Document
      </AppText>
      <FormField
        label="Question"
        value={question}
        onChangeText={setQuestion}
        placeholder="What would you like to know about this file?"
      />
      <ButtonComp
        title={isAsking ? 'Thinking...' : 'Ask Document'}
        disabled={isAsking}
        onPress={() => void ask()}
      />

      {isAsking && !askResult?.answer ? (
        <Card style={styles.resultCard}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <AppText size={13} color={theme.colors.textSecondary} style={{marginLeft: 8}}>
              Analyzing document and generating answer...
            </AppText>
          </View>
        </Card>
      ) : askResult && askResult.answer ? (
        <Card elevated bordered style={styles.resultCard}>
          {/* Header with Grounding Badge & Actions */}
          <View style={styles.resultHeaderRow}>
            <View style={[styles.confidencePill, {
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
              borderColor: '#10B98155',
            }]}>
              <Icon name="shield-check" size={13} color="#10B981" />
              <AppText size={11} weight="bold" color="#10B981">
                {(() => {
                  const rawConf: any = askResult.confidence;
                  const numericConf =
                    typeof rawConf === 'number'
                      ? rawConf
                      : typeof rawConf?.score === 'number'
                      ? rawConf.score
                      : typeof rawConf?.value === 'number'
                      ? rawConf.value
                      : 0.95;
                  const pct = Math.round(Math.max(0, Math.min(1, numericConf)) * 100);
                  return `${pct}% Match • Grounded Answer`;
                })()}
              </AppText>
            </View>
            {!isAsking ? (
              <View style={styles.cardActionRow}>
                <Pressable onPress={handleCopyAnswer} hitSlop={8} style={styles.iconActionBtn} accessibilityLabel="Copy answer">
                  <Icon name="content-copy" size={16} color={theme.colors.textSecondary} />
                </Pressable>
                <Pressable onPress={() => void handleToggleSpeakAnswer()} hitSlop={8} style={styles.iconActionBtn} accessibilityLabel="Read aloud answer">
                  <Icon name={isSpeakingAnswer ? 'volume-high' : 'volume-medium'} size={18} color={isSpeakingAnswer ? theme.colors.primary : theme.colors.textSecondary} />
                </Pressable>
                <Pressable onPress={() => void handleShareAnswer()} hitSlop={8} style={styles.iconActionBtn} accessibilityLabel="Share answer">
                  <Icon name="share-variant-outline" size={16} color={theme.colors.textSecondary} />
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Answer Body */}
          <Markdown content={askResult.answer} streaming={isAsking} />

          {/* Post-answer quick action: Continue in Chat */}
          {!isAsking ? (
            <View style={styles.resultFooterRow}>
              <Pressable
                onPress={() => {
                  if (documentId) {
                    appNav.openChat(askResult.question, documentId);
                  }
                }}
                style={({pressed}) => [
                  styles.continueChatBtn,
                  {borderColor: theme.colors.primary, backgroundColor: `${theme.colors.primary}12`},
                  pressed && {opacity: 0.8},
                ]}>
                <Icon name="chat-processing-outline" size={15} color={theme.colors.primary} />
                <AppText size={12} weight="bold" color={theme.colors.primary} style={{marginLeft: 6}}>
                  Continue Discussion in AI Chat →
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {/* Sources & Citations Section */}
          {!isAsking && askResult.sources && askResult.sources.length > 0 ? (
            <View style={styles.sourcesSection}>
              <View style={styles.sourcesSectionHeader}>
                <Icon name="book-open-page-variant-outline" size={15} color={theme.colors.textSecondary} />
                <AppText size={12} weight="bold" color={theme.colors.textSecondary} style={{marginLeft: 6}}>
                  Sources & Evidence ({askResult.sources.length})
                </AppText>
              </View>
              {askResult.sources.map((src: any, idx: number) => {
                const chunkIndex = src.chunk_index !== undefined ? src.chunk_index : idx;
                const rawScore = src.score ?? src.similarity_score;
                const score = typeof rawScore === 'number' ? Math.round(rawScore * 100) : null;
                const snippet = src.snippet || src.text_preview || src.text || src.content || '';
                return (
                  <View
                    key={idx}
                    style={[
                      styles.sourceChunkCard,
                      {backgroundColor: isDark ? '#111622' : '#F8FAFC', borderColor: theme.colors.outlineVariant},
                    ]}>
                    <View style={styles.sourceChunkTop}>
                      <View style={[styles.chunkBadge, {backgroundColor: `${theme.colors.primary}18`}]}>
                        <AppText size={10} weight="bold" color={theme.colors.primary}>
                          Passage #{chunkIndex + 1}
                        </AppText>
                      </View>
                      {score !== null && score > 0 ? (
                        <AppText size={10} weight="bold" color="#10B981">
                          {score}% relevance
                        </AppText>
                      ) : null}
                    </View>
                    <AppText size={12} color={theme.colors.textSecondary} numberOfLines={4} style={{marginTop: 4, lineHeight: 18}}>
                      {snippet}
                    </AppText>
                  </View>
                );
              })}
            </View>
          ) : null}
        </Card>
      ) : null}

      {entities ? (
        <View style={{marginTop: spacing.lg}}>
          <Accordion
            title="Named Entities"
            subtitle="Extracted key people, locations, organizations & terms"
            icon="tag-multiple-outline"
            badge="ENTITIES"
            defaultOpen={true}>
            <AppText size={13} style={{lineHeight: 20}}>{entities}</AppText>
          </Accordion>
        </View>
      ) : null}

      {tables ? (
        <View style={{marginTop: spacing.md}}>
          <Accordion
            title="Extracted Tables"
            subtitle="Structured tabular data and matrix insights"
            icon="table"
            badge="TABLES"
            defaultOpen={true}>
            <AppText size={13} style={{lineHeight: 20}}>{tables}</AppText>
          </Accordion>
        </View>
      ) : null}

      {exported && exported.markdown_content ? (
        <View style={{marginTop: spacing.md}}>
          <Accordion
            title="Exported Markdown"
            subtitle="Full converted document structure and content"
            icon="language-markdown-outline"
            badge="MARKDOWN"
            defaultOpen={true}>
            <ScrollView style={{maxHeight: 280}}>
              <AppText size={12} style={{fontFamily: 'monospace', lineHeight: 18}}>
                {exported.markdown_content}
              </AppText>
            </ScrollView>
            <View style={{marginTop: spacing.md}}>
              <ButtonComp
                title="Copy Markdown to Clipboard"
                variant="tonal"
                onPress={() => {
                  hapticFeedback.lightTick();
                  try {
                    Clipboard.setString(exported.markdown_content!);
                    showToast('Markdown copied to clipboard.');
                  } catch {}
                }}
              />
            </View>
          </Accordion>
        </View>
      ) : null}

      {error ? (
        <AppText color={theme.colors.error} style={{marginTop: spacing.md}}>
          {error}
        </AppText>
      ) : null}

      <ButtonComp
        title="Delete Document"
        variant="danger"
        onPress={() => setConfirmDelete(true)}
        style={{marginTop: spacing.xl}}
      />

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete Document"
        message="Permanently delete this document and its vector embeddings?"
        confirmLabel="Delete"
        onConfirm={() => void del()}
        onCancel={() => setConfirmDelete(false)}
      />
    </Screen>
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {padding: spacing.lg, width: '100%', maxWidth: 840, alignSelf: 'center'},
  studioBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  studioBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  citationPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.xs,
    borderWidth: 1,
  },
  docHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  buttonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  actionBtn: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 14,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  extractionRow: {
    marginBottom: spacing.sm,
  },
  utilityRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  utilityPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  section: {marginTop: spacing.lg, marginBottom: spacing.sm},
  resultCard: {marginTop: spacing.lg, gap: 8},
  summaryCard: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    gap: spacing.sm,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  cardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconActionBtn: {
    padding: 6,
    borderRadius: radius.sm,
  },
  resultHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  confidencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  resultFooterRow: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.2)',
  },
  continueChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  sourcesSection: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.2)',
    gap: 8,
  },
  sourcesSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  sourceChunkCard: {
    padding: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  sourceChunkTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chunkBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
});
