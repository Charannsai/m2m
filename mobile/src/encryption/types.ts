/**
 * Encryption module contracts (TRD §5.4).
 *
 * The implementation here is a STUB with the correct interface so the
 * messaging pipeline can run end-to-end. Swap with a real X25519 +
 * Double Ratchet + ChaCha20-Poly1305 implementation (libsodium /
 * libsignal port) before any production use.
 *
 * Rules (TRD §5.4):
 *   - private keys never leave device
 *   - messages encrypted BEFORE transport
 *   - messages decrypted ONLY locally
 */

import type { Base64, EncryptedPacket } from '@apm/shared';

export interface IdentityKeyPair {
  publicKey: Base64;
  privateKey: Base64; // stays in Secure Enclave / Keystore
}

export interface EncryptArgs {
  chatId: string;
  recipientUserId: string;
  recipientDeviceId: string;
  recipientPublicKey: Base64;
  senderDeviceId: string;
  plaintext: string;
  /** Monotonic counter for replay protection. */
  counter: number;
}

export interface DecryptArgs {
  packet: EncryptedPacket;
  senderPublicKey: Base64;
}

export interface EncryptionService {
  /** One-time identity-key generation. Persists private key to secure store. */
  ensureIdentity(): Promise<IdentityKeyPair>;
  getPublicKey(): Promise<Base64>;
  encrypt(args: EncryptArgs): Promise<EncryptedPacket>;
  decrypt(args: DecryptArgs): Promise<string>;
}
