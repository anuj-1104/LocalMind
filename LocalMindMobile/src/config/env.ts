
import { API_BASE_URL, APP_ENV, DEMO_USER_EMAIL, DEMO_USER_NAME } from '@env';

export type Environment = 'development' | 'staging' | 'production';

// Injected from .env (API_BASE_URL / APP_ENV) or fallback
const ENV: Environment = (APP_ENV as Environment) || (__DEV__ ? 'development' : 'production');

// Backend server URL read from .env with a safe local default. Physical devices
// should override this with their LAN IP in Settings; the app should not pin a
// machine-specific host for every user on first launch.
export const DEFAULT_SERVER_URL = API_BASE_URL || 'http://10.0.2.2:8000/';

export const APP_CONFIG = {
  appName: 'LocalMind AI',
  environment: ENV,
  isDev: ENV !== 'production',
  apiBaseUrl: DEFAULT_SERVER_URL,
  demoUserEmail: DEMO_USER_EMAIL || 'user@localmind.ai',
  demoUserName: DEMO_USER_NAME || 'User',
  connectTimeoutMs: 30000,
  readTimeoutMs: 60000,
  refreshTokenEnabled: true,
};

export const STREAM_CONFIG = {
  readTimeoutMs: 300000,
};
