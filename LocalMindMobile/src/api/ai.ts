/**
 * AI Research & Deep Comparison API service — 100% Server-driven via backend endpoints.
 */
import {apiClient} from './client';
import {ENDPOINTS} from '../constants/endpoints';
import {
  compareKnowledgeOffline,
  isNetworkError,
  isOfflineSession,
  researchOffline,
} from '../services/offlineFallback';
import type {ApiResponse} from '../types/api';
import type {ResearchCompareResponse, ResearchResponse} from '../types/api-models';

export const AiApi = {
  async runResearch(
    query: string,
    depth: 'quick' | 'comprehensive' | 'deep' | number = 'comprehensive',
  ): Promise<ResearchResponse> {
    if (await isOfflineSession()) {
      return researchOffline(query);
    }
    try {
      const res = await apiClient.post<ApiResponse<ResearchResponse>>(ENDPOINTS.ai.research, {
        query,
        depth,
      });
      if (!res.data.success || !res.data.data) {
        throw new Error(res.data.message || 'AI Research execution failed');
      }
      return res.data.data;
    } catch (err) {
      if (isNetworkError(err)) {
        return researchOffline(query);
      }
      throw err;
    }
  },

  async compareKnowledge(docId: string, topic: string): Promise<ResearchCompareResponse> {
    if (await isOfflineSession()) {
      return compareKnowledgeOffline(docId, topic);
    }
    try {
      const res = await apiClient.post<ApiResponse<ResearchCompareResponse>>(
        ENDPOINTS.ai.researchCompare,
        {
          document_id: docId,
          topic,
        },
      );
      if (!res.data.success || !res.data.data) {
        throw new Error(res.data.message || 'AI Knowledge comparison failed');
      }
      return res.data.data;
    } catch (err) {
      if (isNetworkError(err)) {
        return compareKnowledgeOffline(docId, topic);
      }
      throw err;
    }
  },
};
