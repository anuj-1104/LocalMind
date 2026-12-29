/**
 * Settings store — server URL, connection state, and Voice/TTS user preferences.
 * Persisted in SecureStorage & AsyncStorage for seamless offline/online support.
 */
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';
import { DEFAULT_SERVER_URL } from '../config/env';
import { SecureStorage } from '../services/secureStorage';
import { isAndroidEmulator, resolveEmulatorUrl } from '../api/client';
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
  probeServerConnection: (targetUrl?: string, forceAutoDiscovery?: boolean) => Promise<boolean>;
  autoDiscoverServer: () => Promise<boolean>;
  setCompletedOnboarding: (completed: boolean) => Promise<void>;
  setServerUrl: (url: string) => Promise<void>;
  setConnectionStatus: (status: SettingsState['connectionStatus'], detail?: string) => void;
  setTtsLanguage: (language: string) => Promise<void>;
  setTtsSpeed: (speed: number) => Promise<void>;
  setTtsPitch: (pitch: number) => Promise<void>;
}

interface NativeNetworkInfo {
  ips?: string[];
  prefixes?: string[];
  gateways?: string[];
  broadcasts?: string[];
}

interface NativeServerDiscovery {
  getNetworkInfo?: () => Promise<NativeNetworkInfo>;
  discoverViaUdpBeacon?: (timeoutMs: number) => Promise<string[]>;
}

const PROBE_TIMEOUT_MS = 3500;
const AUTO_DISCOVERY_COOLDOWN_MS = 8000;

let activeProbePromise: Promise<boolean> | null = null;
let activeProbeKey: string | null = null;
let lastAutoDiscoveryAt = 0;

export function resetDiscoveryStateForTests(): void {
  activeProbePromise = null;
  activeProbeKey = null;
  lastAutoDiscoveryAt = 0;
}

export function normalizeServerUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

export function isLocalMindHealthPayload(payload: any): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const data = payload.data && typeof payload.data === 'object' ? payload.data : payload;
  if (data.service === 'localmind-ai') return true;
  if (typeof data.engine === 'string' && data.engine.toLowerCase().includes('sqlite')) return true;
  if (
    payload.success === true &&
    (data.status === 'healthy' || data.status === 'degraded') &&
    ('ollama' in data || 'database' in data)
  ) {
    return true;
  }
  return false;
}

interface ProbeWinner {
  url: string;
  latency: number;
}

