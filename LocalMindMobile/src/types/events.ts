/** Domain types for chat streaming, auth state and misc shared UI types. */

export enum ChatMode {
  AUTO = 'auto',
  FAST = 'fast',
  DEEP = 'deep',
  RAG = 'rag',
}

/** Maps a client mode to the backend chat mode (Android `mapToBackendChatMode`). */
export function mapToBackendChatMode(mode: ChatMode | string | null | undefined): string {
  if (!mode) return 'auto';
  const lower = String(mode).toLowerCase();
  if (lower.includes('fast')) return 'fast';
  if (lower.includes('deep')) return 'deep';
  return 'auto';
}

export interface ConfidenceInfo {
  score: number;
  percentage: string;
  level: 'high' | 'moderate' | 'low';
  label: string;
}

export interface SourceItem {
  document_id?: string;
  original_filename: string;
  score?: number;
  content?: string;
  page?: number;
  url?: string;
  domain?: string;
  snippet?: string;
  source?: string;
}


/** A chat message as rendered in the UI (mirrors `ChatMessage`). */
export interface ChatMessage {
  id: string;
  dbId?: number;
  message: string;
  isUser: boolean;
  timestamp: number;
  isLoading: boolean;
  isError?: boolean;
  isWelcome?: boolean;
  sources?: SourceItem[];
  confidence?: ConfidenceInfo;
}

export enum ChatState {
  IDLE = 'IDLE',
  CONNECTING = 'CONNECTING',
  GENERATING = 'GENERATING',
  COMPLETED = 'COMPLETED',
  STOPPED = 'STOPPED',
  ERROR = 'ERROR',
}

/** Auth/session state. */
export type AuthStatus = 'unknown' | 'unauthenticated' | 'authenticated';

/** Upload lifecycle for a file (Android parity: UPLOADED/PROCESSING/ANALYZED/FAILED). */
export type FileStatus = 'UPLOADED' | 'UPLOADING' | 'PROCESSING' | 'ANALYZED' | 'FAILED';

export type ThemePreference = 'system' | 'light' | 'dark';
