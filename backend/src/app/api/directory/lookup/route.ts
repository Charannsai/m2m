import { NextResponse } from 'next/server';
import { lookupByPhone } from '@/lib/users';
import { verifySession } from '@/lib/session';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const phone = url.searchParams.get('phone');
  if (!phone) return NextResponse.json({ error: 'missing_phone' }, { status: 400 });

  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!verifySession(token)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const user = await lookupByPhone(phone);
  if (!user) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json(user);
}
