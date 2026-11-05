/**
 * Keychain-first token storage tests (one-time-login hardening).
 * - Tokens persist ONLY in the keychain (no plaintext AsyncStorage copies).
 * - Legacy plaintext sessions (v1.0.0) migrate to the keychain and are deleted.
 * - Keychain failures degrade to AsyncStorage without claiming migration.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import {SecureStorage} from '../src/services/secureStorage';

const LEGACY_ACCESS_KEY = 'localmind_access_token';
const LEGACY_REFRESH_KEY = 'localmind_refresh_token';

describe('SecureStorage (keychain-first, one-time login)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await SecureStorage.clearTokens();
  });

  test('saveTokens persists to the keychain and leaves NO plaintext copies', async () => {
    await SecureStorage.saveTokens('acc-1', 'ref-1');

    expect(await SecureStorage.getAccessToken()).toBe('acc-1');
    expect(await SecureStorage.getRefreshToken()).toBe('ref-1');
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith('acc-1', 'ref-1', {
      service: 'com.localmind.tokens',
    });
    // Plaintext mirror must be gone.
    expect(await AsyncStorage.getItem(LEGACY_ACCESS_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(LEGACY_REFRESH_KEY)).toBeNull();
  });

  test('migrates a legacy plaintext session into the keychain, then deletes it', async () => {
    // Simulate a v1.0.0 install that had a session in plaintext AsyncStorage.
    await AsyncStorage.setItem(LEGACY_ACCESS_KEY, 'legacy-acc');
    await AsyncStorage.setItem(LEGACY_REFRESH_KEY, 'legacy-ref');

    expect(await SecureStorage.getAccessToken()).toBe('legacy-acc');

    // Migration moved the tokens into the keychain...
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      'legacy-acc',
      'legacy-ref',
      {service: 'com.localmind.tokens'},
    );
    // ...and removed the plaintext copies.
    expect(await AsyncStorage.getItem(LEGACY_ACCESS_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(LEGACY_REFRESH_KEY)).toBeNull();

    // Subsequent reads are served from the keychain.
    expect(await SecureStorage.getRefreshToken()).toBe('legacy-ref');
  });

  test('degrades to AsyncStorage WITHOUT migrating when the keychain errors', async () => {
    (Keychain.getGenericPassword as jest.Mock).mockRejectedValueOnce(
      new Error('keystore locked'),
    );
    await AsyncStorage.setItem(LEGACY_ACCESS_KEY, 'ka');
    await AsyncStorage.setItem(LEGACY_REFRESH_KEY, 'kr');

    expect(await SecureStorage.getAccessToken()).toBe('ka');

    // Plaintext is intentionally kept — we never claim a migration we could
    // not verify, and the session must survive.
    expect(await AsyncStorage.getItem(LEGACY_ACCESS_KEY)).toBe('ka');
  });

  test('clearTokens wipes the keychain and legacy copies', async () => {
    await SecureStorage.saveTokens('acc-2', 'ref-2');
    await SecureStorage.clearTokens();

    expect(await SecureStorage.getAccessToken()).toBeNull();
    expect(await SecureStorage.getRefreshToken()).toBeNull();
    expect(Keychain.resetGenericPassword).toHaveBeenCalledWith({
      service: 'com.localmind.tokens',
    });
  });
});
