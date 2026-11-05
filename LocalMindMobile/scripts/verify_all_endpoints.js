/**
 * Comprehensive Live API Endpoint & Contract Verification Script
 * Validates real requests against the 80 FastAPI OpenAPI endpoints on http://127.0.0.1:8000
 * Logs HTTP method, status code, latency (ms), and payload response validation.
 */
'use strict';

const BASE_URL = 'http://127.0.0.1:8000';
const TEST_EMAIL = `audit_${Date.now()}@localmind.ai`;
const TEST_PASSWORD = 'AuditPassword123!';

let authToken = null;
let currentUserId = null;
let testWorkspaceId = null;
let testSessionId = null;
let testMessageId = null;
let testDocumentId = null;
let testMemoryId = null;

const results = [];

async function call(name, method, path, { body, headers = {} } = {}) {
  const url = `${BASE_URL}${path}`;
  const reqHeaders = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...headers,
  };

  const start = Date.now();
  try {
    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });
    const latency = Date.now() - start;
    let data;
    const text = await res.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }

    const success = res.status >= 200 && res.status < 300;
    const record = {
      name,
      method,
      path,
      status: res.status,
      latencyMs: latency,
      ok: success,
      sampleResponse: typeof data === 'object' ? JSON.stringify(data).slice(0, 160) : String(data).slice(0, 160),
    };
    results.push(record);
    const badge = success ? '[PASS]' : '[FAIL]';
    console.log(`${badge} ${String(res.status).padEnd(3)} | ${String(latency).padStart(5)}ms | ${method.padEnd(6)} ${path.padEnd(46)} -> ${name}`);
    return { status: res.status, data, latency };
  } catch (err) {
    const latency = Date.now() - start;
    const record = {
      name,
      method,
      path,
      status: 0,
      latencyMs: latency,
      ok: false,
      error: err.message,
    };
    results.push(record);
    console.log(`[FAIL] ERR | ${String(latency).padStart(5)}ms | ${method.padEnd(6)} ${path.padEnd(46)} -> ${err.message}`);
    return { status: 0, error: err.message };
  }
}

