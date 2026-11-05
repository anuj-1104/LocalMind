# LocalMind AI — Android → React Native Migration

This document is the authoritative feature inventory and architecture blueprint for
rebuilding the Android application (`Client_Remote_App`) as a production React Native
app (`LocalMindMobile`).

## 1. Product Overview

**LocalMind AI** is a privacy-first mobile client for a self-hosted FastAPI AI backend
(LLM via Ollama, RAG on uploaded documents, vector search, workspaces, multi-agent
research, server monitoring). The Android app talks to this backend over REST + SSE +
WebSocket. **No existing feature is dropped.**

## 2. Feature Inventory

### Authentication & Onboarding
- Splash screen (animated) → routes to Main or Login based on stored token.
- Login (email + password), Register (name + email + password), Server Connection (test + save base URL).
- Session: Bearer token via interceptor; 401 → refresh token (single retry); logout clears storage.
- Stored securely: access_token, refresh_token, user_role, server_url.

### Navigation
- Root: bottom tabs (Home, Workspaces, AI Chat, Documents).
- Drawer: Home, Workspaces, AI Chat, Documents, AI Memory, Server Settings, Profile, Tasks, Research, Admin.
- Nested: Chat ↔ Workspace Chat ↔ Document Detail ↔ memory/voice/geofence via home & drawer.
- Android hardware back behavior on every screen (never a dead-end).

### Home
- Server status card (CPU/RAM from `/api/monitoring/server`), global search bar,
  Quick Action cards (New Chat, Upload PDF → Files, My Files → Workspaces, History, Voice Notes, Geofence),
  suggestion chips (Summarize / Explain / Generate), recent workspaces (top 3).

### AI Chat (assistant)
- Multi-turn, streaming tokens (`api/stream/chat` SSE) with markdown rendering.
- Modes: Auto / Fast / Deep / RAG (mapToBackend: fast/deep/auto).
- Attach document context (RAG → `api/stream/documents/{id}`), stop generation, REST fallback.
- Offline actions per bubble: Copy, Speak (TTS masculine voice), Share. Mic (STT) prefill.
- Conversation & history persisted locally. WebSocket `ws/chat?token=` client.

### Documents / Files
- Upload via system picker (PDF, DOCX, PPTX, TXT, CSV) → copy to storage → multipart upload.
- Lifecycle UPLOADING → PROCESSING → ANALYZED/FAILED with 5s status polling.
- List, delete (local + chunks + backend). Document Detail: ask (top_k=5, threshold=0.35),
  extract entities/tables, export markdown (copy), delete, compare documents.

### Workspaces
- List + search filter, create (bottom sheet, name required), delete (confirm),
  pull-to-refresh, empty state. Workspace Chat: SSE streaming, attach docs,
  offline index sync, TTS.

### Memory / Voice Notes / Geofence
- Memory: list/add (key+value required, category default "general")/delete.
- Voice Notes: STT → transcribe → sync note → AI summary.
- Geofence: prompt → extract task+location (local stub).

### Search / Data / Research / Tasks
- Global search (top_k=5, threshold=0.35), vector stats, optimize index.
- Data: analyze CSV (sample_rows=500), query CSV.
- Research: run research (max_sources=10), compare knowledge.
- Tasks: list, create, update status.

### Monitoring & Admin (role-gated)
- Server metrics, diagnostics, snapshots (create/list), model management, vector optimize, admin dashboard.

### Local DB (Room parity), Native services, Permissions
- users/conversations/chat_messages/files/document_chunks/tasks/memory/notifications.
- Notification listener sync, geofence receiver stub, notifee local channel.
- RECORD_AUDIO, location, notifications, camera, media, network perms.

## 3. Android → React Native Mapping

| Android | React Native |
|---|---|
| SplashActivity | `screens/SplashScreen.tsx` |
| Login/Register/ServerConnection | `AuthNavigator` + screens |
| MainActivity (drawer + bottom nav) | `DrawerNavigator` + `MainTabs` |
| HomeFragment | `screens/HomeScreen.tsx` |
| ChatFragment | `screens/ChatScreen.tsx` |
| ChatsFragment | `screens/ChatsScreen.tsx` |
| FilesFragment | `screens/FilesScreen.tsx` |
| WorkspacesFragment / WorkspaceChatFragment | `screens/WorkspacesScreen.tsx` / `WorkspaceChatScreen.tsx` |
| MemoryFragment | `screens/MemoryScreen.tsx` |
| ProfileFragment | `screens/ProfileScreen.tsx` |
| VoiceNotesFragment / GeofenceFragment | `screens/VoiceNotesScreen.tsx` / `GeofenceScreen.tsx` |
| DocumentDetailActivity | `screens/DocumentDetailScreen.tsx` |
| (intended) Tasks/Research/Admin/Data | `screens/*.tsx` |
| Room + DAOs | `services/localDb.ts` (same schemas) |
| SecureStorage | `services/secureStorage.ts` (react-native-keychain + AsyncStorage) |
| Retrofit + AuthInterceptor/TokenAuthenticator | `api/client.ts` (axios + refresh interceptor) |
| Chat/Workspace SSE, WebSocket | `api/sse.ts` (react-native-sse) + `services/websocket.ts` |
| LocalMindNotificationListener | `android/.../LocalMindNotificationListener.kt` |
| TTS / SpeechRecognizer | `services/tts.ts` / `services/speech.ts` |
| Document picker + FileProvider | `services/fileService.ts` (react-native-document-picker) |
| ThemeManager | `store/themeStore.ts` + `theme/` |
