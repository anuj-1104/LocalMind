/** React Query data hooks — monitoring & admin (role-gated resources). */
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {queryKeys} from '../constants/queryKeys';
import {AdminApi, MonitoringApi, SearchApi} from '../api';
import type {ApiResponse} from '../types/api';

export const useModels = () =>
  useQuery({queryKey: queryKeys.models, queryFn: () => MonitoringApi.getModels()});

export const useDiagnostics = () =>
  useQuery({queryKey: queryKeys.diagnostics, queryFn: () => AdminApi.getDiagnostics()});

export const useSnapshots = () =>
  useQuery({queryKey: queryKeys.snapshots, queryFn: () => AdminApi.listSnapshots()});

export const useCreateSnapshot = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => AdminApi.createSnapshot(),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: queryKeys.snapshots});
    },
  });
};

export const usePullModel = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (modelName: string) => MonitoringApi.pullModel(modelName),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: queryKeys.models});
    },
  });
};

export const useOptimizeVectorIndex = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => SearchApi.optimizeVectorIndex(),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: queryKeys.search});
    },
  });
};

export type {ApiResponse};
