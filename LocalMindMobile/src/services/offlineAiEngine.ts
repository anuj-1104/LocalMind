import AsyncStorage from '@react-native-async-storage/async-storage';
import RNFS from 'react-native-fs';
import type { StreamListeners, CancelHandle } from '../api/sse';
import type { ChatResponse } from '../types/api';
import type { SourceItem } from '../types/events';
import type { WorkspaceInfo } from '../types/api-models';
import { FileRepository, ChunkRepository } from './localDb';
import { embedText, cosineSimilarity } from './localEmbeddings';
import { getChunkEmbedding } from './embeddingCache';
import { indexFileOffline } from './offlineIngestion';

const DEFAULT_USER_ID = 1;
const WS_CACHE_KEY = '@localmind_workspaces_cache';

interface RetrievedChunk {
  document_id: string;
  filename: string;
  text: string;
  score: number;
}

export class OfflineAiEngine {
  /**
   * Streams chat responses token-by-token.
   */
  public static streamOfflineChat(
    prompt: string,
    listeners: StreamListeners,
    context?: {
      conversationId?: string | null;
      documentId?: string | null;
      workspaceId?: string | null;
    },
  ): CancelHandle {
    let isCancelled = false;
    let timerId: any = null;

    const execute = async () => {
      try {
        const p = prompt.trim();
        let sources: SourceItem[] = [];
        let documentName: string | undefined;

        // 1. If inside a Workspace or Document, perform authentic local RAG retrieval
        if (context?.workspaceId) {
          const rag = await this.performWorkspaceRag(context.workspaceId, p);
          sources = rag.sources;
        } else if (context?.documentId) {
          const docRag = await this.performDocumentRag(context.documentId, p);
          sources = docRag.sources;
          documentName = docRag.documentName;
        }

        if (isCancelled) return;

        // 2. Check if user asked an arithmetic or math expression
        const mathResult = this.tryEvaluateMath(p);
        let answer = mathResult;

        if (!answer) {
          if (sources.length > 0) {
            // Only sources carrying real extracted content count as evidence —
            // this keeps the document name honest even if other entries exist.
            const withContent = sources.filter(
              s => typeof s.content === 'string' && s.content.trim().length > 0,
            );
            const firstNamed = withContent[0] ?? sources[0];
            const docName = documentName || firstNamed?.original_filename || 'the document';
            const relevantExcerpts = withContent.map(s => s.content as string);
            const q = p.toLowerCase();
            if (q.includes('summary') || q.includes('summarize') || q.includes('about') || q.includes('overview')) {
              const excerptBlock =
                relevantExcerpts.length > 0
                  ? relevantExcerpts.slice(0, 2).map(e => `> "${e}"`).join('\n\n')
                  : `_No indexed excerpts are available on-device for "${docName}" yet._\n\n` +
                  `To enable content-aware answers:\n` +
                  `1. **Connect the LocalMind server** — its vector index powers full-document answers.\n` +
                  `2. Open the file in **Files → detail** so on-device indexing can finish.\n` +
                  `3. If indexing keeps failing, re-upload the file (some scanned PDFs have no extractable text).`;
              answer = `> ⚡ **Offline Local Search** *(LocalMind server not connected)*\n\n### 📄 Document Excerpt: ${docName}\n\n${excerptBlock}\n\n**Note**: *Connect to the LocalMind AI server for full reasoning and ChatGPT-quality answers.*`;
            } else {
              const matchedContent = relevantExcerpts[0] || '';
              if (matchedContent) {
                answer = `> ⚡ **Offline Local Search** *(LocalMind server not connected)*\n\n### 📌 Information from ${docName}\n\n${matchedContent}\n\n*Source: ${sources[0].original_filename}*`;
              } else {
                answer =
                  `### 📌 ${docName}\n\n` +
                  `I couldn't find an on-device excerpt matching **"${p}"** yet — the file is attached but has **0 indexed chunks** locally.\n\n` +
                  `Try one of these:\n` +
                  `1. **Connect the LocalMind server** — its vector index will power accurate answers.\n` +
                  `2. Open the file in **Files → Document detail** and let on-device indexing finish, then ask again.\n` +
                  `3. Re-upload the file so both server and local chunks get created.`;
              }
            }
          } else {
            answer = 'The LocalMind server is currently offline.\n\nConnect to the server to chat with AI models, or attach a local document to search and summarize passages offline.';
          }
        }

        if (sources.length > 0 && listeners.onSources) {
          listeners.onSources(sources);
        }

        // Smooth streaming of synthesized offline response
        const chunks = this.tokenizeForStream(answer);
        let index = 0;

        const streamNextToken = () => {
          if (isCancelled) return;

          if (index < chunks.length) {
            const token = chunks[index];
            listeners.onToken(token);
            index++;
            const delay = token.includes('\n') ? 14 : 10;
            timerId = setTimeout(streamNextToken, delay);
          } else {
            if (listeners.onComplete) {
              listeners.onComplete();
            }
          }
        };

        timerId = setTimeout(streamNextToken, 10);
      } catch (err: any) {
        if (!isCancelled) {
          listeners.onError(err?.message || 'On-device inference error');
        }
      }
    };

    void execute();

    return {
      cancel: () => {
        isCancelled = true;
        if (timerId) clearTimeout(timerId);
      },
    };
  }

