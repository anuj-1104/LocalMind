/** API endpoint path constants (relative to the configurable base URL). */

export const ENDPOINTS = {
  auth: {
    register: 'api/auth/register',
    login: 'api/auth/login',
    refresh: 'api/auth/refresh',
    me: 'api/auth/me',
    logout: 'api/auth/logout',
  },
  chat: {
    unified: 'api/chat',
    message: 'api/chat',
    sessions: 'api/chat/sessions',
    sessionMessages: (id: string) => `api/chat/sessions/${id}/messages`,
    deleteSession: (id: string) => `api/chat/sessions/${id}`,
    stream: 'api/chat',
    // Document Q&A and workspace RAG go through their dedicated unified
    // endpoints (live backend routes), not the plain chat endpoint.
    streamDocument: (id: string) => `api/documents/${id}/ask`,
    streamWorkspace: (id: string) => `api/workspaces/${id}/ask`,
  },
  ai: {
    query: 'api/ai/query',
    research: 'api/ai/research',
    researchCompare: 'api/ai/research/compare',
    agentsRun: 'api/ai/agents/run',
    tools: 'api/ai/tools',
    consent: 'api/ai/consent',
    dataAnalyze: 'api/ai/data/analyze',
    dataQuery: 'api/ai/data/query',
  },
  documents: {
    list: 'api/documents',
    upload: 'api/documents/upload',
    uploadText: 'api/documents/text',
    status: (id: string) => `api/documents/${id}/status`,
    batchStatus: 'api/documents/batch-status',
    get: (id: string) => `api/documents/${id}`,
    chunks: (id: string) => `api/documents/${id}/chunks`,
    ask: (id: string) => `api/documents/${id}/ask`,
    summarize: (id: string) => `api/documents/${id}/summarize`,
    compare: 'api/documents/compare',
    extractEntities: (id: string) => `api/documents/${id}/extract-entities`,
    extractTables: (id: string) => `api/documents/${id}/extract-tables`,
    flashcards: (id: string) => `api/documents/${id}/flashcards`,
    quiz: (id: string) => `api/documents/${id}/quiz`,
    export: (id: string) => `api/documents/${id}/export`,
    delete: (id: string) => `api/documents/${id}`,
    view: (id: string) => `api/documents/${id}/view`,
    file: (id: string) => `api/documents/${id}/file`,
    download: (id: string) => `api/documents/${id}/download`,
  },
  userGraph: {
    // NOTE: the live server exposes the graph only under /api/user/*;
    // there is no top-level /api/user-graph route.
    root: 'api/user/interest-graph',
    interestGraph: 'api/user/interest-graph',
    interests: 'api/user/interests',
  },
  search: {
    global: 'api/search',
    documents: 'api/search/documents',
    vectorStats: 'api/search/vector-stats',
    vectorOptimize: 'api/search/vector-optimize',
  },
  voice: {
    transcribe: 'api/voice/transcribe',
    synthesize: 'api/voice/synthesize',
  },
  monitoring: {
    models: 'api/models',
    modelPull: 'api/models/pull',
  },
  devices: {
    register: 'api/devices/register',
    list: 'api/devices',
  },
  workspaces: {
    list: 'api/workspaces',
    create: 'api/workspaces',
    get: (id: string) => `api/workspaces/${id}`,
    delete: (id: string) => `api/workspaces/${id}`,
    attachDocument: (id: string, docId: string) => `api/workspaces/${id}/documents/${docId}`,
    detachDocument: (id: string, docId: string) => `api/workspaces/${id}/documents/${docId}`,
    documents: (id: string) => `api/workspaces/${id}/documents`,
    summarize: (id: string) => `api/workspaces/${id}/summarize`,
    flashcards: (id: string) => `api/workspaces/${id}/flashcards`,
    quiz: (id: string) => `api/workspaces/${id}/quiz`,
    mindmap: (id: string) => `api/workspaces/${id}/mindmap`,
    studyGuide: (id: string) => `api/workspaces/${id}/study-guide`,
  },
  mobile: {
    notesSync: 'api/mobile/notes/sync',
    voiceAsk: 'api/mobile/voice/ask',
    notificationsSync: 'api/mobile/notifications/sync',
  },
  health: {
    root: 'api/health',
    ollama: 'api/health/ollama',
    ready: 'ready',
  },
  admin: {
    dashboard: 'api/admin/dashboard',
    diagnostics: 'api/admin/diagnostics',
    snapshotCreate: 'api/admin/snapshot/create',
    snapshotList: 'api/admin/snapshot/list',
  },
} as const;
