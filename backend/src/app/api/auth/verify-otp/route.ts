import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyOtp } from '@/lib/otp';
import { issueSession } from '@/lib/session';
import { listDevicesForUser, setUserIdentityKey, upsertDevice, upsertUser } from '@/lib/users';
import type { VerifyOtpResponse } from '@apm/shared';

const schema = z.object({
  phoneNumber: z.string().regex(/^\+[1-9]\d{6,14}$/),
  code: z.string().min(4).max(8),
  devicePublicKey: z.string().min(1),
  deviceId: z.string().uuid(),
  pushToken: z.string().optional(),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { phoneNumber, code, devicePublicKey, deviceId, pushToken } = parsed.data;

  const ok = await verifyOtp(phoneNumber, code);
  if (!ok.ok) {
    return NextResponse.json({ error: ok.reason }, { status: 401 });
  }

  const { id: userId } = await upsertUser(phoneNumber);
  await setUserIdentityKey(userId, devicePublicKey);
  await upsertDevice({ deviceId, userId, devicePublicKey, pushToken });
  const devices = await listDevicesForUser(userId);
  const tokens = issueSession(userId, deviceId);

  const body: VerifyOtpResponse = {
    ok: true,
    userId,
    sessionToken: tokens.sessionToken,
    refreshToken: tokens.refreshToken,
    devices,
  };
  return NextResponse.json(body);
}
