import { NextResponse } from 'next/server';
import { z } from 'zod';
import { issueOtp } from '@/lib/otp';
import { env } from '@/lib/env';
import type { RequestOtpResponse } from '@apm/shared';

const schema = z.object({
  phoneNumber: z.string().regex(/^\+[1-9]\d{6,14}$/, 'must be E.164'),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { phoneNumber } = parsed.data;
  const { devOtp } = await issueOtp(phoneNumber);
  const body: RequestOtpResponse = { ok: true, ...(env.isDev ? { devOtp } : {}) };
  return NextResponse.json(body);
}