  /**
   * Generates a non-streaming offline response (for REST fallback parity).
   */
  public static async generateOfflineResponse(
    prompt: string,
    context?: {
      conversationId?: string | null;
      documentId?: string | null;
      workspaceId?: string | null;
    },
  ): Promise<ChatResponse> {
    const { answer, sources } = await this.synthesizeAnswer(prompt, context);
    return {
      session_id: context?.conversationId ?? `offline_${Date.now()}`,
      response: answer,
      uses_rag: sources.length > 0,
      sources: sources as unknown as Array<Record<string, unknown>>,
    };
  }

  /**
   * Synthesizes a real model response using on-device RAG when documents exist.
   */
  private static async synthesizeAnswer(
    prompt: string,
    context?: {
      conversationId?: string | null;
      documentId?: string | null;
      workspaceId?: string | null;
    },
  ): Promise<{ answer: string; sources: SourceItem[] }> {
    const p = prompt.trim();
    let sources: SourceItem[] = [];

    // 1. If inside a Workspace, perform authentic local RAG retrieval
    if (context?.workspaceId) {
      const rag = await this.performWorkspaceRag(context.workspaceId, p);
      sources = rag.sources;
    } else if (context?.documentId) {
      // Direct document QA
      const docRag = await this.performDocumentRag(context.documentId, p);
      sources = docRag.sources;
    }

    // 2. Check if user asked a direct math computation
    const mathResult = this.tryEvaluateMath(p);
    if (mathResult) {
      return {
        answer: mathResult,
        sources,
      };
    }

    // 3. Serve the ranked RAG excerpts directly (offline answer) if documents exist.
    if (sources.length > 0) {
      const excerpts = sources
        .map(s => (s.content ? `> "${s.content}"` : null))
        .filter(Boolean);
      if (excerpts.length > 0) {
        const q = p.toLowerCase();
        const isSummary =
          q.includes('summary') || q.includes('summarize') || q.includes('about') || q.includes('overview');
        const answer = isSummary
          ? `### 📄 Document Summary (offline RAG)\n\n${excerpts.slice(0, 2).join('\n\n')}\n\n*Ranked from on-device chunks — ask a follow-up to zoom in on any passage.*`
          : `### 📌 Information from your workspace\n\n${excerpts[0]}\n\n*Source: ${sources[0].original_filename} (on-device match)*`;
        return { answer, sources };
      }
      // Sources exist but carry no content on this device yet.
      return {
        answer:
          `### 📌 ${sources[0].original_filename ?? 'Document'}\n\n` +
          `The file is attached to the workspace, but no on-device excerpts matched **"${p}"** yet (0 chunks indexed locally).\n\n` +
          `Connect the LocalMind server, or let on-device indexing finish in **Files**, then ask again.`,
        sources,
      };
    }

    return {
      answer: 'The LocalMind server is currently offline.\n\nConnect to the server to chat with AI models, or attach a local document to search and summarize passages offline.',
      sources,
    };
  }

