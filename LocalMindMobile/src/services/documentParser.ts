/**
 * Local Document Parser — extracts text from PDF, DOCX, TXT & more ON-DEVICE.
 * No server required. Uses fflate (pure JS) to inflate PDF content streams and
 * unzip DOCX packages, giving real NotebookLM-style extraction with zero native code.
 */
import RNFS from 'react-native-fs';
import { unzlibSync, unzipSync } from 'fflate';

export interface ParseResult {
  text: string;
  wordCount: number;
  fileName: string;
  pageCount?: number;
}

/** Safety cap (2 MB) for binary decompression to avoid Hermes OOM on mobile devices. */
const MAX_BINARY_BYTES = 2 * 1024 * 1024;

export function getExtension(fileName: string): string {
  const i = fileName.lastIndexOf('.');
  return i >= 0 ? fileName.slice(i + 1).toLowerCase() : '';
}

const EXT_TEXT = new Set(['txt', 'md', 'csv', 'json', 'log', 'xml', 'html', 'htm', 'srt', 'js', 'ts', 'py']);
export const SUPPORTED_EXTENSIONS = new Set([...EXT_TEXT, 'pdf', 'docx', 'doc']);

export function isSupportedFileType(fileName: string): boolean {
  return SUPPORTED_EXTENSIONS.has(getExtension(fileName));
}

export function isTextFileType(fileName: string): boolean {
  return EXT_TEXT.has(getExtension(fileName));
}

/**
 * Extracts plain text from a file on-device.
 * Falls back gracefully when a parser is unavailable.
 */
export async function extractTextFromFile(
  filePath: string,
  fileName: string,
): Promise<ParseResult> {
  const ext = getExtension(fileName);
  const cleanPath = filePath.replace(/^file:\/\//, '');
  let text = '';

  try {
    if (EXT_TEXT.has(ext)) {
      text = await RNFS.readFile(cleanPath, 'utf8');
    } else if (ext === 'pdf') {
      text = await extractPdfText(cleanPath);
    } else if (ext === 'docx' || ext === 'doc') {
      text = await extractDocxText(cleanPath);
    } else {
      // Best-effort UTF-8 read for unknown text-ish types
      try {
        text = await RNFS.readFile(cleanPath, 'utf8');
      } catch {
        text = '';
      }
    }
  } catch (err) {
    console.warn(`[DocumentParser] Failed to parse ${fileName}:`, err);
    text = '';
  }

  return {
    text: cleanText(text),
    wordCount: text.split(/\s+/).filter(w => w.length > 0).length,
    fileName,
  };
}

/* ------------------------------------------------------------------ */
/* Base64 / binary helpers                                             */
/* ------------------------------------------------------------------ */

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const n = bin.length;
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToLatin1(bytes: Uint8Array): string {
  let s = '';
  const CHUNK = 32768;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode(...Array.from(bytes.subarray(i, Math.min(i + CHUNK, bytes.length))));
  }
  return s;
}

async function readBinary(path: string): Promise<Uint8Array | null> {
  try {
    const b64 = await RNFS.readFile(path, 'base64');
    const approxBytes = (b64.length / 4) * 3;
    if (approxBytes > MAX_BINARY_BYTES) return null;
    return b64ToBytes(b64);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* PDF — FlateDecode streams → text-showing operators                  */
/* ------------------------------------------------------------------ */

async function extractPdfText(path: string): Promise<string> {
  const bytes = await readBinary(path);
  if (!bytes) return '';
  const raw = bytesToLatin1(bytes);

  const pageTexts: string[] = [];
  const streamRe = /stream\r?\n([\s\S]*?)endstream/g;
  let m: RegExpExecArray | null;

  // Decompress every zlib (FlateDecode) stream and pull text from it
  while ((m = streamRe.exec(raw)) !== null) {
    const streamBytes = new Uint8Array(m[1].length);
    for (let i = 0; i < m[1].length; i++) streamBytes[i] = m[1].charCodeAt(i) & 0xff;
    if (streamBytes.length < 3 || streamBytes[0] !== 0x78) continue; // not zlib
    try {
      const dec = unzlibSync(streamBytes);
      const txt = extractPdfTextOperators(bytesToLatin1(dec));
      if (txt) pageTexts.push(txt);
    } catch {
      // Not a zlib stream — skip
    }
  }

  return pageTexts.join('\n');
}

/** Pulls `(string) Tj` / `[(...) (...)] TJ` operand values from a PDF content stream. */
function extractPdfTextOperators(content: string): string {
  const parts: string[] = [];
  const esc: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
  const unescape = (raw: string) => raw.replace(/\\([nrtbf()\\])/g, (_, c: string) => esc[c] ?? '');

  // Pass A: single strings — (text) Tj
  const singleRe = /\(((?:[^\\()]|\\.)*)\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = singleRe.exec(content)) !== null) {
    parts.push(unescape(m[1]));
  }

  // Pass B: string arrays — [(...)] TJ
  const arrayRe = /\[([\s\S]*?)\]\s*TJ/g;
  const innerRe = /\(((?:[^\\()]|\\.)*)\)/g;
  while ((m = arrayRe.exec(content)) !== null) {
    innerRe.lastIndex = 0;
    let im: RegExpExecArray | null;
    while ((im = innerRe.exec(m[1])) !== null) {
      parts.push(unescape(im[1]));
    }
  }

  return parts.join(' ').trim();
}

/* ------------------------------------------------------------------ */
/* DOCX — unzip package → word/document.xml → <w:t> runs              */
/* ------------------------------------------------------------------ */

async function extractDocxText(path: string): Promise<string> {
  const bytes = await readBinary(path);
  if (!bytes) return '';

  let xml = '';
  try {
    const entries = unzipSync(bytes);
    const doc = entries['word/document.xml'];
    if (doc) xml = bytesToLatin1(doc);
  } catch {
    return '';
  }
  if (!xml) return '';

  const paras: string[] = [];
  const paraRe = /<w:p[\s>][\s\S]*?<\/w:p>/g;
  let pm: RegExpExecArray | null;

  while ((pm = paraRe.exec(xml)) !== null) {
    const texts: string[] = [];
    const tRe = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(pm[0])) !== null) {
      texts.push(
        tm[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'"),
      );
    }
    if (texts.length) paras.push(texts.join(''));
  }

  return paras.join('\n');
}

/* ------------------------------------------------------------------ */
/* Cleanup                                                             */
/* ------------------------------------------------------------------ */

function cleanText(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '') // control chars
    .replace(/[ \t]+/g, ' ')                                         // horizontal whitespace
    .replace(/\n{3,}/g, '\n\n')                                      // max two blank lines
    .trim();
}