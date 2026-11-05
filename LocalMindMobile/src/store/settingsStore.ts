/**
 * Settings store — server URL, connection state, and Voice/TTS user preferences.
 * Persisted in SecureStorage & AsyncStorage for seamless offline/online support.
 */
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SERVER_URL } from '../config/env';
import { SecureStorage } from '../services/secureStorage';
import { resolveEmulatorUrl, isAndroidEmulator } from '../api/client';
import NetInfo from '@react-native-community/netinfo';

const TTS_SETTINGS_KEY = '@localmind_tts_settings';
const ONBOARDING_KEY = '@localmind_has_completed_onboarding';
const HAPTICS_KEY = '@localmind_haptics_enabled';
const NEW_DESIGN_KEY = '@localmind_use_new_design';

interface TtsSettings {
  language: string;
  speed: number;
  pitch: number;
}

interface SettingsState {
  serverUrl: string;
  isHydrated: boolean;
  hasCompletedOnboarding: boolean;
  /** Server connection probe result. */
  connectionStatus: 'idle' | 'probing' | 'connected' | 'offline';
  connectionDetail?: string;
  latencyMs: number | null;

  /** TTS Voice & Speech Settings */
  ttsLanguage: string;
  ttsSpeed: number;
  ttsPitch: number;

  /** Haptic feedback & vibration preferences */
  hapticsEnabled: boolean;
  setHapticsEnabled: (enabled: boolean) => Promise<void>;
  /** UI Redesign Feature Flag — enables premium animations & layout */
  useNewDesign: boolean;
  setUseNewDesign: (enabled: boolean) => Promise<void>;

  hydrate: () => Promise<void>;
  probeServerConnection: (targetUrl?: string) => Promise<boolean>;
  autoDiscoverServer: () => Promise<boolean>;
  setCompletedOnboarding: (completed: boolean) => Promise<void>;
  setServerUrl: (url: string) => Promise<void>;
  setConnectionStatus: (status: SettingsState['connectionStatus'], detail?: string) => void;
  setTtsLanguage: (language: string) => Promise<void>;
  setTtsSpeed: (speed: number) => Promise<void>;
  setTtsPitch: (pitch: number) => Promise<void>;
}

function promiseAny<T>(promises: Promise<T>[]): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!promises.length) {
      reject(new Error('No promises provided'));
      return;
    }
    let rejectedCount = 0;
    promises.forEach(p => {
      Promise.resolve(p)
        .then(resolve)
        .catch(() => {
          rejectedCount++;
          if (rejectedCount === promises.length) {
            reject(new Error('All candidates failed'));
          }
        });
    });
  });
}

const PROBE_TIMEOUT_MS = 2200;

