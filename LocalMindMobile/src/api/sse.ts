/**
 * Server-Sent Events streaming for chat / document-QA / workspace chat.
 * Robust parser supporting the exact backend event protocol:
 *  - event: delta   -> data: {"text": "..."}
 *  - event: sources -> data: {"sources": [{"document_id": "...", "original_filename": "..."}]}
 *  - event: done    -> data: {}
 *  - event: error   -> data: {"detail": "..."}
 */
import EventSource from 'react-native-sse';
import {useSettingsStore} from '../store/settingsStore';
import {SecureStorage} from '../services/secureStorage';
import {ENDPOINTS} from '../constants/endpoints';
import {STREAM_CONFIG} from '../config/env';
import {resolveEmulatorUrl} from './client';
import type {SourceItem, ConfidenceInfo} from '../types/events';

export interface StreamListeners {
  onToken: (text: string) => void;
  onSources?: (sources: SourceItem[], confidence?: ConfidenceInfo) => void;
  onComplete?: () => void;
  onError: (message: string) => void;
}

export interface CancelHandle {
  cancel: () => void;
}

/** Canonical message for stream auth failures — propagated, never masked by offline fallbacks. */
export const STREAM_AUTH_ERROR = 'Session expired. Please sign in again to continue.';

export function isStreamAuthError(message: string): boolean {
  return message === STREAM_AUTH_ERROR;
}

function normalizedBase(): string {
  const base = useSettingsStore.getState().serverUrl;
  const resolved = resolveEmulatorUrl(base);
  return resolved.endsWith('/') ? resolved : `${resolved}/`;
}

/** Normalizes the payload a react-native-sse listener receives. */
function dataOf(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (raw && typeof raw === 'object') {
    if ('data' in raw) {
      const d = (raw as {data: unknown}).data;
      return typeof d === 'string' ? d : JSON.stringify(d);
    }
    if ('message' in raw && typeof (raw as any).message === 'string') {
      return (raw as any).message;
    }
  }
  return '';
}

/** Robust token extractor for any LLM backend streaming response. */
function extractToken(rawPayload: string): {
  token?: string;
  sources?: SourceItem[];
  confidence?: ConfidenceInfo;
  isDone?: boolean;
  error?: string;
} {
  const cleaned = rawPayload.replace(/^data:\s*/, '').trim();
  if (!cleaned) return {};
  if (cleaned === '[DONE]' || cleaned === 'done' || cleaned === 'DONE') {
    return {isDone: true};
  }
  try {
    const json = JSON.parse(cleaned);
    if (json === '[DONE]' || json?.done === true || json?.status === 'completed' || json?.event === 'done') {
      const extraToken = json?.text ?? json?.token ?? json?.content ?? json?.response ?? '';
      return {token: extraToken || undefined, isDone: true};
    }
    if (json?.error || json?.detail) {
      const err =
        typeof json.error === 'string'
          ? json.error
          : typeof json.detail === 'string'
          ? json.detail
          : JSON.stringify(json.error || json.detail);
      return {error: err};
    }
    if (Array.isArray(json?.sources)) {
      return {sources: json.sources, confidence: json.confidence ?? json.grounding_confidence};
    }
    const token =
      json?.text ?? json?.token ?? json?.content ?? json?.response ?? json?.answer ?? json?.delta ?? json?.chunk;
    if (typeof token === 'string') {
      return {token};
    }
    if (typeof json === 'string') {
      return {token: json};
    }
  } catch {
    // If not JSON, it's raw text chunk from the LLM stream!
    return {token: cleaned};
  }
  return {};
}

/**
 * Opens a streaming chat/document/workspace request. Async because the bearer
 * token is loaded from secure storage before the connection is established.
 */
