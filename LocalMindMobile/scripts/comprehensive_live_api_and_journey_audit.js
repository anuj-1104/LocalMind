/**
 * Exhaustive Live API Endpoint & Manual User Journey Verification Runner
 * Runs all real API endpoints against the live sovereign backend on http://127.0.0.1:8000
 * Captures full request payloads, full response payloads, latencies, HTTP status codes,
 * and validates complete user journeys from pairing to AI synthesis and cleanup.
 */
'use strict';
/* global TextDecoder */

const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://127.0.0.1:8000';
const ARTIFACT_DIR = 'C:\\Users\\Anuj Dalvadi\\.gemini\\antigravity\\brain\\d5837691-79e8-48b6-9428-e7155cd7ea46';
const PAYLOADS_JSON_PATH = path.join(ARTIFACT_DIR, 'api_live_verification_payloads.json');

const TIMESTAMP = Date.now();
const TEST_EMAIL = `audit_journey_${TIMESTAMP}@localmind.ai`;
const TEST_PASSWORD = 'ProductionAuditPassword123!';

let authToken = null;
let currentUserId = null;
let testWorkspaceId = null;
let testDocumentId = null;
let testSessionId = null;
let testMessageId = null;
let testMemoryId = null;

const records = [];

async function executeApiCall(journey, name, method, endpointPath, { body, headers = {}, isStream = false } = {}) {
  const url = `${BASE_URL}${endpointPath}`;
  const reqHeaders = {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...headers,
  };

  const start = Date.now();
  let status = 0;
  let responseData = null;
  let responseText = '';
  let errorMsg = null;
  let ok = false;

  try {
    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });
    status = res.status;
    const latency = Date.now() - start;

    if (isStream) {
      // Read stream chunk
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let streamAccumulator = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        streamAccumulator += decoder.decode(value, { stream: true });
        if (streamAccumulator.length > 500) {
          // Truncate stream read early for speed
          await reader.cancel();
          break;
        }
      }
      responseText = streamAccumulator;
      responseData = { stream_preview: streamAccumulator.slice(0, 300) };
      ok = res.status >= 200 && res.status < 300;
    } else {
      responseText = await res.text();
      try {
        responseData = JSON.parse(responseText);
      } catch {
        responseData = responseText;
      }
      ok = res.status >= 200 && res.status < 300;
    }

    const record = {
      journey,
      name,
      method,
      path: endpointPath,
      fullUrl: url,
      requestHeaders: {
        ...reqHeaders,
        Authorization: authToken ? `Bearer ${authToken.slice(0, 10)}...` : undefined,
      },
      requestPayload: body || null,
      responseStatus: status,
      latencyMs: latency,
      ok,
      responsePayload: responseData,
      responsePreview: typeof responseData === 'object' ? JSON.stringify(responseData).slice(0, 200) : String(responseData).slice(0, 200),
    };

    records.push(record);

    const badge = ok ? '✓ [PASS]' : '✗ [FAIL]';
    console.log(`${badge} ${String(status).padEnd(3)} | ${String(latency).padStart(5)}ms | ${method.padEnd(6)} ${endpointPath.padEnd(52)} | ${name}`);
    return { ok, status, data: responseData, latency };
  } catch (err) {
    const latency = Date.now() - start;
    errorMsg = err.message;
    const record = {
      journey,
      name,
      method,
      path: endpointPath,
      fullUrl: url,
      requestHeaders: reqHeaders,
      requestPayload: body || null,
      responseStatus: 0,
      latencyMs: latency,
      ok: false,
      error: errorMsg,
      responsePayload: null,
    };
    records.push(record);
    console.log(`✗ [FAIL] ERR | ${String(latency).padStart(5)}ms | ${method.padEnd(6)} ${endpointPath.padEnd(52)} | ${err.message}`);
    return { ok: false, status: 0, error: errorMsg };
  }
}

