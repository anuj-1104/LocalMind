/** AsyncStorage / SecureStorage keys. */

export const STORAGE_KEYS = {
  themePreference: 'theme_preference',
  serverUrl: 'server_url',
  serverUrlHistory: 'server_url_history',
  serverProbed: 'server_probed',
  onboardingSeen: 'onboarding_seen',
} as const;

/** Secure storage keys (stored via keychain on Android). */
export const SECURE_KEYS = {
  accessToken: 'access_token',
  refreshToken: 'refresh_token',
  userRole: 'user_role',
} as const;

/** Local "database" collection keys (AsyncStorage-backed, Room parity). */
export const DB_KEYS = {
  users: 'localmind:users',
  conversations: 'localmind:conversations',
  chatMessages: 'localmind:chat_messages',
  files: 'localmind:files',
  documentChunks: 'localmind:document_chunks',
  notifications: 'localmind:notifications',
} as const;

/** Default local user id (Android used `1`). */
export const DEFAULT_USER_ID = 1;

/** Analysis defaults (Android parity). */
export const ANALYSIS = {
  askTopK: 5,
  askThreshold: 0.35,
  searchTopK: 5,
  searchThreshold: 0.35,
  sampleRows: 500,
  researchMaxSources: 10,
  pollingIntervalMs: 5000,
} as const;

/** Document types accepted by the file picker (Android parity). */
export const ACCEPTED_DOC_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
];
