/**
 * Speech-to-text service using @react-native-voice/voice.
 * Mirrors the Android SpeechRecognizer (RECORD_AUDIO, free-form, offline-preferred).
 */
import Voice from '@react-native-voice/voice';
import {Platform, PermissionsAndroid} from 'react-native';
import {useSettingsStore} from '../store/settingsStore';

export interface SpeechCallbacks {
  onListeningChange?: (listening: boolean) => void;
  onResult?: (text: string) => void;
  onPartialResult?: (text: string) => void;
  onError?: (message: string) => void;
}

export class SpeechService {
  private listening = false;
  private activeCallbacks: SpeechCallbacks | null = null;

  constructor() {
    this.setupListeners();
  }

  private setupListeners(): void {
    Voice.onSpeechStart = () => {
      this.listening = true;
      this.activeCallbacks?.onListeningChange?.(true);
    };

    Voice.onSpeechEnd = () => {
      this.listening = false;
      this.activeCallbacks?.onListeningChange?.(false);
    };

    Voice.onSpeechError = e => {
      this.listening = false;
      this.activeCallbacks?.onListeningChange?.(false);
      const errMsg = e.error?.message || '';
      // Suppress benign speech recognition lifecycle errors (client cancel, no speech match, speech timeout)
      if (
        !errMsg ||
        errMsg.includes('5/') ||
        errMsg.toLowerCase().includes('client side error') ||
        errMsg.includes('6/') ||
        errMsg.toLowerCase().includes('speech timeout') ||
        errMsg.includes('7/') ||
        errMsg.toLowerCase().includes('no match') ||
        errMsg.includes('8/') ||
        errMsg.toLowerCase().includes('busy') ||
        errMsg.toLowerCase().includes('recognitionservice')
      ) {
        return;
      }
      this.activeCallbacks?.onError?.(errMsg);
    };

    Voice.onSpeechResults = e => {
      this.listening = false;
      this.activeCallbacks?.onListeningChange?.(false);
      const text = e.value?.[0];
      if (text) {
        this.activeCallbacks?.onResult?.(text);
      }
    };

    Voice.onSpeechPartialResults = e => {
      const text = e.value?.[0];
      if (text) {
        this.activeCallbacks?.onPartialResult?.(text);
      }
    };
  }

  async requestPermission(): Promise<boolean> {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        {
          title: 'Microphone Permission',
          message: 'LocalMind needs the microphone for voice input.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        },
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  }

  register(callbacks: SpeechCallbacks): void {
    this.activeCallbacks = callbacks;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const avail = await Voice.isAvailable();
      return Boolean(avail);
    } catch {
      return false;
    }
  }

  async start(lang?: string): Promise<void> {
    try {
      // Safely reset any previous session
      await Voice.stop().catch(() => {});
      await Voice.destroy().catch(() => {});

      let selectedLang = lang;
      if (!selectedLang || selectedLang === 'auto') {
        const configured = useSettingsStore.getState().ttsLanguage;
        selectedLang = configured && configured !== 'auto' ? configured : 'en-US';
      }

      await Voice.start(selectedLang);
    } catch (e: any) {
      this.listening = false;
      this.activeCallbacks?.onListeningChange?.(false);
      this.activeCallbacks?.onError?.(e?.message || 'Could not start voice recognition');
    }
  }

  async stop(): Promise<void> {
    try {
      await Voice.stop();
    } catch {
      /* noop */
    }
    this.listening = false;
    this.activeCallbacks?.onListeningChange?.(false);
  }

  isListening(): boolean {
    return this.listening;
  }

  async destroy(): Promise<void> {
    try {
      await Voice.destroy();
    } catch {
      /* noop */
    }
    this.listening = false;
    this.activeCallbacks = null;
  }
}

export const speechService = new SpeechService();
