/**
 * Comprehensive Verification of:
 * 1. Multi-Tenant User Isolation & Data Protection
 * 2. Grounded RAG with strict Anti-Hallucination Fallback
 * 3. Selected Document Filtering
 * 4. Workspace AI Studio Endpoints (Summarize, Flashcards, Quiz, Study Guide, Mindmap)
 * 5. Destructive Cascading Deletions & Edge Cases
 */
const BASE_URL = 'http://127.0.0.1:8000';

const timestamp = Date.now();
const USER_A_EMAIL = `isolation_user_a_${timestamp}@localmind.ai`;
const USER_B_EMAIL = `isolation_user_b_${timestamp}@localmind.ai`;
const PASSWORD = 'StrictPassword123!';

let tokenA = null;
let tokenB = null;
let workspaceAId = null;
let docA1Id = null;
let docA2Id = null;
let sessionAId = null;
let messageAId = null;
let memoryAId = null;

let testsPassed = 0;
let testsFailed = 0;

function logResult(title, passed, detail = '') {
  if (passed) {
    testsPassed++;
    console.log(`  ✓ PASS: ${title} ${detail ? `(${detail})` : ''}`);
  } else {
    testsFailed++;
    console.error(`  ✗ FAIL: ${title} ${detail ? `(${detail})` : ''}`);
  }
}

async function api(method, endpoint, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok, data };
}

