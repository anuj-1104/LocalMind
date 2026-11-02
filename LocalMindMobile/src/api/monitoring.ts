/**
 * Monitoring & Admin API service — 100% Server-driven via backend endpoints.
 */
import {apiClient} from './client';
import {ENDPOINTS} from '../constants/endpoints';
import type {ApiResponse} from '../types/api';
import type {
  DiagnosticsResponse,
  ModelManagementResponse,
  SnapshotInfo,
} from '../types/api-models';

export const MonitoringApi = {
  async getModels(): Promise<ModelManagementResponse> {
    const res = await apiClient.get<ApiResponse<ModelManagementResponse>>(
      ENDPOINTS.monitoring.models,
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to fetch models');
    }
    return res.data.data;
  },

  async pullModel(modelName: string): Promise<Record<string, unknown>> {
    const res = await apiClient.post<ApiResponse<Record<string, unknown>>>(
      ENDPOINTS.monitoring.modelPull,
      {
        model_name: modelName,
      },
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to pull model');
    }
    return res.data.data;
  },
};

export const AdminApi = {
  async getDiagnostics(): Promise<DiagnosticsResponse> {
    const res = await apiClient.get<ApiResponse<DiagnosticsResponse>>(
      ENDPOINTS.admin.diagnostics,
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to fetch diagnostics');
    }
    return res.data.data;
  },

  async listSnapshots(): Promise<SnapshotInfo[]> {
    const res = await apiClient.get<ApiResponse<SnapshotInfo[]>>(
      ENDPOINTS.admin.snapshotList,
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to list snapshots');
    }
    return res.data.data;
  },

  async createSnapshot(): Promise<SnapshotInfo> {
    const res = await apiClient.post<ApiResponse<SnapshotInfo>>(
      ENDPOINTS.admin.snapshotCreate,
    );
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Failed to create snapshot');
    }
    return res.data.data;
  },
};
