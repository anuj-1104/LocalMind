/* eslint-env node */
/**
 * Offline extraction + retrieval verification (runs in plain Node).
 * Validates the exact algorithms used by documentParser.ts / localEmbeddings.ts:
 *   1. DOCX  → unzipSync → word/document.xml → <w:t> paragraph extraction
 *   2. PDF   → zlibSync → text-operator extraction
 *   3. Embeddings → cosine similarity ranks relevant chunks higher
 */
const { zipSync, unzipSync, zlibSync, unzlibSync } = require('fflate');

let failures = 0;
function check(name, cond) {
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name);
  if (!cond) failures++;
}

/* ------------------------------------------------------------------ */
/* 1. DOCX pipeline                                                    */
/* ------------------------------------------------------------------ */
function bytesToLatin1(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 16384) {
    s += String.fromCharCode(...bytes.subarray(i, Math.min(i + 16384, bytes.length)));
  }
  return s;
}

const docXml =
  '<?xml version="1.0"?><w:document><w:body>' +
  '<w:p><w:r><w:t>LocalMind is a privacy-first AI assistant.</w:t></w:r></w:p>' +
  '<w:p><w:r><w:t>It runs fully offline with on-device RAG.</w:t></w:r></w:p>' +
  '<w:p><w:r><w:t>PDF &amp; DOCX extraction works without a server.</w:t></w:r></w:p>' +
  '</w:body></w:document>';

const docxBytes = zipSync({
  'word/document.xml': Buffer.from(docXml, 'utf8'),
  '[Content_Types].xml': Buffer.from('<Types/>', 'utf8'),
});

const entries = unzipSync(new Uint8Array(docxBytes));
const xml = bytesToLatin1(entries['word/document.xml']);

const paras = [];
const paraRe = /<w:p[\s>][\s\S]*?<\/w:p>/g;
let pm;
while ((pm = paraRe.exec(xml)) !== null) {
  let paraText = '';
  const tRe = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
  let tm;
  while ((tm = tRe.exec(pm[0])) !== null) {
    // Match production documentParser.ts entity decoding
    paraText += tm[1]
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }
  if (paraText) paras.push(paraText);
}
const docxText = paras.join('\n');
check('DOCX extracts 3 paragraphs', paras.length === 3);
check('DOCX first paragraph matches', paras[0] === 'LocalMind is a privacy-first AI assistant.');
check('DOCX entity decoding (PDF & DOCX...)', paras[2] === 'PDF & DOCX extraction works without a server.');

/* ------------------------------------------------------------------ */
/* 2. PDF pipeline                                                     */
/* ------------------------------------------------------------------ */
const pdfContent =
  'BT /F1 12 Tf 72 712 Td (LocalMind on-device) Tj 0 -14 Td ' +
  '[(offline) ( RAG) ( engine)] TJ ET';
const pdfBytes = zlibSync(Buffer.from(pdfContent, 'latin1'));

const pdfHeader =
  'cat <<EOF > /dev/null\n%PDF-1.4 1 0 obj << /Filter /FlateDecode /Length ' +
  pdfBytes.length + ' >> stream\n';
const pdfFile = Buffer.concat([
  Buffer.from(pdfHeader, 'latin1'),
  Buffer.from(pdfBytes),
  Buffer.from('\nendstream endobj EOF', 'latin1'),
]);

const raw = pdfFile.toString('latin1');
const streamRe = /stream\r?\n([\s\S]*?)endstream/g;
const pageTexts = [];
let m;
while ((m = streamRe.exec(raw)) !== null) {
  const sb = new Uint8Array(m[1].length);
  for (let i = 0; i < m[1].length; i++) sb[i] = m[1].charCodeAt(i) & 0xff;
  if (sb.length < 3 || sb[0] !== 0x78) continue;
  const dec = unzlibSync(sb);
  const content = bytesToLatin1(dec);
  const vals = [];
  const unescape = raw => raw.replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' })[c] || '');
  // Tj singles
  const singleRe = /\(((?:[^\\()]|\\.)*)\)\s*Tj/g;
  let tm2;
  while ((tm2 = singleRe.exec(content)) !== null) vals.push(unescape(tm2[1]));
  // TJ arrays
  const arrayRe = /\[([\s\S]*?)\]\s*TJ/g;
  const innerRe = /\(((?:[^\\()]|\\.)*)\)/g;
  while ((tm2 = arrayRe.exec(content)) !== null) {
    innerRe.lastIndex = 0;
    let im;
    while ((im = innerRe.exec(tm2[1])) !== null) vals.push(unescape(im[1]));
  }
  pageTexts.push(vals.join(' '));
}
const pdfText = pageTexts.join('\n');
check('PDF flate stream decompressed', pageTexts.length === 1);
check('PDF text operators extracted', pdfText.includes('LocalMind on-device') && pdfText.includes('offline') && pdfText.includes('engine'));

/* ------------------------------------------------------------------ */
/* 3. Embedding retrieval                                              */
/* ------------------------------------------------------------------ */
const DIM = 512;
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that', 'these', 'those', 'it', 'its', 'we', 'you', 'they', 'them', 'their', 'he', 'she', 'his', 'her', 'not', 'no']);

function tokenizeText(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(t => t.length >= 2 && !STOP.has(t));
}
function hashIndex(tok, dim) {
  let h = 0;
  for (let i = 0; i < tok.length; i++) h = (h * 31 + tok.charCodeAt(i)) & 0x7fffffff;
  return h % dim;
}
function embedText(text, dim = DIM) {
  const vec = new Array(dim).fill(0);
  for (const tok of tokenizeText(text)) {
    vec[hashIndex(tok, dim)] += 1;
    for (let i = 0; i + 3 <= tok.length; i++) vec[hashIndex(tok.slice(i, i + 3), dim)] += 0.35;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  return vec;
}
function cosine(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

const q = embedText('How does the offline RAG engine retrieve documents?');
const rel = embedText('The offline RAG engine retrieves chunks from local document storage to answer questions.');
const irr = embedText('The weather tomorrow will be sunny with a chance of rain.');
check('Relevant chunk outranks irrelevant chunk', cosine(q, rel) > cosine(q, irr));
check('Self-similarity near 1', cosine(rel, rel) > 0.99);

/* ------------------------------------------------------------------ */
console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);