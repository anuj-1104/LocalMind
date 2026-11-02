/**
 * Offline Document Ingestion
 * Full on-device pipeline: parse (PDF/DOCX/TXT) → chunk → store in the local
 * chunk repository so pure-offline RAG can answer questions instantly.
 */
import {ChunkRepository} from './localDb';
import {extractTextFromFile, isSupportedFileType} from './documentParser';
import {chunkText} from './localRag';

export interface OfflineIndexResult {
  /** Number of chunks stored locally (0 = nothing indexed). */
  chunks: number;
  wordCount: number;
  /** True when the file type is supported but gave up no extractable text. */
  extractionFailed: boolean;
  supported: boolean;
}

/**
 * Fully indexes a local file for offline intelligence.
 * @returns chunk count created (0 if not supported / empty).
 */
export async function indexFileOffline(
  fileId: number,
  filePath: string,
  fileName: string,
  userId: number,
): Promise<OfflineIndexResult> {
  const supported = isSupportedFileType(fileName);
  const extracted = await extractTextFromFile(filePath, fileName);

  if (!extracted.text || extracted.text.trim().length < 10) {
    return {
      chunks: 0,
      wordCount: extracted.wordCount,
      extractionFailed: supported,
      supported,
    };
  }

  const chunks = chunkText(extracted.text);
  if (chunks.length === 0) {
    return {
      chunks: 0,
      wordCount: extracted.wordCount,
      extractionFailed: supported,
      supported,
    };
  }

  // Re-index safely (idempotent per file)
  await ChunkRepository.deleteByFile(fileId, userId);
  await ChunkRepository.insertChunks(
    chunks.map((content, idx) => ({
      fileId,
      userId,
      chunkIndex: idx,
      content,
      pageNumber: Math.floor((idx * 600) / 2000) + 1,
    })),
  );

  return {
    chunks: chunks.length,
    wordCount: extracted.wordCount,
    extractionFailed: false,
    supported,
  };
}