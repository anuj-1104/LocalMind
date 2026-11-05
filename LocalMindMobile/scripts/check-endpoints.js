'use strict';

const arg = k => process.argv.find(a => a.startsWith(`${k}=`))?.split('=')[1];
const HOST = (process.argv.find(a => a.startsWith('http')) || arg('--host') || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const EMAIL = arg('--email') || 'anuj@localmind.ai';
const PASSWORD = arg('--password') || 'password123';

const HEADERS = { 'Content-Type': 'application/json' };
let TOKEN = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(method, path, { body, token } = {}) {
  const url = path.startsWith('http') ? path : `${HOST}${path}`;
  const headers = { ...HEADERS, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  try {
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    let text = '';
    try { text = await res.text(); } catch { }
    return { status: res.status, text };
  } catch (e) {
    return { status: 0, text: String(e.message || e) };
  }
}

const PASS_CODES = new Set([200, 201, 202, 204, 400, 401, 403, 409, 422, 503]);
const MISSING_CODES = new Set([404, 405, 501, 0]);

function chalk(color, s) {
  const c = { green: 32, red: 31, yellow: 33, cyan: 36, dim: 2 }[color];
  return process.stdout.isatty ? `\u001b[${c}m${s}\u001b[0m` : s;
}
/* endpoint list mirrors src/constants/endpoints.ts exactly */
const ENDPOINTS = [
  /* ---- Auth ---- */
  { name: 'Auth: Register', method: 'POST', path: '/api/auth/register', auth: 0, core: 1 },
  { name: 'Auth: Login', method: 'POST', path: '/api/auth/login', auth: 0, core: 1 },
  { name: 'Auth: Refresh', method: 'POST', path: '/api/auth/refresh', auth: 0, core: 1 },
  { name: 'Auth: Me', method: 'GET', path: '/api/auth/me', auth: 1, core: 1 },
  { name: 'Auth: Logout', method: 'POST', path: '/api/auth/logout', auth: 1, core: 1 },
  /* ---- Health ---- */
  { name: 'Health: Root', method: 'GET', path: '/api/health', auth: 0, core: 1 },
  { name: 'Health: Ollama', method: 'GET', path: '/api/health/ollama', auth: 0, core: 1 },
  { name: 'Health: Ready', method: 'GET', path: '/ready', auth: 0, core: 1 },
  /* ---- Chat ---- */
  { name: 'Chat: Send (unified)', method: 'POST', path: '/api/chat', auth: 1, core: 1 },
  { name: 'Chat: Send alias (legacy)', method: 'POST', path: '/api/chat/message', auth: 1, core: 0 },
  { name: 'Chat: List sessions', method: 'GET', path: '/api/chat/sessions', auth: 1, core: 1 },
  { name: 'Chat: Session messages', method: 'GET', path: '/api/chat/sessions/_/messages', auth: 1, core: 1 },
  { name: 'Chat: Delete session', method: 'DELETE', path: '/api/chat/sessions/_', auth: 1, core: 1 },
  /* ---- Documents ---- */
  { name: 'Docs: List', method: 'GET', path: '/api/documents', auth: 1, core: 1 },
  { name: 'Docs: Upload', method: 'POST', path: '/api/documents/upload', auth: 1, core: 1 },
  { name: 'Docs: Upload text', method: 'POST', path: '/api/documents/text', auth: 1, core: 1 },
  { name: 'Docs: Status', method: 'GET', path: '/api/documents/_/status', auth: 1, core: 1 },
  { name: 'Docs: Batch status', method: 'POST', path: '/api/documents/batch-status', auth: 1, core: 1 },
  { name: 'Docs: Get one', method: 'GET', path: '/api/documents/_', auth: 1, core: 0 },
  { name: 'Docs: Chunks', method: 'GET', path: '/api/documents/_/chunks', auth: 1, core: 1 },
  { name: 'Docs: Ask (single-doc chat)', method: 'POST', path: '/api/documents/_/ask', auth: 1, core: 1 },
  { name: 'Docs: Compare', method: 'POST', path: '/api/documents/compare', auth: 1, core: 0 },
  { name: 'Docs: Extract entities', method: 'POST', path: '/api/documents/_/extract-entities', auth: 1, core: 0 },
  { name: 'Docs: Extract tables', method: 'POST', path: '/api/documents/_/extract-tables', auth: 1, core: 0 },
  { name: 'Docs: Export', method: 'GET', path: '/api/documents/_/export', auth: 1, core: 0 },
  { name: 'Docs: Delete', method: 'DELETE', path: '/api/documents/_', auth: 1, core: 1 },
  { name: 'Docs: View', method: 'GET', path: '/api/documents/_/view', auth: 1, core: 1 },
  { name: 'Docs: File (alias view)', method: 'GET', path: '/api/documents/_/file', auth: 1, core: 1 },
  { name: 'Docs: Download', method: 'GET', path: '/api/documents/_/download', auth: 1, core: 1 },
  /* ---- User graph ---- */
  { name: 'User: Interest graph', method: 'GET', path: '/api/user/interest-graph', auth: 1, core: 1 },
  { name: 'User: Interests', method: 'GET', path: '/api/user/interests', auth: 1, core: 1 },
  { name: 'User: Add interest', method: 'POST', path: '/api/user/interests', auth: 1, core: 0 },
  /* ---- Search ---- */
  { name: 'Search: Global', method: 'POST', path: '/api/search', auth: 1, core: 0 },
  { name: 'Search: Vector stats', method: 'GET', path: '/api/search/vector-stats', auth: 1, core: 0 },
  { name: 'Search: Vector optimize', method: 'POST', path: '/api/search/vector-optimize', auth: 1, core: 0 },
  /* ---- Voice ---- */
  { name: 'Voice: Transcribe', method: 'POST', path: '/api/voice/transcribe', auth: 1, core: 0 },
  { name: 'Voice: Synthesize', method: 'POST', path: '/api/voice/synthesize', auth: 1, core: 0 },
  /* ---- Monitoring / models ---- */
  { name: 'Admin: Models', method: 'GET', path: '/api/models', auth: 1, core: 0 },
  { name: 'Admin: Model pull', method: 'POST', path: '/api/models/pull', auth: 1, core: 0 },
  /* ---- Devices ---- */
  { name: 'Devices: Register', method: 'POST', path: '/api/devices/register', auth: 1, core: 0 },
  { name: 'Devices: List', method: 'GET', path: '/api/devices', auth: 1, core: 0 },
  /* ---- Workspaces ---- */
  { name: 'Workspace: List', method: 'GET', path: '/api/workspaces', auth: 1, core: 1 },
  { name: 'Workspace: Create', method: 'POST', path: '/api/workspaces', auth: 1, core: 1 },
  { name: 'Workspace: Get', method: 'GET', path: '/api/workspaces/_', auth: 1, core: 0 },
  { name: 'Workspace: Delete', method: 'DELETE', path: '/api/workspaces/_', auth: 1, core: 1 },
  { name: 'Workspace: Attach doc', method: 'POST', path: '/api/workspaces/_/documents/_', auth: 1, core: 1 },
  { name: 'Workspace: Detach doc', method: 'DELETE', path: '/api/workspaces/_/documents/_', auth: 1, core: 1 },
  { name: 'Workspace: Ask (RAG)', method: 'POST', path: '/api/workspaces/_/ask', auth: 1, core: 1 },
  { name: 'Workspace: Summarize', method: 'POST', path: '/api/workspaces/_/summarize', auth: 1, core: 0 },
  /* ---- Mobile ---- */
  { name: 'Mobile: Voice note sync', method: 'POST', path: '/api/mobile/notes/sync', auth: 1, core: 1 },
  { name: 'Mobile: Notif sync', method: 'POST', path: '/api/mobile/notifications/sync', auth: 1, core: 1 },
  /* ---- Admin ---- */
  { name: 'Admin: Dashboard', method: 'GET', path: '/api/admin/dashboard', auth: 1, core: 0 },
  { name: 'Admin: Diagnostics', method: 'GET', path: '/api/admin/diagnostics', auth: 1, core: 0 },
  { name: 'Admin: Snapshot create', method: 'POST', path: '/api/admin/snapshot/create', auth: 1, core: 0 },
  { name: 'Admin: Snapshot list', method: 'GET', path: '/api/admin/snapshot/list', auth: 1, core: 0 },
  /* ---- AI ---- */
  { name: 'AI: Query', method: 'POST', path: '/api/ai/query', auth: 1, core: 0 },
  { name: 'AI: Research', method: 'POST', path: '/api/ai/research', auth: 1, core: 0 },
  { name: 'AI: Compare knowledge', method: 'POST', path: '/api/ai/research/compare', auth: 1, core: 0 },
  { name: 'AI: Agents run', method: 'POST', path: '/api/ai/agents/run', auth: 1, core: 0 },
  { name: 'AI: Tools', method: 'GET', path: '/api/ai/tools', auth: 1, core: 0 },
  { name: 'AI: Consent', method: 'POST', path: '/api/ai/consent', auth: 1, core: 0 },
  { name: 'AI: Data analyze', method: 'POST', path: '/api/ai/data/analyze', auth: 1, core: 0 },
  { name: 'AI: Data query', method: 'POST', path: '/api/ai/data/query', auth: 1, core: 0 },
];

/** Safe request body for a given endpoint (no accidental side effects). */
function safeBody(method, name) {
  if (method === 'GET' || method === 'DELETE') return null;
  if (name.includes('Login')) return { email: EMAIL, password: PASSWORD };
  if (name.includes('Ask')) return { question: 'ping', stream: false };
  if (name.includes('Search: Global')) return { query: 'ping', top_k: 5, similarity_threshold: 0.35 };
  if (name.includes('Summarize')) return { stream: false };
  if (name.includes('Notes sync')) return { transcription: 'ping' };
  if (name.includes('Notif sync')) return { notifications: [] };
  if (name.includes('Geofence')) return { prompt: 'ping' };
  if (name.includes('Docs: Compare') || name.includes('Compare knowledge')) return { documents: [], topic: 'ping' };
  if (name.includes('Research')) return { query: 'ping', depth: 'quick' };
  if (name.includes('AI: Query')) return { message: 'ping', mode: 'auto' };
  if (name.includes('Agents run')) return { agent_name: 'ping', prompt: 'ping' };
  if (name.includes('AI: Consent')) return { document_id: '_', provider: 'x', consent_granted: false };
  if (name.includes('Data analyze')) return { document_id: '_' };
  if (name.includes('Data query')) return { document_id: '_', query: 'ping' };
  if (name.includes('Synthesize')) return { text: 'ping', voice: 'default' };
  if (name.includes('Devices: Register')) return { device_id: '_check', device_name: '_check', platform: 'android' };
  if (name.includes('Workspace: Create')) return { name: '_check', description: '_check', document_ids: [] };
  return {};
}
async function main() {
  console.log(chalk('cyan', '\n 🔌  LocalMind Endpoint Checker'));
  console.log(chalk('dim', `     Host  : ${HOST}`));
  console.log(chalk('dim', `     Email : ${EMAIL}\n`));

  // 0. Health probe
  const hp = await api('GET', '/api/health', {});
  console.log(chalk('dim', `   [health] ${hp.status === 200 ? chalk('green', 'OK') : chalk('yellow', hp.status)}`));

  // 1. Login
  if (EMAIL && PASSWORD) {
    const lr = await api('POST', '/api/auth/login', { body: { email: EMAIL, password: PASSWORD } });
    try { TOKEN = JSON.parse(lr.text)?.data?.access_token; } catch { }
    console.log(TOKEN
      ? chalk('green', `   [auth ] logged in as ${EMAIL} ✅`)
      : chalk('yellow', `   [auth ] login failed (${lr.status}) — protected routes show "needs-token"`));
  }

  // 2. Pull live OpenAPI route list
  let liveRoutes = [];
  try {
    const spec = await (await fetch(`${HOST}/openapi.json`)).json();
    liveRoutes = (spec?.paths ? Object.keys(spec.paths) : []).map(p => p.replace(/^\/+/, '').replace(/\/$/, ''));
  } catch { }
  console.log(chalk('dim', `   [spec ] ${liveRoutes.length} routes in /openapi.json\n`));

  // 3. Test every app endpoint
  const rows = [];
  for (const ep of ENDPOINTS) {
    const res = await api(ep.method, ep.path, { body: safeBody(ep.method, ep.name), token: ep.auth ? TOKEN : null });
    const missing = MISSING_CODES.has(res.status);
    const present = PASS_CODES.has(res.status);
    let mark, tag;
    if (missing) { mark = chalk('red', '❌'); tag = 'MISSING'; }
    else if (present) { mark = chalk('green', '✅'); tag = 'PASS'; }
    else { mark = chalk('yellow', '⚠️'); tag = 'RECHECK'; }
    const authNote = ep.auth && !TOKEN ? ' (needs-token, not tested)' : '';
    rows.push({ mark, name: ep.name, status: res.status, tag, authNote, core: ep.core });
    if (ep.name === 'Auth: Logout' && EMAIL && PASSWORD) {
      const lr = await api('POST', '/api/auth/login', { body: { email: EMAIL, password: PASSWORD } });
      try { TOKEN = JSON.parse(lr.text)?.data?.access_token; } catch { }
    }
    await sleep(30);
  }

  // 4. Render table
  const w = rows.reduce((m, r) => Math.max(m, r.name.length), 0) + 2;
  console.log(chalk('dim', ' '.repeat(3) + 'ENDPOINT'.padEnd(w) + ' STATUS  NOTE'));
  console.log(chalk('dim', ' '.repeat(3) + '-'.repeat(w + 28)));
  for (const r of rows) {
    console.log(`  ${r.mark} ${r.name.padEnd(w)} ${String(r.status).padEnd(6)} ${chalk('dim', r.tag + r.authNote)}`);
  }

  // 5. Summary
  const pass = rows.filter(r => r.tag === 'PASS').length;
  const missingCore = rows.filter(r => r.tag === 'MISSING' && r.core).length;
  const missingAny = rows.filter(r => r.tag === 'MISSING').length;
  console.log('\n' + chalk('cyan', ' ── Summary ──'));
  console.log(`  ✅ ${pass}/${rows.length} endpoints answered (present)`);
  console.log(`  ❌ ${missingAny} missing ·  ${chalk(missingCore > 0 ? 'red' : 'green', `${missingCore} core-feature missing`)}`);
  console.log(missingCore === 0
    ? chalk('green', '  🎯 ALL CORE endpoints present — app ↔ backend contract OK ✅')
    : chalk('red', '  ⚠️ Some CORE endpoints missing — those features will fall back to offline on-device mode.'));
  console.log(chalk('dim', '  Note: 404=route missing · 401/422=exists(auth/validation) · 409/503=exists(server state) · 0=no connection\n'));
  process.exit(missingCore === 0 ? 0 : 1);
}

main().catch(e => { console.error('Fatal:', e); process.exit(2); });