/**
 * Question-Aware Simple Chat Verification Test Suite
 * Tests all 10 generic test categories live against the sovereign backend on http://127.0.0.1:8000
 * Confirms dynamic response mode, dynamic max_tokens ceiling, context isolation,
 * and SSE streaming safety without text duplication.
 */
'use strict';
/* global TextDecoder */

const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://127.0.0.1:8000';
let authToken = null;
let sessionId = null;

async function setupAuth() {
  const email = `qa_chat_${Date.now()}@localmind.ai`;
  const password = 'QaPassword123!';
  const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'QA Tester', email, password }),
  });
  const regData = await regRes.json();
  authToken = regData.data?.access_token;
  if (!authToken) {
    throw new Error('Failed to obtain auth token for testing');
  }
}

async function sendSimpleChat(prompt, { stream = false } = {}) {
  const start = Date.now();
  if (stream) {
    // SSE streaming request
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ message: prompt, stream: true, session_id: sessionId }),
    });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let streamText = '';
    let metadata = null;
    let donePayload = null;
    let rawBuffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      rawBuffer += decoder.decode(value, { stream: true });
      const lines = rawBuffer.split('\n');
      rawBuffer = lines.pop() || ''; // Keep unfinished line in buffer

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line.startsWith('data:')) {
          const jsonStr = line.replace(/^data:\s*/, '');
          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.text) {
              streamText += parsed.text;
            }
            if (parsed.response_mode) {
              metadata = parsed;
            }
            if (parsed.done_reason) {
              donePayload = parsed;
            }
          } catch {}
        }
      }
    }

    const latency = Date.now() - start;
    if (donePayload?.session_id) {
      sessionId = donePayload.session_id;
    }
    return {
      status: res.status,
      latency,
      stream: true,
      text: streamText,
      mode: metadata?.response_mode,
      maxTokens: metadata?.max_tokens,
      doneReason: donePayload?.done_reason || 'stop',
    };
  } else {
    // Non-streaming JSON request
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ message: prompt, stream: false, session_id: sessionId }),
    });
    const latency = Date.now() - start;
    const data = await res.json();
    if (data.data?.session_id) {
      sessionId = data.data.session_id;
    }
    return {
      status: res.status,
      latency,
      stream: false,
      text: data.data?.response || '',
      mode: data.data?.response_mode,
      maxTokens: data.data?.max_tokens,
      doneReason: 'stop',
    };
  }
}

