import { contentHash, getChunkEmbedding, peekChunkEmbedding, embeddingCacheSize, clearEmbeddingCache } from '../src/services/embeddingCache';
import { embedText, cosineSimilarity } from '../src/services/localEmbeddings';
import AsyncStorage from '@react-native-async-storage/async-storage';

describe('Embedding Cache (no re-embedding of static chunks)', () => {
  const staticChunk = 'The mobile RAG engine indexes documents into chunks and embeds them once at indexing time.';
  const otherChunk = 'The weather tomorrow will be sunny with a chance of rain near the coast.';

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('computes, caches, and returns the same vector for unchanged text', () => {
    const v1 = getChunkEmbedding(staticChunk);
    const v2 = getChunkEmbedding(staticChunk);
    // Same content hash ⇒ same cached vector object (no recompute on miss).
    expect(v1).toBe(v2);
    // And it equals a fresh embed of the same text.
    expect(v1).toEqual(embedText(staticChunk));
  });

  it('caches by content hash — identical text hits, changed text misses', () => {
    const hashA = contentHash(staticChunk);
    const hashB = contentHash(staticChunk + ' '); // trailing space changes content
    expect(hashA).not.toBe(hashB);
    // Warm cache key A.
    getChunkEmbedding(staticChunk);
    expect(peekChunkEmbedding(staticChunk)).not.toBeNull();
    // Different text => no cached vector yet.
    expect(peekChunkEmbedding(otherChunk)).toBeNull();
  });

  it('yields near-1 similarity for repeated lookup (cosine stable)', () => {
    const a = getChunkEmbedding(staticChunk);
    const b = getChunkEmbedding(staticChunk);
    expect(cosineSimilarity(a, b)).toBeGreaterThan(0.9999);
  });

  it('clears the in-memory and persisted cache', async () => {
    getChunkEmbedding(staticChunk);
    expect(embeddingCacheSize()).toBeGreaterThan(0);
    await clearEmbeddingCache();
    expect(embeddingCacheSize()).toBe(0);
  });
});