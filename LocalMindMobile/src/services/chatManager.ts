/**
 * Background Chat Execution Manager
 * - Coordinates AI chat generation via the unified FastAPI endpoint (POST /api/chat).
 * - Listens to SSE custom events ('delta', 'sources', 'done', 'error') via streamChat.
 * - Streams tokens to useChatStore with throttled UI updates.
 * - Captures 'done' event session_id and persists it in local Zustand store and SQLite/AsyncStorage.
 * - Seamlessly handles automatic REST and local on-device engine fallbacks.
 * - Preserves active background streams across screen transitions.
 */
import { streamChat, sendChatMessage, type ChatStreamResult } from '../api/chat';
import { ChatMode, ChatState, type ChatMessage, type SourceItem } from '../types/events';
import { DEFAULT_USER_ID } from '../constants/storage';
import { ChatRepository, ConversationRepository } from './localDb';
import { showLocalNotification } from './notificationService';
import { toUserFacingError } from '../api/client';
import { useChatStore, nextId } from '../store/chatStore';
import { hapticFeedback } from './hapticService';
import type { DocumentInfo } from '../types/api';

class BackgroundChatManager {
  private activeHandle: ChatStreamResult | null = null;
  private activeConversationId: number | null = null;
  private activeBackendSessionId: string | null = null;
  private activeBuffer = '';
  private activeSources: SourceItem[] = [];
  private isRunning = false;

  public getActiveConversationId(): number | null {
    return this.activeConversationId;
  }

  public getActiveSessionId(): string | null {
    return this.activeBackendSessionId;
  }

  public isGenerating(): boolean {
    return this.isRunning;
  }

  /**
   * Sends a message and manages unified SSE streaming and persistence.
   */
  public async sendMessage(
    text: string,
    _mode: ChatMode = ChatMode.AUTO,
    attachedDoc: DocumentInfo | null = null,
    targetConversationId: number | null = null,
    workspaceId?: string | null,
  ): Promise<number> {
    const trimmedText = text.trim();
    if (!trimmedText || this.isRunning) {
      return this.activeConversationId ?? -1;
    }

    this.isRunning = true;
    this.activeBuffer = '';
    this.activeSources = [];

    // 1. Ensure conversation exists in local persistence
    let cid = targetConversationId;
    let existingSessionId: string | undefined;

    if (cid === null) {
      cid = await ConversationRepository.insert({
        userId: DEFAULT_USER_ID,
        title: trimmedText.slice(0, 60),
        lastMessage: trimmedText,
        timestamp: Date.now(),
        workspaceId: workspaceId || null,
      });
    } else {
      const existingConv = await ConversationRepository.getById(cid, DEFAULT_USER_ID);
      existingSessionId = existingConv?.sessionId || useChatStore.getState().activeSessionId || undefined;
    }
    this.activeConversationId = cid;
    this.activeBackendSessionId = existingSessionId || null;

    // 2. Save user message to local database
    await ChatRepository.insertMessage({
      conversationId: cid,
      userId: DEFAULT_USER_ID,
      message: trimmedText,
      isUser: true,
      timestamp: Date.now(),
      isLoading: false,
    });

    // 3. Update Zustand ChatStore
    const userMsg: ChatMessage = {
      id: nextId(),
      message: trimmedText,
      isUser: true,
      timestamp: Date.now(),
      isLoading: false,
    };
    const assistantPlaceholder: ChatMessage = {
      id: nextId(),
      message: '',
      isUser: false,
      timestamp: Date.now(),
      isLoading: true,
    };

    const store = useChatStore.getState();
    store.appendMessage(userMsg);
    store.appendMessage(assistantPlaceholder);
    store.setState(ChatState.CONNECTING);
    store.setActiveConversationId(cid);
    if (existingSessionId) {
      store.setActiveSessionId(existingSessionId);
    }

    // Determine if chatting inside a Document or Workspace (triggers backend RAG automatically)
    const targetWorkspaceOrDocId =
      workspaceId || attachedDoc?.workspace_id || attachedDoc?.document_id || undefined;
    // Attached single-document chat -> dedicated /api/documents/{id}/ask
    const isDocumentContext = !workspaceId && Boolean(attachedDoc?.document_id);
    const activeDocumentId = isDocumentContext ? (attachedDoc?.document_id ?? undefined) : undefined;

    try {
      let lastUpdateTime = 0;

      // 4. Start Unified SSE Stream via react-native-sse
      this.activeHandle = await streamChat(
        {
          message: trimmedText,
          stream: true,
          session_id: existingSessionId,
          documentId: activeDocumentId,
          workspace_id: isDocumentContext ? undefined : targetWorkspaceOrDocId,
        },
        {
          // Event: delta -> Payload: {"text": "..."}
          onToken: token => {
            this.activeBuffer += token;
            const now = Date.now();
            if (now - lastUpdateTime >= 40) {
              lastUpdateTime = now;
              useChatStore.getState().updateLastAssistant(this.activeBuffer, true);
              useChatStore.getState().setState(ChatState.GENERATING);
            }
          },

          // Event: sources -> Payload: {"sources": [{"original_filename": "...", "document_id": "..."}]}
          onSources: sources => {
            this.activeSources = sources;
            useChatStore.getState().setLastAssistantSources(sources);
          },

          // Event: done -> Payload: {"session_id": "string"}
          onDone: async (sessionId: string) => {
            if (sessionId) {
              this.activeBackendSessionId = sessionId;
              useChatStore.getState().setActiveSessionId(sessionId);
              if (cid !== null && cid !== -1) {
                const conv = await ConversationRepository.getById(cid, DEFAULT_USER_ID);
                if (conv) {
                  await ConversationRepository.update({
                    ...conv,
                    sessionId,
                  });
                }
              }
            }
          },

          // Stream completed cleanly
          onComplete: async () => {
            hapticFeedback.responseComplete();
            const finalText = this.activeBuffer;
            useChatStore.getState().updateLastAssistant(finalText, false);
            await this.finalizeAssistantMessage(cid!, finalText, trimmedText, false);
            this.cleanup();
          },

          // Error handling
          onError: async errMsg => {
            await this.handleFallback(
              cid!,
              trimmedText,
              targetWorkspaceOrDocId ?? null,
              errMsg,
              isDocumentContext,
            );
            this.cleanup();
          },
        },
      );

      useChatStore.getState().setHandle(this.activeHandle);
    } catch (e) {
      await this.handleFallback(
        cid,
        trimmedText,
        targetWorkspaceOrDocId ?? null,
        String(e),
      );
      this.cleanup();
    }

    return cid;
  }

