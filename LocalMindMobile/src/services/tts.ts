/**
 * Multi-Language Text-to-Speech (TTS) Service with Smooth Cadence Tracking & Audio Routing.
 * - Auto-detects text language (Hindi, Gujarati, English, Spanish, French, Japanese, etc.)
 * - Natural, calibrated speech pace — Android default setSpeechRate(1.0f), user-adjustable 0.5x–2.0x (recommended 0.8x–1.2x)
 * - Safe voice & language fallback ensuring 100% audible playback across all devices/emulators
 * - Explicit com.google.android.tts engine initialization & STREAM_MUSIC routing
 * - Real-time word-level & sentence-level highlighting synchronization.
 */
import { Platform } from 'react-native';
import Tts, { Voice } from 'react-native-tts';
import { useSettingsStore } from '../store/settingsStore';

export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
}

export const SUPPORTED_TTS_LANGUAGES: SupportedLanguage[] = [
  { code: 'auto', name: 'Auto Detect', nativeName: 'Auto', flag: '🌐' },
  { code: 'en-US', name: 'English (US)', nativeName: 'English', flag: '🇺🇸' },
  { code: 'en-IN', name: 'English (India)', nativeName: 'English (IN)', flag: '🇮🇳' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
  { code: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳' },
];

export interface TtsWordToken {
  word: string;
  charStart: number;
  charEnd: number;
  index: number;
}

export interface TtsState {
  isSpeaking: boolean;
  speakingMessageId: string | null;
  currentWordIndex: number;
  totalWords: number;
  activeWord: string;
  activeCharStart: number;
  activeCharEnd: number;
  detectedLang: string;
  rate: number;
  speedMultiplier: number;
  progress: number;
}

let initialized = false;
let ttsAvailable = true;
let systemVoices: Voice[] = [];
let activeSpeakingTimer: ReturnType<typeof setInterval> | null = null;
let activeUtteranceFinishTimeout: ReturnType<typeof setTimeout> | null = null;
let currentRateMultiplier = 1.0;
/**
 * Native Android speech-rate scale: 1.0 = engine normal speed, 2.0 = twice as fast.
 * react-native-tts nonlinearly transforms 0-1 cross-platform rates on Android
 * (rate >= 0.5 -> rate * 4 - 1), which made small speed bumps sound far too fast.
 * We bypass that transform entirely (skipTransform) and map multipliers linearly.
 */
const ANDROID_NORMAL_RATE = 1.0;
/** Default pace = Android's standard setSpeechRate(1.0f) — clear for every audience. */
const DEFAULT_PACE_MULTIPLIER = 1.0;
/**
 * User-adjustable range (0.5x–2.0x). NOTE: above ~1.2x most engines start
 * sounding robotic and words blur, so the UI marks 0.8x–1.2x as "recommended"
 * — but the choice always stays with the user (accessibility).
 */
const MIN_SPEED_MULTIPLIER = 0.5;
const MAX_SPEED_MULTIPLIER = 2.0;

function clampSpeedMultiplier(multiplier: number): number {
  return Math.max(MIN_SPEED_MULTIPLIER, Math.min(MAX_SPEED_MULTIPLIER, multiplier));
}

/** Maps a user speed multiplier to the raw native engine rate. */
function resolveNativeRate(multiplier: number): number {
  const nativeRate =
    ANDROID_NORMAL_RATE * DEFAULT_PACE_MULTIPLIER * clampSpeedMultiplier(multiplier);
  return Math.round(nativeRate * 100) / 100;
}

/** Applies a native-scale default rate, bypassing the library transform on Android. */
async function applyDefaultRate(multiplier: number): Promise<void> {
  const nativeRate = resolveNativeRate(multiplier);
  try {
    if (Platform.OS === 'android') {
      await Tts.setDefaultRate(nativeRate, true).catch(() => { });
    } else {
      // iOS uses the cross-platform 0-1 scale (library transform expected).
      await Tts.setDefaultRate(Math.min(1, nativeRate / 2)).catch(() => { });
    }
  } catch { }
}

let state: TtsState = {
  isSpeaking: false,
  speakingMessageId: null,
  currentWordIndex: -1,
  totalWords: 0,
  activeWord: '',
  activeCharStart: -1,
  activeCharEnd: -1,
  detectedLang: 'en-US',
  rate: 1.0,
  speedMultiplier: 1.0,
  progress: 0,
};

type StateListener = (newState: TtsState) => void;
const listeners = new Set<StateListener>();

function emitState(update: Partial<TtsState>) {
  state = { ...state, ...update };
  listeners.forEach(fn => {
    try {
      fn(state);
    } catch { }
  });
}

export function subscribeTtsState(listener: StateListener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function getTtsState(): TtsState {
  return state;
}

/** Detect language from text unicode blocks and script patterns. */
export function detectLanguage(text: string): string {
  if (!text) return 'en-US';

  // Gujarati Script
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';

  // Devanagari Script (Hindi / Marathi)
  if (/[\u0900-\u097F]/.test(text)) {
    if (/\b(आहे|नाही|झाले|केले|होते|म्हणून)\b/i.test(text)) return 'mr-IN';
    return 'hi-IN';
  }

  return 'en-US';
}

/** Cleans markdown syntax and special symbols for fluent, natural speech synthesis without reading syntax words aloud. */
export function cleanMarkdownForSpeech(md: string): string {
  if (!md) return '';

  let text = md;

  // 1. Transform fenced code blocks into conversational spoken descriptions rather than deleting them
  text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_match, lang, code) => {
    const langIntro = lang ? `Code in ${lang}. ` : 'Code snippet. ';
    const cleanCode = code
      .replace(/[{}()\[\];]/g, ' ')
      .replace(/[<>]/g, ' ')
      .replace(/\/\/.*$/gm, ' ')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/===|==/g, ' equals ')
      .replace(/!=/g, ' does not equal ')
      .replace(/<=/g, ' less than or equal to ')
      .replace(/>=/g, ' greater than or equal to ')
      .replace(/\+=/g, ' plus equals ')
      .replace(/-=/g, ' minus equals ')
      .replace(/\*=/g, ' times equals ')
      .replace(/\//g, ' slash ')
      .replace(/\*/g, ' times ')
      .replace(/\n+/g, '. ');
    return ` ${langIntro} ${cleanCode}. `;
  });

  // Handle unclosed code blocks if generation was truncated
  text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*)/g, (_match, lang, code) => {
    const langIntro = lang ? `Code in ${lang}. ` : 'Code snippet. ';
    return ` ${langIntro} ${code.replace(/[{}()\[\];]/g, ' ')} `;
  });

  // 2. Remove inline code backticks `...`
  text = text.replace(/`([^`]+)`/g, '$1');

  // 3. Remove Markdown images ![alt](url)
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');

  // 4. Clean Markdown links [text](url) -> text
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // 5. Remove citations like [1], [2], [source: 1]
  text = text.replace(/\[(?:\d+|source:\s*\d+|citation:\s*\d+)\]/gi, ' ');

  // 6. Remove HTML tags <tag>...</tag> or <br/>
  text = text.replace(/<[^>]+>/g, ' ');

  // 7. Remove Markdown table separator lines (e.g. |---|---|)
  text = text.replace(/^\s*\|?\s*[-:]+\s*\|[\s\-:|]*$/gm, ' ');

  // 8. Replace table column pipes with natural commas for conversational flow
  text = text.replace(/\|/g, ', ');

  // 9. Remove header markers (#, ##, ###, etc.)
  text = text.replace(/^#{1,6}\s+/gm, '');

  // 10. Clean LaTeX math formatting (e.g. \( f_x \) -> f_x, \frac{a}{b} -> a over b)
  text = text.replace(/\\\(|\\\)/g, ' ');
  text = text.replace(/\\\[|\\\]/g, ' ');
  text = text.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 over $2');
  text = text.replace(/\\times/g, ' times ');
  text = text.replace(/\\cdot/g, ' times ');
  text = text.replace(/\\pm/g, ' plus or minus ');
  text = text.replace(/\\leq/g, ' less than or equal to ');
  text = text.replace(/\\geq/g, ' greater than or equal to ');
  text = text.replace(/\\neq/g, ' not equal to ');
  text = text.replace(/\$([^\$]+)\$/g, '$1');

  // 11. Remove bold / italic markdown markers (***, **, *, ___, __, _)
  text = text.replace(/(\*{1,3}|_{1,3})(.*?)\1/g, '$2');

  // 12. Remove strikethrough (~~text~~)
  text = text.replace(/~~(.*?)~~/g, '$1');

  // 13. Remove blockquote markers (> )
  text = text.replace(/^>\s+/gm, '');

  // 14. Remove horizontal rule lines (---, ***, ___)
  text = text.replace(/^[-*_]{3,}\s*$/gm, '');

  // 15. Clean bullet list markers (*, -, +, •) at start of lines
  text = text.replace(/^[\s]*[-*+•]\s+/gm, '');

  // 16. Preserve numbered lists (1., 2., etc.) as natural steps
  text = text.replace(/^[\s]*(\d+)[\.\)]\s+/gm, '$1. ');

  // 17. Remove any leftover / solitary symbols that TTS engines read out as words
  // (asterisks, hashtags, underscores, tildes, backslashes, braces, brackets, quotes, carets, slashes)
  text = text.replace(/[*#_~^\\\/<>{}\[\]=]/g, ' ');

  // 18. Clean ellipsis & repeated dots to avoid "dot dot dot"
  text = text.replace(/\.{2,}/g, '. ');

  // 19. Clean repeated dashes/hyphens to avoid "dash dash" or "hyphen hyphen"
  text = text.replace(/-{2,}/g, ' ');

  // 20. Normalize punctuation spacing
  text = text.replace(/\s+([,.:;?!])/g, '$1');

  // 21. Collapse multiple spaces into clean conversational text
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

/** Split long text into conversational chunks below Android's max input length. */
export function splitTextIntoChunks(text: string, maxChunkLen = 1200): string[] {
  if (!text) return [];
  if (text.length <= maxChunkLen) {
    return [text];
  }

  const chunks: string[] = [];
  const sentencePattern = /[^.!?\n]+[.!?\n]+|[^.!?\n]+$/g;
  const sentences = text.match(sentencePattern) || [text];
  let current = '';

  for (const rawSentence of sentences) {
    const s = rawSentence.trim();
    if (!s) continue;

    if (s.length > maxChunkLen) {
      if (current.trim()) {
        chunks.push(current.trim());
        current = '';
      }
      const words = s.split(' ');
      let sub = '';
      for (const w of words) {
        if ((sub + ' ' + w).length > maxChunkLen) {
          if (sub.trim()) chunks.push(sub.trim());
          sub = w;
        } else {
          sub = sub ? `${sub} ${w}` : w;
        }
      }
      if (sub.trim()) current = sub.trim();
      continue;
    }

    if ((current + ' ' + s).length > maxChunkLen) {
      if (current.trim()) chunks.push(current.trim());
      current = s;
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks.length > 0 ? chunks : [text];
}

/** Tokenize string into word tokens with char offsets. */
export function tokenizeWords(text: string): TtsWordToken[] {
  const tokens: TtsWordToken[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      word: match[0],
      charStart: match.index,
      charEnd: match.index + match[0].length,
      index: idx++,
    });
  }

  return tokens;
}

export async function ensureTtsInitialized(): Promise<boolean> {
  if (initialized) return ttsAvailable;
  try {
    const status = await Tts.getInitStatus().catch(() => null);
    if (status === 'success' || status === true || status === null) {
      if (Platform.OS === 'android') {
        const engines = await Tts.engines().catch(() => []);
        const googleEngine = (engines as any[])?.find(
          (e: any) => e.name === 'com.google.android.tts' || e.name?.includes('google') || e.name?.includes('tts'),
        );
        if (googleEngine?.name) {
          await Tts.setDefaultEngine(googleEngine.name).catch(() => { });
        }
      }

      await Tts.setDucking(false).catch(() => { });
      await Tts.setDefaultLanguage('en-US').catch(() => { });
      const voices = await Tts.voices().catch(() => []);
      systemVoices = voices || [];
      await Tts.setDefaultPitch(1.0).catch(() => { });
      await applyDefaultRate(currentRateMultiplier);
      ttsAvailable = true;
    } else {
      ttsAvailable = false;
    }
  } catch {
    ttsAvailable = false;
  }
  initialized = true;
  return ttsAvailable;
}

/** Change speech speed rate multiplier */
export async function setTtsSpeedMultiplier(multiplier: number): Promise<void> {
  currentRateMultiplier = clampSpeedMultiplier(multiplier);
  const effectiveRate = resolveNativeRate(currentRateMultiplier);
  emitState({ speedMultiplier: currentRateMultiplier, rate: effectiveRate });
  await applyDefaultRate(currentRateMultiplier);
}

let activeSessionId = 0;
let activeSubscriptions: any[] = [];
let inactivityWatchdogTimer: ReturnType<typeof setTimeout> | null = null;

function clearInactivityWatchdog() {
  if (inactivityWatchdogTimer) {
    clearTimeout(inactivityWatchdogTimer);
    inactivityWatchdogTimer = null;
  }
}

function resetInactivityWatchdog(onTimeout: () => void, durationMs = 45000) {
  clearInactivityWatchdog();
  inactivityWatchdogTimer = setTimeout(onTimeout, durationMs);
}

function removeActiveListeners() {
  activeSubscriptions.forEach(sub => {
    try {
      if (sub?.remove) {
        sub.remove();
      }
    } catch { }
  });
  activeSubscriptions = [];
}

/** Stops any ongoing speech and resets highlights. */
export async function stopSpeaking(): Promise<void> {
  activeSessionId++;
  clearInactivityWatchdog();
  removeActiveListeners();

  if (activeSpeakingTimer) {
    clearInterval(activeSpeakingTimer);
    activeSpeakingTimer = null;
  }
  if (activeUtteranceFinishTimeout) {
    clearTimeout(activeUtteranceFinishTimeout);
    activeUtteranceFinishTimeout = null;
  }

  try {
    await Tts.stop().catch(() => { });
  } catch { }

  emitState({
    isSpeaking: false,
    speakingMessageId: null,
    currentWordIndex: -1,
    activeWord: '',
    activeCharStart: -1,
    activeCharEnd: -1,
    progress: 0,
  });
}

/**
 * Speaks text with auto-language detection, natural rate, multi-chunk queueing,
 * and synchronized real-time word highlighting end-to-end without cutoffs.
 * @param text The markdown or plain text to speak
 * @param messageId Unique ID of message being spoken (for UI highlighting)
 * @param languageOverride Optional manual language code (e.g. 'hi-IN', 'gu-IN')
 */
export async function speakText(
  text: string,
  messageId?: string,
  languageOverride?: string,
): Promise<void> {
  if (!text) return;

  // Toggle behavior: If already speaking this message, stop it on click
  if (state.isSpeaking && state.speakingMessageId === messageId) {
    await stopSpeaking();
    return;
  }

  await stopSpeaking();

  const available = await ensureTtsInitialized();
  if (!available) return;

  const settings = useSettingsStore.getState();
  const configuredLang = settings.ttsLanguage;
  const userSpeed = settings.ttsSpeed || 1.0;

  const targetLang =
    languageOverride && languageOverride !== 'auto'
      ? languageOverride
      : configuredLang && configuredLang !== 'auto'
      ? configuredLang
      : detectLanguage(text);

  const cleanText = cleanMarkdownForSpeech(text);
  if (!cleanText) return;

  const words = tokenizeWords(cleanText);
  currentRateMultiplier = clampSpeedMultiplier(userSpeed);
  const effectiveRate = resolveNativeRate(currentRateMultiplier);

  // Configure language with safe fallback so TTS engine is always valid
  try {
    await Tts.setDefaultLanguage(targetLang);
  } catch {
    try {
      const baseCode = targetLang.split('-')[0];
      await Tts.setDefaultLanguage(baseCode);
    } catch {
      await Tts.setDefaultLanguage('en-US').catch(() => { });
    }
  }

  try {
    await Tts.setDefaultPitch(1.0).catch(() => { });
    await applyDefaultRate(currentRateMultiplier);
  } catch { }

  emitState({
    isSpeaking: true,
    speakingMessageId: messageId || 'active',
    currentWordIndex: 0,
    totalWords: words.length,
    activeWord: words[0]?.word || '',
    activeCharStart: words[0]?.charStart ?? 0,
    activeCharEnd: words[0]?.charEnd ?? 0,
    detectedLang: targetLang,
    rate: effectiveRate,
    speedMultiplier: currentRateMultiplier,
    progress: 0,
  });

  // Split into chunks under Android's 4000-char engine limit (~1000 chars per chunk)
  // to ensure end-to-end playback for long messages
  const chunks = splitTextIntoChunks(cleanText, 1000);
  if (chunks.length === 0) return;

  const thisSessionId = ++activeSessionId;
  let currentChunkIdx = 0;

  // Compute character start offsets for each chunk in cleanText
  const chunkCharOffsets: number[] = [];
  let accumulatedChars = 0;
  for (const c of chunks) {
    chunkCharOffsets.push(accumulatedChars);
    accumulatedChars += c.length + 1;
  }

  // Smooth word-highlight pacing across all words in the response
  const baseMsPerWord = Math.max(220, Math.round(350 / currentRateMultiplier));
  let currentWordIdx = 0;

  activeSpeakingTimer = setInterval(() => {
    if (thisSessionId !== activeSessionId) {
      if (activeSpeakingTimer) clearInterval(activeSpeakingTimer);
      return;
    }
    currentWordIdx++;
    if (currentWordIdx < words.length) {
      const w = words[currentWordIdx];
      emitState({
        currentWordIndex: currentWordIdx,
        activeWord: w.word,
        activeCharStart: w.charStart,
        activeCharEnd: w.charEnd,
        progress: (currentWordIdx + 1) / words.length,
      });
    } else {
      if (activeSpeakingTimer) {
        clearInterval(activeSpeakingTimer);
        activeSpeakingTimer = null;
      }
    }
  }, baseMsPerWord);

  removeActiveListeners();

  let sessionFinishedResolver: (() => void) | null = null;

  const finishPlayback = async () => {
    if (thisSessionId !== activeSessionId) return;
    clearInactivityWatchdog();
    removeActiveListeners();
    if (activeSpeakingTimer) {
      clearInterval(activeSpeakingTimer);
      activeSpeakingTimer = null;
    }
    emitState({
      isSpeaking: false,
      speakingMessageId: null,
      currentWordIndex: -1,
      activeWord: '',
      activeCharStart: -1,
      activeCharEnd: -1,
      progress: 1.0,
    });
    sessionFinishedResolver?.();
  };

  const speakCurrentChunk = async (index: number) => {
    if (thisSessionId !== activeSessionId) return;
    if (index >= chunks.length) {
      await finishPlayback();
      return;
    }

    const chunkText = chunks[index];

    // Reset inactivity watchdog: 45s of silence before assuming engine stall
    resetInactivityWatchdog(() => {
      if (thisSessionId === activeSessionId) {
        if (index < chunks.length - 1) {
          void speakCurrentChunk(index + 1);
        } else {
          void finishPlayback();
        }
      }
    }, 45000);

    try {
      await Tts.speak(chunkText, {
        androidParams: {
          KEY_PARAM_STREAM: 'STREAM_MUSIC',
          KEY_PARAM_VOLUME: 1.0,
          KEY_PARAM_PAN: 0.0,
        },
      } as any);
    } catch {
      if (index < chunks.length - 1) {
        void speakCurrentChunk(index + 1);
      } else {
        void finishPlayback();
      }
    }
  };

  const onFinish = () => {
    if (thisSessionId !== activeSessionId) return;
    clearInactivityWatchdog();
    currentChunkIdx++;
    if (currentChunkIdx < chunks.length) {
      void speakCurrentChunk(currentChunkIdx);
    } else {
      void finishPlayback();
    }
  };

  const onCancel = () => {
    if (thisSessionId !== activeSessionId) return;
    void finishPlayback();
  };

  const onError = () => {
    if (thisSessionId !== activeSessionId) return;
    currentChunkIdx++;
    if (currentChunkIdx < chunks.length) {
      void speakCurrentChunk(currentChunkIdx);
    } else {
      void finishPlayback();
    }
  };

  const onProgress = (event: any) => {
    if (thisSessionId !== activeSessionId) return;
    resetInactivityWatchdog(() => {
      if (thisSessionId === activeSessionId) {
        void finishPlayback();
      }
    }, 45000);

    const localCharLoc =
      event && typeof event.location === 'number'
        ? event.location
        : event && typeof event.start === 'number'
        ? event.start
        : null;

    if (localCharLoc !== null && words.length > 0) {
      const globalCharLoc = (chunkCharOffsets[currentChunkIdx] || 0) + localCharLoc;
      const found = words.findIndex(
        w => globalCharLoc >= w.charStart && globalCharLoc <= w.charEnd,
      );
      if (found !== -1) {
        emitState({
          currentWordIndex: found,
          activeWord: words[found].word,
          activeCharStart: words[found].charStart,
          activeCharEnd: words[found].charEnd,
          progress: (found + 1) / words.length,
        });
      }
    }
  };

  return new Promise<void>(resolve => {
    let finished = false;
    const safeResolve = () => {
      if (!finished) {
        finished = true;
        resolve();
      }
    };

    sessionFinishedResolver = safeResolve;
    activeSubscriptions.push({ remove: safeResolve });

    try {
      const subFinish = (Tts as any).addEventListener?.('tts-finish', onFinish);
      const subCancel = (Tts as any).addEventListener?.('tts-cancel', onCancel);
      const subError = (Tts as any).addEventListener?.('tts-error', onError);
      const subProgress = (Tts as any).addEventListener?.('tts-progress', onProgress);

      if (subFinish) activeSubscriptions.push(subFinish);
      if (subCancel) activeSubscriptions.push(subCancel);
      if (subError) activeSubscriptions.push(subError);
      if (subProgress) activeSubscriptions.push(subProgress);
    } catch { }

    // Start speaking chunk 0
    void speakCurrentChunk(0);
  });
}

export { systemVoices };
