/**
 * HTTP enqueue endpoint — used by clients that can't hold a WebSocket open
 * (e.g. SMS-bridge gateway re-injecting packets, or background fallback).
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifySession } from '@/lib/session';
import { enqueue } from '@/lib/relay/queue';
import { adminClient } from '@/lib/supabase';
import { dispatchPush } from '@/lib/push';

const schema = z.object({
  packetId: z.string().uuid(),
  senderDeviceId: z.string().uuid(),
  recipientDeviceId: z.string().uuid(),
  chatId: z.string().uuid(),
  ciphertext: z.string().min(1),
  nonce: z.string().min(1),
  mac: z.string().optional(),
  counter: z.number().int().nonnegative(),
  transport: z.enum(['internet', 'sms', 'offline']),
  createdAt: z.number().int(),
});

export async function POST(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const session = verifySession(token);
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  await enqueue(parsed.data);

  // Dispatch minimal push to wake the recipient device (TRD §12.3).
  const { data: device } = await adminClient()
    .from('devices')
    .select('push_token')
    .eq('device_id', parsed.data.recipientDeviceId)
    .maybeSingle();
  if (device?.push_token) {
    await dispatchPush({
      pushToken: device.push_token,
      payload: { type: 'new_message', chatId: parsed.data.chatId },
    });
  }

  return NextResponse.json({ ok: true });
}
