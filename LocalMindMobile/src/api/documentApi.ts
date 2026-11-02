import { Linking } from 'react-native';
import RNFS from 'react-native-fs';
import { apiClient, unwrap, resolveEmulatorUrl, isNetworkError, isEndpointMissing } from './client';
import { ENDPOINTS } from '../constants/endpoints';
import { ANALYSIS, DEFAULT_USER_ID } from '../constants/storage';
import { ChunkRepository } from '../services/localDb';
import { SecureStorage } from '../services/secureStorage';
import { useSettingsStore } from '../store/settingsStore';
import { showLocalNotification } from '../services/notificationService';
import type {
  ApiResponse,
  AskDocumentRequest,
  AskDocumentResponse,
  DocumentCompareResponse,
  DocumentInfo,
  DocumentStatus,
  DocumentUploadResponse,
  EntityExtractionResponse,
  DocumentExportResponse,
  TableExtractionResponse,
} from '../types/api';

export class UploadCancelledError extends Error {
  constructor() {
    super('Upload cancelled');
    this.name = 'UploadCancelledError';
  }
}

export const DocumentApi = {
  async getAll(): Promise<DocumentInfo[]> {
    const res = await apiClient.get<ApiResponse<DocumentInfo[]>>(ENDPOINTS.documents.list);
    return unwrap(res);
  },

  /**
   * Pulls the server's processed chunks (FAISS index output) for a document and
   * caches them in the mobile chunk store, so on-device offline RAG can answer
   * questions about this document without the server (offline document intelligence).
   * Idempotent: replaces existing local chunks.
   */
  async syncChunksToLocal(backendId: string, localFileId: number): Promise<number> {
    try {
      const res = await apiClient.get<ApiResponse<any[]>>(ENDPOINTS.documents.chunks(backendId));
      const chunks = unwrap(res) || [];
      if (!Array.isArray(chunks) || chunks.length === 0) return 0;
      await ChunkRepository.deleteByFile(localFileId, DEFAULT_USER_ID);
      const rows = chunks
        .map((c: any, idx: number) => ({
          fileId: localFileId,
          userId: DEFAULT_USER_ID,
          chunkIndex: typeof c?.chunk_index === 'number' ? c.chunk_index : idx,
          content: String(c?.text ?? c?.content ?? ''),
          pageNumber:
            typeof c?.page_number === 'number' ? c.page_number : Math.floor(idx / 3) + 1,
        }))
        .filter(r => r.content.trim().length > 0);
      if (rows.length === 0) return 0;
      await ChunkRepository.insertChunks(rows);
      return rows.length;
    } catch (err) {
      // Offline or endpoint missing — silent; sync re-runs on the next readiness poll
      if (isNetworkError(err) || isEndpointMissing(err)) return 0;
      throw err;
    }
  },

  /** Multipart upload with auto-generated boundary and URI normalization. */
  async upload(
    localPath: string,
    name: string,
    onProgress?: (progress: number) => void,
    workspaceId?: string,
  ): Promise<DocumentUploadResponse> {
    const uri =
      localPath.startsWith('content://') || localPath.startsWith('file://')
        ? localPath
        : `file://${localPath}`;

    const ext = name.split('.').pop()?.toLowerCase() || '';
    let mimeType = 'application/octet-stream';
    if (ext === 'pdf') mimeType = 'application/pdf';
    else if (ext === 'docx') mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    else if (ext === 'txt') mimeType = 'text/plain';
    else if (ext === 'csv') mimeType = 'text/csv';
    else if (ext === 'md') mimeType = 'text/markdown';

    const form = new FormData();
    form.append('file', {
      uri,
      name,
      type: mimeType,
    } as unknown as Blob);

    if (workspaceId) {
      form.append('workspace_id', workspaceId);
    }

    const res = await apiClient.post<ApiResponse<DocumentUploadResponse>>(
      ENDPOINTS.documents.upload,
      form,
      {
        onUploadProgress: e => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        },
      },
    );

    const data = unwrap(res);
    if (!data.document_id && (data as any).id) {
      data.document_id = (data as any).id;
    }
    return data;
  },

  async getStatus(id: string): Promise<DocumentStatus> {
    const res = await apiClient.get<ApiResponse<DocumentStatus>>(ENDPOINTS.documents.status(id));
    const data = unwrap(res);
    if (!data.document_id && (data as any).id) {
      data.document_id = (data as any).id;
    }
    return data;
  },

  async getViewUrl(documentId: string): Promise<string> {
    let baseUrl = useSettingsStore.getState().serverUrl.replace(/\/+$/, '');
    baseUrl = resolveEmulatorUrl(baseUrl);
    const token = await SecureStorage.getAccessToken();
    const endpoint = ENDPOINTS.documents.view(documentId);
    return token ? `${baseUrl}/${endpoint}?token=${encodeURIComponent(token)}` : `${baseUrl}/${endpoint}`;
  },

  async getDownloadUrl(documentId: string): Promise<string> {
    let baseUrl = useSettingsStore.getState().serverUrl.replace(/\/+$/, '');
    baseUrl = resolveEmulatorUrl(baseUrl);
    const token = await SecureStorage.getAccessToken();
    const endpoint = ENDPOINTS.documents.download(documentId);
    return token ? `${baseUrl}/${endpoint}?token=${encodeURIComponent(token)}` : `${baseUrl}/${endpoint}`;
  },

  async viewDocument(documentId: string, filename?: string): Promise<void> {
    try {
      const url = await this.getViewUrl(documentId);
      await Linking.openURL(url);
    } catch {
      showLocalNotification('Open Document', `Could not open ${filename || 'file'} in browser.`, 'ERROR');
    }
  },

  async downloadFile(
    documentId: string,
    filename: string,
    onProgress?: (progress: number) => void,
  ): Promise<string> {
    const fromUrl = await this.getDownloadUrl(documentId);
    const token = await SecureStorage.getAccessToken();

    const targetDir = RNFS.DownloadDirectoryPath || RNFS.DocumentDirectoryPath;
    const destPath = `${targetDir}/${filename}`;

    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const downloadResult = await RNFS.downloadFile({
      fromUrl,
      toFile: destPath,
      headers,
      progress: res => {
        if (res.contentLength > 0 && onProgress) {
          const p = Math.round((res.bytesWritten / res.contentLength) * 100);
          onProgress(p);
        }
      },
    }).promise;

    if (downloadResult.statusCode >= 200 && downloadResult.statusCode < 300) {
      showLocalNotification('Download Complete', `${filename} saved to Downloads.`, 'SUCCESS');
      return destPath;
    } else {
      throw new Error(`Download failed with HTTP ${downloadResult.statusCode}`);
    }
  },

  /** Fetches a private copy into the app cache for in-app preview (not a user-facing save). */
  async downloadToCache(documentId: string, filename: string): Promise<string> {
    const fromUrl = await this.getDownloadUrl(documentId);
    const token = await SecureStorage.getAccessToken();
    const targetDir = RNFS.CachesDirectoryPath || RNFS.DocumentDirectoryPath;
    const safeName = filename.replace(/[^\w.-]+/g, '_');
    const destPath = `${targetDir}/${Date.now()}_${safeName}`;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const downloadResult = await RNFS.downloadFile({fromUrl, toFile: destPath, headers}).promise;
    if (downloadResult.statusCode >= 200 && downloadResult.statusCode < 300) {
      return destPath;
    }
    throw new Error(`Download failed with HTTP ${downloadResult.statusCode}`);
  },

  async askQuestion(id: string, question: string): Promise<AskDocumentResponse> {
    const req: AskDocumentRequest = {
      question,
      top_k: ANALYSIS.askTopK,
      similarity_threshold: ANALYSIS.askThreshold,
    };
    const res = await apiClient.post<ApiResponse<AskDocumentResponse>>(
      ENDPOINTS.documents.ask(id),
      req,
    );
    return unwrap(res);
  },

  async summarizeDocument(id: string): Promise<{ summary?: string; document_id?: string; [key: string]: any }> {
    const res = await apiClient.post<ApiResponse<any>>(
      ENDPOINTS.documents.summarize(id),
      {},
    );
    return unwrap(res);
  },

  async compare(documentIds: string[], topic: string): Promise<DocumentCompareResponse> {
    const res = await apiClient.post<ApiResponse<DocumentCompareResponse>>(
      ENDPOINTS.documents.compare,
      { document_ids: documentIds, comparison_topic: topic },
    );
    return unwrap(res);
  },

  async extractEntities(id: string): Promise<EntityExtractionResponse> {
    const res = await apiClient.post<ApiResponse<EntityExtractionResponse>>(
      ENDPOINTS.documents.extractEntities(id),
    );
    return unwrap(res);
  },

  async extractTables(id: string): Promise<TableExtractionResponse> {
    const res = await apiClient.post<ApiResponse<TableExtractionResponse>>(
      ENDPOINTS.documents.extractTables(id),
    );
    return unwrap(res);
  },

  async export(id: string): Promise<DocumentExportResponse> {
    const res = await apiClient.get<ApiResponse<DocumentExportResponse>>(ENDPOINTS.documents.export(id));
    return unwrap(res);
  },

  async getFlashcards(
    id: string,
    count: number = 5,
    topic?: string,
  ): Promise<{ flashcards: Array<{ id: string; front: string; back: string; difficulty: string }> }> {
    const payload: { count: number; topic?: string } = { count };
    if (topic && topic.trim()) payload.topic = topic.trim();
    const res = await apiClient.post<ApiResponse<any>>(
      ENDPOINTS.documents.flashcards(id),
      payload,
    );
    return unwrap(res);
  },

  async getQuiz(id: string, count: number = 5, topic?: string): Promise<any> {
    const payload: { count: number; topic?: string } = { count };
    if (topic && topic.trim()) payload.topic = topic.trim();
    const res = await apiClient.post<ApiResponse<any>>(
      ENDPOINTS.documents.quiz(id),
      payload,
    );
    return unwrap(res);
  },

  async delete(id: string): Promise<void> {
    const res = await apiClient.delete<ApiResponse<Record<string, unknown>>>(
      ENDPOINTS.documents.delete(id),
    );
    unwrap(res);
  },
};
