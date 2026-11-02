/**
 * AI Research & Deep Comparison API service — 100% Server-driven via backend endpoints.
 */
import {apiClient} from './client';
import {ENDPOINTS} from '../constants/endpoints';
import type {ApiResponse} from '../types/api';
import type {ResearchCompareResponse, ResearchResponse} from '../types/api-models';

export const AiApi = {
  async runResearch(
    query: string,
    depth: 'quick' | 'comprehensive' | 'deep' | number = 'comprehensive',
  ): Promise<ResearchResponse> {
    const res = await apiClient.post<ApiResponse<ResearchResponse>>(ENDPOINTS.ai.research, {
      query,
      depth,
    });
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'AI Research execution failed');
    }
    return res.data.data;
  },

  async compareKnowledge(docId: string, topic: string): Promise<ResearchCompareResponse> {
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
  },
};
