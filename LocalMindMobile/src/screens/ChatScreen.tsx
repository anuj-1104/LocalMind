/**

 * AI Chat screen for LocalMind Mobile

 * - Multi-turn streaming with real-time token rendering

 * - High contrast dark/light mode buttons

 * - Instant fresh chat on "New Chat" & suggestions ("Summarize", "Generate", "Explain")

 * - Document attachment & RAG integration

 * - Smooth auto-scrolling & streaming cursor

 */

import React, { useCallback, useEffect, useRef, useState } from 'react';

import {

  FlatList,

  Keyboard,

  KeyboardAvoidingView,

  NativeScrollEvent,


  NativeSyntheticEvent,

  Platform,

  Pressable,

  ScrollView,

  Share,

  StyleSheet,


  View,

} from 'react-native';

import Clipboard from '@react-native-clipboard/clipboard';

import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';

import type { RouteProp } from '@react-navigation/native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '../components/AppText';
import { BrandEmblem } from '../components/BrandEmblem';

import { ChatBubble } from '../components/ChatBubble';

import { ChatInput } from '../components/chat/ChatInput';

import { Icon } from '../components/Icon';


import { PressableScale } from '../components/PressableScale';

import { ActionSheet } from '../components/Premium';

import { ConfirmDialog } from '../components/Misc';

import { useTheme } from '../theme/useTheme';
import { radius } from '../theme/spacing';

import { useToast } from '../context/ToastContext';

import { useAuthStore } from '../store/authStore';

import { useLocalUser, useMe } from '../hooks/useAppData';

import { toUserFacingError } from '../api/client';



import { streamChat, sendChatMessage, DocumentApi } from '../api';

import type { CancelHandle } from '../api/sse';

import { ChatMode, ChatState, type ChatMessage, type ConfidenceInfo, type SourceItem } from '../types/events';

import { DEFAULT_USER_ID } from '../constants/storage';

import { ChatRepository, ConversationRepository, FileRepository } from '../services/localDb';

import { speechService } from '../services/speech';

import { speakText, stopSpeaking } from '../services/tts';

import { showLocalNotification } from '../services/notificationService';

import type { DocumentInfo } from '../types/api';

import type { MainStackParamList } from '../navigation/MainStack';

import { useSettingsStore } from '../store/settingsStore';

import { hapticFeedback } from '../services/hapticService';
import * as UI from '../components/ui';



type ChatRoute = RouteProp<MainStackParamList, 'Chat'>;



let localSeq = 0;

const uid = () => `c_${Date.now()}_${localSeq++}`;



