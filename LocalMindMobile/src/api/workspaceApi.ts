/** Workspaces API module — 100% Server-driven with offline viewing cache. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient, unwrap } from './client';
import { openWorkspaceStream, type StreamListeners } from './sse';
import { ENDPOINTS } from '../constants/endpoints';
import { isNetworkError, isOfflineSession } from '../services/offlineFallback';
import type { ApiResponse, DocumentInfo } from '../types/api';
import type { WorkspaceInfo } from '../types/api-models';

export interface WorkspaceStreamHandle {
  cancel: () => void;
}

const WS_CACHE_KEY = '@localmind_workspaces_cache';

export const WorkspaceApi = {
  /** Loads the persisted workspace list from the on-device cache. */
  async loadWorkspaceCache(): Promise<WorkspaceInfo[]> {
    const cached = await AsyncStorage.getItem(WS_CACHE_KEY).catch(() => null);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch { }
    }
    return [];
  },

  async getAll(): Promise<WorkspaceInfo[]> {
    if (await isOfflineSession()) {
      return this.loadWorkspaceCache();
    }
    try {
      const res = await apiClient.get<ApiResponse<WorkspaceInfo[]>>(ENDPOINTS.workspaces.list);
      const data = unwrap(res);
      if (Array.isArray(data)) {
        await AsyncStorage.setItem(WS_CACHE_KEY, JSON.stringify(data)).catch(() => { });
        return data;
      }
    } catch {
      // Return cached list if network is down
    }

    return this.loadWorkspaceCache();
  },

  async get(id: string): Promise<WorkspaceInfo> {
    try {
      const res = await apiClient.get<ApiResponse<WorkspaceInfo>>(ENDPOINTS.workspaces.get(id));
      return unwrap(res);
    } catch {
      const all = await this.getAll();
      const found = all.find(w => (w.id || (w as any)._id) === id);
      if (found) return found;
      throw new Error(`Workspace ${id} not found`);
    }
  },

  async create(name: string, description: string, documentIds: string[]): Promise<WorkspaceInfo> {
    const createOfflineWorkspace = async (): Promise<WorkspaceInfo> => {
      const now = new Date().toISOString();
      const created: WorkspaceInfo = {
        id: `local_ws_${Date.now()}`,
        name,
        description,
        user_id: 'offline_user_1',
        document_ids: documentIds,
        total_chunks: 0,
        created_at: now,
        updated_at: now,
      };
      const current = await this.loadWorkspaceCache();
      current.unshift(created);
      await AsyncStorage.setItem(WS_CACHE_KEY, JSON.stringify(current)).catch(() => { });
      return created;
    };

    if (await isOfflineSession()) {
      return createOfflineWorkspace();
    }
    try {
      const res = await apiClient.post<ApiResponse<WorkspaceInfo>>(ENDPOINTS.workspaces.create, {
        name,
        description,
        document_ids: documentIds,
      });
      const created = unwrap(res);
      const current = await this.loadWorkspaceCache();
      current.unshift(created);
      await AsyncStorage.setItem(WS_CACHE_KEY, JSON.stringify(current)).catch(() => { });
      return created;
    } catch (err) {
      if (isNetworkError(err)) {
        return createOfflineWorkspace();
      }
      throw err;
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const res = await apiClient.delete<ApiResponse<Record<string, unknown>>>(
        ENDPOINTS.workspaces.delete(id),
      );
      unwrap(res);
    } catch { }
    const current = await this.loadWorkspaceCache();
    const filtered = current.filter(w => (w.id || (w as any)._id) !== id);
    await AsyncStorage.setItem(WS_CACHE_KEY, JSON.stringify(filtered)).catch(() => { });
  },

  /** Persists a mutation of a workspace to the local viewing cache. */
  async updateWorkspaceCache(ws: WorkspaceInfo): Promise<WorkspaceInfo> {
    const all = await this.loadWorkspaceCache();
    const idx = all.findIndex(w => (w.id || (w as any)._id) === (ws.id || (ws as any)._id));
    if (idx >= 0) { all[idx] = ws; } else { all.unshift(ws); }
    await AsyncStorage.setItem(WS_CACHE_KEY, JSON.stringify(all)).catch(() => { });
    return ws;
  },

  async attachDocument(id: string, docId: string): Promise<WorkspaceInfo> {
    const res = await apiClient.post<ApiResponse<WorkspaceInfo>>(
      ENDPOINTS.workspaces.attachDocument(id, docId),
    );
    const updated = unwrap(res);
    if (updated && (updated.id || (updated as any)._id)) {
      await this.updateWorkspaceCache(updated);
      return updated;
    }
    return this.get(id);
  },

  async detachDocument(id: string, docId: string): Promise<WorkspaceInfo> {
    const res = await apiClient.delete<ApiResponse<WorkspaceInfo>>(
      ENDPOINTS.workspaces.detachDocument(id, docId),
    );
    const updated = unwrap(res);
    if (updated && (updated.id || (updated as any)._id)) {
      await this.updateWorkspaceCache(updated);
      return updated;
    }
    return this.get(id);
  },

  async getDocuments(workspaceId: string): Promise<DocumentInfo[]> {
    try {
      const res = await apiClient.get<ApiResponse<DocumentInfo[]>>(
        ENDPOINTS.workspaces.documents(workspaceId),
      );
      return unwrap(res) || [];
    } catch {
      return [];
    }
  },

  async streamChat(
    workspaceId: string,
    question: string,
    documentIds: string[],
    listeners: StreamListeners,
  ): Promise<WorkspaceStreamHandle> {
    try {
      const handle = await openWorkspaceStream(workspaceId, question, documentIds, listeners);
      return handle;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workspace chat stream failed';
      listeners.onError(msg);
      return { cancel: () => {} };
    }
  },

  async summarize(workspaceId: string): Promise<string> {
    try {
      const res = await apiClient.post<ApiResponse<{ summary: string } | string>>(
        ENDPOINTS.workspaces.summarize(workspaceId),
      );
      const data = unwrap(res);
      if (typeof data === 'string') return data;
      if (data && typeof (data as any).summary === 'string') return (data as any).summary;
    } catch { }
    return 'Summary not available. Connect to LocalMind server for multi-document synthesis.';
  },

  async getFlashcards(
    workspaceId: string,
    count: number = 5,
    topic?: string,
  ): Promise<{ flashcards: Array<{ id: string; front: string; back: string; difficulty: string }> }> {
    const payload: { count: number; topic?: string } = { count };
    if (topic && topic.trim()) payload.topic = topic.trim();
    const res = await apiClient.post<ApiResponse<any>>(
      ENDPOINTS.workspaces.flashcards(workspaceId),
      payload,
    );
    return unwrap(res);
  },

  async getQuiz(
    workspaceId: string,
    count: number = 5,
    topic?: string,
  ): Promise<any> {
    const payload: { count: number; topic?: string } = { count };
    if (topic && topic.trim()) payload.topic = topic.trim();
    const res = await apiClient.post<ApiResponse<any>>(
      ENDPOINTS.workspaces.quiz(workspaceId),
      payload,
    );
    return unwrap(res);
  },

  async getStudyGuide(workspaceId: string): Promise<any> {
    const res = await apiClient.post<ApiResponse<any>>(
      ENDPOINTS.workspaces.studyGuide(workspaceId),
    );
    return unwrap(res);
  },
};

