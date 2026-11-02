/**
 * Local RAG (Retrieval-Augmented Generation) Engine
 * On-device semantic search using TF-IDF + n-gram matching.
 * No server, no internet required.
 *
 * Provides NotebookLM-style document intelligence:
 * - Indexes document chunks locally
 * - Retrieves relevant passages for a query
 * - Ranks by relevance using TF-IDF scoring
 */
import { ChunkRepository, FileRepository } from './localDb';
import { extractTextFromFile } from './documentParser';
import { embedText, cosineSimilarity, tokenizeText } from './localEmbeddings';
import { getChunkEmbedding } from './embeddingCache';

/** Dev-only timing log (no-op unless __DEV__ / LOCALMIND_PERF). */
function logPerf(label: string, ms: number): void {
  if (ms < 1) return;
  const dev =
    (typeof __DEV__ !== 'undefined' && __DEV__) ||
    (typeof process !== 'undefined' && process.env?.LOCALMIND_PERF === '1');
  if (dev) console.log(`[PERF] ${label} — ${ms}ms`);
}

const DEFAULT_USER_ID = 1;
const CHUNK_SIZE = 500;       // words per chunk
const CHUNK_OVERLAP = 50;     // words of overlap
const MAX_RESULTS = 5;        // top chunks to retrieve

export interface RagChunk {
  id: number;
  fileId: number;
  fileName: string;
  content: string;
  pageNumber: number;
  score: number;
}

export interface RagResult {
  chunks: RagChunk[];
  contextPrompt: string;
}

/**
 * Splits text into overlapping chunks for indexing.
 */
export function chunkText(text: string): string[] {
  const words = text.split(/\s+/).filter(w => w.length > 0);
  if (words.length === 0) return [];

  const chunks: string[] = [];
  let i = 0;

  while (i < words.length) {
    const end = Math.min(i + CHUNK_SIZE, words.length);
    chunks.push(words.slice(i, end).join(' '));
    i += CHUNK_SIZE - CHUNK_OVERLAP;
  }

  return chunks;
}

/**
 * Processes a document locally: extract text → chunk → store.
 * Returns the number of chunks created.
 */
export async function indexDocumentLocally(
  filePath: string,
  fileName: string,
  fileId: number,
): Promise<number> {
  const result = await extractTextFromFile(filePath, fileName);
  if (!result.text || result.text.length < 10) return 0;

  const chunks = chunkText(result.text);
  if (chunks.length === 0) return 0;

  // Delete old chunks for this file
  await ChunkRepository.deleteByFile(fileId, DEFAULT_USER_ID);

  // Insert new chunks
  const chunkEntities = chunks.map((content, idx) => ({
    fileId,
    userId: DEFAULT_USER_ID,
    content,
    chunkIndex: idx,
    pageNumber: Math.floor((idx * CHUNK_SIZE) / 2000) + 1, // Approximate page
  }));

  await ChunkRepository.insertChunks(chunkEntities);
  return chunks.length;
}

/**
 * Retrieves relevant chunks for a query using TF-IDF scoring.
 */
export async function retrieveRelevantChunks(
  query: string,
  fileId?: number,
): Promise<RagResult> {
  const allFiles = await FileRepository.getAll(DEFAULT_USER_ID);
  const targetFiles = fileId
    ? allFiles.filter(f => f.id === fileId)
    : allFiles;

  if (targetFiles.length === 0) {
    return { chunks: [], contextPrompt: query };
  }

  const queryTerms = tokenizeText(query);
  if (queryTerms.length === 0) {
    return { chunks: [], contextPrompt: query };
  }

  const queryEmbedding = embedText(query);
  const allChunks: RagChunk[] = [];
  const scoreStart = Date.now();

  for (const file of targetFiles) {
    const chunks = await ChunkRepository.getByFile(file.id, DEFAULT_USER_ID);
    for (const chunk of chunks) {
      const score = scoreChunk(queryTerms, queryEmbedding, chunk.content);
      if (score > 0) {
        allChunks.push({
          id: chunk.id,
          fileId: file.id,
          fileName: file.fileName,
          content: chunk.content,
          pageNumber: chunk.pageNumber,
          score,
        });
      }
    }
  }
  logPerf('hybrid_retrieval', Date.now() - scoreStart);

  // Sort by score descending, take top N
  allChunks.sort((a, b) => b.score - a.score);
  const topChunks = allChunks.slice(0, MAX_RESULTS);

  // Build context prompt
  const contextPrompt = buildContextPrompt(query, topChunks);

  return { chunks: topChunks, contextPrompt };
}

/**
 * Scores a chunk against query terms using keyword + vector similarity.
 * The chunk embedding is pulled from the content-hash cache so unchanged
 * chunk text is NEVER re-embedded on a subsequent query.
 */
function scoreChunk(queryTerms: string[], queryEmbedding: number[], text: string): number {
  const chunkTerms = tokenize(text);
  if (chunkTerms.length === 0) return 0;

  const chunkFreq = termFrequency(chunkTerms);

  let score = 0;

  for (const term of queryTerms) {
    // Exact term match
    if (chunkFreq[term]) {
      score += chunkFreq[term] * 2;
    }

    // Partial/substring match
    for (const chunkTerm of Object.keys(chunkFreq)) {
      if (chunkTerm.includes(term) || term.includes(chunkTerm)) {
        score += chunkFreq[chunkTerm] * 0.5;
      }
    }

    // Bigram matching for phrases
    for (let i = 0; i < queryTerms.length - 1; i++) {
      const bigram = `${queryTerms[i]} ${queryTerms[i + 1]}`;
      if (text.toLowerCase().includes(bigram)) {
        score += 3;
      }
    }
  }

  // Normalize by chunk length (prefer denser matches)
  const keywordScore = score / Math.sqrt(chunkTerms.length);

  // Vector-similarity bonus (0..1) so out-of-order / paraphrased matches rank high.
  // Uses the cached embedding: static chunk text ⇒ same vector, no recompute.
  const cosine = cosineSimilarity(queryEmbedding, getChunkEmbedding(text));

  return keywordScore + cosine * 4;
}

/**
 * Tokenizes text into normalized terms.
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2);
}

/**
 * Computes term frequency map.
 */
function termFrequency(terms: string[]): Record<string, number> {
  const freq: Record<string, number> = {};
  for (const t of terms) {
    freq[t] = (freq[t] || 0) + 1;
  }
  return freq;
}

/**
 * Builds a context prompt from retrieved chunks.
 */
function buildContextPrompt(query: string, chunks: RagChunk[]): string {
  if (chunks.length === 0) {
    return query;
  }

  const excerpts = chunks.map(
    (c, i) => `[Source ${i + 1}: ${c.fileName} (p. ${c.pageNumber})]\n${c.content}`,
  ).join('\n\n');

  return `You are LocalMind, an intelligent AI assistant. Use the following excerpts from the document(s) to answer the question accurately.\n\nExcerpts:\n${excerpts}\n\nQuestion: ${query}\n\nAnswer:`;
}
