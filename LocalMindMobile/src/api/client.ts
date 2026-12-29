/**
 * Centralized HTTP client.
 * - Base URL is read dynamically from the settings store (user-editable server).
 * - Request interceptor attaches the Bearer token (Android AuthInterceptor).
 * - Response interceptor performs a single token refresh on 401 then retries
 *   (Android TokenAuthenticator with responseCount >= 2 give-up semantics).
 */
import {Platform} from 'react-native';
import axios, {
  AxiosError,
  AxiosInstance,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios';
import {APP_CONFIG} from '../config/env';
import {ENDPOINTS} from '../constants/endpoints';
import {useSettingsStore} from '../store/settingsStore';
import {useAuthStore} from '../store/authStore';
import {SecureStorage} from '../services/secureStorage';
import type {ApiResponse, TokenResponse} from '../types/api';

export class ApiError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly requestId?: string;
  constructor(message: string, code = 'UNKNOWN', status?: number, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

export function isAndroidEmulator(): boolean {
  if (Platform.OS !== 'android') return false;
  const constants: any = Platform.constants || {};
  const model = String(constants.Model || '').toLowerCase();
  const brand = String(constants.Brand || '').toLowerCase();
  const fingerprint = String(constants.Fingerprint || '').toLowerCase();
  const hardware = String(constants.Hardware || '').toLowerCase();

  return (
    model.includes('sdk') ||
    model.includes('emulator') ||
    model.includes('google_sdk') ||
    (brand.includes('google') && model.includes('gphone')) ||
    fingerprint.includes('generic') ||
    hardware.includes('goldfish') ||
    hardware.includes('ranchu')
  );
}

export function resolveEmulatorUrl(url: string): string {
  if (!url) return url;
  if (Platform.OS === 'android' && isAndroidEmulator()) {
    return url
      .replace(/http:\/\/localhost(?::(\d+))?/g, (_m, port) => `http://10.0.2.2:${port || '8000'}`)
      .replace(/http:\/\/127\.0\.0\.1(?::(\d+))?/g, (_m, port) => `http://10.0.2.2:${port || '8000'}`);
  }
  return url;
}

export const apiClient: AxiosInstance = axios.create({
  timeout: APP_CONFIG.readTimeoutMs,
  headers: {'Content-Type': 'application/json'},
});

apiClient.interceptors.request.use(async config => {
  const rawBaseUrl = useSettingsStore.getState().serverUrl;
  config.baseURL = resolveEmulatorUrl(rawBaseUrl);
  if (config.url && config.url.startsWith('http')) {
    // Absolute URLs (e.g. probes) bypass baseURL resolution.
    config.url = resolveEmulatorUrl(config.url);
    config.baseURL = '';
  }
  const token = await SecureStorage.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // When sending FormData (multipart uploads), completely remove Content-Type so
  // React Native's native NetworkingModule/OkHttp automatically generates
  // 'multipart/form-data; boundary=...' with the correct multipart boundary.
  if (
    config.data &&
    (config.data instanceof FormData ||
      typeof (config.data as any)?.getParts === 'function' ||
      Array.isArray((config.data as any)?._parts))
  ) {
    if (config.headers) {
      if (typeof (config.headers as any).delete === 'function') {
        (config.headers as any).delete('Content-Type');
        (config.headers as any).delete('content-type');
      }
      delete (config.headers as any)['Content-Type'];
      delete (config.headers as any)['content-type'];
    }
  }

  return config;
});

type RefreshOutcome = {token: string | null; fatal: boolean};

let refreshing: Promise<RefreshOutcome> | null = null;
let lastDiscoveryRetryAt = 0;
const DISCOVERY_RETRY_COOLDOWN_MS = 15000;

export function resetClientRecoveryForTests(): void {
  lastDiscoveryRetryAt = 0;
}

/**
 * Single token refresh.
 * - fatal=true  → the server explicitly rejected the session (no refresh token,
 *   success=false envelope, or HTTP 400/401/403): the login is dead and the
 *   user must sign in again.
 * - fatal=false → transient failure (offline, timeout, DNS, 5xx): the session
 *   is kept so the user is NOT logged out just because the server blinked.
 */
async function refreshTokens(): Promise<RefreshOutcome> {
  const refreshToken = await SecureStorage.getRefreshToken();
  if (!refreshToken) {
    return {token: null, fatal: true};
  }
  const serverUrl = resolveEmulatorUrl(useSettingsStore.getState().serverUrl).replace(/\/+$/, '');
  try {
    const resp = await axios.post<ApiResponse<TokenResponse>>(
      `${serverUrl}${ENDPOINTS.auth.refresh}`,
      {refresh_token: refreshToken},
      {timeout: APP_CONFIG.connectTimeoutMs},
    );
    if (resp.data?.success && resp.data.data?.access_token) {
      const {access_token, refresh_token} = resp.data.data;
      await useAuthStore.getState().setTokens(access_token, refresh_token ?? refreshToken);
      return {token: access_token, fatal: false};
    }
    return {token: null, fatal: true};
  } catch (err) {
    const status = (err as AxiosError)?.response?.status;
    return {token: null, fatal: status === 400 || status === 401 || status === 403};
  }
}

apiClient.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & {_retry?: boolean; _discoveryRetry?: boolean})
      | undefined;
    if (!original) return Promise.reject(error);

    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      // Do not attempt refresh or logout if in offline mode
      const currentToken = await SecureStorage.getAccessToken();
      if (currentToken?.startsWith('offline_') || currentToken === 'demo_token') {
        return Promise.reject(error);
      }

      // Serialize concurrent refreshes (single-flight).
      refreshing = refreshing ?? refreshTokens().finally(() => (refreshing = null));
      const {token: newToken, fatal} = await refreshing;
      if (newToken) {
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(original);
      }
      // Only clear the session when the server explicitly rejected it.
      // Transient failures (offline / 5xx / timeout) keep the user logged in —
      // the next request retries the refresh (one-time-login guarantee).
      if (fatal) {
        await useAuthStore.getState().logout();
      }
      return Promise.reject(error);
    }

    // Reactive LAN failover: if a live request fails due to unreachable host (DHCP IP shift / Wi-Fi reconnect),
    // trigger throttled auto-discovery and retry once against the newly discovered host.
    const isCancel =
      axios.isCancel(error) ||
      error.code === 'ERR_CANCELED' ||
      Boolean(original.signal?.aborted);
    const reqUrl = String(original.url || '');
    if (!error.response && !isCancel && !original._discoveryRetry && !reqUrl.includes('api/health')) {
      const currentToken = await SecureStorage.getAccessToken().catch(() => null);
      if (currentToken?.startsWith('offline_') || currentToken === 'demo_token') {
        return Promise.reject(error);
      }
      const now = Date.now();
      if (now - lastDiscoveryRetryAt >= DISCOVERY_RETRY_COOLDOWN_MS) {
        lastDiscoveryRetryAt = now;
        const failedBase = resolveEmulatorUrl(
          String(original.baseURL || useSettingsStore.getState().serverUrl || ''),
        );
        try {
          const found = await useSettingsStore.getState().autoDiscoverServer();
          if (found) {
            const nextBase = resolveEmulatorUrl(useSettingsStore.getState().serverUrl);
            if (nextBase && nextBase !== failedBase) {
              original._discoveryRetry = true;
              if (reqUrl.startsWith('http')) {
                original.url = reqUrl.replace(/^https?:\/\/[^/]+\/?/i, nextBase);
                original.baseURL = '';
              } else {
                original.baseURL = nextBase;
              }
              return apiClient(original);
            }
          }
        } catch {
          // Preserve original error when recovery does not find a new host
        }
      }
    }

    return Promise.reject(error);
  },
);

