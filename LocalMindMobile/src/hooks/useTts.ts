/**
 * React hook for subscribing to TTS state, speed multipliers, and language detection.
 */
import {useEffect, useState} from 'react';
import {
  getTtsState,
  subscribeTtsState,
  speakText,
  stopSpeaking,
  setTtsSpeedMultiplier,
  detectLanguage,
  SUPPORTED_TTS_LANGUAGES,
  type TtsState,
} from '../services/tts';

export function useTts() {
  const [ttsState, setTtsState] = useState<TtsState>(getTtsState);

  useEffect(() => {
    return subscribeTtsState(setTtsState);
  }, []);

  return {
    ...ttsState,
    speak: speakText,
    stop: stopSpeaking,
    setSpeed: setTtsSpeedMultiplier,
    detectLanguage,
    supportedLanguages: SUPPORTED_TTS_LANGUAGES,
  };
}