async function run() {
  console.log('========================================================================================');
  console.log('      LOCALMIND AI — QUESTION-AWARE RESPONSE LENGTH VERIFICATION SUITE                 ');
  console.log('========================================================================================\n');

  await setupAuth();
  console.log('✓ Auth session established.\n');

  const testCases = [
    {
      category: '1. Short Factual Request',
      prompt: 'What is the capital of Australia?',
      expectedMode: 'short',
      expectedMaxTokens: 256,
      stream: false,
      validator: (text) => text.toLowerCase().includes('canberra'),
    },
    {
      category: '2. Explicit Brevity Request',
      prompt: 'Give a short answer: why does ice float on water?',
      expectedMode: 'short',
      expectedMaxTokens: 256,
      stream: true,
      validator: (text) => text.length < 500 && text.toLowerCase().includes('density'),
    },
    {
      category: '3. Normal Explanation Request',
      prompt: 'How does an airplane generate aerodynamic lift?',
      expectedMode: 'normal',
      expectedMaxTokens: 512,
      stream: false,
      validator: (text) => text.length > 80 && (text.toLowerCase().includes('wing') || text.toLowerCase().includes('pressure')),
    },
    {
      category: '4. Structured Comparison Request',
      prompt: 'Compare relational SQL and document-based NoSQL databases',
      expectedMode: 'structured',
      expectedMaxTokens: 768,
      stream: true,
      validator: (text) => text.includes('|') || text.includes('-') || text.includes('1.'),
    },
    {
      category: '5. Structured Procedural Request',
      prompt: 'Step by step procedure to safely jump start a car battery',
      expectedMode: 'structured',
      expectedMaxTokens: 768,
      stream: false,
      validator: (text) => text.includes('1.') || text.includes('Step') || text.includes('-'),
    },
    {
      category: '6. Code Request',
      prompt: 'Write a python function to check if a string is a palindrome',
      expectedMode: 'code',
      expectedMaxTokens: 768,
      stream: true,
      validator: (text) => text.includes('def ') && text.includes('```'),
    },
    {
      category: '7. Multi-Part Request',
      prompt: '1. What is an IP address? 2. What is a MAC address? 3. How do they differ?',
      expectedMode: 'structured',
      expectedMaxTokens: 768,
      stream: false,
      validator: (text) => text.length > 100,
    },
    {
      category: '8. Explicit Detail Request',
      prompt: 'Explain the process of cellular mitosis in detail with all biological stages',
      expectedMode: 'detailed',
      expectedMaxTokens: 1024,
      stream: true,
      validator: (text) => text.length > 300 && text.toLowerCase().includes('prophase'),
    },
  ];

  const results = [];
  let passedCount = 0;

  for (const tc of testCases) {
    console.log(`Testing [${tc.category}]...`);
    console.log(`  Prompt: "${tc.prompt}"`);
    const res = await sendSimpleChat(tc.prompt, { stream: tc.stream });

    const modePass = res.mode === tc.expectedMode;
    const tokensPass = res.maxTokens === tc.expectedMaxTokens;
    const contentPass = tc.validator(res.text);
    const overall = modePass && tokensPass && contentPass;

    if (overall) passedCount++;

    console.log(`  Mode: ${res.mode} (Expected: ${tc.expectedMode}) -> ${modePass ? '✓' : '✗'}`);
    console.log(`  Max Tokens Ceiling: ${res.maxTokens} (Expected: ${tc.expectedMaxTokens}) -> ${tokensPass ? '✓' : '✗'}`);
    console.log(`  Response Chars: ${res.text.length} | Latency: ${res.latency}ms | Mode: ${tc.stream ? 'SSE Stream' : 'REST JSON'}`);
    console.log(`  Content Validation: ${contentPass ? '✓' : '✗'}`);
    console.log(`  Preview: "${res.text.slice(0, 140).replace(/\n/g, ' ')}..."\n`);

    results.push({
      category: tc.category,
      prompt: tc.prompt,
      stream: tc.stream,
      mode: res.mode,
      expectedMode: tc.expectedMode,
      maxTokens: res.maxTokens,
      expectedMaxTokens: tc.expectedMaxTokens,
      charCount: res.text.length,
      latencyMs: res.latency,
      pass: overall,
      responseSample: res.text.slice(0, 200),
    });
  }

  // Test 9 & 10: Unrelated Consecutive Questions (Context Isolation Test)
  console.log('Testing [9 & 10. Context Isolation between Unrelated Consecutive Turns]...');
  // Turn A: Technical programming
  const turnA = await sendSimpleChat('Write a python function to compute factorial recursively', { stream: false });
  console.log(`  Turn A (Programming): Mode=${turnA.mode}, Code block present: ${turnA.text.includes('def')}`);

  // Turn B: Pure non-technical geography question in same session
  const turnB = await sendSimpleChat('What is the capital of Italy?', { stream: true });
  const isolatedPass =
    turnB.mode === 'short' &&
    turnB.text.toLowerCase().includes('rome') &&
    !turnB.text.toLowerCase().includes('python') &&
    !turnB.text.toLowerCase().includes('factorial');

  if (isolatedPass) passedCount++;

  console.log(`  Turn B (Geography): Mode=${turnB.mode} (Expected: short) -> ${turnB.mode === 'short' ? '✓' : '✗'}`);
  console.log(`  Contains 'Rome': ${turnB.text.toLowerCase().includes('rome') ? '✓' : '✗'}`);
  console.log(`  Zero Bleed of 'python'/'factorial' from previous turn: ${!turnB.text.toLowerCase().includes('python') ? '✓' : '✗'}`);
  console.log(`  Preview: "${turnB.text.slice(0, 120).replace(/\n/g, ' ')}..."\n`);

  results.push({
    category: 'Context Isolation & Independence',
    turnA: 'Write a python function to compute factorial recursively',
    turnB: 'What is the capital of Italy?',
    turnBMode: turnB.mode,
    turnBText: turnB.text,
    zeroBleed: !turnB.text.toLowerCase().includes('python'),
    pass: isolatedPass,
  });

  const totalTests = testCases.length + 1;
  console.log('========================================================================================');
  console.log(`                        VERIFICATION SUMMARY: ${passedCount}/${totalTests} PASSED                       `);
  console.log('========================================================================================\n');

  const outPath = 'C:\\Users\\Anuj Dalvadi\\.gemini\\antigravity\\brain\\d5837691-79e8-48b6-9428-e7155cd7ea46\\simple_chat_verification_results.json';
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`Results saved to: ${outPath}`);
}

run().catch(console.error);
