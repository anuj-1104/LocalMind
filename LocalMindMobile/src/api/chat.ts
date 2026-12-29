/**
 * Unified Chat API Module
 * Implements the FastAPI Unified Chat Endpoint:
 * - Route: POST /api/chat
 * - Headers: Content-Type: application/json, Authorization: Bearer <token>
 * - SSE custom events: 'delta', 'sources', 'done', 'error' via react-native-sse
 * - 100% Server-driven real-time streaming
 */
import EventSource from 'react-native-sse';
import { apiClient, resolveEmulatorUrl, isNetworkError } from './client';
import { SecureStorage } from '../services/secureStorage';
import { ENDPOINTS } from '../constants/endpoints';
import { STREAM_CONFIG } from '../config/env';
import type { ApiResponse, ChatResponse, ConversationInfo } from '../types/api';
import type { ChatMode, SourceItem, ConfidenceInfo } from '../types/events';
import { useSettingsStore } from '../store/settingsStore';
import { STREAM_AUTH_ERROR } from './sse';
import RNFS from 'react-native-fs';
import { FileRepository } from '../services/localDb';
import { DocumentApi } from './documentApi';

/** Strict payload specification for the unified backend endpoint */
export interface ChatRequest {
  message: string;
  stream: boolean; // MUST be true for real-time UI
  session_id?: string; // Optional: Send if continuing an existing chat
  workspace_id?: string; // Optional: Send this ONLY if chatting inside a Document/Workspace (Triggers RAG automatically)
}

export interface StreamListeners {
  onToken: (text: string) => void;
  onSources?: (sources: SourceItem[], confidence?: ConfidenceInfo) => void;
  onDone?: (sessionId: string) => void;
  onComplete?: () => void;
  onError: (message: string) => void;
}

export interface ChatStreamResult {
  cancel: () => void;
}

export interface StreamChatOptions {
  message: string;
  sessionId?: string | null;
  workspaceId?: string | null;
  documentId?: string | null;
}

/** Resolves the absolute base URL of the configured backend (trailing slash). */
function getBaseUrl(): string {
  const base = useSettingsStore.getState().serverUrl;
  const resolved = resolveEmulatorUrl(base);
  return resolved.endsWith('/') ? resolved : `${resolved}/`;
}

/** Resolves the absolute URL for the unified /api/chat endpoint */
function getUnifiedChatUrl(): string {
  return `${getBaseUrl()}api/chat`;
}

/**
 * Unified streamChat implementation using react-native-sse.
 * Listens to custom events:
 *  - Event: delta   -> Payload: {"text": "..."}
 *  - Event: sources -> Payload: {"sources": [{"original_filename": "doc.pdf", "document_id": "..."}]}
 *  - Event: done    -> Payload: {"session_id": "string"}
 *  - Event: error   -> Connection or inference failure
 */
