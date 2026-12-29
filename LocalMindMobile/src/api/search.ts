/**
 * Search API service — 100% Server-driven via backend endpoints.
 */
import {apiClient} from './client';
import {ENDPOINTS} from '../constants/endpoints';
import {ANALYSIS} from '../constants/storage';
import {
  isNetworkError,
  isOfflineSession,
  searchLocalDocuments,
} from '../services/offlineFallback';
import type {ApiResponse} from '../types/api';
import type {SearchResponse} from '../types/api-models';

export const SearchApi = {
  async globalSearch(query: string): Promise<SearchResponse> {
    if (await isOfflineSession()) {
      return searchLocalDocuments(query);
    }
    try {
      const res = await apiClient.post<ApiResponse<SearchResponse>>(ENDPOINTS.search.global, {
        query,
        top_k: ANALYSIS.searchTopK,
        similarity_threshold: ANALYSIS.searchThreshold,
      });
      if (!res.data.success || !res.data.data) {
        throw new Error(res.data.message || 'Search request failed');
      }
      return res.data.data;
    } catch (err) {
      if (isNetworkError(err)) {
        return searchLocalDocuments(query);
      }
      throw err;
    }
  },

  async optimizeVectorIndex(): Promise<Record<string, unknown>> {
    const res = await apiClient.post<ApiResponse<Record<string, unknown>>>(
      ENDPOINTS.search.vectorOptimize,
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Vector optimization failed');
    }
    return res.data.data;
  },
};
