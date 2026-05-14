/**
 * STUB encryption service.
 *
 * Implements the interface so the rest of the system can flow end-to-end,
 * but provides only obfuscation, not security. The plaintext is base64-
 * encoded with a per-packet nonce and bound to {chatId, counter} via a
 * hash-based pseudo-MAC so we can exercise integrity validation paths.
 *
 * REPLACE BEFORE PRODUCTION with a real X25519 + Double Ratchet impl.
 */

import * as Crypto from 'expo-crypto';
import type { EncryptedPacket } from '@apm/shared';
import { SECURE_KEYS, secureStore } from '@/storage/secureStore';
import { log } from '@/utils/logger';
import { newId } from '@/utils/id';
import type {
  DecryptArgs,
  EncryptArgs,
  EncryptionService,
  IdentityKeyPair,
} from './types';

function toB64(s: string): string {
  // Use platform-safe Buffer-less b64
  if (typeof btoa === 'function') return btoa(unescape(encodeURIComponent(s)));
  // RN fallback
  return globalThis.Buffer ? globalThis.Buffer.from(s, 'utf8').toString('base64') : s;
}

function fromB64(s: string): string {
  if (typeof atob === 'function') return decodeURIComponent(escape(atob(s)));
  return globalThis.Buffer ? globalThis.Buffer.from(s, 'base64').toString('utf8') : s;
}

async function pseudoMac(input: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}

export class StubEncryptionService implements EncryptionService {
  private cachedPublic: string | null = null;

  async ensureIdentity(): Promise<IdentityKeyPair> {
    let publicKey = await secureStore.get(SECURE_KEYS.identityPublicKey);
    let privateKey = await secureStore.get(SECURE_KEYS.identityPrivateKey);
    if (publicKey && privateKey) {
      this.cachedPublic = publicKey;
      return { publicKey, privateKey };
    }
    // Generate a placeholder keypair. Real impl: nacl.box.keyPair() (X25519).
    const seed = Array.from(Crypto.getRandomBytes(32))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    privateKey = `stub-priv:${seed}`;
    publicKey = `stub-pub:${await pseudoMac(seed)}`;
    await secureStore.set(SECURE_KEYS.identityPrivateKey, privateKey);
    await secureStore.set(SECURE_KEYS.identityPublicKey, publicKey);
    this.cachedPublic = publicKey;
    log.info('crypto', 'generated stub identity keypair');
    return { publicKey, privateKey };
  }

  async getPublicKey(): Promise<string> {
    if (this.cachedPublic) return this.cachedPublic;
    const { publicKey } = await this.ensureIdentity();
    return publicKey;
  }

  async encrypt(args: EncryptArgs): Promise<EncryptedPacket> {
    const nonce = Array.from(Crypto.getRandomBytes(16))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const ciphertext = toB64(args.plaintext);
    // Bind nonce + counter + chatId into the MAC so any tampering breaks it.
    const mac = await pseudoMac(`${ciphertext}|${nonce}|${args.counter}|${args.chatId}`);
    return {
      packetId: newId(),
      senderDeviceId: args.senderDeviceId,
      recipientDeviceId: args.recipientDeviceId,
      chatId: args.chatId,
      ciphertext,
      nonce,
      mac,
      counter: args.counter,
      transport: 'internet',
      createdAt: Date.now(),
    };
  }

  async decrypt(args: DecryptArgs): Promise<string> {
    const expected = await pseudoMac(
      `${args.packet.ciphertext}|${args.packet.nonce}|${args.packet.counter}|${args.packet.chatId}`,
    );
    if (args.packet.mac && args.packet.mac !== expected) {
      throw new Error('integrity_check_failed');
    }
    return fromB64(args.packet.ciphertext);
  }
}

export const encryptionService: EncryptionService = new StubEncryptionService();
