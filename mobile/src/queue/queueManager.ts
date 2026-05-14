/**
 * Offline Queue Manager (TRD §5.5, §8).
 *
 *  - persists encrypted packets across app restarts
 *  - retries with exponential backoff when any transport becomes available
 *  - dedupes by packet_id
 *  - flushes pending packets on transport restoration
 */

import type { EncryptedPacket, TransportType } from '@apm/shared';
import { getDb } from '@/storage/database';
import { log } from '@/utils/logger';

export interface QueuedRow {
  packet: EncryptedPacket;
  retryCount: number;
  nextRetryAt: number;
}

const BASE_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 5 * 60_000;

export const queueManager = {
  async enqueue(packet: EncryptedPacket): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO queued_packets(packet_id, chat_id, recipient_device_id, ciphertext, nonce, mac, counter, transport, created_at, next_retry_at, retry_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT retry_count FROM queued_packets WHERE packet_id = ?), 0))`,
      [
        packet.packetId,
        packet.chatId,
        packet.recipientDeviceId,
        packet.ciphertext,
        packet.nonce,
        packet.mac ?? null,
        packet.counter,
        packet.transport,
        packet.createdAt,
        Date.now(),
        packet.packetId,
      ],
    );
    log.info('queue', 'enqueued', { packetId: packet.packetId });
  },

  async remove(packetId: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(`DELETE FROM queued_packets WHERE packet_id = ?`, [packetId]);
  },

  async due(now: number = Date.now(), limit = 50): Promise<QueuedRow[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<{
      packet_id: string;
      chat_id: string;
      recipient_device_id: string;
      ciphertext: string;
      nonce: string;
      mac: string | null;
      counter: number;
      transport: TransportType;
      created_at: number;
      next_retry_at: number;
      retry_count: number;
    }>(
      `SELECT * FROM queued_packets WHERE next_retry_at <= ? ORDER BY next_retry_at ASC LIMIT ?`,
      [now, limit],
    );
    return rows.map((r) => ({
      packet: {
        packetId: r.packet_id,
        senderDeviceId: '', // attached by caller from local identity
        recipientDeviceId: r.recipient_device_id,
        chatId: r.chat_id,
        ciphertext: r.ciphertext,
        nonce: r.nonce,
        mac: r.mac ?? undefined,
        counter: r.counter,
        transport: r.transport,
        createdAt: r.created_at,
      },
      retryCount: r.retry_count,
      nextRetryAt: r.next_retry_at,
    }));
  },

  async bumpRetry(packetId: string, retryCount: number): Promise<void> {
    const db = await getDb();
    const backoff = Math.min(BASE_BACKOFF_MS * 2 ** retryCount, MAX_BACKOFF_MS);
    await db.runAsync(
      `UPDATE queued_packets SET retry_count = ?, next_retry_at = ? WHERE packet_id = ?`,
      [retryCount + 1, Date.now() + backoff, packetId],
    );
  },

  async size(): Promise<number> {
    const db = await getDb();
    const r = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM queued_packets`);
    return r?.c ?? 0;
  },
};