  /**
   * Implements true on-device RAG for workspaces:
   * 1. Fetches documents associated with the workspace
   * 2. Reads document chunks from local SQLite repository
   * 3. Calculates relevance scores for each chunk against the user's question
   * 4. Ranks and injects top chunks into the LLM prompt
   */
  private static async performWorkspaceRag(
    workspaceId: string,
    question: string,
  ): Promise<{ contextPrompt: string; sources: SourceItem[] }> {
    const sources: SourceItem[] = [];
    const candidateChunks: RetrievedChunk[] = [];

    try {
      let documentIds: string[] = [];
      let workspaceName = 'Workspace';

      const cachedWsRaw = await AsyncStorage.getItem(WS_CACHE_KEY).catch(() => null);
      if (cachedWsRaw) {
        try {
          const list: WorkspaceInfo[] = JSON.parse(cachedWsRaw);
          const found = list.find(w => (w.id || (w as any)._id) === workspaceId);
          if (found) {
            workspaceName = found.name || workspaceName;
            documentIds = found.document_ids || [];
          }
        } catch { }
      }

      // Collect target files
      const allFiles = await FileRepository.getAll(DEFAULT_USER_ID);
      const targetFiles = documentIds.length > 0
        ? allFiles.filter(f => documentIds.includes(String(f.id)) || (f.backendId && documentIds.includes(f.backendId)))
        : allFiles;

      for (const file of targetFiles) {
        let chunks = await ChunkRepository.getByFile(file.id, DEFAULT_USER_ID);
        // SELF-HEALING RAG (same as performDocumentRag): lazily index any
        // file that has no chunks yet — PDF/DOCX included — through the real
        // document parser instead of raw UTF-8 reads (which poison the
        // context with mojibake for binaries).
        if (chunks.length === 0 && file.filePath) {
          try {
            const exists = await RNFS.exists(file.filePath);
            if (exists) {
              const indexed = await indexFileOffline(
                file.id,
                file.filePath,
                file.fileName,
                DEFAULT_USER_ID,
              );
              console.log(
                `[OfflineRAG] workspace lazy-index "${file.fileName}" → ${indexed.chunks} chunks` +
                `${indexed.extractionFailed ? ' (extraction FAILED)' : ''}`,
              );
              chunks = await ChunkRepository.getByFile(file.id, DEFAULT_USER_ID);
            }
          } catch (e: any) {
            console.log(`[OfflineRAG] workspace lazy-index failed for "${file.fileName}": ${e?.message || e}`);
          }
        }

        for (const ch of chunks) {
          if (ch.content && ch.content.trim().length > 0) {
            candidateChunks.push({
              document_id: String(file.id),
              filename: file.fileName,
              text: ch.content.trim(),
              score: 0,
            });
          }
        }
      }

      // Keyword and phrase relevance scoring
      const stopWords = new Set(['the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'in', 'to', 'for', 'of', 'with', 'about', 'what', 'who', 'where', 'how', 'when']);
      const queryTerms = question
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(t => t.length >= 2 && !stopWords.has(t));

      const cleanQuestion = question.toLowerCase().trim();
      const queryEmbedding = embedText(question);

      for (const chunk of candidateChunks) {
        const lowerText = chunk.text.toLowerCase();
        let score = 0;

        if (cleanQuestion.length > 3 && lowerText.includes(cleanQuestion)) {
          score += 15;
        }

        for (const term of queryTerms) {
          if (lowerText.includes(term)) {
            const count = lowerText.split(term).length - 1;
            score += Math.min(count * 2, 8);
          }
        }

        // Vector-similarity bonus: finds paraphrased / word-order-swapped matches.
        // Chunk embedding comes from the content-hash cache (static text ⇒ no recompute).
        score += cosineSimilarity(queryEmbedding, getChunkEmbedding(chunk.text)) * 4;
        chunk.score = score;
      }

      const relevant = candidateChunks
        .filter(c => c.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);

      if (relevant.length > 0) {
        const seenDoc = new Set<string>();
        for (const r of relevant) {
          if (!seenDoc.has(r.document_id)) {
            seenDoc.add(r.document_id);
            sources.push({
              document_id: r.document_id,
              original_filename: r.filename,
              score: Math.min(0.98, Number((0.6 + r.score * 0.05).toFixed(2))),
              // Content is REQUIRED so the offline answer builders can cite the
              // actual ranked excerpts (without it they emit an empty reply).
              content: r.text.slice(0, 1200),
            });
          }
        }

        const excerpts = relevant
          .map(r => `[Document: ${r.filename}]\n${r.text}`)
          .join('\n\n---\n\n');

        const contextPrompt = `You are LocalMind, an intelligent AI assistant. Use the following document excerpts from "${workspaceName}" to answer the user's question accurately.\n\nDocument Excerpts:\n${excerpts}\n\nQuestion: ${question}\n\nAnswer:`;

        return { contextPrompt, sources };
      }
    } catch { }

    return {
      contextPrompt: question,
      sources,
    };
  }

  /**
   * Implements on-device RAG for a specific document.
   */
  private static async performDocumentRag(
    documentId: string,
    question: string,
  ): Promise<{ contextPrompt: string; sources: SourceItem[]; documentName?: string }> {
    const sources: SourceItem[] = [];
    let documentName: string | undefined;
    try {
      const file = await FileRepository.getByBackendOrLocalId(documentId);
      if (file) {
        documentName = file.fileName;
        let chunks = await ChunkRepository.getByFile(file.id, DEFAULT_USER_ID);
        // SELF-HEALING RAG: docs uploaded before on-device indexing existed
        // (or whose server-chunk sync never ran) have no chunks on this
        // device. Parse + chunk them ON DEMAND — PDF/DOCX/TXT/CSV/MD all go
        // through the real document parser (never raw UTF-8 reads of
        // binaries) — then persist, so every later question retrieves
        // instantly.
        if (chunks.length === 0 && file.filePath) {
          try {
            const exists = await RNFS.exists(file.filePath);
            if (exists) {
              const indexed = await indexFileOffline(
                file.id,
                file.filePath,
                file.fileName,
                DEFAULT_USER_ID,
              );
              console.log(
                `[OfflineRAG] lazy-index "${file.fileName}" → ${indexed.chunks} chunks` +
                `${indexed.extractionFailed ? ' (extraction FAILED)' : ''}`,
              );
              chunks = await ChunkRepository.getByFile(file.id, DEFAULT_USER_ID);
            }
          } catch (e: any) {
            console.log(`[OfflineRAG] lazy-index failed for "${file.fileName}": ${e?.message || e}`);
          }
        }

        if (chunks.length > 0) {
          const stopWords = new Set(['the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'in', 'to', 'for', 'of', 'with', 'about', 'what', 'who', 'where', 'how', 'when']);
          const queryTerms = question
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(t => t.length >= 2 && !stopWords.has(t));

          const cleanQuestion = question.toLowerCase().trim();
          const queryEmbedding = embedText(question);
          const scored = chunks.map(c => {
            const lower = c.content.toLowerCase();
            let score = 0;
            if (cleanQuestion.length > 3 && lower.includes(cleanQuestion)) score += 15;
            for (const t of queryTerms) {
              if (lower.includes(t)) score += 4;
            }
            // Vector-similarity bonus for paraphrased matches.
            // Uses the cached content-hash embedding for the static chunk text.
            score += cosineSimilarity(queryEmbedding, getChunkEmbedding(c.content)) * 4;
            return { chunk: c, score };
          });

          scored.sort((a, b) => b.score - a.score);
          const topChunks = scored.slice(0, 3).map(s => s.chunk);

          for (const c of topChunks) {
            sources.push({
              document_id: String(file.id),
              original_filename: `${file.fileName} (p. ${c.pageNumber})`,
              score: 0.95,
              content: c.content,
            });
          }

          const excerpts = topChunks.map(c => c.content).join('\n\n');
          const contextPrompt = `You are LocalMind, an intelligent AI assistant. Use the following excerpts from document "${file.fileName}" to answer the question.\n\nExcerpts:\n${excerpts}\n\nQuestion: ${question}\n\nAnswer:`;
          return { contextPrompt, sources, documentName };
        }
      }
    } catch { }

    return { contextPrompt: question, sources, documentName };
  }


  /**
   * Safely evaluates arithmetic and mathematical expressions on-device.
   */
  private static tryEvaluateMath(prompt: string): string | null {
    const p = prompt.trim();
    let cleanMath = p
      .replace(/^.*?\b(what is|calculate|compute|solve|evaluate|whats|what's|calc)\b\s*/i, '')
      .replace(/[?!=]/g, '')
      .trim();

    if (!/^[0-9+\-*/().^\s%]+$/.test(cleanMath)) {
      cleanMath = p.replace(/^[a-zA-Z\s]+/, '').replace(/[?!=]/g, '').trim();
    }

    if (/^[0-9+\-*/().^\s%]+$/.test(cleanMath) && /[0-9]/.test(cleanMath) && /[+\-*/^%]/.test(cleanMath)) {
      try {
        const normalized = cleanMath.replace(/\^/g, '**').replace(/%/g, '/100');
        if (/^[0-9+\-*/().\s*]+$/.test(normalized)) {
          // eslint-disable-next-line no-new-func
          const result = Function(`"use strict"; return (${normalized})`)();
          if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
            return `${cleanMath} = ${result}`;
          }
        }
      } catch { }
    }
    return null;
  }

  /**
   * Splits text into fast, natural streaming chunks.
   */
  private static tokenizeForStream(text: string): string[] {
    const tokens: string[] = [];
    const regex = /([^\s\n]+(?:\s+[^\s\n]+){0,2}\s*|\n+)/g;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      tokens.push(match[0]);
    }

    return tokens.length > 0 ? tokens : [text];
  }
}
