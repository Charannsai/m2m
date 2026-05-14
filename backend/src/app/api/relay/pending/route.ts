import { NextResponse } from 'next/server';
import { verifySession } from '@/lib/session';
import { fetchPending, markDelivered } from '@/lib/relay/queue';

export async function GET(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const session = verifySession(token);
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const packets = await fetchPending(session.deviceId);
  return NextResponse.json({ packets });
}

export async function POST(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!verifySession(token)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const json = (await req.json().catch(() => null)) as { packetId?: string } | null;
  if (!json?.packetId) return NextResponse.json({ error: 'missing_packet_id' }, { status: 400 });
  await markDelivered(json.packetId);
  return NextResponse.json({ ok: true });
}