async function probeCandidate(url: string, timeoutMs: number = PROBE_TIMEOUT_MS): Promise<{ url: string; latency: number }> {
  const norm = url.endsWith('/') ? url : `${url}/`;
  const resolved = resolveEmulatorUrl(norm);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(`${resolved}api/health`, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      return { url: norm, latency: Date.now() - start };
    }
    throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function getAutoDiscoveryCandidates(currentUrl?: string): Promise<string[]> {
  const candidates: string[] = [];
  const add = (u?: string | null) => {
    if (!u) return;
    const clean = u.trim().endsWith('/') ? u.trim() : `${u.trim()}/`;
    if (!candidates.includes(clean)) candidates.push(clean);
  };

  // 1. Current URL and the app's local default candidates.
  add(currentUrl);
  add(DEFAULT_SERVER_URL);

  // 2. Android emulator host aliases
  if (isAndroidEmulator()) {
    add('http://10.0.2.2:8000/');
    add('http://127.0.0.1:8000/');
  }

  // 3. Inspect active Wi-Fi interface for Gateway and Subnet IPs
  try {
    const net = await NetInfo.fetch();
    if (net.isConnected && net.details) {
      const details: any = net.details;
      if (details.gateway) {
        add(`http://${details.gateway}:8000/`);
      }
      if (details.ipAddress && typeof details.ipAddress === 'string') {
        const lastDot = details.ipAddress.lastIndexOf('.');
        if (lastDot > 0) {
          const prefix = details.ipAddress.substring(0, lastDot + 1);
          // Common host assignments on mobile hotspots and local routers
          add(`http://${prefix}157:8000/`);
          add(`http://${prefix}1:8000/`);
          add(`http://${prefix}2:8000/`);
          add(`http://${prefix}100:8000/`);
          add(`http://${prefix}101:8000/`);
          add(`http://${prefix}208:8000/`);
          add(`http://${prefix}254:8000/`);
        }
      }
    }
  } catch {}

  return candidates;
}

async function scanSubnetForServer(prefix: string, skipIps: string[]): Promise<{ url: string; latency: number } | null> {
  const allIps: string[] = [];
  for (let i = 1; i <= 254; i++) {
    const testUrl = `http://${prefix}${i}:8000/`;
    if (!skipIps.includes(testUrl)) {
      allIps.push(testUrl);
    }
  }

  const batchSize = 25;
  for (let i = 0; i < allIps.length; i += batchSize) {
    const batch = allIps.slice(i, i + batchSize);
    try {
      const winner = await promiseAny(batch.map(url => probeCandidate(url, 1200)));
      if (winner) return winner;
    } catch {
      // no server in this batch
    }
  }
  return null;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  serverUrl: DEFAULT_SERVER_URL,
  isHydrated: false,
  hasCompletedOnboarding: false,
  connectionStatus: 'idle',
  connectionDetail: undefined,
  latencyMs: null,

  ttsLanguage: 'auto',
  ttsSpeed: 1.0,
  ttsPitch: 1.0,
  hapticsEnabled: true,
  useNewDesign: true,

  hydrate: async () => {
    try {
      const savedServer = await SecureStorage.getServerUrl();
      const activeServer = savedServer || DEFAULT_SERVER_URL;
      const rawTts = await AsyncStorage.getItem(TTS_SETTINGS_KEY);
      const rawOnboarding = await AsyncStorage.getItem(ONBOARDING_KEY);
      const rawHaptics = await AsyncStorage.getItem(HAPTICS_KEY);
      const rawDesign = await AsyncStorage.getItem(NEW_DESIGN_KEY);
      let ttsSettings: TtsSettings = { language: 'auto', speed: 1.0, pitch: 1.0 };
      if (rawTts) {
        try {
          ttsSettings = JSON.parse(rawTts);
        } catch { }
      }
      set({
        serverUrl: activeServer,
        hasCompletedOnboarding: rawOnboarding === 'true',
        ttsLanguage: ttsSettings.language ?? 'auto',
        ttsSpeed: ttsSettings.speed ?? 1.0,
        ttsPitch: ttsSettings.pitch ?? 1.0,
        hapticsEnabled: rawHaptics !== null ? rawHaptics === 'true' : true,
        useNewDesign: rawDesign !== null ? rawDesign === 'true' : true,
        isHydrated: true,
      });
    } catch {
      set({ isHydrated: true });
    }
  },

  autoDiscoverServer: async () => {
    return get().probeServerConnection();
  },

  probeServerConnection: async (targetUrl?: string) => {
    // 1. Direct explicit check if a targetUrl was explicitly provided
    if (targetUrl) {
      set({ connectionStatus: 'probing', connectionDetail: 'Testing connection...' });
      try {
        const result = await probeCandidate(targetUrl, 4000);
        await SecureStorage.saveServerUrl(result.url);
        set({
          serverUrl: result.url,
          connectionStatus: 'connected',
          connectionDetail: `Connected (${result.latency}ms latency)`,
          latencyMs: result.latency,
        });
        return true;
      } catch (e: any) {
        set({
          connectionStatus: 'offline',
          connectionDetail: e?.message || 'Server Offline',
          latencyMs: null,
        });
        return false;
      }
    }

    // 2. Intelligent Auto-Discovery Pipeline
    set({ connectionStatus: 'probing', connectionDetail: 'Auto-connecting to server...' });
    const currentUrl = get().serverUrl || DEFAULT_SERVER_URL;
    const hasExplicitCustomServer = Boolean(get().serverUrl) && get().serverUrl !== DEFAULT_SERVER_URL;

    // If the user has a custom backend URL, do not silently replace it with a
    // different machine on the LAN.
    if (hasExplicitCustomServer) {
      try {
        const direct = await probeCandidate(currentUrl, 4000);
        set({
          serverUrl: currentUrl,
          connectionStatus: 'connected',
          connectionDetail: `Connected (${direct.latency}ms latency)`,
          latencyMs: direct.latency,
        });
        return true;
      } catch {
        set({
          connectionStatus: 'offline',
          connectionDetail: 'Custom server is unavailable. Check your backend URL.',
          latencyMs: null,
        });
        return false;
      }
    }

    // Step A: Fast check currentUrl (instant return if already connected)
    try {
      const direct = await probeCandidate(currentUrl, 1800);
      set({
        connectionStatus: 'connected',
        connectionDetail: `Connected (${direct.latency}ms latency)`,
        latencyMs: direct.latency,
      });
      return true;
    } catch {
      // Current URL unreachable, begin discovering
    }

    // Step B: Probe priority candidate addresses concurrently
    const candidates = await getAutoDiscoveryCandidates(currentUrl);
    const untried = candidates.filter(c => c !== currentUrl);

    try {
      const winner = await promiseAny(untried.map(c => probeCandidate(c, 2500)));
      await SecureStorage.saveServerUrl(winner.url);
      set({
        serverUrl: winner.url,
        connectionStatus: 'connected',
        connectionDetail: `Auto-Connected to ${winner.url} (${winner.latency}ms)`,
        latencyMs: winner.latency,
      });
      return true;
    } catch {
      // Priority candidates did not respond
    }

    // Step C: Wi-Fi subnet sweep
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected && net.details) {
        const details: any = net.details;
        if (details.ipAddress && typeof details.ipAddress === 'string') {
          const lastDot = details.ipAddress.lastIndexOf('.');
          if (lastDot > 0) {
            const prefix = details.ipAddress.substring(0, lastDot + 1);
            set({ connectionDetail: `Auto-scanning Wi-Fi subnet (${prefix}*)...` });
            const subnetWinner = await scanSubnetForServer(prefix, candidates);
            if (subnetWinner) {
              await SecureStorage.saveServerUrl(subnetWinner.url);
              set({
                serverUrl: subnetWinner.url,
                connectionStatus: 'connected',
                connectionDetail: `Auto-Discovered: ${subnetWinner.url} (${subnetWinner.latency}ms)`,
                latencyMs: subnetWinner.latency,
              });
              return true;
            }
          }
        }
      }
    } catch {}

    // Step D: All discovery methods exhausted
    set({
      connectionStatus: 'offline',
      connectionDetail: 'Server Offline — Check Wi-Fi connection',
      latencyMs: null,
    });
    return false;
  },

  setCompletedOnboarding: async completed => {
    set({ hasCompletedOnboarding: completed });
    await AsyncStorage.setItem(ONBOARDING_KEY, completed ? 'true' : 'false').catch(() => { });
  },

  setServerUrl: async url => {
    await SecureStorage.saveServerUrl(url);
    set({ serverUrl: url });
    void get().probeServerConnection(url);
  },

  setConnectionStatus: (status, detail) =>
    set({ connectionStatus: status, connectionDetail: detail }),

  setTtsLanguage: async language => {
    set({ ttsLanguage: language });
    const current = {
      language,
      speed: get().ttsSpeed,
      pitch: get().ttsPitch,
    };
    await AsyncStorage.setItem(TTS_SETTINGS_KEY, JSON.stringify(current)).catch(() => { });
  },

  setTtsSpeed: async speed => {
    set({ ttsSpeed: speed });
    const current = {
      language: get().ttsLanguage,
      speed,
      pitch: get().ttsPitch,
    };
    await AsyncStorage.setItem(TTS_SETTINGS_KEY, JSON.stringify(current)).catch(() => { });
  },

  setTtsPitch: async pitch => {
    set({ ttsPitch: pitch });
    const current = {
      language: get().ttsLanguage,
      speed: get().ttsSpeed,
      pitch,
    };
    await AsyncStorage.setItem(TTS_SETTINGS_KEY, JSON.stringify(current)).catch(() => { });
  },

  setHapticsEnabled: async enabled => {
    set({ hapticsEnabled: enabled });
    await AsyncStorage.setItem(HAPTICS_KEY, String(enabled)).catch(() => { });
  },

  setUseNewDesign: async enabled => {
    set({ useNewDesign: enabled });
    await AsyncStorage.setItem(NEW_DESIGN_KEY, String(enabled)).catch(() => { });
  },
}));
