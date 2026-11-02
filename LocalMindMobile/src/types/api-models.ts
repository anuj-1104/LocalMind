/**
 * Secondary API DTOs (research, data, search, tasks, monitoring, etc.)
 * Separate file to keep individual sources small and reviewable.
 */

import type {DocumentSource} from './api';

export interface ResearchResponse {
  job_id: string;
  query: string;
  status: string;
  executive_summary: string;
  detailed_report: string;
  key_findings: string[];
  sources: ResearchSource[];
  conflicting_viewpoints: string[];
  progress: number;
}

export interface ResearchSource {
  title: string;
  url: string;
  domain: string;
  key_takeaway: string;
  authority_score: number;
}

export interface ResearchCompareResponse {
  document_id: string;
  focus_topic: string;
  overall_status: string;
  local_summary: string;
  live_web_summary: string;
  discrepancies: string[];
  recommendations: string[];
  web_sources: Array<Record<string, unknown>>;
}

export interface DataAnalyzeResponse {
  document_id: string;
  filename: string;
  summary_insights: string;
  total_rows: number;
  total_columns: number;
  columns: DataColumnInfo[];
  missing_data_percentage: number;
  correlations: Record<string, Record<string, number>>;
}

export interface DataColumnInfo {
  name: string;
  dtype: string;
  null_count: number;
  unique_count: number;
  min_value?: unknown;
  max_value?: unknown;
  mean_value?: unknown;
  sample_values: unknown[];
}

export interface DataQueryResponse {
  document_id: string;
  query: string;
  answer: string;
  computed_result: Record<string, unknown>;
  columns_referenced: string[];
  rows_analyzed: number;
}

export interface SearchResponse {
  query: string;
  total_results: number;
  results: SearchResult[];
  search_time_ms: number;
}

export interface SearchResult {
  chunk_id: string;
  document_id: string;
  document_name: string;
  file_type: string;
  text_preview: string;
  chunk_index: number;
  score: number;
}

export interface VectorStats {
  total_indices_on_disk: number;
  cached_indices: number;
  cached_vectors_count: number;
  vector_dimension: number;
  storage_size_bytes: number;
  storage_size_mb: number;
  metric_type: string;
}

export interface TranscriptionResponse {
  text: string;
  language: string;
  duration_seconds: number;
}

export interface TaskInfo {
  task_id: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  ai_recommendation: string;
  due_date: string;
}

export interface ServerMetrics {
  cpu_percent: number;
  ram_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  disk_percent: number;
  uptime_seconds: number;
  active_requests: number;
}

export interface DiagnosticsResponse {
  overall_status: string;
  checked_at: string;
  subsystems: SubsystemDiagnostic[];
  environment: Record<string, unknown>;
}

export interface SubsystemDiagnostic {
  name: string;
  status: string;
  latency_ms: number;
}

export interface SnapshotInfo {
  snapshot_id: string;
  created_at: string;
  checksum: string;
  total_documents: number;
  vector_chunks: number;
}

export interface ModelManagementResponse {
  active_model: string;
  installed_models: ModelInfo[];
}

export interface ModelInfo {
  name: string;
  parameter_size: string;
  quantization_level: string;
  size_gb: number;
}

export interface WorkspaceInfo {
  id?: string;
  _id?: string;
  name: string;
  description: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  document_ids: string[];
  total_chunks: number;
}

/** Resolves the id across Mongo style `_id`/`id` (Android parity). */
export function resolveWorkspaceId(w: WorkspaceInfo): string {
  return w && w.id ? w.id : w ? (w._id ?? '') : '';
}

export interface AgentRunResponse {
  agent: string;
  answer: string;
  metrics: Record<string, unknown>;
  anomalies: string[];
  recommendations: string[];
}

export interface VoiceNoteData {
  transcription: string;
  ai_summary: string;
  created_at: string;
}

// Re-export commonly used core types for convenience.
export type {DocumentSource};