export async function streamChat(
  conversationIdOrOptions: string | null | StreamChatOptions | ChatRequest,
  messageOrListeners: string | StreamListeners,
  mode?: ChatMode | string | null,
  documentId?: string | null,
  legacyListeners?: StreamListeners,
  explicitWorkspaceId?: string | null,
): Promise<ChatStreamResult> {
  // Normalize arguments for both object-based and multi-arg call signatures
  let reqMessage = '';
  let reqSessionId: string | undefined;
  let reqWorkspaceId: string | undefined;
  let reqDocumentId: string | undefined;
  let listeners: StreamListeners;

  if (typeof conversationIdOrOptions === 'object' && conversationIdOrOptions !== null) {
    const opts = conversationIdOrOptions as StreamChatOptions & ChatRequest;
    reqMessage = opts.message;
    reqSessionId = opts.session_id || opts.sessionId || undefined;
    reqDocumentId = opts.documentId || undefined;
    reqWorkspaceId = opts.workspace_id || opts.workspaceId || undefined;
    listeners = messageOrListeners as StreamListeners;
  } else {
    reqSessionId = conversationIdOrOptions || undefined;
    reqMessage = typeof messageOrListeners === 'string' ? messageOrListeners : '';
    reqDocumentId = documentId || undefined;
    reqWorkspaceId = explicitWorkspaceId || undefined;
    listeners = legacyListeners as StreamListeners;
  }

  // 1. Stream via SSE from unified POST /api/chat or dedicated document endpoint
  let live = true;
  let hasReceivedTokens = false;
  let cancelCalled = false;
  let retriedFreshUpload = false;
  let activeRetryEs: any = null;

  try {
    const token = await SecureStorage.getAccessToken();
    // Single-document RAG goes to the dedicated document Q&A endpoint
    // (POST /api/documents/{id}/ask with body {question, stream:true});
    // only real workspace RAG / plain chat use the unified /api/chat.
    const isDocumentRag = Boolean(reqDocumentId) && !reqWorkspaceId;
    const url = isDocumentRag
      ? `${getBaseUrl()}${ENDPOINTS.chat.streamDocument(reqDocumentId as string)}`
      : getUnifiedChatUrl();

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const payload: Record<string, unknown> = isDocumentRag
      ? { question: reqMessage.trim(), stream: true }
      : {
        message: reqMessage.trim(),
        stream: true,
        ...(reqSessionId ? { session_id: reqSessionId } : {}),
        ...(reqWorkspaceId ? { workspace_id: reqWorkspaceId } : {}),
      };


    const es: any = new EventSource(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      pollingInterval: 0,
      timeout: STREAM_CONFIG.readTimeoutMs || 300000,
    });

    // Pulls a human-readable error message out of an SSE error event
    const extractErrMsg = (event: any): string => {
      try {
        const raw = typeof event?.data === 'string' ? event.data : '';
        if (raw) {
          const parsed = JSON.parse(raw.replace(/^data:\s*/, '').trim());
          return String(parsed?.detail || parsed?.error || parsed?.message || raw);
        }
      } catch { }
      return typeof event?.data === 'string' ? event.data : String(event?.message ?? '');
    };

    // Opens a retry ask-stream for a freshly uploaded document id
    const retryDocumentStream = (askId: string) => {
      if (cancelCalled) return;
      const retryEs: any = new EventSource(
        `${getBaseUrl()}${ENDPOINTS.chat.streamDocument(askId)}`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ question: reqMessage.trim(), stream: true }),
          pollingInterval: 0,
          timeout: STREAM_CONFIG.readTimeoutMs || 300000,
        },
      );
      activeRetryEs = retryEs;
      retryEs.addEventListener('delta', (event: any) => {
        if (!live || cancelCalled || !event?.data) return;
        bump();
        try {
          const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          const text = parsed?.text ?? parsed?.content ?? parsed?.delta ?? '';
          if (text) {
            hasReceivedTokens = true;
            listeners.onToken(text);
          }
        } catch {
          if (typeof event.data === 'string' && event.data.trim()) {
            hasReceivedTokens = true;
            listeners.onToken(event.data);
          }
        }
      });
      retryEs.addEventListener('sources', (event: any) => {
        if (!live || cancelCalled || !event?.data) return;
        try {
          const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          const sources = parsed?.sources;
          const confidence = parsed?.confidence ?? parsed?.grounding_confidence;
          if (Array.isArray(sources)) {
            listeners.onSources?.(sources, confidence);
          }
        } catch { }
      });
      retryEs.addEventListener('done', () => {
        if (!live || cancelCalled) return;
        live = false;
        listeners.onComplete?.();
        try {
          retryEs.close();
        } catch { }
      });
      retryEs.addEventListener('message', (event: any) => {
        if (!live || cancelCalled || !event?.data) return;
        if (event.data === '[DONE]' || event.data === 'done') {
          live = false;
          listeners.onComplete?.();
          try {
            retryEs.close();
          } catch { }
          return;
        }
        try {
          const parsed = JSON.parse(event.data);
          if (parsed?.text) {
            hasReceivedTokens = true;
            listeners.onToken(parsed.text);
          }
          if (Array.isArray(parsed?.sources)) {
            listeners.onSources?.(parsed.sources, parsed?.confidence ?? parsed?.grounding_confidence);
          }
        } catch {
          hasReceivedTokens = true;
          listeners.onToken(event.data);
        }
      });
      retryEs.addEventListener('error', (event: any) => {
        if (!live || cancelCalled) {
          try { retryEs.close(); } catch { }
          return;
        }
        try {
          retryEs.close();
        } catch { }
        if (hasReceivedTokens) {
          live = false;
          listeners.onComplete?.();
          return;
        }
        const xhrStatus = Number(event?.xhrStatus ?? 0);
        if (xhrStatus === 401 || xhrStatus === 403) {
          live = false;
          listeners.onError(STREAM_AUTH_ERROR);
          return;
        }
        live = false;
        listeners.onError(extractErrMsg(event) || 'Failed to stream document response from server');
      });
    };

    // SELF-HEALING RETRY: re-upload document if server is missing it
    const selfHealAndRetry = async () => {
      try {
        if (retriedFreshUpload || cancelCalled || !live) {
          live = false;
          listeners.onError('Document not found on server');
          return;
        }
        retriedFreshUpload = true;
        console.log('[SSE] Document missing on server — re-uploading local copy, then retrying');
        const file = await FileRepository.getByBackendOrLocalId(reqDocumentId as string);
        if (!file?.filePath) {
          live = false;
          listeners.onError('Document not found on server or locally');
          return;
        }
        const fileExists = await RNFS.exists(file.filePath).catch(() => false);
        if (!fileExists) {
          live = false;
          listeners.onError('Document file missing locally');
          return;
        }
        const uploaded = await DocumentApi.upload(file.filePath, file.fileName);
        const newId = uploaded?.document_id || (uploaded as any)?.id;
        if (!newId) {
          live = false;
          listeners.onError('Failed to re-upload document to server');
          return;
        }
        // Wait for server-side chunking/embedding to finish (max ~90s)
        let ready = false;
        for (let i = 0; i < 30 && live && !cancelCalled; i++) {
          await new Promise<void>(resolve => setTimeout(resolve, 3000));
          const st = await DocumentApi.getStatus(newId).catch(() => null);
          const stStatus = String(st?.status ?? '').toLowerCase();
          if (stStatus === 'ready') {
            ready = true;
            break;
          }
          if (stStatus === 'failed') break;
        }
        if (!ready || cancelCalled || !live) {
          live = false;
          listeners.onError('Document processing on server timed out or failed');
          return;
        }
        // Remember the fresh server id and refresh the local chunk mirror
        try {
          await FileRepository.update({
            ...file,
            backendId: newId,
            status: 'ANALYZED',
            progress: 100,
          });
          void DocumentApi.syncChunksToLocal(newId, file.id).catch(() => { });
        } catch { }
        if (cancelCalled || !live) {
          live = false;
          return;
        }
        retryDocumentStream(newId);
      } catch (healErr) {
        console.log('[SSE] Self-heal re-upload failed:', healErr);
        live = false;
        listeners.onError('Document missing on server and could not be re-uploaded');
      }
    };

    // ---- Stream watchdog -----------------------------------------------
    let watchdog: ReturnType<typeof setInterval> | null = null;
    let lastActivityAt = Date.now();
    const bump = () => {
      lastActivityAt = Date.now();
    };
    const stopWatchdog = () => {
      if (watchdog) {
        clearInterval(watchdog);
        watchdog = null;
      }
    };
    watchdog = setInterval(() => {
      if (!live) {
        stopWatchdog();
        return;
      }
      const silence = Date.now() - lastActivityAt;
      // FIX 11: 150s silence limit for slow CPU Ollama generation
      const limit = hasReceivedTokens ? 150000 : 90000;
      if (silence <= limit) return;
      stopWatchdog();
      live = false;
      try {
        es.close();
      } catch { }
      // FIX 10: Do NOT treat watchdog timeout as onComplete()!
      listeners.onError('Server response timed out. Stream may be incomplete.');
    }, 5000);

    // 1. Event: delta -> Payload: {"text": "..."}
    es.addEventListener('delta', (event: any) => {
      if (!live || cancelCalled || !event?.data) return;
      bump();
      try {
        const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        const text = parsed?.text ?? parsed?.content ?? parsed?.delta;
        if (typeof text === 'string' && text.length > 0) {
          hasReceivedTokens = true;
          listeners.onToken(text);
        }
      } catch {
        if (typeof event.data === 'string' && event.data.length > 0) {
          hasReceivedTokens = true;
          listeners.onToken(event.data);
        }
      }
    });

    // 2. Event: sources -> Payload: {"sources": [{"original_filename": "doc.pdf", "document_id": "..."}], "confidence": {...}}
    es.addEventListener('sources', (event: any) => {
      if (!live || cancelCalled || !event?.data) return;
      bump();
      try {
        const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        const sources = parsed?.sources;
        const confidence = parsed?.confidence ?? parsed?.grounding_confidence;
        if (Array.isArray(sources)) {
          listeners.onSources?.(sources, confidence);
        }
      } catch (err) {
        console.log('[SSE] Could not parse sources event payload');
      }
    });

    // 3. Event: done -> Payload: {"session_id": "string"}
    es.addEventListener('done', (event: any) => {
      if (!live || cancelCalled) return;
      live = false;
      bump();
      stopWatchdog();
      try {
        let finalSessionId = '';
        if (event?.data) {
          const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          finalSessionId = parsed?.session_id ?? '';
        }
        if (finalSessionId) {
          listeners.onDone?.(finalSessionId);
        }
      } catch (err) {
        console.log('[SSE] Could not parse done event payload');
      }
      listeners.onComplete?.();
      es.close();
    });

    // 4. Event: message fallback (only process if event type is un-named 'message')
    es.addEventListener('message', (event: any) => {
      if (!live || cancelCalled || !event?.data) return;
      if (event?.type && event.type !== 'message') return; // Skip events already handled by 'delta'/'sources'/'done'
      bump();
      if (event.data === '[DONE]' || event.data === 'done') {
        live = false;
        listeners.onComplete?.();
        es.close();
        return;
      }
      try {
        const parsed = JSON.parse(event.data);
        if (parsed?.text) {
          hasReceivedTokens = true;
          listeners.onToken(parsed.text);
        }
        if (Array.isArray(parsed?.sources)) {
          listeners.onSources?.(parsed.sources, parsed?.confidence ?? parsed?.grounding_confidence);
        }
        if (parsed?.session_id) {
          listeners.onDone?.(parsed.session_id);
        }
      } catch {
        hasReceivedTokens = true;
        listeners.onToken(event.data);
      }
    });

    // 5. Event: error
    es.addEventListener('error', (event: any) => {
      if (!live || cancelCalled) {
        try { es.close(); } catch { }
        return;
      }

      const isDocMissing =
        isDocumentRag && /not found/i.test(extractErrMsg(event));
      if (__DEV__) {
        console.log(
          '[SSE][ERR-DUMP]',
          JSON.stringify({
            data: (event as any)?.data ?? null,
            message: (event as any)?.message ?? null,
            xhrStatus: (event as any)?.xhrStatus ?? null,
            type: (event as any)?.type ?? null,
          }),
        );
      }
      if (isDocMissing) {
        stopWatchdog();
        try {
          es.close();
        } catch { }
        void selfHealAndRetry();
        return;
      }

      live = false;
      stopWatchdog();
      es.close();

      // FIX 10: Stream interrupted or dropped — DO NOT call onComplete()!
      const xhrStatus = Number(event?.xhrStatus ?? 0);
      if (xhrStatus === 401 || xhrStatus === 403) {
        listeners.onError(STREAM_AUTH_ERROR);
        return;
      }

      const errMsg = extractErrMsg(event);
      listeners.onError(
        errMsg || (hasReceivedTokens ? 'Stream interrupted. Response may be incomplete.' : 'Server connection failed. Ensure the server is online.')
      );
    });

    // 6. Event: close (connection closed cleanly by server or network layer)
    es.addEventListener('close', () => {
      if (!live || cancelCalled) return;
      live = false;
      stopWatchdog();
      try {
        es.close();
      } catch { }
      if (hasReceivedTokens) {
        listeners.onComplete?.();
      } else {
        listeners.onError('Connection closed before response was received. Please try again.');
      }
    });

    return {
      cancel: () => {
        cancelCalled = true;
        live = false;
        stopWatchdog();
        try {
          es.close();
        } catch { }
        try {
          activeRetryEs?.close();
        } catch { }
      },
    };
  } catch (streamErr) {
    console.warn('[SSE] Failed to establish stream:', streamErr);
    const msg = streamErr instanceof Error ? streamErr.message : 'Failed to connect to chat server';
    listeners.onError(msg);
    return { cancel: () => { } };
  }
}

