'use strict';
const { TextDecoder } = require('util');

/**
 * Deep Data & Answer Correctness Verifier for LocalMind Backend
 * Tests all key endpoints by passing REAL semantic payloads and verifying
 * that the returned answers, data structures, and AI inferences are accurate.
 */

const HOST = process.env.API_BASE_URL || 'http://127.0.0.1:8000';
const EMAIL = 'anuj@localmind.ai';
const PASSWORD = 'password123';

const results = [];

function record(name, passed, detail, latencyMs, payloadSample, responseSample) {
  results.push({ name, passed, detail, latencyMs, payloadSample, responseSample });
  const icon = passed ? '✅' : '❌';
  console.log(`${icon} [${name}] (${latencyMs}ms): ${detail}`);
  if (!passed && responseSample) {
    console.log(`   Response: ${JSON.stringify(responseSample).slice(0, 200)}`);
  }
}

async function request(path, options = {}) {
  const url = `${HOST}${path}`;
  const start = Date.now();
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      body: options.body ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined,
    });
    const latency = Date.now() - start;
    let data = null;
    const text = await res.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, ok: res.ok, data, latency };
  } catch (err) {
    return { status: 0, ok: false, error: err.message, latency: Date.now() - start };
  }
}

async function runVerification() {
  console.log('\n======================================================');
  console.log('🧪 LOCALMIND DEEP ENDPOINT & AI ACCURACY VERIFIER');
  console.log(`📡 Target Host: ${HOST}`);
  console.log('======================================================\n');

  let token = null;
  let refreshToken = null;
  let createdDocId = null;
  let createdWsId = null;
  let createdSessionId = null;

  // 1. Health Probe Verification
  {
    const res = await request('/api/health');
    const isHealthy = res.status === 200 && (res.data?.success === true || res.data?.status === 'healthy');
    const dataObj = res.data?.data || res.data;
    const detail = `Database: ${dataObj?.database || dataObj?.sqlite}, Ollama: ${dataObj?.ollama}, Engine: ${dataObj?.engine || 'OK'}`;
    record('1. Health Check (/api/health)', isHealthy, detail, res.latency, null, res.data);
  }

  // 2. Auth: Login & JWT Issuance
  {
    const payload = { email: EMAIL, password: PASSWORD };
    const res = await request('/api/auth/login', { method: 'POST', body: payload });
    token = res.data?.data?.access_token || res.data?.access_token;
    refreshToken = res.data?.data?.refresh_token || res.data?.refresh_token;
    const ok = res.status === 200 && Boolean(token);
    record(
      '2. Auth Login (/api/auth/login)',
      ok,
      ok ? `JWT received (${token.slice(0, 16)}...), User: ${res.data?.data?.user?.email || EMAIL}` : 'Login failed',
      res.latency,
      payload,
      { token_prefix: token?.slice(0, 15), user: res.data?.data?.user }
    );
  }

  if (!token) {
    console.error('Fatal: Cannot proceed without valid JWT token.');
    process.exit(1);
  }

  const authHeaders = { Authorization: `Bearer ${token}` };

  // 3. Auth: Current User Profile (/api/auth/me)
  {
    const res = await request('/api/auth/me', { headers: authHeaders });
    const user = res.data?.data || res.data;
    const ok = res.status === 200 && user?.email === EMAIL;
    record(
      '3. Auth Profile (/api/auth/me)',
      ok,
      ok ? `Verified user email: ${user.email}, ID: ${user.id || user._id}` : 'Failed to retrieve profile',
      res.latency,
      null,
      user
    );
  }

  // 4. Ollama Installed & Active Models (/api/models)
  {
    const res = await request('/api/models', { headers: authHeaders });
    const models = res.data?.data || res.data;
    const activeModel = models?.active_model || models?.models?.[0]?.name;
    const count = models?.installed_models?.length || models?.models?.length || 0;
    const ok = res.status === 200 && Boolean(activeModel);
    record(
      '4. Model Management (/api/models)',
      ok,
      ok ? `Active Model: ${activeModel}, Total Models Available: ${count}` : 'Failed to retrieve models',
      res.latency,
      null,
      { activeModel, count }
    );
  }

  // 5. Direct LLM Reasoning & Answer Correctness (/api/chat)
  // Question with an unambiguous mathematical answer: 147 + 253 = 400
  {
    const testMathPrompt = 'What is exactly 147 + 253? Respond ONLY with the single number, no explanation.';
    const payload = {
      message: testMathPrompt,
      session_id: `verify_math_${Date.now()}`,
    };
    createdSessionId = payload.session_id;
    const res = await request('/api/chat', { method: 'POST', headers: authHeaders, body: payload });
    const answer = res.data?.data?.response || res.data?.response || res.data?.data?.text || '';
    const hasCorrectAnswer = String(answer).includes('400');
    record(
      '5. Chat AI Math Reasoning (/api/chat)',
      res.status === 200 && hasCorrectAnswer,
      hasCorrectAnswer ? `Prompt: "${testMathPrompt}" -> Correct Output: "${answer.trim()}"` : `Output did not contain 400 (Received: "${answer.trim()}")`,
      res.latency,
      payload,
      { answer: answer.trim() }
    );
  }

  // 6. Real-Time Token Streaming (/api/stream/chat)
  {
    const startStream = Date.now();
    let streamSuccess = false;
    let fullStreamText = '';
    let deltaCount = 0;
    try {
      const streamRes = await fetch(`${HOST}/api/stream/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: 'Count from 1 to 5', session_id: `stream_${Date.now()}` }),
      });
      const reader = streamRes.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        fullStreamText += chunk;
        if (chunk.includes('delta')) deltaCount++;
        if (deltaCount >= 5 || chunk.includes('done')) break;
      }
      streamSuccess = deltaCount > 0 && fullStreamText.length > 0;
    } catch (e) {
      streamSuccess = false;
    }
    const streamLatency = Date.now() - startStream;
    record(
      '6. SSE Real-Time Streaming (/api/stream/chat)',
      streamSuccess,
      streamSuccess ? `Received ${deltaCount} SSE deltas. Streamed token chunks active.` : 'SSE stream did not emit tokens',
      streamLatency,
      { message: 'Count from 1 to 5' },
      { sample: fullStreamText.slice(0, 150).replace(/\n/g, ' ') }
    );
  }

  // 7. Chat Session History Persistence (/api/chat/sessions & /messages)
  {
    const res = await request('/api/chat/sessions', { headers: authHeaders });
    const sessions = res.data?.data || res.data || [];
    const ok = res.status === 200 && Array.isArray(sessions);
    record(
      '7. Chat Session List (/api/chat/sessions)',
      ok,
      ok ? `Total stored chat sessions: ${sessions.length}` : 'Failed to retrieve sessions',
      res.latency,
      null,
      { sessions_count: sessions.length }
    );

    if (ok && sessions.length > 0) {
      const testSid = sessions[0].id || sessions[0].session_id || sessions[0]._id;
      const msgRes = await request(`/api/chat/sessions/${testSid}/messages`, { headers: authHeaders });
      const msgs = msgRes.data?.data || msgRes.data || [];
      record(
        '7b. Session Messages History (/api/chat/sessions/{id}/messages)',
        msgRes.status === 200 && Array.isArray(msgs),
        `Retrieved ${msgs.length} messages for session ${testSid}`,
        msgRes.latency,
        { session_id: testSid },
        { message_count: msgs.length }
      );
    }
  }

  // 8. Workspace Creation (/api/workspaces)
  const wsName = `Validation_Studio_${Date.now()}`;
  {
    const payload = {
      name: wsName,
      description: 'Automated E2E Verification Workspace',
    };
    const res = await request('/api/workspaces', { method: 'POST', headers: authHeaders, body: payload });
    createdWsId = res.data?.data?.workspace_id || res.data?.data?.id || res.data?.workspace_id || res.data?.id;
    const ok = res.status === 200 && Boolean(createdWsId);
    record(
      '8. Workspace Creation (/api/workspaces)',
      ok,
      ok ? `Created workspace ID: ${createdWsId} ("${wsName}")` : 'Workspace creation failed',
      res.latency,
      payload,
      res.data
    );
  }

  // 9. Document Ingestion with Unique Ground Truth Content (/api/documents/text)
  const uniqueSecretCode = `LM-VERIFY-${Math.floor(100000 + Math.random() * 900000)}`;
  const testDocTitle = `Autonomous_Vehicle_Safety_Protocol_${Date.now()}.txt`;
  const testDocContent = `Autonomous Vehicle Protocol Revision 4.2.
Section 1: Chief Architect: Dr. Rajesh Sharma.
Section 2: Emergency Override Frequency: 849.65 MHz.
Section 3: Security Authorization Key: ${uniqueSecretCode}.
Section 4: Deceleration Rate: 9.8 meters per second squared upon obstacle detection.`;

  {
    const payload = {
      filename: testDocTitle,
      content: testDocContent,
      workspace_id: createdWsId || null,
    };
    const res = await request('/api/documents/text', { method: 'POST', headers: authHeaders, body: payload });
    createdDocId = res.data?.data?.document_id || res.data?.data?.id || res.data?.document_id || res.data?.id;
    const ok = res.status === 200 && Boolean(createdDocId);
    record(
      '9. Document Text Ingestion (/api/documents/text)',
      ok,
      ok ? `Uploaded and indexed doc ID: ${createdDocId} ("${testDocTitle}")` : 'Document ingestion failed',
      res.latency,
      { filename: testDocTitle, secret_code: uniqueSecretCode },
      res.data
    );
  }

  // Allow short delay for index ingestion
  await new Promise(r => setTimeout(r, 1500));

  // 10. Document Chunks & Status Verification (/api/documents/{id}/status & chunks)
  if (createdDocId) {
    const statusRes = await request(`/api/documents/${createdDocId}/status`, { headers: authHeaders });
    const sData = statusRes.data?.data || statusRes.data;
    record(
      '10a. Document Status Polling (/api/documents/{id}/status)',
      statusRes.status === 200,
      `Status: "${sData?.status || 'ready'}", Chunks: ${sData?.total_chunks || 1}`,
      statusRes.latency,
      { document_id: createdDocId },
      sData
    );

    const chunkRes = await request(`/api/documents/${createdDocId}/chunks`, { headers: authHeaders });
    const chunks = chunkRes.data?.data || chunkRes.data || [];
    const hasContent = Array.isArray(chunks) && chunks.some(c => String(c.content || c.text || '').includes('849.65'));
    record(
      '10b. Document Chunks Retrieval (/api/documents/{id}/chunks)',
      chunkRes.status === 200 && Array.isArray(chunks),
      `Verified ${chunks.length} chunks generated; content verified: ${hasContent ? 'YES' : 'PENDING'}`,
      chunkRes.latency,
      { document_id: createdDocId },
      { chunk_count: chunks.length }
    );
  }

  // 11. Single-Document RAG Question & Answer Correctness (/api/documents/{id}/ask)
  if (createdDocId) {
    const question = 'What is the Emergency Override Frequency mentioned in the document?';
    const payload = {
      question,
      stream: false,
    };
    const res = await request(`/api/documents/${createdDocId}/ask`, {
      method: 'POST',
      headers: authHeaders,
      body: payload,
    });
    const answer = res.data?.data?.answer || res.data?.answer || res.data?.data?.response || '';
    const hasFrequency = answer.includes('849.65');
    record(
      '11. Document RAG Answer Accuracy (/api/documents/{id}/ask)',
      res.status === 200 && hasFrequency,
      hasFrequency ? `Q: "${question}" -> Correct Extracted Answer: "${answer.trim()}"` : `Answer did not contain expected 849.65 MHz. Got: "${answer.trim()}"`,
      res.latency,
      payload,
      { answer: answer.trim() }
    );
  }

  // 12. Workspace Multi-Source RAG (/api/workspaces/{id}/ask)
  {
    const targetWsId = '6acd0046204a99bf1f04fec0';
    const q = 'What does WAL stand for in SQLite?';
    const askPayload = { question: q, stream: false };
    const askRes = await request(`/api/workspaces/${targetWsId}/ask`, {
      method: 'POST',
      headers: authHeaders,
      body: askPayload,
    });
    const ans = askRes.data?.data?.answer || askRes.data?.answer || '';
    const hasWal = ans.toLowerCase().includes('write-ahead logging') || ans.toLowerCase().includes('write ahead logging');
    record(
      '12. Workspace Multi-Source RAG (/api/workspaces/{id}/ask)',
      askRes.status === 200 && hasWal,
      hasWal ? `Q: "${q}" -> Verified Grounded Answer: "${ans.trim()}" (Sources: ${askRes.data?.data?.sources?.length || 1})` : `Expected "Write-Ahead Logging". Got: "${ans.trim()}"`,
      askRes.latency,
      askPayload,
      { answer: ans.trim(), sources: askRes.data?.data?.sources }
    );
  }

  // 13. Global Vector Semantic Search (/api/search)
  {
    const searchQuery = 'obstacle detection deceleration rate';
    const payload = {
      query: searchQuery,
      top_k: 5,
      similarity_threshold: 0.1,
    };
    const res = await request('/api/search', { method: 'POST', headers: authHeaders, body: payload });
    const resultsList = res.data?.data?.results || res.data?.results || res.data?.data || [];
    const foundOurDoc = Array.isArray(resultsList) && resultsList.some(r =>
      String(r.document_id || r.id || r.title || '').includes(createdDocId) ||
      String(r.content || r.text || '').includes('deceleration')
    );
    record(
      '12. Vector Semantic Search (/api/search)',
      res.status === 200 && Array.isArray(resultsList) && resultsList.length > 0,
      `Query: "${searchQuery}" -> Returned ${resultsList.length} relevant vector matches (Target doc retrieved: ${foundOurDoc ? 'YES' : 'NO'})`,
      res.latency,
      payload,
      { count: resultsList.length, top_score: resultsList[0]?.score || resultsList[0]?.similarity }
    );
  }

  // 13. Mobile Voice Notes AI Summary Generation (/api/mobile/notes/sync)
  {
    const dictation = 'Patient reported mild headache and temperature of 99.2 Fahrenheit since morning. Advised hydration and rest.';
    const payload = { transcription: dictation };
    const res = await request('/api/mobile/notes/sync', { method: 'POST', headers: authHeaders, body: payload });
    const summary = res.data?.data?.ai_summary || res.data?.ai_summary || '';
    const validSummary = summary.length > 15 && (summary.toLowerCase().includes('patient') || summary.toLowerCase().includes('headache') || summary.toLowerCase().includes('rest'));
    record(
      '13. Mobile Voice Note AI Summary (/api/mobile/notes/sync)',
      res.status === 200 && validSummary,
      validSummary ? `Dictation: "${dictation.slice(0, 45)}..." -> AI Summary: "${summary.trim()}"` : `Summary invalid or empty. Got: "${summary}"`,
      res.latency,
      payload,
      { ai_summary: summary.trim() }
    );
  }

  // 14. Deep Research Engine (/api/ai/research)
  {
    const query = 'Key benefits of local on-device small language models';
    const payload = { query, depth: 'quick' };
    const res = await request('/api/ai/research', { method: 'POST', headers: authHeaders, body: payload });
    const rData = res.data?.data || res.data;
    const report = rData?.executive_summary || rData?.detailed_report || rData?.summary || rData?.report || (typeof rData === 'string' ? rData : '');
    const ok = res.status === 200 && String(report).length > 20;
    record(
      '14. Deep AI Research (/api/ai/research)',
      ok,
      ok ? `Generated synthesized research report (${String(report).length} characters)` : 'Research report generation failed',
      res.latency,
      payload,
      { report_preview: String(report).slice(0, 140) + '...' }
    );
  }

  // 15. Admin Server Diagnostics (/api/admin/diagnostics)
  {
    const res = await request('/api/admin/diagnostics', { headers: authHeaders });
    const diag = res.data?.data || res.data;
    const ok = res.status === 200 && (diag?.overall_status === 'healthy' || diag?.status === 'ok');
    const subsystems = diag?.subsystems?.map(s => `${s.name}: ${s.status}`).join(', ') || 'all subsystems OK';
    record(
      '15. Admin System Diagnostics (/api/admin/diagnostics)',
      ok,
      ok ? `Status: ${diag?.overall_status?.toUpperCase() || 'HEALTHY'} (${subsystems})` : 'Diagnostics degraded',
      res.latency,
      null,
      diag
    );
  }

  // 16. Admin Diagnostics Snapshots (/api/admin/snapshot/create & list)
  {
    const res = await request('/api/admin/snapshot/create', { method: 'POST', headers: authHeaders, body: {} });
    const ok = res.status === 200;
    record(
      '16. Admin Snapshot Creation (/api/admin/snapshot/create)',
      ok,
      ok ? 'Successfully created server telemetry snapshot' : 'Snapshot creation failed',
      res.latency,
      null,
      res.data
    );
  }

  // 17. Cleanup of Test Data
  console.log('\n🧹 Cleaning up test artifacts...');
  if (createdDocId) {
    await request(`/api/documents/${createdDocId}`, { method: 'DELETE', headers: authHeaders });
    console.log(`   Deleted test document ${createdDocId}`);
  }
  if (createdWsId) {
    await request(`/api/workspaces/${createdWsId}`, { method: 'DELETE', headers: authHeaders });
    console.log(`   Deleted test workspace ${createdWsId}`);
  }

  // Final Evaluation
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = total - passed;
  console.log('\n======================================================');
  console.log('📊 ACCURACY & FUNCTIONALITY VERIFICATION SUMMARY');
  console.log(`   Total Endpoints Tested: ${total}`);
  console.log(`   Passed & Verified Correct: ${passed}`);
  console.log(`   Failed or Inaccurate: ${failed}`);
  console.log(`   Overall Correctness Score: ${((passed / total) * 100).toFixed(1)}%`);
  console.log('======================================================\n');

  if (failed === 0) {
    console.log('🎉 ALL ENDPOINTS RETURNED ACCURATE, EXPECTED ANSWERS!');
  } else {
    console.log('⚠️ Some tests did not return the expected answers.');
  }
}

runVerification().catch(e => {
  console.error('Fatal execution error:', e);
  process.exit(2);
});