async function probeCandidate(
  url: string,
  timeoutMs: number = PROBE_TIMEOUT_MS,
  externalSignal?: AbortSignal,
): Promise<ProbeWinner> {
  const norm = normalizeServerUrl(url);
  if (!norm) throw new Error('Invalid URL');
  const resolved = resolveEmulatorUrl(norm);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const onExternalAbort = () => controller?.abort();
  if (externalSignal && controller) {
    if (externalSignal.aborted) {
      controller.abort();
      throw new Error('Probe aborted');
    }
    externalSignal.addEventListener('abort', onExternalAbort);
  }
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  const start = Date.now();
  try {
    const res = await fetch(`${resolved}api/health`, {
      method: 'GET',
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = await res.json().catch(() => null);
    if (!isLocalMindHealthPayload(payload)) {
      throw new Error('Non-LocalMind endpoint');
    }
    return { url: norm, latency: Math.max(1, Date.now() - start) };
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal && controller) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function probeFirstHealthy(candidates: string[], timeoutMs: number): Promise<ProbeWinner | null> {
  const deduped = Array.from(new Set(candidates.map(normalizeServerUrl).filter(Boolean)));
  if (!deduped.length) return null;

  const sharedAbort = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  return new Promise(resolve => {
    let settled = false;
    let remaining = deduped.length;

    deduped.forEach(candidate => {
      probeCandidate(candidate, timeoutMs, sharedAbort?.signal)
        .then(winner => {
          if (!settled) {
            settled = true;
            sharedAbort?.abort();
            resolve(winner);
          }
        })
        .catch(() => {
          remaining -= 1;
          if (!settled && remaining <= 0) {
            settled = true;
            resolve(null);
          }
        });
    });
  });
}

function getNativeDiscovery(): NativeServerDiscovery | undefined {
  return (NativeModules as Record<string, any> | undefined)?.ServerDiscovery;
}

async function collectStage0Candidates(currentUrl: string): Promise<string[]> {
  const list: string[] = [];
  const add = (u?: string | null) => {
    const norm = normalizeServerUrl(u || '');
    if (norm && !list.includes(norm)) list.push(norm);
  };

  add(currentUrl);
  const history = await SecureStorage.getServerUrlHistory().catch(() => []);
  history.forEach(add);
  add(DEFAULT_SERVER_URL);

  if (Platform.OS === 'android' && isAndroidEmulator()) {
    add('http://10.0.2.2:8000/');
  }
  add('http://127.0.0.1:8000/');
  add('http://localhost:8000/');
  return list;
}

async function gatherSubnetHints(
  alreadyTried: Set<string>,
): Promise<{ prefixes: string[]; priorityUrls: string[] }> {
  const prefixes: string[] = [];
  const gateways: string[] = [];

  const addPrefix = (p?: string | null) => {
    const clean = (p || '').trim();
    if (clean && !prefixes.includes(clean)) prefixes.push(clean);
  };
  const addPrefixFromIp = (ip?: string | null) => {
    if (!ip || typeof ip !== 'string') return;
    if (ip.startsWith('127.') || ip.startsWith('169.254.')) return;
    const lastDot = ip.lastIndexOf('.');
    if (lastDot > 0) addPrefix(ip.substring(0, lastDot + 1));
  };
  const addGateway = (gw?: string | null) => {
    if (!gw || typeof gw !== 'string' || gw.startsWith('127.')) return;
    if (!gateways.includes(gw)) gateways.push(gw);
  };

  const native = getNativeDiscovery();
  const [nativeInfo, netInfo] = await Promise.all([
    native?.getNetworkInfo?.().catch(() => null) ?? Promise.resolve(null),
    NetInfo.fetch().catch(() => null),
  ]);

  if (nativeInfo) {
    (nativeInfo.prefixes || []).forEach(addPrefix);
    (nativeInfo.ips || []).forEach(addPrefixFromIp);
    (nativeInfo.gateways || []).forEach(addGateway);
  }
  if (netInfo?.isConnected && netInfo.details) {
    const details: any = netInfo.details;
    addGateway(details.gateway);
    addPrefixFromIp(details.ipAddress);
  }

  const priorityUrls: string[] = [];
  const pushUrl = (raw: string) => {
    const norm = normalizeServerUrl(raw);
    if (norm && !alreadyTried.has(norm) && !priorityUrls.includes(norm)) {
      priorityUrls.push(norm);
    }
  };

  gateways.forEach(gw => pushUrl(`http://${gw}:8000/`));
  prefixes.slice(0, 2).forEach(prefix => {
    [157, 1, 2, 100, 101, 10, 50, 208, 254].forEach(host => {
      pushUrl(`http://${prefix}${host}:8000/`);
    });
  });

  return { prefixes: prefixes.slice(0, 2), priorityUrls };
}

async function scanSubnetsForServer(
  prefixes: string[],
  alreadyTried: Set<string>,
): Promise<ProbeWinner | null> {
  if (!prefixes.length) return null;
  const allIps: string[] = [];
  prefixes.forEach(prefix => {
    for (let i = 1; i <= 254; i++) {
      const testUrl = `http://${prefix}${i}:8000/`;
      if (!alreadyTried.has(testUrl)) {
        allIps.push(testUrl);
      }
    }
  });

  const batchSize = 64;
  for (let i = 0; i < allIps.length; i += batchSize) {
    const batch = allIps.slice(i, i + batchSize);
    const winner = await probeFirstHealthy(batch, 750);
    if (winner) return winner;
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
      const activeServer = normalizeServerUrl(savedServer || DEFAULT_SERVER_URL);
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
    return get().probeServerConnection(undefined, true);
  },

  probeServerConnection: async (targetUrl?: string, forceAutoDiscovery: boolean = false) => {
    const normalizedTarget = targetUrl ? normalizeServerUrl(targetUrl) : undefined;
    const flightKey = normalizedTarget || (forceAutoDiscovery ? '__force__' : '__auto__');

    // Coalesce concurrent probes on the same target / discovery pass (single-flight).
    if (activeProbePromise && (!normalizedTarget || activeProbeKey === flightKey)) {
      return activeProbePromise;
    }

    const now = Date.now();
    if (
      !normalizedTarget &&
      !forceAutoDiscovery &&
      get().connectionStatus === 'offline' &&
      now - lastAutoDiscoveryAt < AUTO_DISCOVERY_COOLDOWN_MS
    ) {
      return false;
    }

    const run = async (): Promise<boolean> => {
      if (!get().isHydrated) {
        await get().hydrate();
      }

      // 1. Direct explicit check if targetUrl was explicitly provided
      if (normalizedTarget) {
        set({ connectionStatus: 'probing', connectionDetail: 'Testing connection...' });
        try {
          const result = await probeCandidate(normalizedTarget, PROBE_TIMEOUT_MS);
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

      lastAutoDiscoveryAt = Date.now();
      set({ connectionStatus: 'probing', connectionDetail: 'Auto-connecting to LocalMind server...' });

      const currentUrl = normalizeServerUrl(get().serverUrl || DEFAULT_SERVER_URL);
      const hasExplicitCustomServer = Boolean(currentUrl) && currentUrl !== normalizeServerUrl(DEFAULT_SERVER_URL);
      const tried = new Set<string>();
      const markConnected = async (winner: ProbeWinner, prefixLabel: string) => {
        await SecureStorage.saveServerUrl(winner.url);
        set({
          serverUrl: winner.url,
          connectionStatus: 'connected',
          connectionDetail: `${prefixLabel} ${winner.url} (${winner.latency}ms)`,
          latencyMs: winner.latency,
        });
      };

      // Stage 0a: Fast verify currently configured URL first when custom
      if (hasExplicitCustomServer && !forceAutoDiscovery) {
        tried.add(currentUrl);
        try {
          const direct = await probeCandidate(currentUrl, 1200);
          await markConnected(direct, 'Connected to');
          return true;
        } catch {
          set({ connectionDetail: 'Saved server unreachable. Auto-detecting host...' });
        }
      }

      // Kick off Stage 1 UDP beacon (1100ms) & subnet metadata in parallel with Stage 0b
      const native = getNativeDiscovery();
      const udpPromise: Promise<string[]> = native?.discoverViaUdpBeacon
        ? native.discoverViaUdpBeacon(1100).catch(() => [])
        : Promise.resolve([]);
      const hintsPromise = gatherSubnetHints(tried).catch(() => ({
        prefixes: [] as string[],
        priorityUrls: [] as string[],
      }));

      // Stage 0b: Parallel fast verify across history, .env default, emulator & USB reverse
      const stage0 = (await collectStage0Candidates(currentUrl)).filter(u => !tried.has(u));
      stage0.forEach(u => tried.add(u));
      const stage0Winner = await probeFirstHealthy(stage0, 1400);
      if (stage0Winner) {
        const label = stage0Winner.url === currentUrl ? 'Connected to' : 'Auto-Connected to';
        await markConnected(stage0Winner, label);
        return true;
      }

      // Stage 1: Native UDP LAN Broadcast Discovery (:8001) + LinkProperties Priority Hosts
      if (native?.discoverViaUdpBeacon) {
        set({ connectionDetail: 'Listening for LocalMind host beacon on Wi-Fi...' });
      }
      const [udpUrls, hints] = await Promise.all([udpPromise, hintsPromise]);
      const freshUdpUrls = (udpUrls || [])
        .map(normalizeServerUrl)
        .filter(u => Boolean(u) && !tried.has(u));
      if (freshUdpUrls.length) {
        freshUdpUrls.forEach(u => tried.add(u));
        const udpWinner = await probeFirstHealthy(freshUdpUrls, 1500);
        if (udpWinner) {
          await markConnected(udpWinner, 'Auto-Discovered');
          return true;
        }
      }

      // Stage 2: LinkProperties + NetInfo Multi-Subnet Priority & Early-Abort Sweep
      const { prefixes, priorityUrls } = hints;
      const freshPriorityUrls = priorityUrls.filter(u => !tried.has(u));
      if (freshPriorityUrls.length) {
        freshPriorityUrls.forEach(u => tried.add(u));
        const prioWinner = await probeFirstHealthy(freshPriorityUrls, 1100);
        if (prioWinner) {
          await markConnected(prioWinner, 'Auto-Connected to');
          return true;
        }
      }

      if (prefixes.length) {
        set({ connectionDetail: `Scanning Wi-Fi subnet (${prefixes[0]}*)...` });
        const subnetWinner = await scanSubnetsForServer(prefixes, tried);
        if (subnetWinner) {
          await markConnected(subnetWinner, 'Auto-Discovered');
          return true;
        }
      }

      // Stage 3: Exhausted all methods — keep saved URL intact and guide user cleanly
      set({
        connectionStatus: 'offline',
        connectionDetail: prefixes.length
          ? 'No LocalMind host found on Wi-Fi — run allow_firewall.bat on PC or use USB reverse'
          : 'Server Offline — connect to host Wi-Fi or run enable_usb_reverse.bat',
        latencyMs: null,
      });
      return false;
    };

    activeProbeKey = flightKey;
    const promise = run().finally(() => {
      if (activeProbePromise === promise) {
        activeProbePromise = null;
        activeProbeKey = null;
      }
    });
    activeProbePromise = promise;
    return promise;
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
