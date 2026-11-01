import os
import re

endpoints_file = r"D:\Project_MCA_SEM3\LocalMindMobile\src\constants\endpoints.ts"
with open(endpoints_file, "r", encoding="utf-8") as f:
    endpoints_ts_content = f.read()

# Let's inspect all actual calls in src/api/*.ts
mobile_api_dir = r"D:\Project_MCA_SEM3\LocalMindMobile\src\api"

calls_summary = []

# Map of ENDPOINTS in endpoints.ts
# Parse them manually or directly inspect
mapping = {
    # AuthApi
    ("POST", "api/auth/login"): ("AuthApi.login", "authApi.ts:8"),
    ("POST", "api/auth/register"): ("AuthApi.register", "authApi.ts:16"),
    ("POST", "api/auth/refresh"): ("AuthApi.refreshToken", "authApi.ts:25"),
    ("GET",  "api/auth/me"): ("AuthApi.getMe", "authApi.ts:32"),
    ("POST", "api/auth/logout"): ("AuthApi.logout", "authApi.ts:37"),
    ("GET",  "api/health"): ("HealthApi.probe / settingsStore", "authApi.ts:47 / settingsStore.ts:138"),

    # Chat
    ("POST", "api/chat (SSE Stream)"): ("streamChat (unified SSE)", "chat.ts:133"),
    ("POST", "api/documents/{id}/ask (SSE Stream)"): ("streamChat (doc RAG SSE)", "chat.ts:112"),
    ("POST", "api/chat"): ("sendChatMessage (plain REST)", "chat.ts:537"),
    ("POST", "api/documents/{id}/ask"): ("sendChatMessage (doc REST)", "chat.ts:515"),
    ("GET",  "api/chat/sessions"): ("ConversationApi.getAll", "chat.ts:555"),
    ("DELETE", "api/chat/sessions/{id}"): ("ConversationApi.delete", "chat.ts:563"),

    # DocumentApi
    ("GET",    "api/documents"): ("DocumentApi.list", "documentApi.ts:32"),
    ("GET",    "api/documents/{id}/chunks"): ("DocumentApi.chunks", "documentApi.ts:44"),
    ("POST",   "api/documents/upload"): ("DocumentApi.upload", "documentApi.ts:99"),
    ("GET",    "api/documents/{id}/status"): ("DocumentApi.status", "documentApi.ts:117"),
    ("POST",   "api/documents/{id}/ask"): ("DocumentApi.ask", "documentApi.ts:207"),
    ("POST",   "api/documents/{id}/summarize"): ("DocumentApi.summarize", "documentApi.ts:215"),
    ("POST",   "api/documents/compare"): ("DocumentApi.compare", "documentApi.ts:223"),
    ("POST",   "api/documents/{id}/extract-entities"): ("DocumentApi.extractEntities", "documentApi.ts:231"),
    ("POST",   "api/documents/{id}/extract-tables"): ("DocumentApi.extractTables", "documentApi.ts:238"),
    ("GET",    "api/documents/{id}/export"): ("DocumentApi.export", "documentApi.ts:245"),
    ("POST",   "api/documents/{id}/flashcards"): ("DocumentApi.flashcards", "documentApi.ts:256"),
    ("POST",   "api/documents/{id}/quiz"): ("DocumentApi.quiz", "documentApi.ts:266"),
    ("DELETE", "api/documents/{id}"): ("DocumentApi.delete", "documentApi.ts:274"),
    ("GET",    "api/documents/{id}/view"): ("DocumentApi.view (WebView URL)", "documentApi.ts:129"),
    ("GET",    "api/documents/{id}/download"): ("DocumentApi.downloadFile", "documentApi.ts:137"),

    # WorkspaceApi
    ("GET",    "api/workspaces"): ("WorkspaceApi.list", "workspaceApi.ts:30"),
    ("GET",    "api/workspaces/{id}"): ("WorkspaceApi.get", "workspaceApi.ts:45"),
    ("POST",   "api/workspaces"): ("WorkspaceApi.create", "workspaceApi.ts:56"),
    ("DELETE", "api/workspaces/{id}"): ("WorkspaceApi.delete", "workspaceApi.ts:70"),
    ("POST",   "api/workspaces/{id}/documents/{docId}"): ("WorkspaceApi.attachDocument", "workspaceApi.ts:90"),
    ("DELETE", "api/workspaces/{id}/documents/{docId}"): ("WorkspaceApi.detachDocument", "workspaceApi.ts:102"),
    ("GET",    "api/workspaces/{id}/documents"): ("WorkspaceApi.getDocuments", "workspaceApi.ts:115"),
    ("POST",   "api/workspaces/{id}/summarize"): ("WorkspaceApi.summarize", "workspaceApi.ts:142"),
    ("POST",   "api/workspaces/{id}/flashcards"): ("WorkspaceApi.flashcards", "workspaceApi.ts:159"),
    ("POST",   "api/workspaces/{id}/quiz"): ("WorkspaceApi.quiz", "workspaceApi.ts:173"),
    ("POST",   "api/workspaces/{id}/mindmap"): ("WorkspaceApi.mindmap", "workspaceApi.ts:181"),
    ("POST",   "api/workspaces/{id}/study-guide"): ("WorkspaceApi.studyGuide", "workspaceApi.ts:188"),

    # AI
    ("POST", "api/ai/research"): ("AiApi.research", "ai.ts:14"),
    ("POST", "api/ai/research/compare"): ("AiApi.researchCompare", "ai.ts:25"),

    # Mobile
    ("POST", "api/mobile/notes/sync"): ("MobileApi.syncVoiceNote", "mobileApi.ts:27"),
    ("POST", "api/voice/transcribe"): ("MobileApi.transcribe", "mobileApi.ts:15"),
    ("POST", "api/voice/synthesize"): ("MobileApi.synthesize", "mobileApi.ts:22"),

    # Search
    ("POST", "api/search"): ("SearchApi.globalSearch", "search.ts:12"),
    ("POST", "api/search/vector-optimize"): ("SearchApi.optimizeVectorStore", "search.ts:24"),

    # Monitoring / Admin
    ("GET",  "api/models"): ("MonitoringApi.getModels", "monitoring.ts:15"),
    ("POST", "api/models/pull"): ("MonitoringApi.pullModel", "monitoring.ts:25"),
    ("GET",  "api/admin/diagnostics"): ("MonitoringApi.getDiagnostics", "monitoring.ts:40"),
    ("GET",  "api/admin/snapshot/list"): ("MonitoringApi.listSnapshots", "monitoring.ts:50"),
    ("POST", "api/admin/snapshot/create"): ("MonitoringApi.createSnapshot", "monitoring.ts:60"),
}

print(f"Total mapped client endpoints actively called: {len(mapping)}\n")
for (method, path), (caller, loc) in sorted(mapping.items(), key=lambda x: (x[0][1], x[0][0])):
    print(f"{method:<6} {path:<45} | Caller: {caller:<35} ({loc})")