async function main() {
  console.log('================================================================');
  console.log('  LOCALMIND AI: MULTI-TENANT ISOLATION, RAG & AI STUDIO AUDIT   ');
  console.log('================================================================\n');

  // STEP 1: Register and login User A and User B
  console.log('--- Step 1: Provisioning Two Independent Tenants ---');
  const regA = await api('POST', '/api/auth/register', { name: 'User A', email: USER_A_EMAIL, password: PASSWORD });
  tokenA = regA.data?.data?.access_token;
  logResult('Register User A', regA.status === 200 && !!tokenA);

  const regB = await api('POST', '/api/auth/register', { name: 'User B', email: USER_B_EMAIL, password: PASSWORD });
  tokenB = regB.data?.data?.access_token;
  logResult('Register User B', regB.status === 200 && !!tokenB);

  // STEP 2: User A creates Workspace A, Documents A1 & A2, Memory, Chat Session
  console.log('\n--- Step 2: User A Provisions Assets ---');
  const wsA = await api('POST', '/api/workspaces', {
    name: `User A Confidential Vault ${timestamp}`,
    description: 'Proprietary research on advanced graph neural networks'
  }, tokenA);
  workspaceAId = wsA.data?.data?._id || wsA.data?.data?.id;
  logResult('User A Creates Workspace', wsA.status === 200 && !!workspaceAId, `ID: ${workspaceAId}`);

  // Ingest Document A1: Graph Neural Networks
  const doc1 = await api('POST', '/api/documents/text', {
    filename: 'gnn_architecture.txt',
    content: `Graph Neural Networks (GNNs) operate on graph structures using message passing neural network (MPNN) frameworks.
In each layer, nodes aggregate embeddings from their immediate 1-hop neighbors:
h_v^{(k)} = AGGREGATE({h_u^{(k-1)} : u in N(v)}).
The oversmoothing problem occurs when node representations become indistinguishable after many layers, typically beyond 4 to 6 layers.
Graph Attention Networks (GAT) use self-attention coefficients to weigh neighbor contributions dynamically.
Edge features can be integrated via relational graph convolution networks (R-GCN).`,
    workspace_id: workspaceAId,
  }, tokenA);
  docA1Id = doc1.data?.data?.document_id || doc1.data?.data?._id || doc1.data?.data?.id;
  logResult('User A Ingests Document A1', doc1.status === 200 && !!docA1Id, `ID: ${docA1Id}`);

  // Ingest Document A2: Distributed Systems
  const doc2 = await api('POST', '/api/documents/text', {
    filename: 'distributed_consensus.txt',
    content: `Raft is a consensus algorithm designed to be understandable and equivalent to Paxos in fault tolerance.
Raft divides time into terms of arbitrary length, numbered with consecutive integers.
A Raft cluster consists of five nodes typically: Leader, Follower, and Candidate states.
Leader election uses randomized election timers to avoid split votes.
Log entries are committed once they have been replicated on a majority of nodes.`,
    workspace_id: workspaceAId,
  }, tokenA);
  docA2Id = doc2.data?.data?.document_id || doc2.data?.data?._id || doc2.data?.data?.id;
  logResult('User A Ingests Document A2', doc2.status === 200 && !!docA2Id, `ID: ${docA2Id}`);

  // Poll until both docs ready
  let readyCount = 0;
  for (let i = 0; i < 20; i++) {
    const s1 = await api('GET', `/api/documents/${docA1Id}/status`, null, tokenA);
    const s2 = await api('GET', `/api/documents/${docA2Id}/status`, null, tokenA);
    if ((s1.data?.data?.status === 'ready' || s1.data?.status === 'ready') &&
        (s2.data?.data?.status === 'ready' || s2.data?.status === 'ready')) {
      readyCount = 2;
      break;
    }
    await new Promise(r => setTimeout(r, 600));
  }
  logResult('Documents Ingestion & Indexing Ready', readyCount === 2);

  // User A stores a Memory
  const memA = await api('POST', '/api/memories', {
    content: 'User A secret research key is GNN-ALPHA-9921',
  }, tokenA);
  memoryAId = memA.data?.data?._id || memA.data?.data?.id;
  logResult('User A Creates Memory', memA.status === 200 && !!memoryAId);

  // User A creates a Chat Session & Message
  const chatA = await api('POST', '/api/chat', {
    message: 'Hello, I am testing user isolation.',
    stream: false,
  }, tokenA);
  sessionAId = chatA.data?.data?.session_id;
  logResult('User A Creates Chat Session', chatA.status === 200 && !!sessionAId);

  if (sessionAId) {
    const msgsA = await api('GET', `/api/chat/sessions/${sessionAId}/messages`, null, tokenA);
    if (msgsA.data?.data?.length > 0) {
      messageAId = msgsA.data.data[0]._id || msgsA.data.data[0].id;
    }
  }

  // STEP 3: Strict Multi-Tenant Isolation Tests (User B attacking User A's assets)
  console.log('\n--- Step 3: Multi-Tenant Isolation Enforcement Tests ---');

  // 3a. User B lists workspaces -> Workspace A must NOT appear
  const listWsB = await api('GET', '/api/workspaces', null, tokenB);
  const foundWsA = listWsB.data?.data?.some(w => (w._id === workspaceAId || w.id === workspaceAId));
  logResult('User B workspace list does NOT contain User A workspace', listWsB.status === 200 && !foundWsA);

  // 3b. User B directly reads Workspace A details
  const getWsB = await api('GET', `/api/workspaces/${workspaceAId}`, null, tokenB);
  logResult('User B blocked from GET Workspace A', getWsB.status === 403 || getWsB.status === 404, `Status: ${getWsB.status}`);

  // 3c. User B attempts to update Workspace A
  const putWsB = await api('PUT', `/api/workspaces/${workspaceAId}`, { name: 'Hacked Workspace' }, tokenB);
  logResult('User B blocked from PUT Workspace A', putWsB.status === 403 || putWsB.status === 404, `Status: ${putWsB.status}`);

  // 3d. User B attempts to list documents of Workspace A
  const listDocsB = await api('GET', `/api/workspaces/${workspaceAId}/documents`, null, tokenB);
  logResult('User B blocked from GET Workspace A documents', listDocsB.status === 403 || listDocsB.status === 404, `Status: ${listDocsB.status}`);

  // 3e. User B attempts to access Document A1 metadata directly
  const getDocB = await api('GET', `/api/documents/${docA1Id}`, null, tokenB);
  logResult('User B blocked from GET Document A1', getDocB.status === 403 || getDocB.status === 404, `Status: ${getDocB.status}`);

  // 3f. User B attempts to query Document A1 chunks
  const getChunksB = await api('GET', `/api/documents/${docA1Id}/chunks`, null, tokenB);
  logResult('User B blocked from GET Document A1 chunks', getChunksB.status === 403 || getChunksB.status === 404, `Status: ${getChunksB.status}`);

  // 3g. User B attempts to ask RAG question on Workspace A
  const askWsB = await api('POST', `/api/workspaces/${workspaceAId}/ask`, {
    question: 'What is oversmoothing in GNNs?'
  }, tokenB);
  logResult('User B blocked from Workspace A RAG Q&A', askWsB.status === 403 || askWsB.status === 404, `Status: ${askWsB.status}`);

  // 3h. User B attempts to access User A's Chat Session
  const getSessionB = await api('GET', `/api/chat/sessions/${sessionAId}`, null, tokenB);
  logResult('User B blocked from User A Chat Session', getSessionB.status === 403 || getSessionB.status === 404, `Status: ${getSessionB.status}`);

  // 3i. User B attempts to access User A's Memory
  if (memoryAId) {
    const getMemB = await api('GET', `/api/memories/${memoryAId}`, null, tokenB);
    logResult('User B blocked from User A Memory', getMemB.status === 403 || getMemB.status === 404, `Status: ${getMemB.status}`);
  }

  // 3j. User B Global Search -> must NOT return User A's chunks
  const searchB = await api('POST', '/api/search', { query: 'oversmoothing in GNNs' }, tokenB);
  const foundPrivateChunks = searchB.data?.data?.results?.some(r => r.document_id === docA1Id || r.workspace_id === workspaceAId) || false;
  logResult('User B Global Search does NOT leak User A documents', searchB.status === 200 && !foundPrivateChunks);

  // STEP 4: Grounded Workspace RAG & Anti-Hallucination Fallback
  console.log('\n--- Step 4: Grounded RAG & Anti-Hallucination Verification ---');

  // 4a. Grounded Question: Covered in Doc A1
  const groundedQ = await api('POST', `/api/workspaces/${workspaceAId}/ask`, {
    question: 'What is the oversmoothing problem in Graph Neural Networks?',
  }, tokenA);
  const groundedAnswer = groundedQ.data?.data?.answer || '';
  const groundedSources = groundedQ.data?.data?.sources || [];
  const mentionsOversmoothing = /oversmoothing|indistinguishable|layers/i.test(groundedAnswer);
  const hasDoc1Source = groundedSources.some(s => s.document_id === docA1Id || s.title?.includes('gnn'));
  logResult('Grounded Query returns factual answer from Document A1', groundedQ.status === 200 && mentionsOversmoothing && hasDoc1Source,
    `Sources: ${groundedSources.length}, Answer length: ${groundedAnswer.length}`);

  // 4b. Missing/Ungrounded Question: NOT covered in any document in Workspace A
  // e.g., Chocolate chip cookie recipe. Model MUST trigger NO_CONTEXT_RESPONSE fallback and NOT hallucinate.
  const ungroundedQ = await api('POST', `/api/workspaces/${workspaceAId}/ask`, {
    question: 'What is the traditional recipe and baking temperature for chocolate chip cookies?',
  }, tokenA);
  const ungroundedAnswer = ungroundedQ.data?.data?.answer || '';
  const ungroundedSources = ungroundedQ.data?.data?.sources || [];
  const triggersFallback = /don't know|not enough context|cannot answer|not mentioned|no context/i.test(ungroundedAnswer) ||
                           ungroundedSources.length === 0;
  logResult('Ungrounded Query triggers Anti-Hallucination Fallback (No context)', ungroundedQ.status === 200 && triggersFallback,
    `Fallback triggered: ${triggersFallback}`);

  // 4c. Selected Document Filtering
  // Ask about Raft consensus, but filter ONLY to docA1Id (GNN doc). Raft should NOT be found!
  const filteredQ = await api('POST', `/api/workspaces/${workspaceAId}/ask`, {
    question: 'How does Raft leader election work and what timers does it use?',
    selected_document_ids: [docA1Id], // ONLY GNN doc selected, Raft is excluded
  }, tokenA);
  const filteredAnswer = filteredQ.data?.data?.answer || '';
  const filteredSources = filteredQ.data?.data?.sources || [];
  const excludedDoc2 = !filteredSources.some(s => s.document_id === docA2Id);
  const filteredFallback = /don't know|not enough context|not mentioned|cannot answer/i.test(filteredAnswer) || filteredSources.length === 0;
  logResult('Document Filtering correctly restricts RAG retrieval scope', filteredQ.status === 200 && excludedDoc2,
    `Doc 2 excluded: ${excludedDoc2}, Sources retrieved: ${filteredSources.length}`);

  // STEP 5: Workspace AI Studio Synthesis Endpoints
  console.log('\n--- Step 5: Workspace AI Studio Endpoints Verification ---');

  // 5a. Summarize
  const summaryRes = await api('POST', `/api/workspaces/${workspaceAId}/summarize`, {}, tokenA);
  const summaryData = summaryRes.data?.data?.summary || summaryRes.data?.data;
  logResult('AI Studio: Workspace Executive Summary', summaryRes.status === 200 && !!summaryData,
    `Length: ${typeof summaryData === 'string' ? summaryData.length : JSON.stringify(summaryData).length}`);

  // 5b. Flashcards
  const flashcardRes = await api('POST', `/api/workspaces/${workspaceAId}/flashcards`, { num_cards: 3 }, tokenA);
  const cards = flashcardRes.data?.data?.flashcards || flashcardRes.data?.data;
  logResult('AI Studio: Flashcards Generation', flashcardRes.status === 200 && Array.isArray(cards) && cards.length > 0,
    `Generated ${cards?.length || 0} cards`);

  // 5c. Quiz
  const quizRes = await api('POST', `/api/workspaces/${workspaceAId}/quiz`, { num_questions: 3 }, tokenA);
  const questions = quizRes.data?.data?.quiz || quizRes.data?.data?.questions || quizRes.data?.data;
  logResult('AI Studio: Interactive Quiz Generation', quizRes.status === 200 && Array.isArray(questions) && questions.length > 0,
    `Generated ${questions?.length || 0} questions`);

  // 5d. Study Guide
  const guideRes = await api('POST', `/api/workspaces/${workspaceAId}/study-guide`, { depth: 'concise' }, tokenA);
  const guide = guideRes.data?.data?.study_guide || guideRes.data?.data;
  logResult('AI Studio: Structured Study Guide', guideRes.status === 200 && !!guide,
    `Guide structure: ${typeof guide === 'object' ? Object.keys(guide).join(', ') : 'string'}`);

  // 5e. Mindmap
  const mindmapRes = await api('POST', `/api/workspaces/${workspaceAId}/mindmap`, {}, tokenA);
  const mindmap = mindmapRes.data?.data?.mindmap || mindmapRes.data?.data;
  logResult('AI Studio: Hierarchical Mindmap', mindmapRes.status === 200 && !!mindmap,
    `Nodes/branches present: ${!!mindmap}`);

  // STEP 6: Destructive Actions & Cascading Cleanup
  console.log('\n--- Step 6: Destructive Safety & Cascading Deletions ---');

  // 6a. Delete message from session
  if (messageAId && sessionAId) {
    const delMsg = await api('DELETE', `/api/chat/messages/${messageAId}`, null, tokenA);
    logResult('Delete single message by ID', delMsg.status === 200);

    const msgsAfter = await api('GET', `/api/chat/sessions/${sessionAId}/messages`, null, tokenA);
    const stillThere = msgsAfter.data?.data?.some(m => (m._id === messageAId || m.id === messageAId));
    logResult('Deleted message verified removed from session', !stillThere);
  }

  // 6b. Delete Document A1
  const delDoc1 = await api('DELETE', `/api/documents/${docA1Id}`, null, tokenA);
  logResult('Delete Document A1', delDoc1.status === 200);

  // Verify Document A1 is gone from DB and vector index
  const getDelDoc = await api('GET', `/api/documents/${docA1Id}`, null, tokenA);
  logResult('Deleted Document A1 returns 404', getDelDoc.status === 404);

  // 6c. Delete Workspace A
  const delWs = await api('DELETE', `/api/workspaces/${workspaceAId}`, null, tokenA);
  logResult('Delete Workspace A (Cascading)', delWs.status === 200);

  const getDelWs = await api('GET', `/api/workspaces/${workspaceAId}`, null, tokenA);
  logResult('Deleted Workspace A returns 404', getDelWs.status === 404);

  // 6d. Purge Chat Session
  if (sessionAId) {
    const delSession = await api('DELETE', `/api/chat/sessions/${sessionAId}`, null, tokenA);
    logResult('Purge Chat Session', delSession.status === 200);
  }

  // STEP 7: Ingestion Edge Cases & Resiliency
  console.log('\n--- Step 7: Ingestion Edge Cases & Resiliency ---');
  // 7a. Empty text upload
  const emptyUpload = await api('POST', '/api/documents/text', {
    filename: 'empty.txt',
    content: '',
  }, tokenA);
  logResult('Empty content upload correctly rejected (400/422)', emptyUpload.status === 400 || emptyUpload.status === 422, `Status: ${emptyUpload.status}`);

  // 7b. Malformed document ID returns 400
  const malformedDoc = await api('GET', '/api/documents/malformed_id_123', null, tokenA);
  logResult('Malformed document ID returns 400', malformedDoc.status === 400, `Status: ${malformedDoc.status}`);

  // 7c. Non-existent valid ObjectId returns 404
  const fakeDoc = await api('GET', '/api/documents/600000000000000000000000', null, tokenA);
  logResult('Non-existent document ID returns 404', fakeDoc.status === 404, `Status: ${fakeDoc.status}`);

  // 7d. Malformed workspace ID returns 400
  const malformedWs = await api('GET', '/api/workspaces/malformed_ws_123', null, tokenA);
  logResult('Malformed workspace ID returns 400', malformedWs.status === 400, `Status: ${malformedWs.status}`);

  // 7e. Non-existent valid ObjectId returns 404
  const fakeWs = await api('GET', '/api/workspaces/600000000000000000000000', null, tokenA);
  logResult('Non-existent workspace ID returns 404', fakeWs.status === 404, `Status: ${fakeWs.status}`);

  console.log('\n================================================================');
  console.log(`  VERIFICATION RESULTS: ${testsPassed} PASSED, ${testsFailed} FAILED  `);
  console.log(`  Pass Rate: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1)}%`);
  console.log('================================================================\n');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Execution fatal error:', err);
  process.exit(1);
});
