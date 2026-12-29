/** React Query data hooks — server & local state (part 1: core resources). */
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {queryKeys} from '../constants/queryKeys';
import {
  AuthApi,
  ConversationApi,
  DocumentApi,
  WorkspaceApi,
} from '../api';
import {DEFAULT_USER_ID} from '../constants/storage';
import {
  ConversationRepository,
  FileRepository,
  UserRepository,
} from '../services/localDb';
import {useAuthStore} from '../store/authStore';

export const useMe = () => {
  const user = useAuthStore(s => s.user);
  const isOffline = user?.id === 'offline_user_1';
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => AuthApi.getMe(),
    enabled: !isOffline,
    initialData: isOffline ? (user as any) : undefined,
  });
};

/* --------------------- Conversations (local) ---------------------- */

export const useLocalConversations = () =>
  useQuery({
    queryKey: ['local-conversations'],
    queryFn: () => ConversationRepository.getAllNonWorkspace(DEFAULT_USER_ID),
  });

export const useLocalFiles = () =>
  useQuery({
    queryKey: ['local-files'],
    queryFn: () => FileRepository.getAll(DEFAULT_USER_ID),
  });

export const useLocalUser = () =>
  useQuery({queryKey: ['local-user'], queryFn: () => UserRepository.getUser()});

/* --------------------------- Documents ---------------------------- */

export const useDocuments = () =>
  useQuery({
    queryKey: queryKeys.documents.all,
    queryFn: () => DocumentApi.getAll(),
  });

export const useUploadDocument = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {localPath: string; name: string; onProgress?: (p: number) => void}) =>
      DocumentApi.upload(args.localPath, args.name, args.onProgress),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: queryKeys.documents.all});
    },
  });
};

export const useDeleteDocument = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => DocumentApi.delete(id),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: queryKeys.documents.all});
    },
  });
};

export const useRemoteConversations = () =>
  useQuery({
    queryKey: queryKeys.conversations,
    queryFn: () => ConversationApi.getAll(),
  });

/* --------------------------- Workspaces --------------------------- */

export const useWorkspaces = () =>
  useQuery({
    queryKey: queryKeys.workspaces.all,
    queryFn: () => WorkspaceApi.getAll(),
  });

export const useCreateWorkspace = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {name: string; description: string; documentIds: string[]}) =>
      WorkspaceApi.create(args.name, args.description, args.documentIds),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.all});
    },
  });
};

export const useDeleteWorkspace = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => WorkspaceApi.delete(id),
    onSuccess: () => {
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.all});
    },
  });
};

export const useWorkspaceDocuments = (workspaceId?: string | null) =>
  useQuery({
    queryKey: workspaceId ? queryKeys.workspaces.documents(workspaceId) : ['workspaces', 'none', 'documents'],
    queryFn: () => (workspaceId ? WorkspaceApi.getDocuments(workspaceId) : Promise.resolve([])),
    enabled: !!workspaceId,
  });

export const useAttachWorkspaceDocument = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({workspaceId, docId}: {workspaceId: string; docId: string}) =>
      WorkspaceApi.attachDocument(workspaceId, docId),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.detail(vars.workspaceId)});
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.documents(vars.workspaceId)});
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.all});
      void qc.invalidateQueries({queryKey: queryKeys.documents.all});
    },
  });
};

export const useDetachWorkspaceDocument = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({workspaceId, docId}: {workspaceId: string; docId: string}) =>
      WorkspaceApi.detachDocument(workspaceId, docId),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.detail(vars.workspaceId)});
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.documents(vars.workspaceId)});
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.all});
      void qc.invalidateQueries({queryKey: queryKeys.documents.all});
    },
  });
};

export {DEFAULT_USER_ID};
