/**
 * Transport abstraction (TRD §5.3).
 *
 * The messaging layer ONLY interacts with the TransportManager.
 * Transport-specific quirks (sockets, SMS chunking, retry timers) live below
 * this interface so swapping or adding transports is a local change.
 */

import type { EncryptedPacket, MessageState, TransportType } from '@apm/shared';

export interface SendResult {
  /** Transport that actually accepted the packet. */
  via: TransportType;
  /** State to mark on the corresponding message row. */
  state: MessageState;
}

/** Implemented by every concrete transport. */
export interface Transport {
  readonly type: TransportType;
  isAvailable(): boolean;
  send(packet: EncryptedPacket): Promise<SendResult>;
}

export type IncomingPacketHandler = (packet: EncryptedPacket) => void;

export interface TransportManagerApi {
  sendMessage(packet: EncryptedPacket): Promise<SendResult>;
  retryMessage(packetId: string): Promise<void>;
  onIncoming(handler: IncomingPacketHandler): () => void;
  getTransportState(): TransportType;
}