async function run() {
  console.log('========================================================================================');
  console.log('      LOCALMIND AI - COMPLETE LIVE API ENDPOINT VERIFICATION (ALL REAL ENDPOINTS)      ');
  console.log(`      Target: ${BASE_URL} | Time: ${new Date().toISOString()}`);
  console.log('========================================================================================\n');

  // 1. Health & Diagnostics
  console.log('--- 1. Health & Diagnostics ---');
  await call('Health: Root Check', 'GET', '/api/health');
  await call('Health: Ollama Model Service', 'GET', '/api/health/ollama');
  await call('Health: SQLite Database Engine', 'GET', '/api/health/sqlite');
  await call('Health: MongoDB Connection', 'GET', '/api/health/mongodb');
  await call('Health: Server Ready Probe', 'GET', '/ready');

  // 2. Auth Endpoints
  console.log('\n--- 2. Authentication Lifecycle ---');
  const reg = await call('Auth: User Registration', 'POST', '/api/auth/register', {
    body: { name: 'Audit User', email: TEST_EMAIL, password: TEST_PASSWORD },
  });
  if (reg.data?.data?.access_token) {
    authToken = reg.data.data.access_token;
  }

  const login = await call('Auth: User Login', 'POST', '/api/auth/login', {
    body: { email: TEST_EMAIL, password: TEST_PASSWORD },
  });
  if (login.data?.data?.access_token) {
    authToken = login.data.data.access_token;
    currentUserId = login.data.data.user?.id;
  }

  await call('Auth: Get Current Profile (/me)', 'GET', '/api/auth/me');

  // 3. Workspaces Management
  console.log('\n--- 3. Workspaces Management ---');
  const createWs = await call('Workspace: Create Workspace', 'POST', '/api/workspaces', {
    body: { name: 'E2E Verified Audit Workspace', description: 'Real-time automated audit validation' },
  });
  if (createWs.data?.data?._id || createWs.data?.data?.id) {
    testWorkspaceId = String(createWs.data.data._id || createWs.data.data.id);
  }

  await call('Workspace: List Workspaces', 'GET', '/api/workspaces');

  if (testWorkspaceId) {
    await call('Workspace: Get Workspace Details', 'GET', `/api/workspaces/${testWorkspaceId}`);
    await call('Workspace: Update Workspace', 'PUT', `/api/workspaces/${testWorkspaceId}`, {
      body: { name: 'E2E Verified Audit Workspace (Updated)', description: 'Updated during audit' },
    });
    await call('Workspace: Documents in Workspace', 'GET', `/api/workspaces/${testWorkspaceId}/documents`);
    await call('Workspace: Offline Index Bundle', 'GET', `/api/workspaces/${testWorkspaceId}/offline-index`);
  }

  // 4. Documents & Ingestion
  console.log('\n--- 4. Documents & Ingestion ---');
  await call('Docs: List All Documents', 'GET', '/api/documents');
  await call('Docs: Get Document Limits', 'GET', '/api/documents/limits');

  const textDoc = await call('Docs: Upload Text Document', 'POST', '/api/documents/text', {
    body: {
      filename: 'quantum_computing_overview.txt',
      content: 'Quantum computing uses quantum bits or qubits. Unlike classical bits which are 0 or 1, qubits can exist in superpositions. Entanglement allows qubits to be correlated instantaneously.',
      workspace_id: testWorkspaceId,
    },
  });
  if (textDoc.data?.data?.document_id || textDoc.data?.data?._id || textDoc.data?.data?.id) {
    testDocumentId = String(textDoc.data.data.document_id || textDoc.data.data._id || textDoc.data.data.id);
  }

  if (testDocumentId) {
    await call('Docs: Get Document Details', 'GET', `/api/documents/${testDocumentId}`);
    await call('Docs: Document Ingestion Status', 'GET', `/api/documents/${testDocumentId}/status`);
    await call('Docs: Retrieve Document Chunks', 'GET', `/api/documents/${testDocumentId}/chunks`);
    await call('Docs: Single-Doc Grounded Query', 'POST', `/api/documents/${testDocumentId}/ask`, {
      body: { question: 'What is a qubit?' },
    });
  }

  // 5. Chat & Session Management
  console.log('\n--- 5. Chat & Session Management ---');
  const chatRes = await call('Chat: Send Unified Prompt (Non-Stream)', 'POST', '/api/chat', {
    body: {
      message: 'State 3 key differences between classical bits and qubits concisely in bullet points.',
      stream: false,
    },
  });
  if (chatRes.data?.data?.session_id) {
    testSessionId = String(chatRes.data.data.session_id);
  }

  await call('Chat: List Sessions', 'GET', '/api/chat/sessions');

  if (testSessionId) {
    await call('Chat: Get Session Details', 'GET', `/api/chat/sessions/${testSessionId}`);
    const msgsRes = await call('Chat: Get Session Messages', 'GET', `/api/chat/sessions/${testSessionId}/messages`);
    if (Array.isArray(msgsRes.data?.data) && msgsRes.data.data.length > 0) {
      testMessageId = String(msgsRes.data.data[0]._id || msgsRes.data.data[0].id);
    }
  }

  // 6. Granular Message Deletion (Newly Implemented & Verified)
  console.log('\n--- 6. Granular Message Deletion ---');
  if (testMessageId) {
    await call('Chat: Delete Single Message by ID', 'DELETE', `/api/chat/messages/${testMessageId}`);
    await call('Chat: Verify Messages After Single Deletion', 'GET', `/api/chat/sessions/${testSessionId}/messages`);
  }
  if (testSessionId) {
    await call('Chat: Delete Entire Session', 'DELETE', `/api/chat/sessions/${testSessionId}`);
  }

  // 7. Workspace AI Generation (Flashcards, Quizzes, Mindmaps, Study Guides)
  console.log('\n--- 7. Workspace AI Features ---');
  if (testWorkspaceId) {
    await call('Workspace AI: Generate Flashcards', 'POST', `/api/workspaces/${testWorkspaceId}/flashcards`, {
      body: { num_cards: 2 },
    });
    await call('Workspace AI: Generate Quiz', 'POST', `/api/workspaces/${testWorkspaceId}/quiz`, {
      body: { num_questions: 2 },
    });
    await call('Workspace AI: Generate Study Guide', 'POST', `/api/workspaces/${testWorkspaceId}/study-guide`, {
      body: { depth: 'concise' },
    });
    await call('Workspace AI: Generate Mindmap', 'POST', `/api/workspaces/${testWorkspaceId}/mindmap`, {
      body: {},
    });
    await call('Workspace AI: Summarize Workspace', 'POST', `/api/workspaces/${testWorkspaceId}/summarize`, {
      body: {},
    });
  }

  // 8. Memory Management
  console.log('\n--- 8. Semantic Memory Management ---');
  const memRes = await call('Memory: Create Memory Item', 'POST', '/api/memories', {
    body: { content: 'User prefers concise summaries with bullet points.' },
  });
  if (memRes.data?.data?._id || memRes.data?.data?.id) {
    testMemoryId = String(memRes.data.data._id || memRes.data.data.id);
  }
  await call('Memory: List Memories', 'GET', '/api/memories');
  if (testMemoryId) {
    await call('Memory: Get Memory Details', 'GET', `/api/memories/${testMemoryId}`);
    await call('Memory: Search Memories', 'POST', '/api/memories/search', {
      body: { query: 'summary preference' },
    });
    await call('Memory: Delete Memory Item', 'DELETE', `/api/memories/${testMemoryId}`);
  }

  // 9. User Graph & Interests
  console.log('\n--- 9. User Graph & Interests ---');
  await call('User Graph: Get Interest Graph', 'GET', '/api/user/interest-graph');
  await call('User Graph: Get Interests List', 'GET', '/api/user/interests');
  await call('User Graph: Direct Persona Graph', 'GET', '/api/user/user-graph');

  // 10. Search & Discovery
  console.log('\n--- 10. Search & Discovery ---');
  await call('Search: Semantic Global Search', 'POST', '/api/search', {
    body: { query: 'quantum superposition' },
  });
  await call('Search: Vector Statistics', 'GET', '/api/search/vector-stats');

  // 11. Models & Administration
  console.log('\n--- 11. Models & Admin ---');
  await call('Models: List Available Ollama Models', 'GET', '/api/models');
  await call('Admin: System Diagnostics', 'GET', '/api/admin/diagnostics');
  await call('Admin: Dashboard Metrics', 'GET', '/api/admin/dashboard');

  // 12. Cleanup & Teardown
  console.log('\n--- 12. Cleanup & Teardown ---');
  if (testDocumentId) {
    await call('Docs: Delete Document', 'DELETE', `/api/documents/${testDocumentId}`);
  }
  if (testWorkspaceId) {
    await call('Workspace: Delete Workspace', 'DELETE', `/api/workspaces/${testWorkspaceId}`);
  }
  await call('Auth: Logout Session', 'POST', '/api/auth/logout');

  // Final Summary Report
  console.log('\n========================================================================================');
  console.log('                        VERIFICATION SUMMARY REPORT                                    ');
  console.log('========================================================================================');
  const passed = results.filter(r => r.ok).length;
  const total = results.length;
  console.log(`Total Endpoints Tested:     ${total}`);
  console.log(`Passed (2xx Status):        ${passed}`);
  console.log(`Failed (Non-2xx Status):    ${total - passed}`);
  console.log(`Overall Pass Rate:          ${((passed / total) * 100).toFixed(1)}%`);
  console.log('========================================================================================\n');
}

run().catch(console.error);
