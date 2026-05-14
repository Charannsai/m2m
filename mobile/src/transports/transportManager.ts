/**
 * Transport Manager (TRD §5.3, §17).
 *
 * Responsibilities:
 *   - transport selection (priority: internet → sms → offline queue)
 *   - failover when current transport unavailable / errors out
 *   - retry scheduling using the offline queue
 *   - queue synchronization when transport restored
 *   - exposes unified API: sendMessage / retryMessage / onIncoming
 *
 * Decouples the chat layer entirely from transport mechanics.
 */

import type { EncryptedPacket, ServerFrame, TransportType } from '@apm/shared';
import { internetTransport } from './internetTransport';
import { smsTransport } from './smsTransport';
import { queueManager } from '@/queue';
import { connectivity } from '@/services/connectivity';
import { socketClient } from '@/sockets/socketClient';
import { log } from '@/utils/logger';
import type { IncomingPacketHandler, SendResult, TransportManagerApi } from './types';

class TransportManager implements TransportManagerApi {
  private incomingHandlers = new Set<IncomingPacketHandler>();
  private retryTimer: ReturnType<typeof setInterval> | null = null;
  private unsubscribeSocket: (() => void) | null = null;
  private unsubscribeConnectivity: (() => void) | null = null;

  start(): void {
    this.unsubscribeSocket = socketClient.onFrame((frame) => this.onServerFrame(frame));
    this.unsubscribeConnectivity = connectivity.subscribe(() => this.maybeFlush());
    this.retryTimer = setInterval(() => this.flushDue(), 10_000);
  }

  stop(): void {
    this.unsubscribeSocket?.();
    this.unsubscribeConnectivity?.();
    if (this.retryTimer) clearInterval(this.retryTimer);
    this.retryTimer = null;
  }

  onIncoming(handler: IncomingPacketHandler): () => void {
    this.incomingHandlers.add(handler);
    return () => this.incomingHandlers.delete(handler);
  }

  getTransportState(): TransportType {
    const snap = connectivity.current();
    if (snap.socketHealthy && snap.internetReachable) return 'internet';
    if (snap.internetReachable) return 'internet';
    if (snap.smsCapable) return 'sms';
    return 'offline';
  }

  async sendMessage(packet: EncryptedPacket): Promise<SendResult> {
    // 1. Try Internet
    if (internetTransport.isAvailable()) {
      try {
        const r = await internetTransport.send(packet);
        return r;
      } catch (err) {
        log.warn('transport', 'internet send failed; falling back', { err: String(err) });
      }
    }

    // 2. Try SMS
    if (smsTransport.isAvailable() && smsTransport.recipientPhoneNumber) {
      try {
        const r = await smsTransport.send({ ...packet, transport: 'sms' });
        return r;
      } catch (err) {
        log.warn('transport', 'sms send failed; queuing', { err: String(err) });
      }
    }

    // 3. Offline queue
    await queueManager.enqueue({ ...packet, transport: 'offline' });
    return { via: 'offline', state: 'queued' };
  }

  async retryMessage(packetId: string): Promise<void> {
    // Pull the row directly from the queue and replay through sendMessage.
    const due = await queueManager.due(Number.MAX_SAFE_INTEGER, 1000);
    const target = due.find((r) => r.packet.packetId === packetId);
    if (!target) return;
    const result = await this.sendMessage(target.packet);
    if (result.state !== 'queued') {
      await queueManager.remove(packetId);
    } else {
      await queueManager.bumpRetry(packetId, target.retryCount);
    }
  }

  private async maybeFlush(): Promise<void> {
    if (!connectivity.current().internetReachable && !connectivity.current().smsCapable) return;
    await this.flushDue();
  }

  private async flushDue(): Promise<void> {
    const due = await queueManager.due();
    if (due.length === 0) return;
    log.info('transport', 'flushing queued packets', { count: due.length });
    for (const row of due) {
      try {
        const result = await this.sendMessage(row.packet);
        if (result.state !== 'queued') {
          await queueManager.remove(row.packet.packetId);
        } else {
          await queueManager.bumpRetry(row.packet.packetId, row.retryCount);
        }
      } catch (err) {
        log.warn('transport', 'retry failed', { err: String(err) });
        await queueManager.bumpRetry(row.packet.packetId, row.retryCount);
      }
    }
  }

  private onServerFrame(frame: ServerFrame): void {
    if (frame.type === 'deliver') {
      this.incomingHandlers.forEach((fn) => fn(frame.packet));
    }
  }
}

export const transportManager = new TransportManager();
