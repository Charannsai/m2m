/**
 * Secure storage — wraps Expo SecureStore which delegates to Android
 * Keystore / iOS Keychain (Secure Enclave-backed). Used for tokens and
 * the encryption-layer's private identity key (TRD §16.3, §5.1).
 *
 * Private keys MUST never leave the device, sync to backend, or appear in logs.
 */

import * as SecureStore from 'expo-secure-store';

const PREFIX = 'apm:';

export const secureStore = {
  async set(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(PREFIX + key, value, {
      // iOS: bind to device; require user presence is overkill for MVP.
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  },
  async get(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(PREFIX + key);
  },
  async delete(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(PREFIX + key);
  },
};

export const SECURE_KEYS = {
  identityPrivateKey: 'identity_private_key',
  identityPublicKey: 'identity_public_key',
  deviceId: 'device_id',
  sessionToken: 'session_token',
  refreshToken: 'refresh_token',
  dbEncryptionKey: 'db_encryption_key',
};