  /** Fallback to REST endpoint if SSE stream drops */
  private async handleFallback(
    cid: number,
    prompt: string,
    workspaceOrDocId: string | null,
    errMsg: string,
    isDocument: boolean = false,
  ): Promise<void> {
    try {
      const fallback = await sendChatMessage(
        this.activeBackendSessionId || (cid !== -1 ? String(cid) : null),
        prompt,
        null,
        workspaceOrDocId,
        isDocument,
      );
      const answer = fallback?.response ?? '';
      if (fallback?.session_id) {
        this.activeBackendSessionId = fallback.session_id;
        useChatStore.getState().setActiveSessionId(fallback.session_id);
      }
      if (fallback?.sources && Array.isArray(fallback.sources)) {
        useChatStore.getState().setLastAssistantSources(fallback.sources as any);
      }
      await this.finalizeAssistantMessage(cid, answer, prompt, false);
    } catch (fallbackErr) {
      const errText = toUserFacingError(fallbackErr || errMsg);
      await this.finalizeAssistantMessage(cid, `Error: ${errText}`, prompt, true);
      showLocalNotification('Chat Error', errText, 'ERROR');
    }
  }

  private async finalizeAssistantMessage(
    cid: number,
    finalText: string,
    prompt: string,
    isError: boolean,
  ): Promise<void> {
    // 1. Save assistant message to Database
    await ChatRepository.insertMessage({
      conversationId: cid,
      userId: DEFAULT_USER_ID,
      message: finalText,
      isUser: false,
      timestamp: Date.now(),
      isLoading: false,
    });

    // 2. Update Conversation record in Database with sessionId
    const conv = await ConversationRepository.getById(cid, DEFAULT_USER_ID);
    await ConversationRepository.update({
      id: cid,
      userId: DEFAULT_USER_ID,
      title: conv?.title || prompt.slice(0, 60),
      lastMessage: finalText,
      timestamp: Date.now(),
      workspaceId: conv?.workspaceId ?? null,
      sessionId: this.activeBackendSessionId || conv?.sessionId || null,
    });

    // 3. Update global Zustand store
    if (isError) {
      useChatStore.getState().updateLastError(finalText);
      useChatStore.getState().setState(ChatState.ERROR);
    } else {
      useChatStore.getState().updateLastAssistant(finalText, false);
      useChatStore.getState().setState(ChatState.COMPLETED);
    }
  }

  public cancelActiveStream(): void {
    if (this.activeHandle) {
      try {
        this.activeHandle.cancel();
      } catch { }
      this.activeHandle = null;
    }
    if (this.isRunning && this.activeConversationId !== null && this.activeBuffer) {
      void this.finalizeAssistantMessage(
        this.activeConversationId,
        this.activeBuffer,
        'Canceled request',
        false,
      );
    }
    this.cleanup();
    useChatStore.getState().setState(ChatState.IDLE);
    useChatStore.getState().setHandle(null);
  }

  private cleanup(): void {
    this.isRunning = false;
    this.activeHandle = null;
    this.activeBuffer = '';
    this.activeSources = [];
  }
}

export const chatManager = new BackgroundChatManager();
