/**
 * Auth store — session state synced with SecureStorage and used by the API
 * interceptor for the Bearer header and refresh flow.
 * Integrated with centralized syncService for instant post-login data hydration.
 */
import { create } from 'zustand';
import type { LoginResponse, User } from '../types/api';
import { SecureStorage } from '../services/secureStorage';

export type AuthStatus = 'unknown' | 'unauthenticated' | 'authenticated';

interface AuthState {
  status: AuthStatus;
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setSession: (res: LoginResponse) => Promise<void>;
  setTokens: (access: string, refresh: string) => Promise<void>;
  setUser: (user: User) => void;
  logout: () => Promise<void>;
  /** Re-fetches the real profile after a persisted-session launch (one-time login). */
  refreshProfile: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'unknown',
  user: null,
  accessToken: null,
  refreshToken: null,
  isHydrated: false,

  hydrate: async () => {
    const accessToken = await SecureStorage.getAccessToken();
    const refreshToken = await SecureStorage.getRefreshToken();
    const role = await SecureStorage.getUserRole();
    const user = role ? { id: '', email: '', name: '', role, is_active: true, created_at: '' } : null;
    const hasValidPersistedSession = Boolean(accessToken && refreshToken);
    set({
      accessToken,
      refreshToken,
      user,
      status: hasValidPersistedSession ? 'authenticated' : 'unauthenticated',
      isHydrated: true,
    });
    // Trigger non-blocking background data prefetching if already authenticated
    if (hasValidPersistedSession) {
      try {
        const { syncAppData } = await import('../services/syncService');
        void syncAppData();
      } catch {}
    }
  },

  setSession: async res => {
    await SecureStorage.saveTokens(res.access_token, res.refresh_token ?? '');
    if (res.user) {
      await SecureStorage.saveUserRole(res.user.role);
      set({
        accessToken: res.access_token,
        refreshToken: res.refresh_token ?? '',
        user: res.user,
        status: 'authenticated',
      });
    } else {
      set({ accessToken: res.access_token, refreshToken: res.refresh_token ?? '', status: 'authenticated' });
    }
    // Instantly trigger prioritized background data prefetching upon login
    try {
      const { syncAppData } = await import('../services/syncService');
      void syncAppData({ force: true });
    } catch {}
  },

  setTokens: async (access, refresh) => {
    await SecureStorage.saveTokens(access, refresh);
    set({ accessToken: access, refreshToken: refresh });
  },

  setUser: user => set({ user }),

  logout: async () => {
    await SecureStorage.clearTokens();
    set({ status: 'unauthenticated', user: null, accessToken: null, refreshToken: null });
    // Invalidate and purge all in-memory query caches to prevent cross-account data leakage
    try {
      const { purgeUserData } = await import('../services/syncService');
      purgeUserData();
    } catch {}
  },

  /**
   * One-time-login support: after the app relaunches with a persisted session,
   * re-fetch the real profile so name/email/role replace the placeholder built
   * during hydrate(). Silent on failure (offline / server blink tolerated —
   * the user stays logged in regardless).
   */
  refreshProfile: async () => {
    if (get().status !== 'authenticated') {
      return;
    }
    // Air-gapped sessions (offline/demo tokens) never re-validate against a
    // server — avoids a pointless startup request on a phone in offline mode.
    const sessionToken = await SecureStorage.getAccessToken();
    if (!sessionToken || sessionToken.startsWith('offline_') || sessionToken === 'demo_token') {
      return;
    }
    try {
      // Lazy import avoids the authStore → authApi → client → authStore cycle.
      const { AuthApi } = await import('../api/authApi');
      const me = await AuthApi.getMe();
      if (me) {
        await SecureStorage.saveUserRole(me.role || 'user');
        set({ user: me });
      }
    } catch {
      // Keep the hydrated placeholder user; the session itself is untouched.
    }
  },
}));
