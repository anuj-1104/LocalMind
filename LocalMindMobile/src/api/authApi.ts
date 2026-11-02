/** Auth API service module. */
import {apiClient, unwrap} from './client';
import {ENDPOINTS} from '../constants/endpoints';
import type {ApiResponse, LoginResponse, TokenResponse, User} from '../types/api';

export const AuthApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await apiClient.post<ApiResponse<LoginResponse>>(ENDPOINTS.auth.login, {
      email,
      password,
    });
    return unwrap(res);
  },

  async register(name: string, email: string, password: string): Promise<LoginResponse> {
    const res = await apiClient.post<ApiResponse<LoginResponse>>(ENDPOINTS.auth.register, {
      email,
      password,
      name,
    });
    return unwrap(res);
  },

  async refreshToken(refreshToken: string): Promise<TokenResponse> {
    const res = await apiClient.post<ApiResponse<TokenResponse>>(ENDPOINTS.auth.refresh, {
      refresh_token: refreshToken,
    });
    return unwrap(res);
  },

  async getMe(): Promise<User> {
    const res = await apiClient.get<ApiResponse<User>>(ENDPOINTS.auth.me);
    return unwrap(res);
  },

  async logout(): Promise<void> {
    await apiClient.post<ApiResponse<{success: boolean}>>(ENDPOINTS.auth.logout);
  },
};

/** Server connectivity probe used by the Server Connection screen. */
export const HealthApi = {
  /** Probes GET {base}api/health and returns latency in ms. */
  async probe(baseUrl: string): Promise<{latencyMs: number; status: number}> {
    const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const started = Date.now();
    const res = await apiClient.get(`${normalized}${ENDPOINTS.health.root}`, {
      baseURL: '',
      timeout: 8000,
    });
    return {latencyMs: Date.now() - started, status: res.status};
  },
};
