/**
 * OTP coordination (TRD §5.1, §10).
 *
 * In production this should delegate to Supabase Auth's phone OTP flow
 * (which routes via Twilio/MessageBird). For local development we use an
 * in-memory store with an optional fixed dev OTP.
 */

import { env } from './env';

type Entry = { code: string; expiresAt: number; attempts: number };

const store = new Map<string, Entry>();
const TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function generateCode(): string {
  // 6-digit numeric — easy to type on mobile.
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function issueOtp(phoneNumber: string): Promise<{ code: string; devOtp?: string }> {
  const code = env.devFakeOtp || generateCode();
  store.set(phoneNumber, { code, expiresAt: Date.now() + TTL_MS, attempts: 0 });
  // TODO(prod): call supabase.auth.signInWithOtp({ phone })
  return { code, devOtp: env.isDev ? code : undefined };
}

export async function verifyOtp(
  phoneNumber: string,
  code: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const entry = store.get(phoneNumber);
  if (!entry) return { ok: false, reason: 'no_otp_requested' };
  if (Date.now() > entry.expiresAt) {
    store.delete(phoneNumber);
    return { ok: false, reason: 'expired' };
  }
  entry.attempts += 1;
  if (entry.attempts > MAX_ATTEMPTS) {
    store.delete(phoneNumber);
    return { ok: false, reason: 'too_many_attempts' };
  }
  if (entry.code !== code) return { ok: false, reason: 'mismatch' };
  store.delete(phoneNumber);
  return { ok: true };
}
