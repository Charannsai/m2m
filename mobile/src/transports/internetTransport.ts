/**
 * Internet Transport (TRD §6).
 *
 * Primary transport. Wraps the persistent WebSocket. If the socket is open,
 * dispatches a 'send' frame and awaits ack. Falls back to HTTP enqueue if
 * the socket isn't ready but internet is reachable.
 */

import type { EncryptedPacket, MessageState, ServerFrame } from '@apm/shared';
import { socketClient } from '@/sockets/socketClient';
import { connectivity } from '@/services/connectivity';
import { api } from '@/services/apiClient';
import { log } from '@/utils/logger';
import type { SendResult, Transport } from './types';

const ACK_TIMEOUT_MS = 8_000;

export class InternetTransport implements Transport {
  readonly type = 'internet' as const;

  isAvailable(): boolean {
    return connectivity.current().internetReachable;
  }

  async send(packet: EncryptedPacket): Promise<SendResult> {
    if (connectivity.current().socketHealthy) {
      const state = await this.sendViaSocket(packet);
      return { via: 'internet', state };
    }
    // Socket not up yet but internet is — enqueue via HTTP so we don't block.
    await api.post('/api/relay/enqueue', packet, { auth: true });
    return { via: 'internet', state: 'queued' };
  }

  private sendViaSocket(packet: EncryptedPacket): Promise<MessageState> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        unsubscribe();
        reject(new Error('ack_timeout'));
      }, ACK_TIMEOUT_MS);

      const unsubscribe = socketClient.onFrame((frame: ServerFrame) => {
        if (frame.type === 'ack' && frame.packetId === packet.packetId) {
          clearTimeout(timeout);
          unsubscribe();
          resolve(frame.state);
        }
      });

      const ok = socketClient.send({ type: 'send', packet });
      if (!ok) {
        clearTimeout(timeout);
        unsubscribe();
        log.warn('transport.internet', 'socket send failed; fallback path will retry');
        reject(new Error('socket_send_failed'));
      }
    });
  }
}

export const internetTransport = new InternetTransport();
