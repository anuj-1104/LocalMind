/**
 * Centralized Data Sync & Background Prefetch Service for LocalMind AI.
 * Implements instant startup data hydration and login synchronization:
 * - Prioritized parallel prefetching (Auth -> Workspaces -> Documents -> History)
 * - Safe concurrency deduplication (prevents redundant in-flight network requests)
 * - Silent error tolerance for air-gapped/offline local operations
 * - Cache invalidation and memory hygiene on user logout
 */
import { queryClient } from '../context/Providers';
import { queryKeys } from '../constants/queryKeys';
import { DEFAULT_USER_ID } from '../constants/storage';
import {
  ConversationRepository,
  FileRepository,
  UserRepository,
} from './localDb';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { SecureStorage } from './secureStorage';

let syncPromise: Promise<void> | null = null;
let lastSyncTimestamp = 0;
const SYNC_THROTTLE_MS = 10_000; // 10s minimum between automatic full sync passes

export interface SyncOptions {
  force?: boolean;
}

export async function syncAppData(options?: SyncOptions): Promise<void> {
  const now = Date.now();
  if (!options?.force && syncPromise) {
    return syncPromise;
  }
  if (!options?.force && now - lastSyncTimestamp < SYNC_THROTTLE_MS) {
    return;
  }

  syncPromise = (async () => {
    try {
      const status = useAuthStore.getState().status;
      const token = await SecureStorage.getAccessToken();

      // Always warm up local SQLite / AsyncStorage repositories first (instant offline availability)
      await Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: ['local-user'],
          queryFn: () => UserRepository.getUser(),
        }),
        queryClient.prefetchQuery({
          queryKey: ['local-conversations'],
          queryFn: () => ConversationRepository.getAllNonWorkspace(DEFAULT_USER_ID),
        }),
        queryClient.prefetchQuery({
          queryKey: ['local-files'],
          queryFn: () => FileRepository.getAll(DEFAULT_USER_ID),
        }),
      ]);

      // If authenticated with a valid server session token, prefetch remote resources
      const isRemoteSession = Boolean(
        status === 'authenticated' &&
          token &&
          !token.startsWith('offline_') &&
          token !== 'demo_token',
      );

      if (isRemoteSession) {
        // Dynamic imports avoid circular dependencies during module evaluation
        const [{ AuthApi }, { WorkspaceApi }, { DocumentApi }, { ConversationApi }] =
          await Promise.all([
            import('../api/authApi'),
            import('../api/workspaceApi'),
            import('../api/documentApi'),
            import('../api/chat'),
          ]);

        // Priority 1: User Profile
        await Promise.allSettled([
          queryClient.prefetchQuery({
            queryKey: queryKeys.me,
            queryFn: async () => {
              const me = await AuthApi.getMe();
              if (me) {
                useAuthStore.getState().setUser(me);
              }
              return me;
            },
          }),
        ]);

        // Priority 2: Workspaces & Documents (Dashboard Core)
        await Promise.allSettled([
          queryClient.prefetchQuery({
            queryKey: queryKeys.workspaces.all,
            queryFn: () => WorkspaceApi.getAll(),
          }),
          queryClient.prefetchQuery({
            queryKey: queryKeys.documents.all,
            queryFn: () => DocumentApi.getAll(),
          }),
        ]);

        // Priority 3: Remote Conversations & Server Probe
        await Promise.allSettled([
          queryClient.prefetchQuery({
            queryKey: queryKeys.conversations,
            queryFn: () => ConversationApi.getAll(),
          }),
          useSettingsStore.getState().probeServerConnection(),
        ]);
      }

      lastSyncTimestamp = Date.now();
    } catch {
      // Background sync is entirely non-fatal; offline and cached states remain accessible
    } finally {
      syncPromise = null;
    }
  })();

  return syncPromise;
}

/** Clears all in-memory React Query caches on account logout to prevent data cross-contamination. */
export function purgeUserData(): void {
  lastSyncTimestamp = 0;
  syncPromise = null;
  queryClient.clear();
}

