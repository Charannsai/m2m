import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifySession } from '@/lib/session';
import { adminClient } from '@/lib/supabase';

const schema = z.object({ pushToken: z.string().min(1) });

export async function POST(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const session = verifySession(token);
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  await adminClient()
    .from('devices')
    .update({ push_token: parsed.data.pushToken })
    .eq('device_id', session.deviceId);
  return NextResponse.json({ ok: true });
}
