/**
 * Automated tests for zero-config server auto-discovery & reactive failover:
 * 1. /api/health payload fingerprint validation rejects unrelated services on :8000.
 * 2. Single-flight coalescing avoids parallel discovery races.
 * 3. Native UDP beacon & saved URL failover switches serverUrl cleanly & updates history.
 * 4. Axios interceptor triggers background discovery and transparently retries once on failover.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';
import {
  isLocalMindHealthPayload,
  resetDiscoveryStateForTests,
  useSettingsStore,
} from '../src/store/settingsStore';
import { SecureStorage } from '../src/services/secureStorage';
import { apiClient, resetClientRecoveryForTests } from '../src/api/client';

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(() => Promise.resolve({ isConnected: false, details: null })),
  addEventListener: jest.fn(() => jest.fn()),
}));

describe('Server Auto-Discovery & Reactive Failover', () => {
  const origFetch = globalThis.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await SecureStorage.clearTokens();
    resetDiscoveryStateForTests();
    resetClientRecoveryForTests();
    (NativeModules as Record<string, any>).ServerDiscovery = undefined;
    useSettingsStore.setState({
      serverUrl: 'http://10.0.2.2:8000/',
      isHydrated: true,
      connectionStatus: 'idle',
      connectionDetail: undefined,
      latencyMs: null,
    });
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
  });

  test('isLocalMindHealthPayload validates LocalMind identity and rejects foreign servers', () => {
    expect(
      isLocalMindHealthPayload({
        success: true,
        data: { service: 'localmind-ai', status: 'healthy', engine: 'sqlite (WAL mode)' },
      }),
    ).toBe(true);
    expect(
      isLocalMindHealthPayload({
        success: true,
        data: { status: 'healthy', engine: 'sqlite (WAL mode)', ollama: 'running' },
      }),
    ).toBe(true);
    expect(isLocalMindHealthPayload({ status: 'ok', app: 'other-service' })).toBe(false);
    expect(isLocalMindHealthPayload(null)).toBe(false);
  });

  test('single-flight coalesces concurrent probeServerConnection calls and discovers via UDP beacon', async () => {
    await SecureStorage.saveServerUrl('http://192.168.77.88:8000/');
    useSettingsStore.setState({ serverUrl: 'http://192.168.77.88:8000/' });

    const discoveredUrl = 'http://10.99.88.77:8000/';
    const discoverMock = jest.fn(() => Promise.resolve([discoveredUrl]));
    (NativeModules as Record<string, any>).ServerDiscovery = {
      discoverViaUdpBeacon: discoverMock,
      getNetworkInfo: jest.fn(() => Promise.resolve({ ips: [], prefixes: [], gateways: [], broadcasts: [] })),
    };

    const fetchMock = jest.fn(async (input: any) => {
      const target = String(input);
      if (target.startsWith(`${discoveredUrl}api/health`)) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { service: 'localmind-ai', status: 'healthy', engine: 'sqlite (WAL mode)' },
          }),
        } as any;
      }
      throw new Error('Network unreachable');
    });
    globalThis.fetch = fetchMock as any;

    const [ok1, ok2] = await Promise.all([
      useSettingsStore.getState().probeServerConnection(),
      useSettingsStore.getState().probeServerConnection(),
    ]);

    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(discoverMock).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().serverUrl).toBe(discoveredUrl);
    expect(useSettingsStore.getState().connectionStatus).toBe('connected');

    const history = await SecureStorage.getServerUrlHistory();
    expect(history[0]).toBe(discoveredUrl);
    expect(history).toContain('http://192.168.77.88:8000/');
  });

  test('apiClient retries once after autoDiscoverServer resolves a new LAN IP', async () => {
    useSettingsStore.setState({ serverUrl: 'http://192.168.77.88:8000/' });
    const recoveredUrl = 'http://10.99.88.78:8000/';

    (NativeModules as Record<string, any>).ServerDiscovery = {
      discoverViaUdpBeacon: jest.fn(() => Promise.resolve([recoveredUrl])),
      getNetworkInfo: jest.fn(() => Promise.resolve({ ips: [], prefixes: [], gateways: [] })),
    };

    globalThis.fetch = jest.fn(async (input: any) => {
      if (String(input).startsWith(`${recoveredUrl}api/health`)) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { service: 'localmind-ai', status: 'healthy', engine: 'sqlite (WAL mode)' },
          }),
        } as any;
      }
      throw new Error('unreachable');
    }) as any;

    const adapter = jest.fn(async (config: any) => {
      const base = String(config.baseURL || '');
      if (base.includes('192.168.77.88')) {
        const netErr: any = new Error('Network Error');
        netErr.config = config;
        netErr.isAxiosError = true;
        throw netErr;
      }
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { success: true, data: { ok: true } },
      };
    });

    const prevAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = adapter as any;
    try {
      const resp = await apiClient.get('/api/workspaces');
      expect(resp.data).toEqual({ success: true, data: { ok: true } });
      expect(adapter).toHaveBeenCalledTimes(2);
      expect(useSettingsStore.getState().serverUrl).toBe(recoveredUrl);
    } finally {
      apiClient.defaults.adapter = prevAdapter;
    }
  });

  test('falls back to LinkProperties subnet priority host when UDP beacon returns empty', async () => {
    useSettingsStore.setState({ serverUrl: 'http://192.168.99.10:8000/' });
    const priorityLanUrl = 'http://10.49.191.157:8000/';

    (NativeModules as Record<string, any>).ServerDiscovery = {
      discoverViaUdpBeacon: jest.fn(() => Promise.resolve([])),
      getNetworkInfo: jest.fn(() =>
        Promise.resolve({
          ips: ['10.49.191.42'],
          prefixes: ['10.49.191.'],
          gateways: ['10.49.191.83'],
          broadcasts: ['255.255.255.255'],
        }),
      ),
    };

    globalThis.fetch = jest.fn(async (input: any) => {
      if (String(input).startsWith(`${priorityLanUrl}api/health`)) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { service: 'localmind-ai', status: 'healthy', engine: 'sqlite (WAL mode)' },
          }),
        } as any;
      }
      throw new Error('unreachable');
    }) as any;

    const ok = await useSettingsStore.getState().autoDiscoverServer();
    expect(ok).toBe(true);
    expect(useSettingsStore.getState().serverUrl).toBe(priorityLanUrl);
    expect(useSettingsStore.getState().connectionStatus).toBe('connected');
  });
});