/** Extract a readable, user-facing message from any caught error. */
export function toUserFacingError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof AxiosError) {
    if (err.code === 'ECONNABORTED') return 'Request timed out. Check the server connection.';
    if (err.response) {
      const body = err.response.data as ApiResponse<unknown> | undefined;
      if (body?.message) return body.message;
      if (body?.error?.message) return body.error.message;
      return `Server error (${err.response.status}).`;
    }
    if (err.message === 'Network Error') return 'Could not reach the server.';
    return err.message || 'Unexpected error.';
  }
  if (err instanceof Error) return err.message;
  return 'Unexpected error.';
}

/** True when an error is a connectivity failure (not auth/validation). */
export function isNetworkError(err: unknown): boolean {
  if (err instanceof AxiosError) {
    return (
      !err.response || err.code === 'ECONNABORTED' || err.code === 'ERR_NETWORK'
    );
  }
  return false;
}

/** True when the server responded but the endpoint does not exist (404/405/501). */
export function isEndpointMissing(err: unknown): boolean {
  if (err instanceof AxiosError && err.response) {
    const status = err.response.status;
    return status === 404 || status === 405 || status === 501;
  }
  return false;
}

/**
 * Unwraps the API envelope; throws an ApiError when the call was not successful,
 * so callers never observe a null payload on success.
 */
export function unwrap<T>(res: AxiosResponse<ApiResponse<T>>): T {
  const body = res.data;
  if (!body) throw new ApiError('Empty response from server.', 'EMPTY', res.status);
  if (!body.success) {
    throw new ApiError(
      body.message ?? body.error?.message ?? 'Request failed.',
      body.error?.code ?? 'REQUEST_FAILED',
      res.status,
      body.request_id ?? undefined,
    );
  }
  if (body.data === null || body.data === undefined) {
    return (body.data ?? {}) as T;
  }
  return body.data;
}
