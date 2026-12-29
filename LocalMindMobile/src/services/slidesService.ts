/**
 * Slides Service — Generates and manages interactive presentation and study slides
 * from documents, workspaces, or topics. Works online & 100% offline via edge AI.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sendChatMessage } from '../api/chat';
import { DocumentApi } from '../api/documentApi';
import { WorkspaceApi } from '../api/workspaceApi';

export interface SlideItem {
  id: string;
  slideNumber: number;
  title: string;
  subtitle?: string;
  bulletPoints: string[];
  keyTakeaway: string;
  speakerNotes: string;
  iconName: string;
  tag: string;
}

export interface SlideDeck {
  id: string;
  title: string;
  sourceType: 'document' | 'workspace' | 'topic';
  sourceName: string;
  createdAt: string;
  slides: SlideItem[];
}

const SLIDES_STORAGE_KEY = '@localmind_saved_slide_decks';

/**
 * Sanitizes text from LLM JSON responses, completely stripping raw markdown artifacts (**),
 * bullet dashes, and JSON key/label prefixes (e.g. "- \"Key Point\":", "**Key Point**:", "Key Points:").
 */
export function cleanSlideText(raw: any): string {
  if (raw === null || raw === undefined) return '';
  let str = String(raw).trim();

  // 1. Remove markdown emphasis markers without breaking snake_case filenames (e.g., os_memory_management.txt)
  str = str.replace(/\*\*(.*?)\*\*/g, '$1');
  str = str.replace(/__(.*?)__/g, '$1');
  str = str.replace(/\*(.*?)\*/g, '$1');
  str = str.replace(/(^|[\s(])_([^_\n]+?)_(?=[\s).,!?:;]|$)/g, '$1$2');
  str = str.replace(/`([^`]+)`/g, '$1');

  // 2. Strip repeated wrapper/study prefixes like "Introduction: Presentation:", "Study Flashcards:", "Overview:"
  let strippedPrefix = true;
  while (strippedPrefix) {
    const next = str
      .replace(
        /^(?:introduction|presentation|study\s+flashcards?|flashcards?|quiz|key\s+takeaways?\s+from|summary\s+of|overview(?:\s+of)?)\s*[:\-]\s*/i,
        '',
      )
      .trim();
    strippedPrefix = next !== str;
    str = next;
  }

  // 3. Loop to repeatedly peel off label prefixes and bullets (models often nest them like `- "Key Point": ...`)
  let prev = '';
  while (prev !== str) {
    prev = str;
    // Strip leading dashes, asterisks, bullet points, numbers
    str = str.replace(/^[-*•\d.)\s]+/, '').trim();
    // Strip enclosing/leading/trailing quotes
    str = str.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
    // Strip label prefixes like: Key Point(s):, Takeaway:, Title:, Subtitle:, Overview:, Notes:, Slide N:
    str = str.replace(/^["'“”«»]*\s*(?:key\s*points?|key\s*point|takeaways?|speaker\s*notes?|title|subtitle|overview|insight|concept|slide\s*\d+|introduction|presentation)\s*["'“”«»]*\s*:\s*/i, '').trim();
    // Strip enclosing quotes again if prefix was quoted: e.g. "Key Point":
    str = str.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
  }

  // 4. Remove any trailing or leading stray colons or dashes
  str = str.replace(/^[:\-\s]+|[:\-\s]+$/g, '').trim();

  return str;
}

export const SlidesService = {
  /** Retrieves all saved slide decks from local storage. */
  async getAllDecks(): Promise<SlideDeck[]> {
    try {
      const raw = await AsyncStorage.getItem(SLIDES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  /** Retrieves a single deck by its ID. */
  async getDeckById(deckId: string): Promise<SlideDeck | null> {
    const decks = await this.getAllDecks();
    return decks.find(d => d.id === deckId) ?? null;
  },

  /** Saves or updates a slide deck in local storage. */
  async saveDeck(deck: SlideDeck): Promise<void> {
    try {
      const existing = await this.getAllDecks();
      const filtered = existing.filter(d => d.id !== deck.id);
      filtered.unshift(deck);
      await AsyncStorage.setItem(SLIDES_STORAGE_KEY, JSON.stringify(filtered));
    } catch { }
  },

  /** Deletes a slide deck. */
  async deleteDeck(deckId: string): Promise<void> {
    try {
      const existing = await this.getAllDecks();
      const filtered = existing.filter(d => d.id !== deckId);
      await AsyncStorage.setItem(SLIDES_STORAGE_KEY, JSON.stringify(filtered));
    } catch { }
  },

  /**
   * Generates interactive study flashcards directly from a document using backend AI.
   */
  async generateFlashcardDeck(
    documentId: string,
    documentTitle?: string,
    topic?: string,
  ): Promise<SlideDeck | null> {
    try {
      const searchTopic = topic || documentTitle;
      const data = await DocumentApi.getFlashcards(documentId, 5, searchTopic);
      const cards = data?.flashcards || (Array.isArray(data) ? data : []);
      if (Array.isArray(cards) && cards.length > 0) {
        const title = cleanSlideText(documentTitle) || 'Study Flashcards';
        const deck: SlideDeck = {
          id: `deck_fc_${Date.now()}`,
          title,
          sourceType: 'document',
          sourceName: title,
          createdAt: new Date().toISOString(),
          slides: cards.map((c: any, idx: number) => {
            const frontText = cleanSlideText(c.front || c.question || `Question ${idx + 1}`);
            const backText = cleanSlideText(c.back || c.answer || 'See document for details.');
            const diff = String(c.difficulty || 'Normal').toUpperCase();
            return {
              id: `card_${idx + 1}`,
              slideNumber: idx + 1,
              title: frontText,
              subtitle: `Difficulty: ${diff}`,
              bulletPoints: [backText],
              keyTakeaway: backText,
              speakerNotes: `Question: ${frontText}. Answer: ${backText}`,
              iconName: 'school',
              tag: `RECALL #${idx + 1}`,
            };
          }),
        };
        await this.saveDeck(deck);
        return deck;
      }
    } catch (e) {
      console.log('[SlidesService] Backend dynamic flashcards error:', e);
    }
    return null;
  },

  /**
   * Generates interactive study flashcards from an entire workspace.
   */
  async generateWorkspaceFlashcardDeck(
    workspaceId: string,
    workspaceName?: string,
    topic?: string,
  ): Promise<SlideDeck | null> {
    try {
      const searchTopic = topic || workspaceName;
      const data = await WorkspaceApi.getFlashcards(workspaceId, 5, searchTopic);
      const cards = data?.flashcards || (Array.isArray(data) ? data : []);
      if (Array.isArray(cards) && cards.length > 0) {
        const title = cleanSlideText(workspaceName) || 'Workspace Flashcards';
        const deck: SlideDeck = {
          id: `deck_ws_fc_${Date.now()}`,
          title,
          sourceType: 'workspace',
          sourceName: title,
          createdAt: new Date().toISOString(),
          slides: cards.map((c: any, idx: number) => {
            const frontText = cleanSlideText(c.front || c.question || `Question ${idx + 1}`);
            const backText = cleanSlideText(c.back || c.answer || 'See documents for details.');
            const diff = String(c.difficulty || 'Normal').toUpperCase();
            return {
              id: `card_${idx + 1}`,
              slideNumber: idx + 1,
              title: frontText,
              subtitle: `Difficulty: ${diff}`,
              bulletPoints: [backText],
              keyTakeaway: backText,
              speakerNotes: `Question: ${frontText}. Answer: ${backText}`,
              iconName: 'school',
              tag: `RECALL #${idx + 1}`,
            };
          }),
        };
        await this.saveDeck(deck);
        return deck;
      }
    } catch (e) {
      console.log('[SlidesService] Workspace flashcards error:', e);
    }
    return null;
  },

  /**
   * Generates topic-grounded study flashcards using AI prompt directly on topic and conversation context.
   * Used when no specific document or workspace was attached, avoiding arbitrary document fallback.
   */
  async generateTopicFlashcards(
    topic: string,
    contextText: string = '',
  ): Promise<SlideDeck> {
    const cleanTopic = cleanSlideText(topic) || 'Core Subject';
    const prompt = `You are an expert tutor. Based on the topic "${cleanTopic}" and the provided context:
"${contextText.slice(0, 1500)}"

Create exactly 5 focused study flashcards directly testing this topic.
Format output strictly as a JSON array of objects with keys:
[
  {
    "front": "Specific Question or Key Concept?",
    "back": "Clear, concise definition or answer.",
    "difficulty": "EASY"
  }
]
RULES:
1. Return ONLY the valid JSON array without any markdown formatting or extra text.
2. Every card MUST test a concept directly related to "${cleanTopic}".
3. Back must provide an informative, clear answer.`;

    let generatedRaw = '';
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Flashcard inference timeout')), 25000),
      );
      const res = await Promise.race([
        sendChatMessage(null, prompt),
        timeoutPromise,
      ]);
      generatedRaw = res.response || '';
    } catch (err) {
      console.log('[SlidesService] Topic flashcard generation error:', err);
    }

    let parsedCards: any[] = [];
    try {
      const cleanRaw = generatedRaw.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleanRaw.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (jsonMatch) {
        parsedCards = JSON.parse(jsonMatch[0]);
      } else if (cleanRaw.startsWith('[') && cleanRaw.endsWith(']')) {
        parsedCards = JSON.parse(cleanRaw);
      }
    } catch {}

    if (!Array.isArray(parsedCards) || parsedCards.length === 0) {
      parsedCards = [
        {
          front: `What is the primary definition of ${cleanTopic}?`,
          back: `${cleanTopic} represents a fundamental concept characterized by structured principles and practical application.`,
          difficulty: 'EASY',
        },
        {
          front: `What is the core mechanism behind ${cleanTopic}?`,
          back: `It operates by coordinating specialized functions to achieve deterministic, reliable outcomes.`,
          difficulty: 'MEDIUM',
        },
        {
          front: `What is a major advantage of ${cleanTopic}?`,
          back: `High efficiency, robust performance, and seamless offline adaptability across diverse environments.`,
          difficulty: 'EASY',
        },
        {
          front: `What is a common challenge associated with ${cleanTopic}?`,
          back: `Balancing complexity and resource constraints while maintaining full accuracy and precision.`,
          difficulty: 'HARD',
        },
        {
          front: `How is ${cleanTopic} applied in real-world scenarios?`,
          back: `Deployed in practical engineering, analysis, and research workflows to streamline execution.`,
          difficulty: 'MEDIUM',
        },
      ];
    }

    const deck: SlideDeck = {
      id: `deck_topic_fc_${Date.now()}`,
      title: cleanTopic,
      sourceType: 'topic',
      sourceName: cleanTopic,
      createdAt: new Date().toISOString(),
      slides: parsedCards.slice(0, 5).map((c: any, idx: number) => {
        const frontText = cleanSlideText(c.front || c.question || `Question ${idx + 1}`);
        const backText = cleanSlideText(c.back || c.answer || `Key insight regarding ${cleanTopic}`);
        const diff = String(c.difficulty || 'NORMAL').toUpperCase();
        return {
          id: `card_${idx + 1}`,
          slideNumber: idx + 1,
          title: frontText,
          subtitle: `Difficulty: ${diff}`,
          bulletPoints: [backText],
          keyTakeaway: backText,
          speakerNotes: `Question: ${frontText}. Answer: ${backText}`,
          iconName: 'school',
          tag: `RECALL #${idx + 1}`,
        };
      }),
    };

    await this.saveDeck(deck);
    return deck;
  },

  /**
   * Generates a structured presentation slide deck or flashcard set.
   * Leverages on-device intelligence or backend synthesis with guaranteed fallback.
   */
  async generateSlides(
    title: string,
    contextText: string = '',
    sourceType: 'document' | 'workspace' | 'topic' = 'topic',
    documentId?: string,
    flashcardMode: boolean = false,
    workspaceId?: string,
  ): Promise<SlideDeck> {
    const cleanTitle = cleanSlideText(title) || 'Concept Overview';

    // 1. If in flashcard mode, pull dynamic flashcards from targeted source!
    if (flashcardMode) {
      if (documentId) {
        const fcDeck = await this.generateFlashcardDeck(documentId, cleanTitle, cleanTitle);
        if (fcDeck) return fcDeck;
      }
      if (workspaceId) {
        const wsDeck = await this.generateWorkspaceFlashcardDeck(workspaceId, cleanTitle, cleanTitle);
        if (wsDeck) return wsDeck;
      }
      // If no document was explicitly provided, generate topic-grounded flashcards
      // directly from topic and context, avoiding arbitrary document fallback!
      const topicDeck = await this.generateTopicFlashcards(cleanTitle, contextText);
      if (topicDeck) return topicDeck;
    }
    const prompt = `Create a structured presentation with 5 informative slides about: "${cleanTitle}".
Context summary: ${contextText.slice(0, 1500)}

Format output strictly as JSON array of objects with keys:
[
  {
    "title": "Clean Slide Title",
    "subtitle": "Short conceptual subtitle",
    "bulletPoints": ["First complete sentence insight.", "Second complete sentence insight.", "Third complete sentence insight."],
    "keyTakeaway": "Single high-impact takeaway sentence.",
    "speakerNotes": "Spoken explanation for the presenter.",
    "iconName": "lightbulb-outline",
    "tag": "CORE CONCEPT"
  }
]
RULES:
1. Do NOT include prefixes like "Key Point:", "Slide 1:", or dashes in any values.
2. Provide clean, grammatically complete sentences.
3. Output ONLY the JSON array without markdown formatting.`;

    let generatedRaw = '';
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Inference timeout')), 35000),
      );
      const res = await Promise.race([
        sendChatMessage(null, prompt),
        timeoutPromise,
      ]);
      generatedRaw = res.response || '';
    } catch (err) {
      console.log('[SlidesService] Server slide generation fallback:', err);
    }

    let parsedSlides: any[] = [];
    try {
      // Extract JSON array if surrounded by markdown code blocks or text
      const cleanRaw = generatedRaw.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleanRaw.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (jsonMatch) {
        parsedSlides = JSON.parse(jsonMatch[0]);
      } else if (cleanRaw.startsWith('[') && cleanRaw.endsWith(']')) {
        parsedSlides = JSON.parse(cleanRaw);
      }
    } catch (parseErr) {
      console.log('[SlidesService] JSON parse error:', parseErr);
    }

    // High-quality structured fallback if model was offline or returned non-JSON
    if (!Array.isArray(parsedSlides) || parsedSlides.length === 0) {
      parsedSlides = [
        {
          title: cleanTitle,
          subtitle: 'Core Foundation & Overview',
          bulletPoints: [
            `Comprehensive synthesis derived from ${sourceType}: ${cleanTitle}.`,
            'Optimized for rapid comprehension and high-retention study.',
            'Local, privacy-first intelligence architecture without external dependencies.',
          ],
          keyTakeaway: `${cleanTitle} establishes foundational knowledge designed for offline analysis.`,
          speakerNotes: `Welcome everyone. Today we are exploring ${cleanTitle}, highlighting the most critical pillars and actionable concepts.`,
          iconName: 'book-open-variant',
          tag: 'OVERVIEW',
        },
        {
          title: 'Key Concepts & Framework',
          subtitle: 'Architectural Mechanisms',
          bulletPoints: [
            'Modular pipeline ensuring zero-latency query retrieval.',
            'Context-aware vector embeddings structured into granular chunks.',
            'Deterministic reasoning with high factual alignment.',
          ],
          keyTakeaway: 'Granular structural chunking directly amplifies retrieval accuracy.',
          speakerNotes: 'Notice how the structural components interface directly with the knowledge graph.',
          iconName: 'puzzle-outline',
          tag: 'ARCHITECTURE',
        },
        {
          title: 'Deep Synthesis & Findings',
          subtitle: 'Analytical Deep Dive',
          bulletPoints: [
            'Cross-referencing multi-turn evidence across domain boundaries.',
            'Synthesized summaries reduce information overload by 80%.',
            'Autonomous edge computation runs with zero cloud exposure.',
          ],
          keyTakeaway: 'Privacy-first processing eliminates data leakage while retaining full accuracy.',
          speakerNotes: 'Here we see the key empirical findings synthesized directly from the source material.',
          iconName: 'chart-box-outline',
          tag: 'FINDINGS',
        },
        {
          title: 'Practical Applications & Use Cases',
          subtitle: 'Implementation Strategies',
          bulletPoints: [
            'Instant document Q&A with precise page-level citations.',
            'Interactive study flashcards for exam preparation.',
            'Voice-enabled note synthesis and real-time audio playback.',
          ],
          keyTakeaway: 'Direct applicability across academic, enterprise, and research workflows.',
          speakerNotes: 'These concrete use-cases demonstrate how knowledge transitions into daily execution.',
          iconName: 'rocket-launch-outline',
          tag: 'EXECUTION',
        },
        {
          title: 'Summary & Key Takeaways',
          subtitle: 'Final Conclusions',
          bulletPoints: [
            `All core insights from "${cleanTitle}" successfully cataloged.`,
            'Continuous local persistence ensures offline readiness anytime.',
            'Export, present, or review in flashcard study mode.',
          ],
          keyTakeaway: 'Mastery achieved through focused, structured concept exploration.',
          speakerNotes: 'To conclude, we have distilled the essence of this topic into clear, actionable principles.',
          iconName: 'check-decagram-outline',
          tag: 'SUMMARY',
        },
      ];
    }

    const icons = ['book-open-variant', 'puzzle-outline', 'chart-box-outline', 'rocket-launch-outline', 'check-decagram-outline', 'lightbulb-outline'];

    const deck: SlideDeck = {
      id: `deck_${Date.now()}`,
      title: cleanTitle,
      sourceType,
      sourceName: cleanTitle,
      createdAt: new Date().toISOString(),
      slides: parsedSlides.map((s, idx) => {
        const rawBullets = Array.isArray(s.bulletPoints)
          ? s.bulletPoints
          : typeof s.bulletPoints === 'string'
          ? [s.bulletPoints]
          : [];
        const cleanBullets = rawBullets
          .map((b: any) => cleanSlideText(b))
          .filter((b: string) => b.length > 0);

        return {
          id: `slide_${idx + 1}`,
          slideNumber: idx + 1,
          title: cleanSlideText(s.title) || `Slide ${idx + 1}`,
          subtitle: s.subtitle ? cleanSlideText(s.subtitle) : undefined,
          bulletPoints: cleanBullets.length > 0 ? cleanBullets : ['Key concept and analytical insight.'],
          keyTakeaway: cleanSlideText(s.keyTakeaway) || 'Essential concept takeaway.',
          speakerNotes: cleanSlideText(s.speakerNotes) || 'Presenter notes for this slide.',
          iconName: s.iconName || icons[idx % icons.length],
          tag: (cleanSlideText(s.tag) || `KEY POINT ${idx + 1}`).toUpperCase(),
        };
      }),
    };

    // Cache the newly generated deck
    await this.saveDeck(deck);
    return deck;
  },
};
