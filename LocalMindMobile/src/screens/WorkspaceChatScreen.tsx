/** Workspace Chat — SSE streaming over a workspace's documents, offline sync. */

import React, { useCallback, useEffect, useRef, useState } from 'react';

import {

  ActivityIndicator,

  FlatList,

  Keyboard,

  KeyboardAvoidingView,

  Modal,

  NativeScrollEvent,

  NativeSyntheticEvent,

  Platform,

  Pressable,

  ScrollView,

  Share,

  StyleSheet,

  TextInput,

  View,

  useWindowDimensions,

} from 'react-native';

import Clipboard from '@react-native-clipboard/clipboard';

import { useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';

import type { RouteProp } from '@react-navigation/native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '../components/AppText';
import { PressableScale } from '../components/PressableScale';

import { ChatBubble } from '../components/ChatBubble';

import { Icon } from '../components/Icon';

import { ConfirmDialog } from '../components/Misc';

import { ActionSheet } from '../components/Premium';

import { useToast } from '../context/ToastContext';

import { streamChat } from '../api/chat';

import { toUserFacingError } from '../api/client';

import type { CancelHandle } from '../api/sse';

import { DEFAULT_USER_ID } from '../constants/storage';

import { ChatRepository, ConversationRepository } from '../services/localDb';

import { showLocalNotification } from '../services/notificationService';

import { speechService } from '../services/speech';

import { speakText, stopSpeaking } from '../services/tts';
import * as UI from '../components/ui';
import { AudioChatModal } from '../components/AudioChatModal';
import { radius } from '../theme/spacing';
import { VoiceApi } from '../api';

import { useTheme } from '../theme/useTheme';

import { hapticFeedback } from '../services/hapticService';

import {
  useDocuments,
  useWorkspaceDocuments,
  useAttachWorkspaceDocument,
} from '../hooks/useAppData';
import type { MainStackParamList } from '../navigation/MainStack';

import type { ChatMessage, SourceItem, ConfidenceInfo } from '../types/events';



type Route = RouteProp<MainStackParamList, 'WorkspaceChat'>;



let seq = 0;

const uid = () => `w_${Date.now()}_${seq++}`;



const WorkspaceChatScreenContent: React.FC = () => {

  const theme = useTheme();

  const navigation = useNavigation<any>();

  const toast = useToast();

  const { top, bottom } = useSafeAreaInsets();

  const { width: windowWidth } = useWindowDimensions();

  const isCompact = windowWidth < 360;

  const route = useRoute<Route>();

  const {
    workspaceId = 'default_ws',
    name = 'Workspace Chat',
    docCount = 0,
    chunkCount = 0,
    initialPrompt,
    openStudio,
  } = route.params ?? {};



  const [selectedMessageForAction, setSelectedMessageForAction] = useState<ChatMessage | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [showStudioSheet, setShowStudioSheet] = useState(Boolean(openStudio));



  // Stop TTS the moment the user leaves this screen — the on-device/server

  // response generation keeps running in the background.

  useFocusEffect(

    useCallback(() => {

      return () => {

        stopSpeaking().catch(() => { });

      };

    }, []),

  );

  const [input, setInput] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [generating, setGenerating] = useState(false);

  const isGeneratingRef = useRef(false);

  const questionQueueRef = useRef<Array<{ id: string; text: string; assistantMsgId: string }>>([]);

  const convPromiseRef = useRef<Promise<number> | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [isVoiceAssistantOpen, setIsVoiceAssistantOpen] = useState(false);
  const sttBaseTextRef = useRef('');

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const bufferRef = useRef('');
  const isStoppedRef = useRef(false);
  const activeAssistantIdRef = useRef<string | null>(null);

  const sourcesRef = useRef<SourceItem[]>([]);

  const confidenceRef = useRef<ConfidenceInfo | undefined>(undefined);

  const handleRef = useRef<CancelHandle | null>(null);

  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const [showAttachSheet, setShowAttachSheet] = useState(false);

  const [attachingDocId, setAttachingDocId] = useState<string | null>(null);

  const { data: wsDocs, refetch: refetchWsDocs } = useWorkspaceDocuments(workspaceId);

  const { data: allDocs, refetch: refetchAllDocs } = useDocuments();

  const attachDocMutation = useAttachWorkspaceDocument();

  const liveDocCount = Array.isArray(wsDocs) && wsDocs.length > 0 ? wsDocs.length : docCount;

  const liveChunkCount =
    Array.isArray(wsDocs) && wsDocs.length > 0
      ? wsDocs.reduce((sum, d) => sum + (Number((d as any).total_chunks) || 0), 0) || chunkCount
      : chunkCount;

  const attachedDocIds = React.useMemo(() => {
    const ids = new Set<string>();
    (wsDocs ?? []).forEach(d => {
      const id = d.document_id || d.id || (d as any)._id;
      if (id) ids.add(String(id));
    });
    return ids;
  }, [wsDocs]);

  const handleAttachDoc = useCallback(
    async (targetDocId: string, targetName: string) => {
      if (!workspaceId || !targetDocId) return;
      setAttachingDocId(targetDocId);
      try {
        await attachDocMutation.mutateAsync({ workspaceId, docId: targetDocId });
        hapticFeedback.lightTick();
        toast.success(`Attached "${targetName}"`);
        void refetchWsDocs?.();
      } catch (e) {
        toast.error(toUserFacingError(e));
      } finally {
        setAttachingDocId(null);
      }
    },
    [attachDocMutation, refetchWsDocs, toast, workspaceId],
  );

  const convIdRef = useRef<number | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);

  const isAtBottomRef = useRef(true);

  const isDraggingRef = useRef(false);

  const shouldScrollToEndOnNextUpdateRef = useRef(false);

  const lastQuestionRef = useRef('');

  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);



  const clearWatchdog = useCallback(() => {

    if (watchdogRef.current) {

      clearTimeout(watchdogRef.current);

      watchdogRef.current = null;

    }

  }, []);



  useEffect(() => {

    return () => {

      clearWatchdog();

      if (handleRef.current) {

        handleRef.current.cancel();

        handleRef.current = null;

      }

    };

  }, [clearWatchdog]);



  const deleteSingleMessage = useCallback(async (msg: ChatMessage) => {

    try {

      hapticFeedback.lightTick();



      // Collect all messages to delete: the question itself, plus its consecutive assistant response(s)

      const toDelete: ChatMessage[] = [msg];

      if (msg.isUser) {

        const idx = messages.findIndex(m => m.id === msg.id);

        if (idx !== -1) {

          for (let i = idx + 1; i < messages.length; i++) {

            if (!messages[i].isUser) {

              toDelete.push(messages[i]);

            } else {

              break;

            }

          }

        }

      }

      const deleteIds = new Set(toDelete.map(m => m.id));



      if (isGeneratingRef.current) {

        clearWatchdog();

        if (handleRef.current) {

          handleRef.current.cancel();

          handleRef.current = null;

        }

        isGeneratingRef.current = false;

        setGenerating(false);

      }

      setMessages(prev => prev.filter(m => !deleteIds.has(m.id)));

      questionQueueRef.current = questionQueueRef.current.filter(

        q => !deleteIds.has(q.id) && (!q.assistantMsgId || !deleteIds.has(q.assistantMsgId)),

      );



      const cid = convIdRef.current;

      if (cid && cid !== -1) {

        for (const item of toDelete) {

          await ChatRepository.deleteMessageRobust({

            conversationId: cid,

            id: item.dbId ?? item.id,

            text: item.message,

            isUser: item.isUser,

            timestamp: item.timestamp,

            userId: DEFAULT_USER_ID,

          });

        }

      }

      toast.success(toDelete.length > 1 ? 'Question and response deleted' : 'Message deleted');

    } catch {

      toast.error('Failed to delete message');

    }

  }, [clearWatchdog, messages, toast]);



  useEffect(() => {

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';

    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';



    const onShow = () => {

      setIsKeyboardVisible(true);

      setTimeout(() => {

        if (isAtBottomRef.current && !isDraggingRef.current) {

          listRef.current?.scrollToEnd({ animated: true });

        }

      }, 100);

    };



    const onHide = () => {

      setIsKeyboardVisible(false);

    };



    const showSub = Keyboard.addListener(showEvent, onShow);

    const hideSub = Keyboard.addListener(hideEvent, onHide);



    return () => {

      showSub.remove();

      hideSub.remove();

      speechService.stop().catch(() => {});

    };

  }, []);



  const scrollToBottom = useCallback((animated = true) => {

    isAtBottomRef.current = true;

    isDraggingRef.current = false;

    setShowScrollBottom(false);

    try {

      listRef.current?.scrollToEnd({ animated });

    } catch { }

  }, []);



  const scrollChatToEnd = useCallback((animated = true) => {

    isAtBottomRef.current = true;

    isDraggingRef.current = false;

    setShowScrollBottom(false);

    shouldScrollToEndOnNextUpdateRef.current = true;

    try {

      listRef.current?.scrollToEnd({ animated });

    } catch { }

    // Multi-staged scroll to ensure catching keyboard dismissal and content height transitions

    setTimeout(() => {

      try {

        listRef.current?.scrollToEnd({ animated });

      } catch { }

    }, 50);

    setTimeout(() => {

      try {

        listRef.current?.scrollToEnd({ animated });

      } catch { }

    }, 150);

    setTimeout(() => {

      try {

        listRef.current?.scrollToEnd({ animated: false });

      } catch { }

    }, 300);

  }, []);



  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {

    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;

    const paddingToBottom = 60;

    const isCloseToBottom =

      contentSize.height <= layoutMeasurement.height ||

      layoutMeasurement.height + contentOffset.y >= contentSize.height - paddingToBottom;

    if (isDraggingRef.current) {

      isAtBottomRef.current = isCloseToBottom;

      if (!isCloseToBottom) {

        shouldScrollToEndOnNextUpdateRef.current = false;

      }

    } else if (isCloseToBottom) {

      isAtBottomRef.current = true;

    }

    setShowScrollBottom(!isCloseToBottom && messages.length > 2);

  }, [messages.length]);



  const toggleListening = async () => {
    if (isListening) {
      await speechService.stop();
      setIsListening(false);
      return;
    }
    const granted = await speechService.requestPermission();
    if (!granted) {
      showLocalNotification('Microphone', 'Permission required for voice input.', 'ERROR');
      return;
    }
    sttBaseTextRef.current = input.trim();
    speechService.register({
      onListeningChange: setIsListening,
      onPartialResult: text => {
        const base = sttBaseTextRef.current;
        const speech = text?.trim() ?? '';
        if (speech) {
          setInput(base ? `${base} ${speech}` : speech);
        }
      },
      onResult: text => {
        const base = sttBaseTextRef.current;
        const speech = text?.trim() ?? '';
        setInput(base ? `${base} ${speech}` : speech);
        setIsListening(false);
      },
      onError: () => {
        setIsListening(false);
      },
    });
    await speechService.start();
  };



  useEffect(() => {

    let isMounted = true;

    void (async () => {

      try {

        const conv = await ConversationRepository.getByWorkspace(workspaceId, DEFAULT_USER_ID);

        if (!isMounted) return;

        if (conv) {

          convIdRef.current = conv.id;

          const rows = await ChatRepository.getAllMessages(conv.id, DEFAULT_USER_ID);

          if (!isMounted) return;

          const validRows = rows.filter(r => r.message && r.message.trim());

          if (validRows.length > 0) {

            setMessages(prev => {

              const dbMsgs: ChatMessage[] = validRows.map(r => ({

                id: String(r.id),

                dbId: r.id,

                message: r.message,

                isUser: r.isUser,

                timestamp: r.timestamp,

                isLoading: false,

                sources: r.sources,

                confidence: r.confidence,

              }));

              const dbIds = new Set(dbMsgs.map(m => m.id));

              const unsaved = prev.filter(

                m => !m.isWelcome && !dbIds.has(m.id) && (!m.dbId || !dbIds.has(String(m.dbId))),

              );

              return [...dbMsgs, ...unsaved];

            });

            setTimeout(() => scrollChatToEnd(true), 100);

            return;

          }

        }

      } catch (err) {

        console.warn('Could not load workspace chat history:', err);

      }

      // Leave messages empty when no saved messages exist so ListEmptyComponent renders the guided workspace studio state.

    })();

    return () => {

      isMounted = false;

    };

  }, [workspaceId, name, scrollChatToEnd]);



  const ensureConversationId = useCallback(

    async (firstText: string): Promise<number> => {

      if (convIdRef.current !== null && convIdRef.current !== -1) {

        return convIdRef.current;

      }

      if (convPromiseRef.current) {

        return convPromiseRef.current;

      }

      convPromiseRef.current = (async () => {

        try {

          const existing = await ConversationRepository.getByWorkspace(workspaceId, DEFAULT_USER_ID);

          if (existing) {

            convIdRef.current = existing.id;

            return existing.id;

          }

          const createdId = await ConversationRepository.insert({

            userId: DEFAULT_USER_ID,

            title: firstText.slice(0, 60),

            lastMessage: firstText,

            timestamp: Date.now(),

            workspaceId,

          });

          convIdRef.current = createdId;

          return createdId;

        } catch (err) {

          console.warn('ensureConversationId error:', err);

          return -1;

        } finally {

          convPromiseRef.current = null;

        }

      })();

      return convPromiseRef.current;

    },

    [workspaceId],

  );



  const executeStream = useCallback(

    async (item: { id: string; text: string; assistantMsgId: string }) => {

      const { text, assistantMsgId } = item;
      isStoppedRef.current = false;
      activeAssistantIdRef.current = assistantMsgId;

      isGeneratingRef.current = true;

      setGenerating(true);

      bufferRef.current = '';

      sourcesRef.current = [];

      confidenceRef.current = undefined;

      isAtBottomRef.current = true;

      shouldScrollToEndOnNextUpdateRef.current = true;



      const updateAssistantMessage = (

        msgText: string,

        loading: boolean,

        error = false,

        sources?: SourceItem[],

        confidence?: ConfidenceInfo,

      ) => {

        setMessages(prev => {

          const idx = prev.findIndex(m => m.id === assistantMsgId);

          if (idx !== -1) {

            const next = [...prev];

            next[idx] = {

              ...next[idx],

              message: msgText,

              isLoading: loading,

              isError: error,

              sources: sources !== undefined ? sources : next[idx].sources,

              confidence: confidence !== undefined ? confidence : next[idx].confidence,

            };

            return next;

          }

          return prev;

        });

      };



      const processNextOrFinish = () => {

        clearWatchdog();

        handleRef.current = null;

        bufferRef.current = '';

        if (questionQueueRef.current.length > 0) {

          const nextItem = questionQueueRef.current.shift()!;

          void executeStream(nextItem);

        } else {

          isGeneratingRef.current = false;

          setGenerating(false);

        }

      };



      const finish = (finalText: string, sources: SourceItem[] = [], confidence?: ConfidenceInfo) => {

        clearWatchdog();

        const cleanText =

          finalText.trim() ||

          'No answer generated. Please check your workspace documents or try rephrasing your question.';

        hapticFeedback.responseComplete();



        updateAssistantMessage(cleanText, false, false, sources, confidence ?? confidenceRef.current);



        void (async () => {

          try {

            const targetCid = await ensureConversationId(text);

            if (targetCid !== -1) {

              const assistantDbId = await ChatRepository.insertMessage({

                conversationId: targetCid,

                userId: DEFAULT_USER_ID,

                message: cleanText,

                isUser: false,

                timestamp: Date.now(),

                isLoading: false,

                sources,

                confidence: confidence ?? confidenceRef.current,

              });

              setMessages(prev =>

                prev.map(m => (m.id === assistantMsgId ? { ...m, dbId: assistantDbId } : m)),

              );

              await ConversationRepository.update({

                id: targetCid,

                userId: DEFAULT_USER_ID,

                title: text.slice(0, 60),

                lastMessage: cleanText,

                timestamp: Date.now(),

                workspaceId,

              });

            }

          } catch (dbErr) {

            console.warn('Background SQLite save error:', dbErr);

          }

        })();



        if (!isDraggingRef.current) {

          scrollChatToEnd(true);

        }



        processNextOrFinish();

      };



      // Safety watchdog: auto-release generation lock if stream stalls with no activity for >90s (Ollama CPU tolerance)

      const resetWatchdog = (timeoutMs = 90000) => {

        clearWatchdog();

        watchdogRef.current = setTimeout(() => {
          if (isStoppedRef.current) return;

          console.warn('[WorkspaceChat] Stream watchdog triggered after silence timeout. Auto-releasing generation lock.');

          clearWatchdog();

          if (handleRef.current) {

            handleRef.current.cancel();

            handleRef.current = null;

          }

          if (bufferRef.current.trim()) {

            finish(bufferRef.current, sourcesRef.current, confidenceRef.current);

          } else {

            updateAssistantMessage('Response timed out. Please check your connection and try again.', false, true);

            processNextOrFinish();

          }

        }, timeoutMs);

      };



      try {

        resetWatchdog(90000);

        const targetCid = await ensureConversationId(text);

        let lastUpdateTime = 0;

        const handle = await streamChat(

          {

            message: text,

            workspaceId,

            sessionId: targetCid !== -1 ? String(targetCid) : undefined,

          },

          {

            onToken: token => {
              if (isStoppedRef.current) return;

              resetWatchdog(90000);

              bufferRef.current += token;

              const now = Date.now();

              if (now - lastUpdateTime >= 40) {

                lastUpdateTime = now;

                updateAssistantMessage(bufferRef.current, true, false, sourcesRef.current, confidenceRef.current);

                if (!isDraggingRef.current) {

                  try {

                    listRef.current?.scrollToEnd({ animated: false });

                  } catch { }

                }

              }

            },

            onSources: (sources, confidence) => {
              if (isStoppedRef.current) return;

              resetWatchdog(90000);

              sourcesRef.current = sources;

              if (confidence) confidenceRef.current = confidence;

              updateAssistantMessage(bufferRef.current, true, false, sources, confidence ?? confidenceRef.current);

              if (!isDraggingRef.current) {

                try {

                  listRef.current?.scrollToEnd({ animated: false });

                } catch { }

              }

            },

            onComplete: () => {
              if (isStoppedRef.current) return;

              clearWatchdog();

              finish(bufferRef.current, sourcesRef.current, confidenceRef.current);

            },

            onError: errMsg => {
              clearWatchdog();
              if (isStoppedRef.current) {
                // User manually stopped generation: ignore socket cancellation error and do not overwrite
                return;
              }

              if (bufferRef.current.trim()) {

                finish(bufferRef.current, sourcesRef.current, confidenceRef.current);

                return;

              }

              const displayErr = errMsg || 'Stream error occurred';

              updateAssistantMessage(displayErr, false, true);

              if (!isDraggingRef.current) {

                scrollChatToEnd(false);

              }

              processNextOrFinish();

            },

          },

        );

        if (isGeneratingRef.current) {

          handleRef.current = handle;

        }

      } catch (e) {

        clearWatchdog();

        const displayErr = toUserFacingError(e);

        updateAssistantMessage(displayErr, false, true);

        if (!isDraggingRef.current) {

          scrollChatToEnd(false);

        }

        processNextOrFinish();

      }

    },

    [clearWatchdog, ensureConversationId, workspaceId, scrollChatToEnd],

  );



  const send = useCallback(

    async (override?: string) => {

      const text = (override ?? input).trim();

      if (!text) return;

      setInput('');

      lastQuestionRef.current = text;



      const userMsgId = uid();

      const assistantMsgId = uid();



      isAtBottomRef.current = true;

      isDraggingRef.current = false;

      shouldScrollToEndOnNextUpdateRef.current = true;



      // 1. Optimistically display user question and loading assistant bubble IMMEDIATELY

      // User questions ALWAYS SHOW in the chat immediately!

      setMessages(prev => {

        const active = prev.filter(m => !m.isWelcome);

        return [

          ...active,

          { id: userMsgId, message: text, isUser: true, timestamp: Date.now(), isLoading: false },

          { id: assistantMsgId, message: '', isUser: false, timestamp: Date.now(), isLoading: true, sources: [] },

        ];

      });



      scrollChatToEnd(true);



      // Persist user question to SQLite immediately

      void (async () => {

        try {

          const cid = await ensureConversationId(text);

          if (cid !== -1) {

            const userDbId = await ChatRepository.insertMessage({

              conversationId: cid,

              userId: DEFAULT_USER_ID,

              message: text,

              isUser: true,

              timestamp: Date.now(),

              isLoading: false,

            });

            setMessages(prev =>

              prev.map(m => (m.id === userMsgId ? { ...m, dbId: userDbId } : m)),

            );

          }

        } catch (err) {

          console.warn('User msg SQLite save error:', err);

        }

      })();



      const questionItem = { id: userMsgId, text, assistantMsgId };

      if (isGeneratingRef.current) {

        // Enqueue question if assistant is currently generating so multiple questions are never dropped

        questionQueueRef.current.push(questionItem);

      } else {

        void executeStream(questionItem);

      }

    },

    [ensureConversationId, executeStream, input, scrollChatToEnd],

  );



  const stop = useCallback(() => {
    if (isStoppedRef.current && !isGeneratingRef.current && !generating) return;

    isStoppedRef.current = true;
    clearWatchdog();

    const activeHandle = handleRef.current;
    handleRef.current = null;
    if (activeHandle) {
      try {
        activeHandle.cancel();
      } catch {}
    }

    isGeneratingRef.current = false;
    setGenerating(false);

    let preservedText = '';
    const targetId = activeAssistantIdRef.current;

    setMessages(prev => {
      const activeIdx = targetId
        ? prev.findIndex(m => m.id === targetId)
        : prev.findIndex(m => !m.isUser && m.isLoading);

      if (activeIdx !== -1) {
        const next = [...prev];
        const currentText = bufferRef.current.trim() || next[activeIdx].message.trim();
        preservedText = currentText || next[activeIdx].message || 'Generation stopped.';
        next[activeIdx] = {
          ...next[activeIdx],
          isLoading: false,
          message: preservedText,
          sources: sourcesRef.current.length > 0 ? sourcesRef.current : next[activeIdx].sources,
          confidence: confidenceRef.current || next[activeIdx].confidence,
        };
        return next;
      }
      return prev;
    });

    const cid = convIdRef.current;
    if (cid !== null && cid !== -1 && preservedText && preservedText !== 'Generation stopped.') {
      void (async () => {
        try {
          const assistantDbId = await ChatRepository.insertMessage({
            conversationId: cid,
            userId: DEFAULT_USER_ID,
            message: preservedText,
            isUser: false,
            timestamp: Date.now(),
            isLoading: false,
            sources: sourcesRef.current,
            confidence: confidenceRef.current,
          });
          setMessages(prev =>
            prev.map(m => (m.id === targetId ? { ...m, dbId: assistantDbId } : m)),
          );
          const conv = await ConversationRepository.getById(cid, DEFAULT_USER_ID);
          await ConversationRepository.update({
            id: cid,
            userId: DEFAULT_USER_ID,
            title: conv?.title || 'Workspace Chat',
            lastMessage: preservedText,
            timestamp: Date.now(),
            workspaceId,
          });
        } catch (dbErr) {
          console.warn('Background SQLite save on stop error:', dbErr);
        }
      })();
    }

    bufferRef.current = '';

    if (questionQueueRef.current.length > 0) {
      questionQueueRef.current = [];
    }
  }, [clearWatchdog, generating, workspaceId]);



  const handleRetryLast = useCallback(() => {
    if (lastQuestionRef.current) {
      void send(lastQuestionRef.current);
    }
  }, [send]);

  const renderMessageItem = useCallback(

    ({ item }: { item: ChatMessage }) => (

      <ChatBubble

        message={item}

        onRetry={!item.isUser && !generating ? handleRetryLast : undefined}

        onLongPress={setSelectedMessageForAction}

      />

    ),

    [generating, handleRetryLast],

  );

  const renderEmptyState = useCallback(() => (
    <View style={styles.emptyContainer}>
      <View style={[styles.emptyIconCircle, { backgroundColor: theme.dark ? 'rgba(99, 102, 241, 0.16)' : 'rgba(99, 102, 241, 0.10)' }]}>
        <Icon name="creation" size={32} color={theme.colors.primary} />
      </View>

      <View
        style={[
          styles.emptyBadge,
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: theme.dark ? 'rgba(99, 102, 241, 0.16)' : 'rgba(99, 102, 241, 0.12)',
            borderColor: theme.dark ? 'rgba(129, 140, 248, 0.35)' : 'rgba(99, 102, 241, 0.25)',
          },
        ]}>
        <Icon name="creation" size={11} color={theme.colors.primary} />
        <AppText size={9.5} weight="bold" color={theme.colors.primary}>
          NOTEBOOK STUDIO
        </AppText>
      </View>

      <AppText variant="title" weight="bold" align="center" size={20} color={theme.colors.textPrimary} style={{ marginTop: 10 }}>
        {name || 'Workspace Intelligence'}
      </AppText>

      <AppText size={12.5} color={theme.colors.textSecondary} align="center" style={{ marginTop: 4, maxWidth: 300 }}>
        {liveDocCount > 0
          ? `Grounded across ${liveDocCount} ${liveDocCount === 1 ? 'source' : 'sources'} (${liveChunkCount} ${liveChunkCount === 1 ? 'chunk' : 'chunks'})`
          : 'No documents attached yet. Attach sources from your library to ground AI answers.'}
      </AppText>

      {liveDocCount === 0 ? (
        <PressableScale
          onPress={() => {
            hapticFeedback.lightTick();
            void refetchAllDocs?.();
            setShowAttachSheet(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Attach Documents"
          style={[
            styles.attachEmptyCta,
            {
              backgroundColor: theme.colors.primary,
            },
          ]}>
          <Icon name="paperclip" size={16} color={theme.colors.onPrimary} />
          <AppText size={13} weight="bold" color={theme.colors.onPrimary} style={{ marginLeft: 6 }}>
            Attach Documents
          </AppText>
        </PressableScale>
      ) : null}

      <View style={styles.promptGrid}>
        <PressableScale
          containerStyle={styles.promptCardWrap}
          onPress={() => void send('Provide an in-depth analysis of the core concepts, topics, and structures across these documents.')}
          style={[
            styles.promptCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}>
          <View style={[styles.promptBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : `${theme.colors.primary}18` }]}>
            <Icon name="lightning-bolt" size={10} color={theme.colors.primary} />
            <AppText size={9} weight="bold" color={theme.colors.primary}>Analysis</AppText>
          </View>
          <Icon name="text-box-search-outline" size={20} color={theme.colors.primary} style={{ marginTop: 4 }} />
          <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Deep Analysis</AppText>
          <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Core concepts & findings</AppText>
        </PressableScale>

        <PressableScale
          containerStyle={styles.promptCardWrap}
          onPress={() => void send('Extract all key action items, tasks, and deadlines from these documents.')}
          style={[
            styles.promptCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}>
          <View style={[styles.promptBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#0EA5E918' }]}>
            <Icon name="lightning-bolt" size={10} color="#0EA5E9" />
            <AppText size={9} weight="bold" color="#0EA5E9">Actionable</AppText>
          </View>
          <Icon name="checkbox-marked-circle-outline" size={20} color="#0EA5E9" style={{ marginTop: 4 }} />
          <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Action Items</AppText>
          <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Tasks, goals & next steps</AppText>
        </PressableScale>

        <PressableScale
          containerStyle={styles.promptCardWrap}
          onPress={() => void send('What are the critical assumptions, core insights, and findings across these sources?')}
          style={[
            styles.promptCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}>
          <View style={[styles.promptBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#F59E0B18' }]}>
            <Icon name="lightning-bolt" size={10} color="#F59E0B" />
            <AppText size={9} weight="bold" color="#F59E0B">Insights</AppText>
          </View>
          <Icon name="lightbulb-on-outline" size={20} color="#F59E0B" style={{ marginTop: 4 }} />
          <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Key Insights</AppText>
          <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Assumptions & findings</AppText>
        </PressableScale>

        <PressableScale
          containerStyle={styles.promptCardWrap}
          onPress={() => void send('Compare the different perspectives, viewpoints, and methodologies presented across these documents.')}
          style={[
            styles.promptCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}>
          <View style={[styles.promptBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#8B5CF618' }]}>
            <Icon name="lightning-bolt" size={10} color="#8B5CF6" />
            <AppText size={9} weight="bold" color="#8B5CF6">Compare</AppText>
          </View>
          <Icon name="compare-horizontal" size={20} color="#8B5CF6" style={{ marginTop: 4 }} />
          <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Compare Perspectives</AppText>
          <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Contrast viewpoints & ideas</AppText>
        </PressableScale>
      </View>
    </View>
  ), [name, liveDocCount, liveChunkCount, refetchAllDocs, theme, send]);



  const initialPromptTriggeredRef = useRef(false);

  useEffect(() => {

    if (initialPrompt && !initialPromptTriggeredRef.current) {

      initialPromptTriggeredRef.current = true;

      const timer = setTimeout(() => {

        void send(initialPrompt);

      }, 350);

      return () => clearTimeout(timer);

    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);



  return (

    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>

      <KeyboardAvoidingView

        style={styles.flex}

        behavior={Platform.OS === 'ios' ? 'padding' : undefined}

        keyboardVerticalOffset={0}>

        {/* Notch-safe, clean Studio Workspace Header */}

        <View

          style={[

            styles.header,

            {

              backgroundColor: theme.colors.surface,

              paddingTop: Math.max(top, 12),

              borderBottomWidth: 1,

              borderBottomColor: theme.dark ? '#242B3D' : theme.colors.divider,

            },

          ]}>

          <View style={styles.headerLeft}>

            <Pressable

              onPress={() => navigation.goBack()}

              hitSlop={8}

              style={[

                styles.backBtn,

                {

                  backgroundColor: theme.dark ? '#1F2433' : theme.colors.surfaceContainerHigh,

                  borderColor: theme.dark ? '#2E384D' : theme.colors.outlineVariant,

                },

              ]}

              accessibilityRole="button"

              accessibilityLabel="Go back">

              <Icon name="arrow-left" size={20} color={theme.colors.textPrimary} />

            </Pressable>



            {!isCompact && (

              <View

                style={[

                  styles.brandBadge,

                  {

                    backgroundColor: `${theme.colors.primary}18`,

                    borderColor: `${theme.colors.primary}33`,

                    borderWidth: 1,

                  },

                ]}>

                <Icon name="folder-multiple" size={17} color={theme.colors.primary} />

              </View>

            )}



            <View style={styles.headerTitleCol}>

              <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>

                <AppText weight="bold" size={15} numberOfLines={1} style={{flexShrink: 1}}>

                  {name}

                </AppText>

                {!isCompact && (

                  <View

                    style={[

                      styles.inlineStudioBadge,

                      {backgroundColor: `${theme.colors.primary}15`, borderColor: `${theme.colors.primary}33`},

                    ]}>

                    <AppText size={9} weight="bold" color={theme.colors.primary}>

                      WORKSPACE

                    </AppText>

                  </View>

                )}

              </View>

              <Pressable
                onPress={() => {
                  hapticFeedback.lightTick();
                  void refetchAllDocs?.();
                  setShowAttachSheet(true);
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Manage attached workspace documents">
                <AppText size={11} color={theme.colors.textSecondary} numberOfLines={1}>

                  {liveDocCount} {liveDocCount === 1 ? 'source' : 'sources'} • {liveChunkCount} {liveChunkCount === 1 ? 'chunk' : 'chunks'}

                </AppText>
              </Pressable>

            </View>

          </View>



          <View style={styles.headerRight}>

            <Pressable

              onPress={() => {

                hapticFeedback.lightTick();

                setShowStudioSheet(true);

              }}

              hitSlop={8}

              style={[

                styles.headerActionBtn,

                styles.studioHeaderBtn,

                {

                  backgroundColor: `${theme.colors.primary}18`,

                  borderColor: `${theme.colors.primary}33`,

                },

              ]}

              accessibilityRole="button"

              accessibilityLabel="Open AI Studio">

              <Icon name="creation" size={15} color={theme.colors.primary} />

              <AppText size={12} weight="bold" color={theme.colors.primary} style={{ marginLeft: 3 }}>

                Studio

              </AppText>

            </Pressable>

            <Pressable

              onPress={() => {

                navigation.navigate('Slides', {

                  topic: `Overview: ${name}`,

                  workspaceId,

                });

              }}

              hitSlop={8}

              style={[styles.headerActionBtn, {backgroundColor: theme.colors.surfaceContainerHigh, marginLeft: 6}]}

              accessibilityRole="button"

              accessibilityLabel="Create AI Slides">

              <Icon name="presentation-play" size={18} color="#8B5CF6" />

            </Pressable>

            {messages.length > 0 ? (

              <Pressable

                onPress={() => {

                  hapticFeedback.lightTick();

                  setShowClearConfirm(true);

                }}

                hitSlop={8}

                style={[styles.headerActionBtn, {backgroundColor: theme.colors.surfaceContainerHigh, marginLeft: 6}]}

                accessibilityRole="button"

                accessibilityLabel="Clear Chat">

                <Icon name="trash-can-outline" size={18} color={theme.colors.textSecondary} />

              </Pressable>

            ) : null}

          </View>

        </View>



        <View style={styles.flex}>

          <FlatList

            ref={listRef}

            data={messages}

            ListEmptyComponent={renderEmptyState}

            extraData={`${messages.length}_${generating}_${messages[messages.length - 1]?.message?.length || 0}_${messages[messages.length - 1]?.isLoading}`}

            keyExtractor={m => m.id}

            renderItem={renderMessageItem}

            initialNumToRender={10}

            maxToRenderPerBatch={10}

            windowSize={7}

            removeClippedSubviews={Platform.OS === 'android'}

            style={styles.flex}

            contentContainerStyle={styles.list}

            onScroll={handleScroll}

            scrollEventThrottle={16}

            onScrollBeginDrag={() => {

              isDraggingRef.current = true;

            }}

            onScrollEndDrag={() => {

              isDraggingRef.current = false;

            }}

            onMomentumScrollEnd={() => {

              isDraggingRef.current = false;

            }}

            showsVerticalScrollIndicator={false}

            overScrollMode="never"

            onContentSizeChange={() => {

              if (!isDraggingRef.current && (shouldScrollToEndOnNextUpdateRef.current || isAtBottomRef.current)) {

                shouldScrollToEndOnNextUpdateRef.current = false;

                try {

                  listRef.current?.scrollToEnd({ animated: false });

                } catch { }

              }

            }}

            onLayout={() => {

              if (isAtBottomRef.current && !isDraggingRef.current) {

                try {

                  listRef.current?.scrollToEnd({ animated: false });

                } catch { }

              }

            }}

            keyboardShouldPersistTaps="handled"

            keyboardDismissMode="on-drag"

          />

          {showScrollBottom ? (

            <Pressable

              onPress={() => scrollToBottom(true)}

              style={[

                styles.scrollBottomFab,

                {

                  backgroundColor: theme.colors.surfaceContainerHigh,

                  borderColor: theme.colors.outlineVariant,

                },

              ]}

              hitSlop={8}

              accessibilityRole="button"

              accessibilityLabel="Scroll to bottom">

              <Icon name="chevron-down" size={20} color={theme.colors.primary} />

            </Pressable>

          ) : null}

        </View>



        

        <View style={[styles.inputBar, { backgroundColor: theme.colors.surface, borderTopColor: theme.dark ? '#242B3D' : `${theme.colors.outlineVariant}33`, borderTopWidth: 1, paddingBottom: isKeyboardVisible ? 8 : Math.max(bottom, 8) }]}>

          <TextInput

            value={input}

            onChangeText={setInput}

            placeholder="Ask your workspace..."

            placeholderTextColor={theme.colors.textTertiary}

            multiline

            returnKeyType="send"

            onSubmitEditing={() => void send()}

            blurOnSubmit={false}

            enablesReturnKeyAutomatically={true}

            style={[

              styles.input,

              {

                backgroundColor: theme.dark ? '#181C28' : theme.colors.surfaceContainerHigh,

                color: theme.colors.textPrimary,

                borderColor: theme.dark ? '#2B3347' : `${theme.colors.outlineVariant}55`,

                borderWidth: 1,

              },

            ]}

          />

          <Pressable

            onPress={() => setIsVoiceAssistantOpen(true)}
            onLongPress={() => void toggleListening()}

            hitSlop={8}

            accessibilityLabel={isListening ? 'Stop listening' : 'Voice input'}

            style={[styles.micBtn, { backgroundColor: isListening ? '#EF444422' : (theme.dark ? '#1E2333' : theme.colors.surfaceContainerHigh), borderWidth: 1, borderColor: theme.dark ? '#2B3347' : 'transparent' }]}>

            <Icon name={isListening ? 'microphone-off' : 'microphone'} size={20} color={isListening ? '#EF4444' : theme.colors.textSecondary} />

          </Pressable>

          {generating ? (

            <Pressable

              onPress={stop}

              hitSlop={8}

              accessibilityLabel="Stop generating"

              style={[

                styles.sendBtn,

                {

                  backgroundColor: theme.dark ? '#FFFFFF' : '#0F172A',

                },

              ]}>

              <View

                style={{

                  width: 12,

                  height: 12,

                  borderRadius: 2.5,

                  backgroundColor: theme.dark ? '#0F172A' : '#FFFFFF',

                }}

              />

            </Pressable>

          ) : (

            <Pressable

              onPress={() => void send()}

              hitSlop={8}

              accessibilityLabel="Send"

              disabled={!input.trim()}

              style={[

                styles.sendBtn,

                input.trim()

                  ? { backgroundColor: theme.dark ? '#FFFFFF' : '#0F172A' }

                  : { backgroundColor: theme.dark ? '#242A38' : '#E2E8F0', opacity: 0.6 },

              ]}>

              <Icon

                name="arrow-up"

                size={20}

                color={input.trim() ? (theme.dark ? '#0F172A' : '#FFFFFF') : (theme.dark ? '#7E8C9F' : '#94A3B8')}

              />

            </Pressable>

          )}

        </View>

      </KeyboardAvoidingView>



      <ConfirmDialog

        visible={showClearConfirm}

        title="Clear Conversation?"

        message="This will reset the active chat messages for this notebook. Grounded documents will remain attached."

        confirmLabel="Clear"

        destructive

        onConfirm={() => {

          hapticFeedback.lightTick();

          setShowClearConfirm(false);

          stop();

          setMessages([]);

          bufferRef.current = '';

        }}

        onCancel={() => setShowClearConfirm(false)}

      />



      {/* AI Studio ActionSheet */}

      <ActionSheet

        visible={showStudioSheet}

        onClose={() => setShowStudioSheet(false)}

        title={`AI Studio • ${name}`}

        subtitle={`${liveDocCount} source${liveDocCount === 1 ? '' : 's'} grounded • Sovereign local AI`}

        headerIcon={{

          icon: 'creation',

          color: theme.colors.primary,

          bg: `${theme.colors.primary}18`,

        }}

        actions={[

          {

            key: 'analysis',

            icon: 'text-box-search-outline',

            iconColor: theme.colors.primary,

            iconBg: `${theme.colors.primary}18`,

            label: 'Deep Analysis',

            description: 'In-depth analysis of core concepts and topics in your documents',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Provide an in-depth analysis of the core concepts, topics, and structures across these documents.');

            },

          },

          {

            key: 'actions',

            icon: 'checkbox-marked-circle-outline',

            iconColor: '#10B981',

            iconBg: '#10B98118',

            label: 'Action Items & Priorities',

            description: 'Extract actionable tasks, deadlines, and next steps',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Extract all key action items, tasks, and implementation priorities from these documents.');

            },

          },

          {

            key: 'compare',

            icon: 'compare-horizontal',

            iconColor: '#8B5CF6',

            iconBg: '#8B5CF618',

            label: 'Compare Perspectives',

            description: 'Contrast differing viewpoints, frameworks, and methodologies',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Compare the different perspectives, viewpoints, and methodologies presented across these documents.');

            },

          },

          {

            key: 'guide',

            icon: 'book-open-page-variant-outline',

            iconColor: '#10B981',

            iconBg: '#10B98118',

            label: 'Comprehensive Study Guide',

            description: 'Deep textbook notes, definitions, formulas, and key points',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Generate a comprehensive, structured study guide covering all major themes, key definitions, formulas, and exam takeaways from the workspace documents.');

            },

          },

          {

            key: 'slides',

            icon: 'presentation-play',

            iconColor: '#3B82F6',

            iconBg: '#3B82F618',

            label: 'AI Presentation Slides',

            description: 'Interactive slide deck with speaker notes and progress bars',

            onPress: () => {

              setShowStudioSheet(false);

              navigation.navigate('Slides', {

                topic: `Overview: ${name}`,

                workspaceId,

              });

            },

          },

        ]}

      />



      {/* Message Long-Press ActionSheet */}

      <ActionSheet

        visible={Boolean(selectedMessageForAction) && !showDeleteConfirm}

        onClose={() => setSelectedMessageForAction(null)}

        title={selectedMessageForAction?.isUser ? 'Your Message' : 'AI Response'}

        subtitle={

          selectedMessageForAction?.message

            ? selectedMessageForAction.message.slice(0, 50).trim() +

              (selectedMessageForAction.message.length > 50 ? '...' : '')

            : undefined

        }

        headerIcon={{

          icon: selectedMessageForAction?.isUser ? 'account-circle-outline' : 'creation',

          color: theme.colors.primary,

          bg: theme.colors.primaryContainer,

        }}

        actions={[

          {

            key: 'copy',

            icon: 'content-copy',

            iconColor: theme.colors.primary,

            iconBg: `${theme.colors.primary}18`,

            label: 'Copy Text',

            description: 'Copy message text to clipboard',

            onPress: () => {

              const text = selectedMessageForAction?.message;

              setSelectedMessageForAction(null);

              if (text) {

                Clipboard.setString(text);

                toast.success('Copied to clipboard');

              }

            },

          },

          {

            key: 'share',

            icon: 'share-variant',

            iconColor: '#3B82F6',

            iconBg: '#3B82F618',

            label: 'Share Message',

            description: 'Share message to other apps',

            onPress: () => {

              const text = selectedMessageForAction?.message;

              setSelectedMessageForAction(null);

              if (text) {

                Share.share({ message: text }).catch(() => {});

              }

            },

          },

          ...(!selectedMessageForAction?.isUser

            ? [

                {

                  key: 'speak',

                  icon: 'volume-high' as const,

                  iconColor: '#10B981',

                  iconBg: '#10B98118',

                  label: 'Read Aloud',

                  description: 'Listen with Text-to-Speech',

                  onPress: () => {

                    const msg = selectedMessageForAction;

                    setSelectedMessageForAction(null);

                    if (msg) {

                      speakText(msg.message, msg.id).catch(() => {});

                    }

                  },

                },

              ]

            : []),

          {

            key: 'delete',

            icon: 'trash-can-outline',

            iconColor: theme.colors.error,

            iconBg: `${theme.colors.error}18`,

            label: 'Delete Message',

            description: 'Remove this message from chat history',

            destructive: true,

            onPress: () => {

              setShowDeleteConfirm(true);

            },

          },

        ]}

      />



      {/* Delete Message Confirmation */}

      <ConfirmDialog

        visible={showDeleteConfirm}

        title={selectedMessageForAction?.isUser ? 'Delete Question' : 'Delete Message'}

        message={

          selectedMessageForAction?.isUser

            ? 'Are you sure you want to delete this question? Its response will also be deleted from your chat history.'

            : 'Are you sure you want to delete this message?'

        }

        destructive

        confirmLabel="Delete"

        onConfirm={async () => {

          const msgToDelete = selectedMessageForAction;

          setShowDeleteConfirm(false);

          setSelectedMessageForAction(null);

          if (msgToDelete) {

            await deleteSingleMessage(msgToDelete);

          }

        }}

        onCancel={() => {

          setShowDeleteConfirm(false);

          setSelectedMessageForAction(null);

        }}

      />

      <Modal
        visible={showAttachSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAttachSheet(false)}>
        <View style={styles.attachBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowAttachSheet(false)} />
          <View
            style={[
              styles.attachSheet,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                paddingBottom: Math.max(bottom + 16, 24),
              },
            ]}>
            <View style={styles.attachHandle} />
            <View style={styles.attachSheetHeader}>
              <View style={{ flex: 1 }}>
                <AppText variant="subtitle" weight="bold">
                  Attach Documents
                </AppText>
                <AppText size={12} color={theme.colors.textSecondary} numberOfLines={1}>
                  {name} • {liveDocCount} attached
                </AppText>
              </View>
              <Pressable
                onPress={() => setShowAttachSheet(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close attach documents"
                style={[styles.attachCloseBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}>
                <Icon name="close" size={18} color={theme.colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
              {(allDocs ?? []).length === 0 ? (
                <View style={styles.attachEmptyBox}>
                  <Icon name="file-upload-outline" size={32} color={theme.colors.textTertiary} />
                  <AppText size={13} color={theme.colors.textSecondary} align="center" style={{ marginTop: 8 }}>
                    No documents uploaded to your library yet.
                  </AppText>
                  <PressableScale
                    onPress={() => {
                      setShowAttachSheet(false);
                      navigation.navigate('Files');
                    }}
                    style={[styles.attachEmptyCta, { backgroundColor: theme.colors.primary }]}>
                    <Icon name="upload" size={15} color={theme.colors.onPrimary} />
                    <AppText size={12.5} weight="bold" color={theme.colors.onPrimary} style={{ marginLeft: 6 }}>
                      Upload in Documents
                    </AppText>
                  </PressableScale>
                </View>
              ) : (
                (allDocs ?? []).map((doc: any) => {
                  const id = String(doc.document_id || doc.id || doc._id || '');
                  const title = doc.original_filename || doc.fileName || 'Document';
                  const isAttached = attachedDocIds.has(id);
                  const isBusy = attachingDocId === id;
                  return (
                    <PressableScale
                      key={id || title}
                      disabled={isAttached || Boolean(attachingDocId)}
                      onPress={() => void handleAttachDoc(id, title)}
                      style={[
                        styles.attachDocRow,
                        {
                          backgroundColor: theme.colors.surfaceElevated,
                          borderColor: isAttached ? theme.colors.success : theme.colors.border,
                        },
                      ]}>
                      <Icon
                        name="file-document-outline"
                        size={19}
                        color={isAttached ? theme.colors.success : theme.colors.primary}
                      />
                      <AppText size={13} weight="semibold" numberOfLines={1} style={{ flex: 1, marginHorizontal: 10 }}>
                        {title}
                      </AppText>
                      {isBusy ? (
                        <ActivityIndicator size="small" color={theme.colors.primary} />
                      ) : (
                        <AppText
                          size={11.5}
                          weight="bold"
                          color={isAttached ? theme.colors.success : theme.colors.primary}>
                          {isAttached ? 'Attached' : '+ Attach'}
                        </AppText>
                      )}
                    </PressableScale>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <AudioChatModal
        visible={isVoiceAssistantOpen}
        onClose={() => setIsVoiceAssistantOpen(false)}
        title={name || 'LocalMind'}
        subtitle="Air-Gapped Audio Assistant"
        onSendMessage={async (spokenText) => {
          try {
            const res = await VoiceApi.askVoice(spokenText, workspaceId);
            if (res?.answer) {
              await send(spokenText);
              return res.answer;
            }
          } catch {
            await send(spokenText);
          }
          return undefined;
        }}
      />
    </View>
  );
};

export const WorkspaceChatScreen: React.FC = () => {
  return (
    <UI.ErrorBoundary name="WorkspaceChatScreen">
      <WorkspaceChatScreenContent />
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  quickStudioShelf: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  quickStudioScrollContent: {
    paddingHorizontal: 4,
    gap: 8,
  },
  quickStudioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },

  container: { flex: 1 },

  flex: { flex: 1 },

  header: {

    flexDirection: 'row',

    alignItems: 'center',

    justifyContent: 'space-between',

    paddingHorizontal: 12,

    paddingBottom: 10,

  },

  headerLeft: {

    flexDirection: 'row',

    alignItems: 'center',

    flex: 1,

    minWidth: 0,

    gap: 8,

  },

  backBtn: {

    width: 36,

    height: 36,

    borderRadius: 18,

    borderWidth: 1,

    alignItems: 'center',

    justifyContent: 'center',

  },

  brandBadge: {

    width: 34,

    height: 34,

    borderRadius: 17,

    alignItems: 'center',

    justifyContent: 'center',

  },

  headerTitleCol: {

    flex: 1,

    minWidth: 0,

  },

  inlineStudioBadge: {

    paddingHorizontal: 5,

    paddingVertical: 1.5,

    borderRadius: 4,

    borderWidth: 1,

  },

  headerRight: {

    flexDirection: 'row',

    alignItems: 'center',

    marginLeft: 6,

  },

  headerActionBtn: {

    width: 36,

    height: 36,

    borderRadius: 18,

    alignItems: 'center',

    justifyContent: 'center',

  },

  studioHeaderBtn: {

    width: 'auto',

    paddingHorizontal: 8,

    borderRadius: 18,

    borderWidth: 1,

    flexDirection: 'row',

  },

  list: { padding: 12, paddingBottom: 24, flexGrow: 1, width: '100%', maxWidth: 900, alignSelf: 'center' },

  inputBar: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 10, paddingTop: 8, gap: 6, width: '100%', maxWidth: 900, alignSelf: 'center' },

  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15.5 },

  micBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },

  stopBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },

  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },

  scrollBottomFab: {

    position: 'absolute',

    bottom: 12,

    right: 16,

    width: 36,

    height: 36,

    borderRadius: 18,

    borderWidth: 1,

    alignItems: 'center',

    justifyContent: 'center',

    elevation: 4,

    shadowColor: '#000',

    shadowOpacity: 0.2,

    shadowRadius: 4,

    shadowOffset: { width: 0, height: 2 },

  },

  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  attachEmptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  promptGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 20,
    width: '100%',
    justifyContent: 'space-between',
  },
  promptCardWrap: {
    width: '48%',
  },
  promptCard: {
    width: '100%',
    padding: 12,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  promptBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
    marginBottom: 4,
  },
  attachBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  attachSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 20,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  attachHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148,163,184,0.4)',
    marginBottom: 12,
  },
  attachSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  attachCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachEmptyBox: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  attachDocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    marginBottom: 8,
  },
});



