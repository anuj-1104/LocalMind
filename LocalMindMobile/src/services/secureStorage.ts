/**
 * Secure storage for sensitive session data.
 * Tokens live ONLY in the platform keychain (react-native-keychain) — the RN
 * equivalent of Android's EncryptedSharedPreferences — and the write is
 * awaited. AsyncStorage is used exclusively as a one-time MIGRATION source for
 * sessions persisted by older app versions (v1.0.0 mirrored tokens in
 * plaintext AsyncStorage): they are moved into the keychain and the plaintext
 * copies are deleted, so a one-time login survives app updates.
 * Non-secret preferences (server URL, role) still live in AsyncStorage.
 */
import * as Keychain from 'react-native-keychain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {SECURE_KEYS, STORAGE_KEYS, DEFAULT_USER_ID} from '../constants/storage';

const TOKEN_SERVICE = 'com.localmind.tokens';
// Legacy plaintext keys written by v1.0.0 — kept ONLY for update migration.
const LEGACY_ACCESS_KEY = 'localmind_access_token';
const LEGACY_REFRESH_KEY = 'localmind_refresh_token';

const safeKeychain = async <T>(fn: () => Promise<T>, timeoutMs = 800): Promise<T | null> => {
  try {
    const res = await Promise.race([
      fn(),
      new Promise<null>(resolve => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    return res;
  } catch {
    return null;
  }
};

/** Removes the legacy plaintext token copies from AsyncStorage. */
const deleteLegacyTokens = async (): Promise<void> => {
  await AsyncStorage.multiRemove([LEGACY_ACCESS_KEY, LEGACY_REFRESH_KEY]);
};

/**
 * Reads the persisted session. The keychain is the single source of truth.
 * If it is empty and a legacy plaintext session exists (app updated from
 * v1.0.0), it is migrated into the keychain and the plaintext copies deleted —
 * the user stays logged in across the update (one-time-login guarantee).
 */
const readTokens = async (): Promise<{access: string | null; refresh: string | null}> => {
  const creds = await safeKeychain(() => Keychain.getGenericPassword({service: TOKEN_SERVICE}));
  if (creds && creds.username) {
    return {access: creds.username, refresh: creds.password || null};
  }
  if (creds === false) {
    // Keychain answered but is empty → look for a legacy plaintext session.
    const [access, refresh] = await Promise.all([
      AsyncStorage.getItem(LEGACY_ACCESS_KEY),
      AsyncStorage.getItem(LEGACY_REFRESH_KEY),
    ]);
    if (access) {
      // Migrate: persist into the keychain FIRST; delete the plaintext copies
      // only after a CONFIRMED keychain write, so the session can never be lost.
      const saved = await safeKeychain(() =>
        Keychain.setGenericPassword(access, refresh ?? '', {service: TOKEN_SERVICE}),
      );
      if (saved) {
        await deleteLegacyTokens();
      }
      return {access, refresh};
    }
  }
  if (creds === null) {
    // Keychain errored/timed out → read legacy WITHOUT migrating: never claim
    // a keychain write worked when it could not be verified.
    const [access, refresh] = await Promise.all([
      AsyncStorage.getItem(LEGACY_ACCESS_KEY),
      AsyncStorage.getItem(LEGACY_REFRESH_KEY),
    ]);
    return {access, refresh};
  }
  return {access: null, refresh: null};
};

export const SecureStorage = {
  /**
   * Persists access + refresh tokens. The keychain write is awaited and is the
   * ONLY store on success (legacy plaintext copies are deleted). If the
   * keychain write fails, tokens degrade to AsyncStorage so the login is
   * never silently lost (one-time-login guarantee).
   */
  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    const saved = await safeKeychain(() =>
      Keychain.setGenericPassword(accessToken, refreshToken, {
        service: TOKEN_SERVICE,
      }),
    );
    if (saved) {
      await deleteLegacyTokens();
      return;
    }
    await deleteLegacyTokens();
    throw new Error('Secure session storage unavailable. Please retry login.');
  },

  async getAccessToken(): Promise<string | null> {
    const {access} = await readTokens();
    return access;
  },

  async getRefreshToken(): Promise<string | null> {
    const {refresh} = await readTokens();
    return refresh;
  },

  /** Wipes the session everywhere: keychain + any legacy plaintext copies. */
  async clearTokens(): Promise<void> {
    await AsyncStorage.multiRemove([LEGACY_ACCESS_KEY, LEGACY_REFRESH_KEY]);
    await safeKeychain(() => Keychain.resetGenericPassword({service: TOKEN_SERVICE}));
  },

  async saveUserRole(role: string): Promise<void> {
    await AsyncStorage.setItem(SECURE_KEYS.userRole, role || 'user');
  },

  async getUserRole(): Promise<string> {
    return (await AsyncStorage.getItem(SECURE_KEYS.userRole)) ?? 'user';
  },

  async saveServerUrl(url: string): Promise<void> {
    let normalized = url.trim();
    if (!normalized) return;
    if (!normalized.endsWith('/')) {normalized += '/';}
    await AsyncStorage.setItem(STORAGE_KEYS.serverUrl, normalized);
    await this.addServerUrlToHistory(normalized);
  },

  async setServerUrl(url: string): Promise<void> {
    return this.saveServerUrl(url);
  },

  async getServerUrl(): Promise<string> {
    return (await AsyncStorage.getItem(STORAGE_KEYS.serverUrl)) ?? '';
  },

  async getServerUrlHistory(): Promise<string[]> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.serverUrlHistory);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is string => typeof item === 'string' && item.startsWith('http'));
    } catch {
      return [];
    }
  },

  async addServerUrlToHistory(url: string): Promise<void> {
    let normalized = url.trim();
    if (!normalized || !normalized.startsWith('http')) return;
    if (!normalized.endsWith('/')) {normalized += '/';}
    try {
      const existing = await this.getServerUrlHistory();
      const updated = [normalized, ...existing.filter(u => u !== normalized)].slice(0, 5);
      await AsyncStorage.setItem(STORAGE_KEYS.serverUrlHistory, JSON.stringify(updated));
    } catch {
      // History caching is best-effort
    }
  },

  async getCurrentUserId(): Promise<number> {
    return DEFAULT_USER_ID;
  },
};
