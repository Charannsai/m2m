/**
 * Shared protocol & domain types between the Adaptive Privacy Messaging mobile
 * client and the Next.js relay/coordination backend.
 *
 * Per TRD §2 the platform separates *message logic* from *delivery infrastructure*.
 * These types are the contract on the wire — everything visible to backend
 * services is opaque ciphertext or metadata, never plaintext content.
 */

export type Uuid = string;
export type Timestamp = number; // ms epoch
export type Base64 = string;

// ---------------------------------------------------------------------------
// Transport selection (TRD §5.3, §6, §7, §8)
// ---------------------------------------------------------------------------

export type TransportType = 'internet' | 'sms' | 'offline';

export type TransportState =
  | 'connected'
  | 'connecting'
  | 'degraded'
  | 'sms_fallback'
  | 'offline';

// ---------------------------------------------------------------------------
// Message lifecycle (TRD §5.2)
// ---------------------------------------------------------------------------

export type MessageState =
  | 'sending'
  | 'encrypting'
  | 'queued'
  | 'relayed'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'sms_fallback_active';

// ---------------------------------------------------------------------------
// On-the-wire encrypted packet (relay never sees plaintext)
// ---------------------------------------------------------------------------

export interface EncryptedPacket {
  /** Stable id for retries / acks / dedup. */
  packetId: Uuid;
  /** Sender device id (not user id, devices are addressable). */
  senderDeviceId: Uuid;
  /** Recipient device id. */
  recipientDeviceId: Uuid;
  /** Logical chat id (so recipient can route w/o decrypting first). */
  chatId: Uuid;
  /** Opaque ciphertext blob, base64-encoded. */
  ciphertext: Base64;
  /** Nonce used for symmetric encryption (per-message). */
  nonce: Base64;
  /** Auth tag / MAC for integrity. May be embedded in ciphertext. */
  mac?: Base64;
  /** Monotonic counter for replay protection (TRD §16.1). */
  counter: number;
  /** Transport that produced this packet (informational). */
  transport: TransportType;
  /** Sender timestamp in ms epoch. */
  createdAt: Timestamp;
}

// ---------------------------------------------------------------------------
// SMS chunking (TRD §7.3) — wire form for sms transport
// ---------------------------------------------------------------------------

export interface SmsChunk {
  packetId: Uuid;
  chunkIndex: number;
  totalChunks: number;
  checksum: string;
  payload: Base64;
}

// ---------------------------------------------------------------------------
// Relay control messages (WebSocket frames)
// ---------------------------------------------------------------------------

export type ClientFrame =
  | { type: 'hello'; deviceId: Uuid; userId: Uuid; token: string }
  | { type: 'ping'; t: Timestamp }
  | { type: 'send'; packet: EncryptedPacket }
  | { type: 'ack'; packetId: Uuid; state: MessageState }
  | { type: 'typing'; chatId: Uuid; isTyping: boolean }
  | { type: 'read'; chatId: Uuid; upToPacketId: Uuid };

export type ServerFrame =
  | { type: 'welcome'; deviceId: Uuid; sessionId: Uuid }
  | { type: 'pong'; t: Timestamp }
  | { type: 'deliver'; packet: EncryptedPacket }
  | { type: 'ack'; packetId: Uuid; state: MessageState }
  | { type: 'presence'; userId: Uuid; online: boolean; lastSeen?: Timestamp }
  | { type: 'typing'; chatId: Uuid; userId: Uuid; isTyping: boolean }
  | { type: 'error'; code: string; message: string };

// ---------------------------------------------------------------------------
// REST contracts: auth (TRD §5.1, §10)
// ---------------------------------------------------------------------------

export interface RequestOtpRequest {
  phoneNumber: string; // E.164
}

export interface RequestOtpResponse {
  ok: true;
  /** Dev/test backends echo the OTP for convenience. Never set in prod. */
  devOtp?: string;
}

export interface VerifyOtpRequest {
  phoneNumber: string;
  code: string;
  /** Device public identity key (base64). Private key never leaves device. */
  devicePublicKey: Base64;
  /** Device id generated locally. */
  deviceId: Uuid;
  /** Optional FCM/APNS token; updated later as well. */
  pushToken?: string;
}

export interface VerifyOtpResponse {
  ok: true;
  userId: Uuid;
  /** Short-lived session token used to authenticate the WebSocket. */
  sessionToken: string;
  refreshToken: string;
  /** Other registered devices for this user. */
  devices: PublicDevice[];
}

// ---------------------------------------------------------------------------
// Directory lookups (resolve phone -> public key) - never returns secrets
// ---------------------------------------------------------------------------

export interface PublicUser {
  userId: Uuid;
  phoneNumber: string;
  /** Long-term identity public key. */
  publicKey: Base64;
  /** Most recently seen, may be null if user has set privacy preferences. */
  lastSeen?: Timestamp;
}

export interface PublicDevice {
  deviceId: Uuid;
  userId: Uuid;
  devicePublicKey: Base64;
  lastSeen?: Timestamp;
}

// ---------------------------------------------------------------------------
// Push notification payload (TRD §12.3) — minimal metadata only
// ---------------------------------------------------------------------------

export interface PushPayload {
  type: 'new_message';
  chatId: Uuid;
}

// ---------------------------------------------------------------------------
// Domain models surfaced to the UI
// ---------------------------------------------------------------------------

export interface Chat {
  chatId: Uuid;
  peerUserId: Uuid;
  peerPhoneNumber: string;
  peerPublicKey: Base64;
  lastMessagePreview?: string;
  lastMessageAt?: Timestamp;
  unreadCount: number;
}

export interface Message {
  messageId: Uuid;
  packetId: Uuid;
  chatId: Uuid;
  senderUserId: Uuid;
  /** Decrypted plaintext — lives ONLY on device. */
  body: string;
  state: MessageState;
  /** Transport actually used. */
  transport: TransportType;
  createdAt: Timestamp;
  deliveredAt?: Timestamp;
  readAt?: Timestamp;
  /** Number of times we've retried this packet. */
  retryCount: number;
}
