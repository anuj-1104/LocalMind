/**
 * Local Embeddings — on-device feature-hashing vectorizer + cosine similarity.
 * No server, no model download required. Produces L2-normalized sparse-hash
 * vectors that give meaningful lexical-semantic retrieval for offline RAG.
 */

const DEFAULT_DIM = 512;
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'of', 'to', 'in',
  'on', 'at', 'by', 'for', 'with', 'from', 'as', 'is', 'are', 'was', 'were',
  'be', 'been', 'being', 'this', 'that', 'these', 'those', 'it', 'its', 'we',
  'you', 'they', 'them', 'their', 'he', 'she', 'his', 'her', 'not', 'no',
]);

/** Tokenizes + normalizes text into content terms (alphanumeric ≥ 2 chars). */
export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t));
}

/** Stable deterministic hash to a dimension index. */
function hashIndex(token: string, dim: number): number {
  let h = 0;
  for (let i = 0; i < token.length; i++) {
    h = (h * 31 + token.charCodeAt(i)) & 0x7fffffff;
  }
  return h % dim;
}

/**
 * Embeds text into an L2-normalized vector using word + char 3-gram hashing.
 * Similar texts land at nearby points in the vector space (hash-Jaccard).
 */
export function embedText(text: string, dim: number = DEFAULT_DIM): number[] {
  const vec = new Array<number>(dim).fill(0);
  const tokens = tokenizeText(text);

  for (const tok of tokens) {
    vec[hashIndex(tok, dim)] += 1;
    // Character 3-grams make the embedding robust to word-order & inflection
    for (let i = 0; i + 3 <= tok.length; i++) {
      vec[hashIndex(tok.slice(i, i + 3), dim)] += 0.35;
    }
  }

  // L2 normalize so cosine == dot product
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  return vec;
}

/**
 * Cosine similarity between two (L2-normalized) embedding vectors.
 * Returns 0..1 — 1 means near-identical content.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

/**
 * Convenience: similarity between raw text and an already-embedded vector.
 */
export function textSimilarity(text: string, embedded: number[]): number {
  return cosineSimilarity(embedText(text), embedded);
}