/** REST request for chat hitting FastAPI unified or dedicated document endpoint. */
export async function sendChatMessage(
  conversationId: string | null,
  message: string,
  _mode?: ChatMode | string | null,
  documentOrWorkspaceId?: string | null,
  isDocument = false,
): Promise<ChatResponse> {
  if (isDocument && documentOrWorkspaceId) {
    // Dedicated document RAG endpoint (REST, non-streaming)
    const docRes = await apiClient.post<ApiResponse<ChatResponse> | ChatResponse>(
      ENDPOINTS.chat.streamDocument(documentOrWorkspaceId),
      { question: message.trim(), stream: false },
    );
    const docData: any = (docRes.data as any)?.data ?? docRes.data;
    return {
      session_id: conversationId ?? '',
      response: docData?.answer ?? docData?.response ?? docData?.text ?? '',
      uses_rag: Boolean(docData?.uses_rag || (docData?.sources && docData.sources.length > 0)),
      sources: (docData?.sources ?? []).map((s: any) => ({ ...s })),
      confidence: docData?.confidence ?? docData?.confidence_info,
    };
  }

  const payload: ChatRequest = {
    message: message.trim(),
    stream: false,
    ...(conversationId ? { session_id: conversationId } : {}),
    ...(documentOrWorkspaceId ? { workspace_id: documentOrWorkspaceId } : {}),
  };


  const res = await apiClient.post<ApiResponse<ChatResponse> | ChatResponse>(
    ENDPOINTS.chat.unified,
    payload,
  );

  const data: any = (res.data as any)?.data ?? res.data;
  return {
    session_id: data?.session_id ?? conversationId ?? '',
    response: data?.response ?? data?.text ?? data?.answer ?? '',
    uses_rag: Boolean(data?.uses_rag || (data?.sources && data.sources.length > 0)),
    sources: (data?.sources ?? []).map((s: any) => ({ ...s })),
    confidence: data?.confidence ?? data?.confidence_info,
  };
}

export const ConversationApi = {
  async getAll(): Promise<ConversationInfo[]> {
    try {
      const res = await apiClient.get<ApiResponse<ConversationInfo[]>>(ENDPOINTS.chat.sessions);
      return (res.data as any)?.data ?? res.data;
    } catch (err) {
      if (isNetworkError(err)) return [];
      throw err;
    }
  },
  async delete(id: string): Promise<void> {
    const res = await apiClient.delete<ApiResponse<{ success: boolean }>>(
      `${ENDPOINTS.chat.sessions}/${id}`,
    );
    const data = (res.data as any)?.data ?? res.data;
    void data;
  },
};
