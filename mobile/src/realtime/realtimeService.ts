/**
 * Realtime coordinator. Owns the wiring between socket, transport manager,
 * encryption, and chat store.
 *
 * Listens for incoming packets, decrypts, and pushes them into the chat
 * store. Also forwards delivery acks so message states update.
 */

import type { EncryptedPacket, ServerFrame } from '@apm/shared';
import { encryptionService } from '@/encryption';
import { transportManager } from '@/transports';
import { socketClient } from '@/sockets';
import { useChatStore } from '@/services/chatStore';
import { log } from '@/utils/logger';
import { newId } from '@/utils/id';

class RealtimeService {
  private unsubscribeIncoming?: () => void;
  private unsubscribeSocket?: () => void;

  start(): void {
    this.unsubscribeIncoming = transportManager.onIncoming((p) => this.handleIncoming(p));
    this.unsubscribeSocket = socketClient.onFrame((f) => this.handleServerFrame(f));
  }

  stop(): void {
    this.unsubscribeIncoming?.();
    this.unsubscribeSocket?.();
  }

  private async handleIncoming(packet: EncryptedPacket): Promise<void> {
    try {
      // The sender public key would be loaded from the chat metadata in a
      // real impl; the stub doesn't actually need it.
      const plaintext = await encryptionService.decrypt({
        packet,
        senderPublicKey: '',
      });
      await useChatStore.getState().ingestIncoming({
        messageId: newId(),
        packetId: packet.packetId,
        chatId: packet.chatId,
        senderUserId: packet.senderDeviceId, // best we have without directory hit
        body: plaintext,
        state: 'delivered',
        transport: packet.transport,
        createdAt: packet.createdAt,
        deliveredAt: Date.now(),
        retryCount: 0,
      });
      // Send back an ack so the relay marks delivered.
      socketClient.send({ type: 'ack', packetId: packet.packetId, state: 'delivered' });
    } catch (err) {
      log.error('realtime', 'incoming decrypt failed', { err: String(err) });
    }
  }

  private handleServerFrame(frame: ServerFrame): void {
    switch (frame.type) {
      case 'ack':
        useChatStore.getState().applyAck(frame.packetId, frame.state);
        return;
      case 'typing':
        useChatStore.getState().setPeerTyping(frame.chatId, frame.isTyping);
        return;
      case 'presence':
        useChatStore.getState().setPeerPresence(frame.userId, frame.online, frame.lastSeen);
        return;
      default:
        return;
    }
  }
}

export const realtimeService = new RealtimeService();
