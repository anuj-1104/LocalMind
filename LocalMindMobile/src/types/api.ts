/**
 * Shared API DTOs mirroring the Android `LocalMindApiService` model classes.
 * Field names are kept identical to the backend JSON (snake_case).
 */

import type {ConfidenceInfo} from './events';

export interface ApiError {
  code?: string;
  message?: string;
}

/** Generic API envelope returned by every backend endpoint. */
export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  message: string | null;
  error?: ApiError | null;
  request_id?: string | null;
}

export interface User {
  id: string;
  email: string;
  name?: string;
  full_name?: string;
  display_name?: string;
  username?: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  user?: User;
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
}

export interface ChatRequest {
  session_id?: string | null;
  message: string;
  workspace_id?: string | null;
}

export interface ChatResponse {
  session_id: string;
  response: string;
  uses_rag: boolean;
  sources: Array<Record<string, unknown>>;
  confidence?: ConfidenceInfo;
}

export interface ConversationInfo {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  user_id: string;
}

export interface ChatMessageDetail {
  id: string;
  session_id: string;
  role: string;
  content: string;
  created_at: string;
}

export interface DocumentSource {
  document_id?: string;
  document_name?: string;
  text_preview?: string;
  chunk_index?: number;
  score?: number;
}

export interface AskDocumentRequest {
  question: string;
  top_k: number;
  similarity_threshold: number;
}

export interface AskDocumentResponse {
  document_id: string;
  question: string;
  answer: string;
  model: string;
  sources: DocumentSource[];
  confidence: number;
  grounded: boolean;
}

export interface DocumentInfo {
  id?: string;
  document_id?: string;
  workspace_id?: string;
  original_filename?: string;
  file_type?: string;
  status?: string;
  summary?: string;
  created_at?: string;
  progress?: number;
  total_pages?: number;
  total_chunks?: number;
  file_size?: number;
  file_size_bytes?: number;
  size?: number;
}

export interface DocumentUploadResponse {
  document_id: string;
  original_filename: string;
  safe_filename: string;
  file_type: string;
  checksum: string;
  status: string;
  status_message: string;
  file_size_bytes: number;
  progress: number;
  total_pages: number;
  total_chunks: number;
}

export interface DocumentStatus {
  document_id: string;
  status: string;
  status_message: string;
  progress: number;
  total_chunks: number;
}

export interface AiQueryRequest {
  message: string;
  mode?: string;
  document_ids?: string[];
  allow_groq?: boolean;
  allow_web?: boolean;
  allow_document_external_processing?: boolean;
}

export interface AiQueryResponse {
  answer: string;
  processing_mode: string;
  agent_used: string;
  model_used: string;
  internet_used: boolean;
  groq_used: boolean;
  external_data_shared: boolean;
  document_sources: DocumentSource[];
  web_sources: Array<Record<string, unknown>>;
  confidence: number;
  response_time_ms: number;
}

export interface DocumentCompareResponse {
  topic: string;
  summary: string;
  documents_compared: string[];
  differences: string[];
}

export interface EntityInfo {
  name: string;
  category: string;
  frequency: number;
}

export interface EntityExtractionResponse {
  document_id: string;
  total_entities_found: number;
  detected_pii_warning: boolean;
  entities: EntityInfo[];
}

export interface TableInfo {
  table_index: number;
  headers: string[];
  rows: string[][];
}

export interface TableExtractionResponse {
  document_id: string;
  total_tables: number;
  tables: TableInfo[];
}

export interface DocumentExportResponse {
  document_id: string;
  filename: string;
  file_type: string;
  summary?: string;
  markdown_content: string;
  exported_at: string;
  total_pages?: number;
  total_chunks?: number;
  key_topics?: string[];
}