export async function openStream(
  urlPath: string,
  body: Record<string, unknown>,
  listeners: StreamListeners,
  _workspaceMode = false,
): Promise<CancelHandle> {
  const token = await SecureStorage.getAccessToken();
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Content-Type': 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let live = true;
  let hasReceivedTokens = false;

  // ---- Stream watchdog --------------------------------------------------
  // react-native-sse fires NO event when a 2xx stream ends without an
  // explicit `event: done` (pollingInterval: 0 disables its reconnect poll).
  // This watchdog prevents the UI from hanging until the 5-minute timeout:
  // no first token within 20s, or mid-stream silence > 90s, ends the stream.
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
    const limit = hasReceivedTokens ? 150000 : 90000;
    if (silence <= limit) return;
    stopWatchdog();
    live = false;
    try {
      source.close();
    } catch {}
    if (hasReceivedTokens) {
      listeners.onComplete?.();
      return;
    }
    listeners.onError('The server stopped responding while streaming.');
  }, 5000);

  const source: any = new EventSource(urlPath, {
    headers,
    method: 'POST',
    body: JSON.stringify(body),
    pollingInterval: 0,
    timeoutBeforeConnection: 0,
    timeout: STREAM_CONFIG.readTimeoutMs,
  });

  const handleChunk = (raw: unknown) => {
    if (!live) return;
    bump();
    const payload = dataOf(raw);
    const {token: extracted, sources, confidence, isDone, error} = extractToken(payload);

    if (error) {
      stopWatchdog();
      listeners.onError(error);
      source.close();
      live = false;
      return;
    }

    if (sources && Array.isArray(sources)) {
      listeners.onSources?.(sources, confidence);
    }

    if (extracted) {
      hasReceivedTokens = true;
      listeners.onToken(extracted);
    }

    if (isDone) {
      listeners.onComplete?.();
      source.close();
      live = false;
    }
  };

  // 1. `event: delta` -> data: {"text": "..."}
  source.addEventListener('delta', handleChunk);

  // 2. `event: sources` -> data: {"sources": [...], "confidence": {...}}
  source.addEventListener('sources', (raw: any) => {
    if (!live) return;
    const payload = dataOf(raw);
    try {
      const json = JSON.parse(payload.replace(/^data:\s*/, '').trim());
      if (Array.isArray(json?.sources)) {
        listeners.onSources?.(json.sources, json.confidence ?? json.grounding_confidence);
      }
    } catch {}
  });

  // 3. `event: done` -> data: {}
  source.addEventListener('done', () => {
    if (!live) return;
    live = false;
    stopWatchdog();
    listeners.onComplete?.();
    source.close();
  });

  // 4. `event: message` (standard SSE fallback - ignore named events already handled)
  source.addEventListener('message', (raw: any) => {
    if (raw?.type && raw.type !== 'message') return;
    handleChunk(raw);
  });
  source.addEventListener('token', (raw: any) => {
    if (raw?.type && raw.type !== 'token') return;
    handleChunk(raw);
  });
  source.addEventListener('chunk', (raw: any) => {
    if (raw?.type && raw.type !== 'chunk') return;
    handleChunk(raw);
  });

  source.addEventListener('close', () => {
    if (!live) return;
    live = false;
    stopWatchdog();
    try {
      source.close();
    } catch {}
    listeners.onComplete?.();
  });

  source.addEventListener('error', (raw: any) => {
    if (!live) return;
    live = false;
    stopWatchdog();
    source.close();
    // If we already received tokens before connection closed normally, treat as completion
    if (hasReceivedTokens) {
      listeners.onComplete?.();
      return;
    }
    // Auth failures must surface so the user can re-login instead of being
    // silently switched to the offline engine.
    const status = Number(raw?.xhrStatus ?? 0);
    if (status === 401 || status === 403) {
      listeners.onError(STREAM_AUTH_ERROR);
      return;
    }
    if (raw?.type === 'timeout') {
      listeners.onError('The server stopped responding while streaming.');
      return;
    }
    const payload = dataOf(raw);
    if (payload && typeof payload === 'string' && !payload.includes('[object Object]')) {
      try {
        const json = JSON.parse(payload.replace(/^data:\s*/, '').trim());
        if (json?.detail || json?.error || json?.message) {
          listeners.onError(String(json.detail || json.error || json.message));
          return;
        }
      } catch {}
      listeners.onError(payload);
    } else {
      listeners.onError('Connection lost while streaming response.');
    }
  });

  return {
    cancel: () => {
      live = false;
      stopWatchdog();
      source.close();
    },
  };
}

export function streamUrl(relative: string): string {
  return `${normalizedBase()}${relative}`;
}

export function openDocumentStream(
  documentId: string,
  question: string,
  listeners: StreamListeners,
): Promise<CancelHandle> {
  return openStream(streamUrl(ENDPOINTS.chat.streamDocument(documentId)), {question, stream: true}, listeners, false);
}

export function openChatStream(
  sessionId: string | null,
  message: string,
  listeners: StreamListeners,
): Promise<CancelHandle> {
  return openStream(
    streamUrl(ENDPOINTS.chat.stream),
    {session_id: sessionId, message, workspace_id: null, stream: true},
    listeners,
    false,
  );
}

export function openWorkspaceStream(
  workspaceId: string,
  question: string,
  documentIds: string[],
  listeners: StreamListeners,
): Promise<CancelHandle> {
  const body: Record<string, unknown> = {question, stream: true};
  if (documentIds && documentIds.length > 0) {
    body.document_ids = documentIds;
  }
  return openStream(
    streamUrl(ENDPOINTS.chat.streamWorkspace(workspaceId)),
    body,
    listeners,
    true,
  );
}
