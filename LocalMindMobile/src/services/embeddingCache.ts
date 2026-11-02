/**
 * Embedding Cache — precomputed, content-hash-keyed chunk embeddings.
 *
 * The core performance rule of LocalMind's on-device RAG:
 *   - A static document chunk's embedding NEVER changes while its text is
 *     unchanged, so it must NOT be recomputed on every user query.
 *
 * This module memoizes `embedText(chunkText)` keyed by a content hash. Chunks
 * are hashed once at indexing time; on query, similar chunks reuse the cached
 * vector instead of rebuilding a 512-dim hash vector from scratch every time.
 *
 * Implementation notes:
 *   - An in-memory LRU provides sub-microsecond lookups for the hot path.
 *   - A persistent (AsyncStorage-backed) store survives restarts so large
 *     corpora don't pay a re-embed cost after a relaunch.
 *   - Cache is bounded (LRU) to avoid unbounded memory growth.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { embedText } from './localEmbeddings';

const CACHE_KEY = '@localmind:embedding_cache_v1';
const CACHE_LIMIT = 4000; // max chunk embeddings retained in memory
const LRU_LIMIT = 2000; // prune oldest entries beyond this many

interface CacheEntry {
  hash: string;
  dim: number;
  vector: number[];
  lastUsed: number;
}

let memory: Map<string, CacheEntry> = new Map();
let seq = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** Stable, cheap FNV-1a hash of a chunk's text — used to key the cache. */
export function contentHash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const n = Math.min(text.length, 4096); // bound work for very large chunks
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i);
    h1 = ((h1 ^ c) * 0x01000193) & 0x7fffffff;
    h2 = ((h2 * 31) + c) & 0x7fffffff;
  }
  return `${h1.toString(16)}-${h2.toString(16)}`;
}

function isFresh(entry: CacheEntry | undefined): boolean {
  return entry !== undefined && entry.vector.length > 0;
}

/** Lazily loads persisted entries into memory (idempotent, fire-and-forget). */
let hydrationStarted = false;
export function hydrateEmbeddingCache(): Promise<void> {
  if (hydrationStarted) return Promise.resolve();
  hydrationStarted = true;
  return AsyncStorage.getItem(CACHE_KEY)
    .then(raw => {
      if (!raw) return;
      try {
        const data = JSON.parse(raw) as { e?: CacheEntry[] };
        if (Array.isArray(data?.e)) {
          const fresh = data.e.filter(isFresh);
          if (fresh.length > 0) {
            memory = new Map(fresh.map(e => [e.hash, e]));
          }
        }
      } catch {}
    })
    .catch(() => {});
}

/** Schedules a debounced persist to AsyncStorage (bounded by CACHE_LIMIT). */
function schedulePersist(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => void persistCache(), 2500);
}

function persistCache(): Promise<void> {
  persistTimer = null;
  // Only persist the most recently used slice to bound write size.
  const sorted = [...memory.values()].sort((a, b) => b.lastUsed - a.lastUsed);
  const slice = sorted
    .slice(0, CACHE_LIMIT)
    .map(e => ({ hash: e.hash, dim: e.dim, vector: e.vector, lastUsed: e.lastUsed }));
  if (slice.length === 0) return Promise.resolve();
  return AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ e: slice })).catch(() => {});
}

/**
 * Returns the cached embedding for `text`, computing + storing it on a miss.
 * This is the ONLY function retrieval code should call per chunk — it never
 * recomputes a vector for unchanged text.
 */
export function getChunkEmbedding(text: string, dim?: number): number[] {
  const hash = contentHash(text);
  const existing = memory.get(hash);
  if (existing !== undefined && existing.vector.length > 0) {
    existing.lastUsed = ++seq;
    return existing.vector;
  }
  const vector = embedText(text, dim);
  if (vector.length > 0) {
    const entry: CacheEntry = { hash, dim: vector.length, vector, lastUsed: ++seq };
    memory.set(hash, entry);
    if (memory.size > LRU_LIMIT) trimCache();
    schedulePersist();
  }
  return vector;
}

/** Removes the least-recently-used entries once the cache exceeds LRU_LIMIT. */
function trimCache(): void {
  const sorted = [...memory.values()].sort((a, b) => a.lastUsed - b.lastUsed);
  const toRemove = memory.size - LRU_LIMIT;
  const removed = new Set(sorted.slice(0, toRemove).map(e => e.hash));
  for (const k of removed) memory.delete(k);
}

/** Direct cache read without computing on miss (for the hot scoring path). */
export function peekChunkEmbedding(text: string): number[] | null {
  const existing = memory.get(contentHash(text));
  return existing !== undefined && existing.vector.length > 0 ? existing.vector : null;
}

/** Returns the number of vectors currently held in the in-memory cache. */
export function embeddingCacheSize(): number {
  return memory.size;
}

/** Clears the in-memory + persisted embedding cache (used on model change). */
export async function clearEmbeddingCache(): Promise<void> {
  memory = new Map();
  hydrationStarted = true;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = null;
  await AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
}

export const embeddingCache = {
  hash: contentHash,
  get: getChunkEmbedding,
  peek: peekChunkEmbedding,
  size: embeddingCacheSize,
  clear: clearEmbeddingCache,
  hydrate: hydrateEmbeddingCache,
};