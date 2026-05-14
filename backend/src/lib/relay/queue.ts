/**
 * Encrypted-packet queue store. Server side knows nothing about plaintext.
 *
 * Per TRD §11.3 packets auto-expire (7d max) and are deleted after delivery.
 * Per TRD §13.3 only encrypted blobs and routing metadata are persisted.
 */

import { adminClient } from '../supabase';
import type { EncryptedPacket } from '@apm/shared';

export async function enqueue(packet: EncryptedPacket): Promise<void> {
  const supa = adminClient();
  const { error } = await supa.from('message_queue').upsert({
    packet_id: packet.packetId,
    sender_device_id: packet.senderDeviceId,
    recipient_device_id: packet.recipientDeviceId,
    chat_id: packet.chatId,
    encrypted_payload: packet.ciphertext,
    nonce: packet.nonce,
    mac: packet.mac ?? null,
    counter: packet.counter,
    transport_type: packet.transport,
    // expires_at defaults to now() + 7 days (schema default)
  });
  if (error) throw error;
}

export async function fetchPending(recipientDeviceId: string, limit = 100): Promise<EncryptedPacket[]> {
  const supa = adminClient();
  const { data, error } = await supa
    .from('message_queue')
    .select('packet_id, sender_device_id, recipient_device_id, chat_id, encrypted_payload, nonce, mac, counter, transport_type, created_at')
    .eq('recipient_device_id', recipientDeviceId)
    .is('delivered_at', null)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    packetId: r.packet_id,
    senderDeviceId: r.sender_device_id,
    recipientDeviceId: r.recipient_device_id,
    chatId: r.chat_id,
    ciphertext: r.encrypted_payload,
    nonce: r.nonce,
    mac: r.mac ?? undefined,
    counter: Number(r.counter),
    transport: r.transport_type as EncryptedPacket['transport'],
    createdAt: new Date(r.created_at).getTime(),
  }));
}

export async function markDelivered(packetId: string): Promise<void> {
  const supa = adminClient();
  await supa
    .from('message_queue')
    .update({ delivered_at: new Date().toISOString() })
    .eq('packet_id', packetId);
}
