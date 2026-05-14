/**
 * SMS Transport (TRD §7).
 *
 * Pipeline: encrypt → compress → encode → chunk → send via expo-sms.
 * Each chunk carries [PacketID][ChunkIndex][TotalChunks][Checksum][Payload]
 * so the recipient can reassemble.
 *
 * Notes:
 *  - This module is responsible only for outbound transmission. Inbound SMS
 *    requires native modules outside Expo Go and is mocked via the relay
 *    bridge for MVP.
 *  - Message body is ALREADY ciphertext when it reaches here — SMS transport
 *    never sees plaintext.
 */

import * as SMS from 'expo-sms';
import * as Crypto from 'expo-crypto';
import type { EncryptedPacket, SmsChunk } from '@apm/shared';
import { connectivity } from '@/services/connectivity';
import { log } from '@/utils/logger';
import type { SendResult, Transport } from './types';

const SMS_CHUNK_PAYLOAD = 120; // conservative for GSM-7 + headers

async function checksum(payload: string): Promise<string> {
  const h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, payload);
  return h.slice(0, 8);
}

function buildChunks(packet: EncryptedPacket, payload: string): SmsChunk[] {
  const total = Math.max(1, Math.ceil(payload.length / SMS_CHUNK_PAYLOAD));
  return Array.from({ length: total }, (_, i) => ({
    packetId: packet.packetId,
    chunkIndex: i,
    totalChunks: total,
    checksum: '',
    payload: payload.slice(i * SMS_CHUNK_PAYLOAD, (i + 1) * SMS_CHUNK_PAYLOAD),
  }));
}

function encodeChunk(c: SmsChunk): string {
  return `APMv1|${c.packetId}|${c.chunkIndex}|${c.totalChunks}|${c.checksum}|${c.payload}`;
}

export class SmsTransport implements Transport {
  readonly type = 'sms' as const;

  isAvailable(): boolean {
    return connectivity.current().smsCapable;
  }

  /**
   * The recipient's phone number lives on the chat metadata, not in the
   * encrypted packet — keep it out of the wire types. Resolution happens in
   * the manager before calling send().
   */
  recipientPhoneNumber: string | null = null;

  async send(packet: EncryptedPacket): Promise<SendResult> {
    if (!this.recipientPhoneNumber) throw new Error('sms_no_recipient_number');
    const payload = packet.ciphertext; // already opaque
    const chunks = buildChunks(packet, payload);
    for (const c of chunks) c.checksum = await checksum(c.payload);
    const messages = chunks.map(encodeChunk);

    // expo-sms sends them as a single batch where supported; otherwise loop.
    let sent = 0;
    for (const m of messages) {
      const r = await SMS.sendSMSAsync([this.recipientPhoneNumber], m);
      if (r.result === 'sent') sent++;
      else log.warn('transport.sms', 'chunk not sent', { result: r.result });
    }
    if (sent === 0) throw new Error('sms_send_failed');

    return { via: 'sms', state: 'sms_fallback_active' };
  }
}

export const smsTransport = new SmsTransport();