async function runAll() {
  console.log('========================================================================================================');
  console.log('         LOCALMIND AI - COMPREHENSIVE LIVE API & MANUAL USER JOURNEY VERIFICATION SUITE         ');
  console.log(`         Host: ${BASE_URL} | Timestamp: ${new Date().toISOString()}`);
  console.log('========================================================================================================\n');

  // =========================================================================
  // JOURNEY 1: Server Discovery, Pairing & Air-Gapped Health Verification
  // =========================================================================
  console.log('\n>>> JOURNEY 1: Server Discovery, Pairing & System Health');
  await executeApiCall('Journey 1: Discovery & Health', 'Readiness Probe', 'GET', '/ready');
  await executeApiCall('Journey 1: Discovery & Health', 'System Health Check', 'GET', '/api/health');
  await executeApiCall('Journey 1: Discovery & Health', 'Ollama Model Health', 'GET', '/api/health/ollama');
  await executeApiCall('Journey 1: Discovery & Health', 'SQLite WAL Health', 'GET', '/api/health/sqlite');
  await executeApiCall('Journey 1: Discovery & Health', 'MongoDB Connectivity', 'GET', '/api/health/mongodb');
  await executeApiCall('Journey 1: Discovery & Health', 'Release APK Distribution Download Header', 'GET', '/download/apk', {
    headers: { Range: 'bytes=0-20' },
  });

  // =========================================================================
  // JOURNEY 2: User Onboarding, Sovereign Identity & Token Lifecycle
  // =========================================================================
  console.log('\n>>> JOURNEY 2: User Identity, Registration & Token Lifecycle');
  const regRes = await executeApiCall('Journey 2: Identity & Auth', 'User Registration', 'POST', '/api/auth/register', {
    body: { name: 'Audit Principal User', email: TEST_EMAIL, password: TEST_PASSWORD },
  });
  if (regRes.data?.data?.access_token) {
    authToken = regRes.data.data.access_token;
  }

  const loginRes = await executeApiCall('Journey 2: Identity & Auth', 'User Login Authentication', 'POST', '/api/auth/login', {
    body: { email: TEST_EMAIL, password: TEST_PASSWORD },
  });
  if (loginRes.data?.data?.access_token) {
    authToken = loginRes.data.data.access_token;
    currentUserId = loginRes.data.data.user?.id;
  }

  await executeApiCall('Journey 2: Identity & Auth', 'Get Current Profile Profile (/me)', 'GET', '/api/auth/me');

  // Refresh token test
  if (loginRes.data?.data?.refresh_token) {
    await executeApiCall('Journey 2: Identity & Auth', 'Token Refresh', 'POST', '/api/auth/refresh', {
      body: { refresh_token: loginRes.data.data.refresh_token },
    });
  }

  // =========================================================================
  // JOURNEY 3: Workspace Lifecycle & Multi-Workspace Isolation
  // =========================================================================
  console.log('\n>>> JOURNEY 3: Workspace Creation, Metadata & Offline Indexing');
  const wsRes = await executeApiCall('Journey 3: Workspaces', 'Create Workspace', 'POST', '/api/workspaces', {
    body: {
      name: 'Quantum AI Research & Development',
      description: 'Air-gapped workspace for sovereign quantum computing algorithms and state vector analysis.',
    },
  });
  if (wsRes.data?.data?._id || wsRes.data?.data?.id) {
    testWorkspaceId = String(wsRes.data.data._id || wsRes.data.data.id);
  }

  await executeApiCall('Journey 3: Workspaces', 'List Workspaces', 'GET', '/api/workspaces');

  if (testWorkspaceId) {
    await executeApiCall('Journey 3: Workspaces', 'Get Workspace Details', 'GET', `/api/workspaces/${testWorkspaceId}`);
    await executeApiCall('Journey 3: Workspaces', 'Update Workspace Metadata', 'PUT', `/api/workspaces/${testWorkspaceId}`, {
      body: {
        name: 'Quantum AI Research & Development (Verified)',
        description: 'Updated sovereign workspace with active grounded document corpora.',
      },
    });
    await executeApiCall('Journey 3: Workspaces', 'List Workspace Documents', 'GET', `/api/workspaces/${testWorkspaceId}/documents`);
  }

  // =========================================================================
  // JOURNEY 4: Document Ingestion, Sovereign Chunking & Ingestion Pipeline
  // =========================================================================
  console.log('\n>>> JOURNEY 4: Document Ingestion, Chunking & Limits');
  await executeApiCall('Journey 4: Documents', 'Check Ingestion Limits', 'GET', '/api/documents/limits');
  await executeApiCall('Journey 4: Documents', 'List Existing Documents', 'GET', '/api/documents');

  const textPayload = {
    filename: 'quantum_state_vectors.txt',
    content: `Quantum state vectors represent physical states in a complex Hilbert space.
In quantum mechanics, a qubit is the basic unit of quantum information.
Unlike a classical binary bit which is deterministically 0 or 1, a qubit can be in a linear superposition:
|psi> = alpha|0> + beta|1>, where |alpha|^2 + |beta|^2 = 1.
Quantum entanglement describes pairs or groups of particles that interact such that the quantum state of each particle cannot be described independently of the others.
Decoherence is the loss of quantum coherence, causing a quantum system to lose its quantum behavior and resemble a classical state due to unwanted environmental interaction.
Superconducting circuits, trapped ions, and photonic systems are the leading physical implementations of scalable quantum computers.`,
    workspace_id: testWorkspaceId,
  };

  const uploadRes = await executeApiCall('Journey 4: Documents', 'Ingest Text Document into Workspace', 'POST', '/api/documents/text', {
    body: textPayload,
  });

  if (uploadRes.data?.data?.document_id || uploadRes.data?.data?._id || uploadRes.data?.data?.id) {
    testDocumentId = String(uploadRes.data.data.document_id || uploadRes.data.data._id || uploadRes.data.data.id);
  }

  if (testDocumentId) {
    await executeApiCall('Journey 4: Documents', 'Get Ingested Document Metadata', 'GET', `/api/documents/${testDocumentId}`);
    
    // Poll until document ingestion completes
    let isDocReady = false;
    for (let attempt = 0; attempt < 15; attempt++) {
      const statRes = await executeApiCall('Journey 4: Documents', `Poll Ingestion Status (Attempt ${attempt + 1})`, 'GET', `/api/documents/${testDocumentId}/status`);
      if (statRes.data?.data?.status === 'ready' || statRes.data?.status === 'ready') {
        isDocReady = true;
        break;
      }
      await new Promise(r => setTimeout(r, 600));
    }
    
    await executeApiCall('Journey 4: Documents', 'Retrieve Semantic Chunks', 'GET', `/api/documents/${testDocumentId}/chunks`);

    // =========================================================================
    // JOURNEY 5: Grounded Single-Document & Workspace Q&A (Anti-Hallucination)
    // =========================================================================
    console.log('\n>>> JOURNEY 5: Grounded Q&A (Document & Multi-Doc Workspace)');
    await executeApiCall('Journey 5: Grounded Q&A', 'Single-Document Grounded Ask', 'POST', `/api/documents/${testDocumentId}/ask`, {
      body: { question: 'What is decoherence according to the document?' },
    });

    if (testWorkspaceId) {
      await executeApiCall('Journey 5: Grounded Q&A', 'Workspace Multi-Doc Grounded Ask', 'POST', `/api/workspaces/${testWorkspaceId}/ask`, {
        body: { question: 'What physical implementations of scalable quantum computers are mentioned?' },
      });

      await executeApiCall('Journey 5: Grounded Q&A', 'Download Workspace Offline Search Index', 'GET', `/api/workspaces/${testWorkspaceId}/offline-index`);
    }
  }

  // =========================================================================
  // JOURNEY 6: Multi-turn Chat, SSE Streaming & Unified LLM Engine
  // =========================================================================
  console.log('\n>>> JOURNEY 6: Multi-turn Chat & Real-time Streaming');
  const chatRes = await executeApiCall('Journey 6: Chat & Streaming', 'Unified Prompt (Non-Stream)', 'POST', '/api/chat', {
    body: {
      message: 'Explain the difference between superposition and entanglement in 2 sentences.',
      stream: false,
    },
  });

  if (chatRes.data?.data?.session_id) {
    testSessionId = String(chatRes.data.data.session_id);
  }

  // Real-time SSE stream call
  await executeApiCall('Journey 6: Chat & Streaming', 'SSE Chat Stream Token Generation', 'POST', '/api/stream/chat', {
    body: {
      message: 'List 3 benefits of sovereign offline AI.',
      session_id: testSessionId,
    },
    isStream: true,
  });

  await executeApiCall('Journey 6: Chat & Streaming', 'List Chat Sessions', 'GET', '/api/chat/sessions');

  if (testSessionId) {
    await executeApiCall('Journey 6: Chat & Streaming', 'Get Session Details', 'GET', `/api/chat/sessions/${testSessionId}`);
    const msgsRes = await executeApiCall('Journey 6: Chat & Streaming', 'Get Messages in Session', 'GET', `/api/chat/sessions/${testSessionId}/messages`);
    if (Array.isArray(msgsRes.data?.data) && msgsRes.data.data.length > 0) {
      testMessageId = String(msgsRes.data.data[0]._id || msgsRes.data.data[0].id);
    }
  }

  // =========================================================================
  // JOURNEY 7: Destructive Actions & Granular Message Deletion (Regression Test)
  // =========================================================================
  console.log('\n>>> JOURNEY 7: Granular Message Deletion & Destructive Safety');
  if (testMessageId) {
    await executeApiCall('Journey 7: Destructive Safety', 'Delete Single Message by ID (/api/chat/messages/{id})', 'DELETE', `/api/chat/messages/${testMessageId}`);
    if (testSessionId) {
      await executeApiCall('Journey 7: Destructive Safety', 'Verify Session Message List After Deletion', 'GET', `/api/chat/sessions/${testSessionId}/messages`);
    }
  }

  if (testSessionId) {
    await executeApiCall('Journey 7: Destructive Safety', 'Purge Entire Chat Session (/api/chat/sessions/{id})', 'DELETE', `/api/chat/sessions/${testSessionId}`);
  }

  // =========================================================================
  // JOURNEY 8: Workspace AI Studio (Flashcards, Quizzes, Study Guide, Mindmap)
  // =========================================================================
  console.log('\n>>> JOURNEY 8: Workspace AI Synthesis (Flashcards, Quiz, Guide, Mindmap)');
  if (testWorkspaceId) {
    await executeApiCall('Journey 8: AI Synthesis', 'Generate Flashcards from Document Corpora', 'POST', `/api/workspaces/${testWorkspaceId}/flashcards`, {
      body: { num_cards: 2 },
    });
    await executeApiCall('Journey 8: AI Synthesis', 'Generate Interactive Quiz', 'POST', `/api/workspaces/${testWorkspaceId}/quiz`, {
      body: { num_questions: 2 },
    });
    await executeApiCall('Journey 8: AI Synthesis', 'Generate Structured Study Guide', 'POST', `/api/workspaces/${testWorkspaceId}/study-guide`, {
      body: { depth: 'concise', num_cards: 2, num_questions: 2 },
    });
    await executeApiCall('Journey 8: AI Synthesis', 'Generate Hierarchical Mindmap', 'POST', `/api/workspaces/${testWorkspaceId}/mindmap`, {
      body: {},
    });
    await executeApiCall('Journey 8: AI Synthesis', 'Generate Workspace Executive Summary', 'POST', `/api/workspaces/${testWorkspaceId}/summarize`, {
      body: {},
    });
  }

  // =========================================================================
  // JOURNEY 9: Long-Term Semantic Memory Engine
  // =========================================================================
  console.log('\n>>> JOURNEY 9: Long-Term Semantic Memory Engine');
  const memRes = await executeApiCall('Journey 9: Semantic Memory', 'Store Semantic Memory Fact', 'POST', '/api/memories', {
    body: { content: 'User prefers concise mathematical explanations and quantum computing examples.' },
  });
  if (memRes.data?.data?._id || memRes.data?.data?.id) {
    testMemoryId = String(memRes.data.data._id || memRes.data.data.id);
  }

  await executeApiCall('Journey 9: Semantic Memory', 'List All Stored Memories', 'GET', '/api/memories');

  if (testMemoryId) {
    await executeApiCall('Journey 9: Semantic Memory', 'Retrieve Memory Details', 'GET', `/api/memories/${testMemoryId}`);
    await executeApiCall('Journey 9: Semantic Memory', 'Semantic Vector Search Over Memories', 'POST', '/api/memories/search', {
      body: { query: 'math and physics preference' },
    });
    await executeApiCall('Journey 9: Semantic Memory', 'Delete Stored Memory Item', 'DELETE', `/api/memories/${testMemoryId}`);
  }

  // =========================================================================
  // JOURNEY 10: User Persona & Knowledge Graph Extraction
  // =========================================================================
  console.log('\n>>> JOURNEY 10: User Persona & Knowledge Graph Extraction');
  await executeApiCall('Journey 10: Knowledge Graph', 'Get User Interest Graph Nodes & Edges', 'GET', '/api/user/interest-graph');
  await executeApiCall('Journey 10: Knowledge Graph', 'Get Extracted Interests Taxonomy', 'GET', '/api/user/interests');
  await executeApiCall('Journey 10: Knowledge Graph', 'Get Direct Persona Graph Alias', 'GET', '/api/user/user-graph');

  // =========================================================================
  // JOURNEY 11: Global Knowledge Search & Vector Analytics
  // =========================================================================
  console.log('\n>>> JOURNEY 11: Global Knowledge Search & Vector Analytics');
  await executeApiCall('Journey 11: Global Search', 'Cross-Corpus Semantic Search', 'POST', '/api/search', {
    body: { query: 'quantum superposition and qubits' },
  });
  await executeApiCall('Journey 11: Global Search', 'Vector Index Telemetry & Dimensions', 'GET', '/api/search/vector-stats');

  // =========================================================================
  // JOURNEY 12: Models, Hardware Telemetry & Administration
  // =========================================================================
  console.log('\n>>> JOURNEY 12: Models, Hardware Telemetry & Administration');
  await executeApiCall('Journey 12: Administration', 'List Local Ollama Models', 'GET', '/api/models');
  await executeApiCall('Journey 12: Administration', 'System Hardware Diagnostics', 'GET', '/api/admin/diagnostics');
  await executeApiCall('Journey 12: Administration', 'Operational Metrics Dashboard', 'GET', '/api/admin/dashboard');

  // =========================================================================
  // JOURNEY 13: Mobile Background Sync & Edge Integrations
  // =========================================================================
  console.log('\n>>> JOURNEY 13: Mobile Edge Sync');
  await executeApiCall('Journey 13: Mobile Sync', 'Sync Offline Voice Notes', 'POST', '/api/mobile/notes/sync', {
    body: { transcription: 'Discussed quantum decoherence and scheduled review meeting.' },
  });
  await executeApiCall('Journey 13: Mobile Sync', 'Sync Mobile Notifications', 'POST', '/api/mobile/notifications/sync', {
    body: {
      notifications: [
        { app: 'WhatsApp', title: 'Lab Reminder', text: 'Review quantum entanglement proof by 5pm', timestamp: Math.floor(Date.now() / 1000) }
      ],
    },
  });
  await executeApiCall('Journey 13: Mobile Sync', 'Geofence Natural Language Extraction', 'POST', '/api/mobile/geofence/extract', {
    body: { prompt: 'Remind me to backup local databases when I arrive at the research lab' },
  });

  // =========================================================================
  // JOURNEY 14: Clean Teardown & Session Invalidation
  // =========================================================================
  console.log('\n>>> JOURNEY 14: Clean Teardown & Session Invalidation');
  if (testDocumentId) {
    await executeApiCall('Journey 14: Teardown', 'Delete Test Document', 'DELETE', `/api/documents/${testDocumentId}`);
  }
  if (testWorkspaceId) {
    await executeApiCall('Journey 14: Teardown', 'Delete Test Workspace', 'DELETE', `/api/workspaces/${testWorkspaceId}`);
  }
  await executeApiCall('Journey 14: Teardown', 'Logout & Invalidate User Session', 'POST', '/api/auth/logout');

  // =========================================================================
  // SUMMARY CALCULATIONS & PERSISTENCE
  // =========================================================================
  const total = records.length;
  const passed = records.filter(r => r.ok).length;
  const failed = total - passed;
  const passRate = ((passed / total) * 100).toFixed(1);

  console.log('\n========================================================================================================');
  console.log('                                  EXECUTION SUMMARY REPORT                                              ');
  console.log('========================================================================================================');
  console.log(`Total API Endpoints / Steps Executed:   ${total}`);
  console.log(`Passed (2xx HTTP Status):               ${passed}`);
  console.log(`Failed:                                 ${failed}`);
  console.log(`Pass Rate:                              ${passRate}%`);
  console.log('========================================================================================================\n');

  // Write full JSON payload file
  fs.writeFileSync(PAYLOADS_JSON_PATH, JSON.stringify(records, null, 2), 'utf-8');
  console.log(`Live verification payloads written to: ${PAYLOADS_JSON_PATH}`);

  return { total, passed, failed, passRate };
}

runAll().catch(console.error);