const ChatScreenContent: React.FC = () => {

  const theme = useTheme();

  const navigation = useNavigation<any>();

  const { bottom, top } = useSafeAreaInsets();

  const route = useRoute<ChatRoute>();

  const params = route.params;

  const connectionStatus = useSettingsStore(s => s.connectionStatus);

  const user = useAuthStore(s => s.user);

  const { data: me } = useMe();

  const { data: localUser } = useLocalUser();

  const toast = useToast();

  const displayName = (localUser?.name || me?.full_name || me?.name || user?.name || 'You').trim();

  const isInsideTab = Boolean(
    (typeof navigation?.getState === 'function' && navigation.getState()?.type === 'tab') ||
    (typeof navigation?.getParent === 'function' &&
      typeof navigation.getParent()?.getState === 'function' &&
      navigation.getParent()?.getState()?.type === 'tab'),
  );



  const [selectedMessageForAction, setSelectedMessageForAction] = useState<ChatMessage | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);



  // Stop TTS & Speech the moment the user leaves the chat screen (tab switch / stack push /

  // back). Chat/response generation intentionally keeps running in the background.

  useFocusEffect(

    useCallback(() => {

      return () => {

        stopSpeaking().catch(() => {});

        speechService.stop().catch(() => {});

        setIsListening(false);

      };

    }, []),

  );



  const [input, setInput] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [streamState, setStreamState] = useState<ChatState>(ChatState.IDLE);

  const [attachedDoc, setAttachedDoc] = useState<DocumentInfo | null>(null);
  const attachedDocRef = useRef<DocumentInfo | null>(null);
  const updateAttachedDoc = useCallback((doc: DocumentInfo | null) => {
    attachedDocRef.current = doc;
    setAttachedDoc(doc);
  }, []);

  const [docOptions, setDocOptions] = useState<DocumentInfo[]>([]);



  const [showDocPicker, setShowDocPicker] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const sttBaseTextRef = useRef('');

  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);



  const conversationIdRef = useRef<number | null>(null);

  const handleRef = useRef<CancelHandle | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);

  const bufferRef = useRef('');
  const isStoppedRef = useRef(false);
  const activeAssistantIdRef = useRef<string | null>(null);

  const sourcesRef = useRef<SourceItem[]>([]);

  const confidenceRef = useRef<ConfidenceInfo | undefined>(undefined);

  const isAtBottomRef = useRef(true);

  const isDraggingRef = useRef(false);

  const shouldScrollToEndOnNextUpdateRef = useRef(false);

  const autoActionKeyRef = useRef<number | null>(null);

  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);



  const clearSafetyTimer = useCallback(() => {

    if (safetyTimerRef.current) {

      clearTimeout(safetyTimerRef.current);

      safetyTimerRef.current = null;

    }

  }, []);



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

    };

  }, []);



  const isGenerating =

    streamState === ChatState.CONNECTING || streamState === ChatState.GENERATING;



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



      // If currently generating and this message is part of active generation, cancel stream

      if (isGenerating && handleRef.current) {

        handleRef.current.cancel();

        handleRef.current = null;

        setStreamState(ChatState.IDLE);

      }

      // Optimistically remove from messages state

      setMessages(prev => prev.filter(m => !deleteIds.has(m.id)));



      const cid = conversationIdRef.current;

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

  }, [isGenerating, messages, toast]);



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

    setTimeout(() => {

      if (!isDraggingRef.current) {

        try {

          listRef.current?.scrollToEnd({ animated });

        } catch { }

      }

    }, 50);

    setTimeout(() => {

      if (!isDraggingRef.current) {

        try {

          listRef.current?.scrollToEnd({ animated });

        } catch { }

      }

    }, 150);

    setTimeout(() => {

      if (!isDraggingRef.current) {

        try {

          listRef.current?.scrollToEnd({ animated: false });

        } catch { }

      }

    }, 300);

  }, []);



  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {

    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;

    const paddingToBottom = 60;

    const isBottom =

      contentSize.height <= layoutMeasurement.height ||

      layoutMeasurement.height + contentOffset.y >= contentSize.height - paddingToBottom;

    if (isDraggingRef.current) {

      isAtBottomRef.current = isBottom;

      if (!isBottom) {

        shouldScrollToEndOnNextUpdateRef.current = false;

      }

    } else if (isBottom) {

      isAtBottomRef.current = true;

    }

    setShowScrollBottom(!isBottom && messages.length > 2);

  }, [messages.length]);



  const startNewChat = useCallback((initialPrompt = '', preserveAttachment = false) => {

    handleRef.current?.cancel();

    handleRef.current = null;

    conversationIdRef.current = null;

    if (!preserveAttachment) {
      updateAttachedDoc(null);
    }

    setStreamState(ChatState.IDLE);

    setMessages([]);

    setInput(initialPrompt);

    setIsListening(false);

    void speechService.stop().catch(() => {});

    isAtBottomRef.current = true;

    setShowScrollBottom(false);

  }, [updateAttachedDoc]);

  const handleExportTranscript = useCallback(async () => {
    if (messages.length === 0) {
      toast.info('No messages to export yet.');
      return;
    }
    hapticFeedback.lightTick();
    try {
      const title = attachedDoc?.original_filename || 'LocalMind AI Chat';
      let md = `# ${title}\n*Exported from LocalMind Sovereign AI on ${new Date().toLocaleString()}*\n\n---\n\n`;
      messages.forEach(m => {
        if (m.isWelcome) return;
        const role = m.isUser ? '👤 User' : '🤖 LocalMind AI';
        const time = m.timestamp
          ? new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : '';
        const timeStr = time ? ` (${time})` : '';
        md += `### ${role}${timeStr}\n\n${(m.message || '').trim()}\n\n`;
        if (m.sources && m.sources.length > 0) {
          md +=
            '*Sources:*\n' +
            m.sources.map(s => `• ${s.original_filename || 'Document'} (p. ${s.page || 1})`).join('\n') +
            '\n\n';
        }
        md += '---\n\n';
      });
      await Share.share({
        title: `Transcript: ${title}`,
        message: md,
      });
    } catch {
      // safe fallback
    }
  }, [messages, attachedDoc, toast]);



  const conversationId = params?.conversationId;

  const documentId = params?.documentId;

  const initialPrompt = params?.initialPrompt;

  const autoSend = params?.autoSend;

  const startVoice = params?.startVoice;

  const navigationKey = params?.key;



  // Handle route params on mount and on every new navigation trigger

  useEffect(() => {

    if (conversationId && conversationId > 0) {

      // Load specific existing conversation

      conversationIdRef.current = conversationId;

      ChatRepository.getAllMessages(conversationId, DEFAULT_USER_ID)

        .then(rows => {

          const loaded = rows

            .filter(r => r.message && r.message.trim())

            .map<ChatMessage>(r => ({

              id: String(r.id),

              dbId: r.id,

              message: r.message,

              isUser: r.isUser,

              timestamp: r.timestamp,

              isLoading: false,

              sources: r.sources,

              confidence: r.confidence,

            }));

          setMessages(loaded);

          setStreamState(ChatState.IDLE);

          setTimeout(() => scrollToBottom(true), 100);

        })

        .catch(() => { });

    } else if (!autoSend && !startVoice) {

      // Start a fresh, clean chat session (skip when auto actions handle it)

      startNewChat(initialPrompt ?? '', Boolean(documentId));

    }



    if (documentId) {

      updateAttachedDoc({ document_id: documentId, original_filename: 'Attached document' });

      void (async () => {

        let filename = 'Attached document';

        try {

          const files = await FileRepository.getAll(DEFAULT_USER_ID);

          const f = files.find(file => String(file.id) === documentId || file.backendId === documentId);

          if (f?.fileName) filename = f.fileName;

        } catch {}

        updateAttachedDoc({ document_id: documentId, original_filename: filename });

      })();

    }

  }, [conversationId, documentId, initialPrompt, autoSend, startVoice, navigationKey, startNewChat, scrollToBottom, updateAttachedDoc]);



  // Proactively check server connectivity when entering chat

  useEffect(() => {

    void useSettingsStore.getState().probeServerConnection();

  }, []);



  const stop = useCallback(() => {
    if (isStoppedRef.current) return;
    if (!handleRef.current && streamState === ChatState.IDLE) return;

    isStoppedRef.current = true;
    clearSafetyTimer();

    const activeHandle = handleRef.current;
    handleRef.current = null;
    if (activeHandle) {
      try {
        activeHandle.cancel();
      } catch {}
    }

    setStreamState(ChatState.IDLE);

    let preservedText = '';
    const targetId = activeAssistantIdRef.current;

    setMessages(prev => {
      const next = [...prev];
      let targetIdx = targetId
        ? next.findIndex(m => m.id === targetId)
        : -1;
      if (targetIdx === -1) {
        targetIdx = next.findIndex(m => !m.isUser && m.isLoading);
      }
      if (targetIdx === -1 && next.length > 0 && !next[next.length - 1].isUser) {
        targetIdx = next.length - 1;
      }

      if (targetIdx !== -1) {
        const targetMsg = next[targetIdx];
        const currentText = bufferRef.current.trim() || targetMsg.message.trim();
        preservedText = currentText || targetMsg.message || 'Generation stopped.';
        next[targetIdx] = {
          ...targetMsg,
          message: preservedText,
          isLoading: false,
          sources: sourcesRef.current.length > 0 ? sourcesRef.current : targetMsg.sources,
          confidence: confidenceRef.current || targetMsg.confidence,
        };
      }
      return next;
    });

    const cid = conversationIdRef.current;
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
            title: conv?.title || 'Chat',
            lastMessage: preservedText,
            timestamp: Date.now(),
          });
        } catch (dbErr) {
          console.warn('Failed to persist stopped message in ChatScreen:', dbErr);
        }
      })();
    }

    bufferRef.current = '';
  }, [clearSafetyTimer, streamState]);



  const send = useCallback(async (customText?: string) => {

    const text = (customText ?? input).trim();

    if (!text || isGenerating) return;

    setInput('');

    if (isListening) {

      void speechService.stop().catch(() => {});

      setIsListening(false);

    }



    const userMsgId = uid();

    const assistantMsgId = uid();
    isStoppedRef.current = false;
    activeAssistantIdRef.current = assistantMsgId;

    const now = Date.now();



    // 1. INSTANT OPTIMISTIC UI UPDATE (renders immediately before any DB I/O)

    setMessages(prev => [

      ...prev,

      { id: userMsgId, message: text, isUser: true, timestamp: now, isLoading: false },

      { id: assistantMsgId, message: '', isUser: false, timestamp: now, isLoading: true },

    ]);

    setStreamState(ChatState.CONNECTING);

    bufferRef.current = '';

    sourcesRef.current = [];

    confidenceRef.current = undefined;

    scrollChatToEnd(true);



    // 2. Ensure conversation and persist user message in local DB asynchronously

    let cid = conversationIdRef.current;

    if (cid === null) {

      try {

        cid = await ConversationRepository.insert({

          userId: DEFAULT_USER_ID,

          title: text.slice(0, 60),

          lastMessage: text,

          timestamp: now,

          workspaceId: null,

        });

        conversationIdRef.current = cid;

      } catch (dbErr) {

        console.warn('Conversation insert error:', dbErr);

      }

    }

    const resolvedCid = cid ?? -1;

    if (resolvedCid !== -1) {

      void (async () => {

        try {

          const userDbId = await ChatRepository.insertMessage({

            conversationId: resolvedCid,

            userId: DEFAULT_USER_ID,

            message: text,

            isUser: true,

            timestamp: now,

            isLoading: false,

          });

          setMessages(prev =>

            prev.map(m => (m.id === userMsgId ? { ...m, dbId: userDbId } : m)),

          );

        } catch (dbErr) {

          console.warn('User msg SQLite save error:', dbErr);

        }

      })();

    }



    const docId = attachedDocRef.current?.document_id ?? attachedDoc?.document_id ?? null;

    const mode = docId ? ChatMode.RAG : ChatMode.AUTO;



    // Safety watchdog: auto-release generation lock if stream stalls for >90s (Ollama CPU tolerance)

    const resetSafetyTimer = (timeoutMs = 90000) => {

      clearSafetyTimer();

      safetyTimerRef.current = setTimeout(() => {

        if (isStoppedRef.current) return;
        if (handleRef.current) {

          console.warn('[ChatScreen] Generation safety watchdog triggered (90s). Resetting lock.');

          handleRef.current.cancel();

          handleRef.current = null;

          setStreamState(ChatState.IDLE);

          setMessages(prev => {

            const next = [...prev];

            const last = next[next.length - 1];

            if (last && !last.isUser && last.isLoading) {

              next[next.length - 1] = {

                ...last,

                message: bufferRef.current.trim() || 'Response timed out. Please try asking again.',

                isLoading: false,

              };

            }

            return next;

          });

        }

      }, timeoutMs);

    };

    resetSafetyTimer(90000);



    let lastUpdateTime = 0;

    try {

      handleRef.current = await streamChat(

        {

          message: text,

          sessionId: resolvedCid !== -1 ? String(resolvedCid) : undefined,

          documentId: docId,

        },

        {

          onToken: token => {
            if (isStoppedRef.current) return;

            resetSafetyTimer(90000);

            bufferRef.current += token;

            const currentTime = Date.now();

            if (currentTime - lastUpdateTime >= 40) {

              lastUpdateTime = currentTime;

              setMessages(prev => {

                const next = [...prev];

                const last = next[next.length - 1];

                if (last && !last.isUser) {

                  next[next.length - 1] = {

                    ...last,

                    message: bufferRef.current,

                    isLoading: true,

                    sources: sourcesRef.current,

                    confidence: confidenceRef.current,

                  };

                }

                return next;

              });

              setStreamState(ChatState.GENERATING);

              if (!isDraggingRef.current) {

                try {

                  listRef.current?.scrollToEnd({ animated: false });

                } catch { }

              }

            }

          },

          onSources: (sources, confidence) => {
            if (isStoppedRef.current) return;

            resetSafetyTimer(90000);

            sourcesRef.current = sources;

            if (confidence) {

              confidenceRef.current = confidence;

            }

            setMessages(prev => {

              const next = [...prev];

              const last = next[next.length - 1];

              if (last && !last.isUser) {

                next[next.length - 1] = {

                  ...last,

                  sources,

                  confidence: confidence || confidenceRef.current,

                };

              }

              return next;

            });

            if (!isDraggingRef.current) {

              try {

                listRef.current?.scrollToEnd({ animated: false });

              } catch { }

            }

          },

          onComplete: () => {
            if (isStoppedRef.current) return;

            clearSafetyTimer();

            hapticFeedback.responseComplete();

            const finalText = bufferRef.current;

            // 1. Instantly render complete response in UI

            setMessages(prev => {

              const next = [...prev];

              const last = next[next.length - 1];

              if (last && !last.isUser) {

                next[next.length - 1] = {

                  ...last,

                  message: finalText.trim() || 'No response generated. Please try again.',

                  isLoading: false,

                  sources: sourcesRef.current,

                  confidence: confidenceRef.current,

                };

              }

              return next;

            });

            setStreamState(ChatState.IDLE);

            if (isAtBottomRef.current && !isDraggingRef.current) {

              listRef.current?.scrollToEnd({ animated: true });

            }

            bufferRef.current = '';

            handleRef.current = null;



            // 2. Persist assistant response to DB asynchronously in background

            if (resolvedCid !== -1) {

              void (async () => {

                try {

                  const assistantDbId = await ChatRepository.insertMessage({

                    conversationId: resolvedCid,

                    userId: DEFAULT_USER_ID,

                    message: finalText,

                    isUser: false,

                    timestamp: Date.now(),

                    isLoading: false,

                    sources: sourcesRef.current,

                    confidence: confidenceRef.current,

                  });

                  setMessages(prev => {

                    const next = [...prev];

                    const last = next[next.length - 1];

                    if (last && !last.isUser) {

                      next[next.length - 1] = {

                        ...last,

                        dbId: assistantDbId,

                      };

                    }

                    return next;

                  });

                  const conv = await ConversationRepository.getById(resolvedCid, DEFAULT_USER_ID);

                  await ConversationRepository.update({

                    id: resolvedCid,

                    userId: DEFAULT_USER_ID,

                    title: conv?.title || text.slice(0, 60),

                    lastMessage: finalText,

                    timestamp: Date.now(),

                    workspaceId: null,

                  });

                } catch (dbErr) {

                  console.warn('Background SQLite save error:', dbErr);

                }

              })();

            }

          },

          onError: async errMsg => {
            clearSafetyTimer();
            if (isStoppedRef.current) {
              // User manually stopped generation: ignore socket cancellation error and do not fallback
              return;
            }

            // If tokens were already received, finalize what we have instead of clobbering with error

            if (bufferRef.current.trim()) {

              const partial = bufferRef.current;

              setMessages(prev => {

                const next = [...prev];

                const last = next[next.length - 1];

                if (last && !last.isUser) {

                  next[next.length - 1] = {

                    ...last,

                    message: partial,

                    isLoading: false,

                    sources: sourcesRef.current,

                    confidence: confidenceRef.current,

                  };

                }

                return next;

              });

              setStreamState(ChatState.IDLE);

              bufferRef.current = '';

              handleRef.current = null;

              return;

            }



            try {

              const fallback = await sendChatMessage(

                resolvedCid !== -1 ? String(resolvedCid) : null,

                text,

                mode,

                docId,

                Boolean(docId),

              );



              const answer = fallback?.response ?? '';

              let fallbackDbId: number | undefined;

              if (resolvedCid !== -1) {

                try {

                  fallbackDbId = await ChatRepository.insertMessage({

                    conversationId: resolvedCid,

                    userId: DEFAULT_USER_ID,

                    message: answer,

                    isUser: false,

                    timestamp: Date.now(),

                    isLoading: false,

                  });

                } catch {}

              }

              setMessages(prev => {

                const next = [...prev];

                const last = next[next.length - 1];

                if (last && !last.isUser) {

                  next[next.length - 1] = {

                    ...last,

                    dbId: fallbackDbId,

                    message: answer,

                    isLoading: false,

                    sources: (fallback?.sources as unknown as SourceItem[]) ?? [],

                    confidence: fallback?.confidence,

                  };

                }

                return next;

              });

              setStreamState(ChatState.IDLE);

              hapticFeedback.responseComplete();

            } catch (err) {

              const userErr = toUserFacingError(errMsg || err);

              setMessages(prev => {

                const next = [...prev];

                const last = next[next.length - 1];

                if (last && !last.isUser) {

                  next[next.length - 1] = {

                    ...last,

                    message: userErr,

                    isLoading: false,

                    isError: true,

                  };

                }

                return next;

              });

              setStreamState(ChatState.IDLE);

            }

            bufferRef.current = '';

            handleRef.current = null;

          },

        },

      );

    } catch (err) {

      clearSafetyTimer();

      const userErr = toUserFacingError(err);

      setMessages(prev => {

        const next = [...prev];

        const last = next[next.length - 1];

        if (last && !last.isUser) {

          next[next.length - 1] = {

            ...last,

            message: userErr,

            isLoading: false,

            isError: true,

          };

        }

        return next;

      });

      setStreamState(ChatState.IDLE);

      bufferRef.current = '';

      handleRef.current = null;

    }

  }, [input, isGenerating, isListening, attachedDoc, clearSafetyTimer, scrollChatToEnd]);





  const retryLastMessage = useCallback(() => {

    const lastUserMsg = [...messages].reverse().find(m => m.isUser);

    if (lastUserMsg) {

      send(lastUserMsg.message).catch(() => { });

    }

  }, [messages, send]);



  const renderMessageItem = useCallback(

    ({ item }: { item: ChatMessage }) => (

      <ChatBubble

        message={item}

        userName={displayName}

        onRetry={!item.isUser && !isGenerating ? retryLastMessage : undefined}

        onLongPress={setSelectedMessageForAction}

      />

    ),

    [displayName, isGenerating, retryLastMessage],

  );

  const renderEmptyChatState = useCallback(() => {
    const suggestions = [
      {
        icon: 'text-box-search-outline' as const,
        title: 'Deep analysis',
        subtitle: 'Explore core topics, concepts & findings',
        prompt: 'Please provide an in-depth analysis of the documents highlighting the core concepts and findings.',
      },
      {
        icon: 'checkbox-marked-circle-outline' as const,
        title: 'Action items',
        subtitle: 'Extract actionable steps and priorities',
        prompt: 'Extract all actionable next steps, tasks, and implementation priorities from my notes.',
      },
      {
        icon: 'compare-horizontal' as const,
        title: 'Compare perspectives',
        subtitle: 'Contrast viewpoints and approaches',
        prompt: 'Compare the different perspectives, viewpoints, and methodologies presented in the material.',
      },
      {
        icon: 'lightbulb-on-outline' as const,
        title: 'Explain complex concepts',
        subtitle: 'Break down difficult topics with analogies',
        prompt: 'Explain the core concept from my documents in simple terms with an analogy.',
      },
    ];

    return (
      <View style={styles.emptyContainer}>
        <View style={[styles.emptyAvatarBox, { backgroundColor: theme.dark ? 'rgba(133, 133, 255, 0.14)' : 'rgba(99, 102, 241, 0.12)' }]}>
          <Icon name="creation" size={28} color={theme.colors.primary} />
        </View>
        <AppText size={18} weight="bold" color={theme.colors.textPrimary} style={{ marginTop: 12 }}>
          What would you like to explore?
        </AppText>
        <AppText size={13} color={theme.colors.textSecondary} align="center" style={{ marginTop: 4, paddingHorizontal: 24 }}>
          Ask questions, analyze documents, and explore insights with your offline AI.
        </AppText>

        <View style={styles.emptySuggestionsList}>
          {suggestions.map((item, idx) => (
            <PressableScale
              key={idx}
              onPress={() => {
                hapticFeedback.lightTick();
                setInput(item.prompt);
                void send(item.prompt);
              }}
              style={[
                styles.emptySuggestionCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
                },
              ]}>
              <View style={[styles.emptyCardIconBox, { backgroundColor: theme.dark ? 'rgba(133, 133, 255, 0.12)' : '#EEF2FF' }]}>
                <Icon name={item.icon} size={18} color={theme.colors.primary} />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <AppText size={13.5} weight="bold" color={theme.colors.textPrimary}>
                  {item.title}
                </AppText>
                <AppText size={11.5} color={theme.colors.textSecondary} numberOfLines={1}>
                  {item.subtitle}
                </AppText>
              </View>
              <Icon name="arrow-top-right" size={16} color={theme.colors.textTertiary} />
            </PressableScale>
          ))}
        </View>
      </View>
    );
  }, [send, theme]);





  const toggleListening = useCallback(async () => {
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
  }, [input, isListening]);



  // 1-Click cross-tab / cross-stack auto-execution on screen focus

  useFocusEffect(

    useCallback(() => {

      const navKey = params?.key;

      if (params?.autoSend && params?.initialPrompt) {

        if (navKey && navKey === autoActionKeyRef.current) return;

        if (navKey) autoActionKeyRef.current = navKey;

        const prompt = params.initialPrompt;

        startNewChat('', Boolean(params?.documentId));

        const timer = setTimeout(() => {

          void send(prompt);

        }, 100);

        return () => clearTimeout(timer);

      }

      if (params?.startVoice) {

        if (navKey && navKey === autoActionKeyRef.current) return;

        if (navKey) autoActionKeyRef.current = navKey;

        startNewChat('', Boolean(params?.documentId));

        const timer = setTimeout(() => {

          void toggleListening();

        }, 150);

        return () => clearTimeout(timer);

      }

    }, [params?.key, params?.autoSend, params?.initialPrompt, params?.startVoice, params?.documentId, send, startNewChat, toggleListening]),

  );



  const openAttachDialog = useCallback(async () => {

    try {

      const docs = await DocumentApi.getAll();

      const localFiles = await FileRepository.getAll(DEFAULT_USER_ID);

      const combined: DocumentInfo[] = [...(docs || [])];

      for (const lf of localFiles) {

        const id = lf.backendId || String(lf.id);

        if (!combined.some(d => d.document_id === id)) {

          combined.push({

            document_id: id,

            original_filename: lf.fileName,

            status: lf.status,

            size: lf.size,

          } as any);

        }

      }

      setDocOptions(combined);

    } catch {

      try {

        const localFiles = await FileRepository.getAll(DEFAULT_USER_ID);

        const mapped: DocumentInfo[] = localFiles.map(lf => ({

          document_id: lf.backendId || String(lf.id),

          original_filename: lf.fileName,

          status: lf.status,

          size: lf.size,

        } as any));

        setDocOptions(mapped);

      } catch {

        setDocOptions([]);

      }

    }

    setShowDocPicker(true);

  }, []);



  const canGoBack = !isInsideTab && Boolean(navigation.canGoBack?.());



  return (

    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>

      {/* Clean Top Header */}

      <View

        style={[

          styles.header,

          {

            backgroundColor: theme.colors.surface,

            paddingTop: Math.max(top, 12),

            borderBottomColor: theme.dark ? '#242B3D' : theme.colors.divider,

            borderBottomWidth: 1,

          },

        ]}>

        <View style={styles.headerBrand}>

          {canGoBack ? (

            <Pressable

              onPress={() => navigation.goBack()}

              hitSlop={8}

              style={styles.backBtn}

              accessibilityRole="button"

              accessibilityLabel="Go back">

              <Icon name="arrow-left" size={22} color={theme.colors.textPrimary} />

            </Pressable>

          ) : (

            <Pressable

              onPress={() => {

                const parent = navigation.getParent();

                const root = parent?.getParent() ?? parent ?? navigation;

                if (root?.openDrawer) root.openDrawer();

                else if (navigation?.openDrawer) navigation.openDrawer();

              }}

              hitSlop={8}

              style={styles.backBtn}

              accessibilityRole="button"

              accessibilityLabel="Open drawer menu">

              <Icon name="menu" size={22} color={theme.colors.textPrimary} />

            </Pressable>

          )}

          <View style={styles.headerUserPressable}>

            <BrandEmblem size={28} />

            <View style={{ flex: 1, minWidth: 0 }}>

              <AppText weight="bold" size={15} numberOfLines={1}>

                LocalMind

              </AppText>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>

                <View

                  style={[

                    styles.onlineStatusDot,

                    {

                      backgroundColor:

                        connectionStatus === 'connected' ? '#10B981' : '#F59E0B',

                    },

                  ]}

                />

                <AppText size={11} color={theme.colors.textSecondary} numberOfLines={1}>

                  {attachedDoc

                    ? 'Source Grounded'

                    : isGenerating

                      ? 'Responding...'

                      : connectionStatus === 'connected'

                        ? 'Online'

                        : 'Offline Mode'}

                </AppText>

              </View>

            </View>

          </View>

        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>

          <Pressable

            onPress={() => navigation.navigate('Chats')}

            hitSlop={10}

            style={[styles.newChatBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}

            accessibilityRole="button"

            accessibilityLabel="Chat History">

            <Icon name="history" size={19} color={theme.colors.textSecondary} />

          </Pressable>

          <Pressable

            onPress={() => {

              const lastAssistantMsg = [...messages].reverse().find(m => !m.isUser && !m.isError && m.message);

              const seedTopic = attachedDoc?.original_filename

                ? `Key takeaways from ${attachedDoc.original_filename}`

                : lastAssistantMsg

                  ? lastAssistantMsg.message.slice(0, 120)

                  : undefined;

              const docId = attachedDoc ? (attachedDoc.document_id || (attachedDoc as any).id) : undefined;

              navigation.navigate('Slides', {

                topic: seedTopic || attachedDoc?.original_filename || 'Chat Discussion',

                fileName: attachedDoc?.original_filename,

                documentTitle: attachedDoc?.original_filename,

                documentId: docId,

                id: docId,

                contextText: lastAssistantMsg?.message || '',

                flashcardMode: true,

              });

            }}

            hitSlop={10}

            style={[styles.newChatBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}

            accessibilityRole="button"

            accessibilityLabel="Create AI Slides">

            <Icon name="presentation-play" size={19} color="#8B5CF6" />

          </Pressable>

          <Pressable

            onPress={() => startNewChat()}

            hitSlop={10}

            style={[styles.newChatBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}

            accessibilityRole="button"

            accessibilityLabel="Start New Chat">

            <Icon name="message-plus-outline" size={20} color={theme.colors.primary} />

          </Pressable>

          {messages.length > 0 && (
            <Pressable
              onPress={() => void handleExportTranscript()}
              hitSlop={10}
              style={[styles.newChatBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}
              accessibilityRole="button"
              accessibilityLabel="Export Chat Transcript">
              <Icon name="share-variant-outline" size={19} color={theme.colors.textSecondary} />
            </Pressable>
          )}

        </View>

      </View>



      {/* Messages or Welcome View + Bottom Input Toolbar wrapped in full KeyboardAvoidingView */}

      <KeyboardAvoidingView

        style={styles.flex}

        behavior={Platform.OS === 'ios' ? 'padding' : undefined}

        keyboardVerticalOffset={0}>

        <View style={styles.flex}>

          {messages.length === 0 ? (

            <ScrollView contentContainerStyle={styles.welcomeContainer} keyboardShouldPersistTaps="handled">

              <View style={[styles.welcomeIconCircle, { backgroundColor: theme.dark ? '#18181B' : `${theme.colors.primary}18`, borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : `${theme.colors.primary}33`, borderWidth: 1 }]}>

                <Icon name="creation" size={36} color={theme.dark ? '#FFFFFF' : theme.colors.primary} />

              </View>

              <View style={styles.welcomeBadgeRow}>

                <View style={[styles.welcomeBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : `${theme.colors.primary}15`, borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : `${theme.colors.primary}33` }]}>

                  <Icon name="creation" size={11} color={theme.dark ? theme.colors.textSecondary : theme.colors.primary} />

                  <AppText size={10} weight="bold" color={theme.dark ? theme.colors.textSecondary : theme.colors.primary}>

                    STUDIO PROMPTS

                  </AppText>

                </View>

              </View>

              <AppText variant="title" weight="bold" align="center" size={21} style={styles.welcomeTitle}>

                Ground your research with AI

              </AppText>

              <AppText size={12} color={theme.colors.textSecondary} align="center" style={styles.welcomeSubtitle}>

                Select a 1-tap studio prompt below or ask any question grounded in your documents.

              </AppText>



              <View style={styles.suggestionGrid}>

                <PressableScale
                  containerStyle={styles.suggestionCardWrap}
                  onPress={() => void send('Provide an in-depth analysis of the core concepts, topics, and structures discussed in our documents.')}
                  style={[
                    styles.suggestionCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                  ]}>
                  <View style={[styles.oneClickBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : `${theme.colors.primary}18` }]}>
                    <Icon name="lightning-bolt" size={10} color={theme.dark ? theme.colors.textSecondary : theme.colors.primary} />
                    <AppText size={9} weight="bold" color={theme.dark ? theme.colors.textSecondary : theme.colors.primary}>Analysis</AppText>
                  </View>
                  <Icon name="text-box-search-outline" size={20} color={theme.colors.primary} />
                  <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Deep Analysis</AppText>
                  <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Core concepts & findings</AppText>
                </PressableScale>

                <PressableScale
                  containerStyle={styles.suggestionCardWrap}
                  onPress={() => void send('Explain the key concepts from our material in clear, intuitive terms with practical examples.')}
                  style={[
                    styles.suggestionCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                  ]}>
                  <View style={[styles.oneClickBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#0EA5E918' }]}>
                    <Icon name="lightning-bolt" size={10} color={theme.dark ? theme.colors.textSecondary : '#0EA5E9'} />
                    <AppText size={9} weight="bold" color={theme.dark ? theme.colors.textSecondary : '#0EA5E9'}>Clarity</AppText>
                  </View>
                  <Icon name="lightbulb-on-outline" size={20} color={theme.dark ? theme.colors.textPrimary : '#0EA5E9'} />
                  <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Explain Clearly</AppText>
                  <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Intuitive breakdown</AppText>
                </PressableScale>

                <PressableScale
                  containerStyle={styles.suggestionCardWrap}
                  onPress={() => void send('Extract all actionable next steps, recommendations, and execution priorities from the material.')}
                  style={[
                    styles.suggestionCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                  ]}>
                  <View style={[styles.oneClickBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#10B98118' }]}>
                    <Icon name="lightning-bolt" size={10} color={theme.dark ? theme.colors.textSecondary : '#10B981'} />
                    <AppText size={9} weight="bold" color={theme.dark ? theme.colors.textSecondary : '#10B981'}>Actionable</AppText>
                  </View>
                  <Icon name="checkbox-marked-circle-outline" size={20} color={theme.dark ? theme.colors.textPrimary : '#10B981'} />
                  <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Action Plan</AppText>
                  <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Next steps & priorities</AppText>
                </PressableScale>

                <PressableScale
                  containerStyle={styles.suggestionCardWrap}
                  onPress={() => void send('Extract the top 5 high-impact takeaways and actionable next steps from the material.')}
                  style={[
                    styles.suggestionCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                  ]}>
                  <View style={[styles.oneClickBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#EC489918' }]}>
                    <Icon name="lightning-bolt" size={10} color={theme.dark ? theme.colors.textSecondary : '#EC4899'} />
                    <AppText size={9} weight="bold" color={theme.dark ? theme.colors.textSecondary : '#EC4899'}>Essential</AppText>
                  </View>
                  <Icon name="creation" size={20} color={theme.dark ? theme.colors.textPrimary : '#EC4899'} />
                  <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Key Takeaways</AppText>
                  <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Essential insights & steps</AppText>
                </PressableScale>

              </View>

            </ScrollView>

          ) : (

            <View style={styles.flex}>

              <FlatList

                ref={listRef}

                data={messages}

                extraData={`${messages.length}_${isGenerating}_${messages[messages.length - 1]?.message?.length || 0}_${messages[messages.length - 1]?.isLoading}`}

                keyExtractor={m => m.id}

                renderItem={renderMessageItem}
                ListEmptyComponent={renderEmptyChatState}

                initialNumToRender={10}

                maxToRenderPerBatch={10}

                windowSize={7}

                removeClippedSubviews={Platform.OS === 'android'}

                style={styles.flex}

                contentContainerStyle={[
                  styles.listContent,
                  { paddingBottom: attachedDoc ? 28 : 16 },
                ]}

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

                <PressableScale

                  onPress={() => scrollToBottom(true)}

                  style={[

                    styles.scrollBottomFab,

                    {

                      backgroundColor: theme.colors.surfaceContainerHigh,

                      borderColor: theme.colors.outlineVariant,

                    },

                  ]}

                  accessibilityRole="button"

                  accessibilityLabel="Scroll to bottom">

                  <Icon name="chevron-down" size={20} color={theme.colors.primary} />

                </PressableScale>

              ) : null}

            </View>

          )}

        </View>



        {/* ChatGPT-Style Modern Input Area */}

        <ChatInput

          input={input}

          setInput={setInput}

          onSend={txt => void send(txt)}

          onStop={stop}

          isGenerating={isGenerating}

          isListening={isListening}

          toggleListening={() => void toggleListening()}

          attachedDoc={attachedDoc}

          onOpenAttach={() => void openAttachDialog()}

          onDetachDoc={() => updateAttachedDoc(null)}

          hasMessages={messages.length > 0}

          onMakeSlides={() => {

            const lastMsg = [...messages].reverse().find(m => !m.isUser && m.message);

            const docId = attachedDoc ? (attachedDoc.document_id || (attachedDoc as any).id) : undefined;

            navigation.navigate('Slides', {

              topic: lastMsg ? lastMsg.message.slice(0, 80) : (attachedDoc?.original_filename || 'Chat Summary'),

              fileName: attachedDoc?.original_filename,

              documentTitle: attachedDoc?.original_filename,

              documentId: docId,

              id: docId,

              contextText: lastMsg?.message || '',

            });

          }}

          isKeyboardVisible={isKeyboardVisible}

          bottomInset={bottom}

          isInsideTab={isInsideTab}

        />

      </KeyboardAvoidingView>



      {/* Document Picker Modal */}

      {showDocPicker ? (

        <View style={styles.modalBackdrop}>

          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowDocPicker(false)} />

          <View style={[styles.modal, { backgroundColor: theme.colors.surface }]}>

            <AppText variant="subtitle" weight="bold" style={{ marginBottom: 12 }}>

              Select Document Context

            </AppText>

            {docOptions.length === 0 ? (

              <AppText color={theme.colors.textSecondary} style={{ marginVertical: 12 }}>

                No documents uploaded yet. Upload a document from Files first.

              </AppText>

            ) : (

              <ScrollView style={{ maxHeight: 280 }}>

                {docOptions.map(doc => (

                  <Pressable

                    key={doc.document_id ?? doc.id}

                    onPress={() => {

                      updateAttachedDoc(doc);

                      setShowDocPicker(false);

                    }}

                    style={({ pressed }) => [

                      styles.docOption,

                      { backgroundColor: theme.colors.surfaceContainerHigh },

                      pressed && { opacity: 0.8 },

                    ]}>

                    <Icon name="file-document-outline" size={20} color={theme.colors.primary} />

                    <AppText size={13} numberOfLines={1} style={{ flex: 1 }}>

                      {doc.original_filename || 'Document'}

                    </AppText>

                  </Pressable>

                ))}

              </ScrollView>

            )}

            <Pressable onPress={() => setShowDocPicker(false)} style={styles.modalClose}>

              <AppText color={theme.colors.primary} weight="bold">Cancel</AppText>

            </Pressable>

          </View>

        </View>

      ) : null}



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

            : 'Are you sure you want to delete this message? It will be removed from your chat history on this device.'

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

    </View>

  );

};

export const ChatScreen: React.FC = () => {
  return (
    <UI.ErrorBoundary name="ChatScreen">
      <ChatScreenContent />
    </UI.ErrorBoundary>
  );
};



const styles = StyleSheet.create({
  emptyContainer: {
    paddingTop: 36,
    paddingBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyAvatarBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySuggestionsList: {
    width: '100%',
    paddingHorizontal: 16,
    marginTop: 20,
    gap: 10,
  },
  emptySuggestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  emptyCardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },

  container: { flex: 1 },

  flex: { flex: 1 },

  header: {

    flexDirection: 'row',

    alignItems: 'center',

    justifyContent: 'space-between',

    paddingHorizontal: 16,

    paddingVertical: 10,

  },

  headerBrand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },

  headerUserPressable: {

    flexDirection: 'row',

    alignItems: 'center',

    gap: 10,

    flex: 1,

    minWidth: 0,

  },

  onlineStatusDot: {

    width: 7,

    height: 7,

    borderRadius: 3.5,

  },

  backBtn: { padding: 4, marginRight: 2 },

  brandBadge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  inlineStudioBadge: {

    paddingHorizontal: 6,

    paddingVertical: 1,

    borderRadius: 4,

    borderWidth: 1,

  },

  newChatBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  attachedDocBanner: {

    flexDirection: 'row',

    alignItems: 'center',

    marginHorizontal: 16,

    marginTop: 8,

    paddingHorizontal: 12,

    paddingVertical: 8,

    borderRadius: 10,

    borderWidth: 1,

    gap: 8,

  },





  welcomeContainer: {

    flexGrow: 1,

    alignItems: 'center',

    justifyContent: 'center',

    paddingHorizontal: 20,

    paddingVertical: 24,

  },

  welcomeIconCircle: {

    width: 68,

    height: 68,

    borderRadius: 34,

    alignItems: 'center',

    justifyContent: 'center',

    marginBottom: 12,

  },

  welcomeBadgeRow: {

    flexDirection: 'row',

    alignItems: 'center',

    marginBottom: 8,

  },

  welcomeBadge: {

    flexDirection: 'row',

    alignItems: 'center',

    gap: 4,

    paddingHorizontal: 8,

    paddingVertical: 3,

    borderRadius: 12,

    borderWidth: 1,

  },

  welcomeTitle: {

    marginBottom: 6,

  },

  welcomeSubtitle: {

    marginBottom: 24,

    textAlign: 'center',

    lineHeight: 19,

  },

  suggestionGrid: {

    flexDirection: 'row',

    flexWrap: 'wrap',

    gap: 10,

    justifyContent: 'space-between',

    width: '100%',

  },

  suggestionCardWrap: {
    width: '48%',
  },

  suggestionCard: {

    width: '100%',

    padding: 12,

    borderRadius: 16,

    borderCurve: 'continuous',

    borderWidth: 1,

  },

  oneClickBadge: {

    flexDirection: 'row',

    alignItems: 'center',

    paddingHorizontal: 6,

    paddingVertical: 2,

    borderRadius: 6,

    alignSelf: 'flex-start',

    marginBottom: 6,

    gap: 3,

  },

  quickChipsScroll: {

    flexGrow: 0,

    height: 42,

    marginVertical: 4,

  },

  quickChipsBar: {

    paddingHorizontal: 12,

    alignItems: 'center',

    gap: 8,

  },

  quickChip: {

    flexDirection: 'row',

    alignItems: 'center',

    gap: 6,

    paddingHorizontal: 12,

    paddingVertical: 6,

    borderRadius: 18,

    borderWidth: 1,

    height: 34,

  },

  listContent: { padding: 8, flexGrow: 1, width: '100%', maxWidth: 900, alignSelf: 'center' },

  listeningBar: {

    flexDirection: 'row',

    alignItems: 'center',

    paddingHorizontal: 14,

    paddingVertical: 8,

    marginHorizontal: 12,

    marginBottom: 6,

    borderRadius: 12,

    borderWidth: 1,

  },

  inputContainer: {

    paddingHorizontal: 8,

    paddingTop: 8,

    width: '100%',

    maxWidth: 900,

    alignSelf: 'center',

  },

  inputShelf: {

    flexDirection: 'row',

    alignItems: 'center',

    flexWrap: 'wrap',

    gap: 6,

    marginBottom: 6,

    paddingHorizontal: 2,

  },

  shelfPill: {

    flexDirection: 'row',

    alignItems: 'center',

    gap: 5,

    paddingHorizontal: 10,

    paddingVertical: 5,

    borderRadius: 14,

    borderWidth: 1,

  },

  primaryInputRow: {

    flexDirection: 'row',

    alignItems: 'flex-end',

    gap: 8,

  },

  primaryTextInput: {

    flex: 1,

    maxHeight: 120,

    borderRadius: 22,

    paddingHorizontal: 14,

    paddingVertical: 10,

    fontSize: 15.5,

    minHeight: 46,

    borderWidth: 1,

  },

  sendCircleBtn: {

    width: 44,

    height: 44,

    borderRadius: 22,

    alignItems: 'center',

    justifyContent: 'center',

    overflow: 'hidden',

  },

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

    overflow: 'hidden',

    elevation: 4,

    shadowColor: '#000',

    shadowOpacity: 0.2,

    shadowRadius: 4,

    shadowOffset: { width: 0, height: 2 },

  },

  modalBackdrop: {

    position: 'absolute',

    top: 0,

    left: 0,

    right: 0,

    bottom: 0,

    backgroundColor: 'rgba(0,0,0,0.5)',

    justifyContent: 'center',

    padding: 20,

  },

  modal: { borderRadius: 16, padding: 20, maxHeight: '70%' },

  docOption: {

    flexDirection: 'row',

    alignItems: 'center',

    padding: 12,

    borderRadius: 10,

    marginBottom: 8,

    gap: 10,

  },

  modalClose: { alignSelf: 'center', padding: 12, marginTop: 4 },

  detailsModalCard: {

    borderRadius: 20,

    padding: 20,

    maxHeight: '84%',

    width: '100%',

  },

  detailsModalHeader: {

    flexDirection: 'row',

    alignItems: 'center',

    justifyContent: 'space-between',

    marginBottom: 16,

  },

  detailsCloseBtn: {

    width: 32,

    height: 32,

    borderRadius: 16,

    alignItems: 'center',

    justifyContent: 'center',

  },

  detailSection: {

    padding: 12,

    borderRadius: 12,

    marginBottom: 10,

  },

  detailRow: {

    flexDirection: 'row',

    justifyContent: 'space-between',

    alignItems: 'center',

    paddingVertical: 4,

  },

  detailsDoneBtn: {

    alignItems: 'center',

    justifyContent: 'center',

    paddingVertical: 12,

    borderRadius: 12,

    marginTop: 8,

  },

});

