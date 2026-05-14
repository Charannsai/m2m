/**
 * Session token issuance. Real deployments should delegate to Supabase
 * Auth's JWTs; we expose a thin adapter so the rest of the codebase doesn't
 * need to care.
 */

import { randomBytes, createHmac } from 'crypto';
import { env } from './env';

const SECRET = (env.supabaseServiceRoleKey || 'dev-secret') + ':apm:v1';
const SESSION_TTL_S = 60 * 60; // 1h
const REFRESH_TTL_S = 60 * 60 * 24 * 30; // 30d

export interface SessionClaims {
  userId: string;
  deviceId: string;
  exp: number;
}

function sign(payload: string): string {
  return createHmac('sha256', SECRET).update(payload).digest('base64url');
}

function b64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function unb64url<T>(s: string): T {
  return JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as T;
}

export function issueSession(userId: string, deviceId: string): {
  sessionToken: string;
  refreshToken: string;
} {
  const now = Math.floor(Date.now() / 1000);
  const claims: SessionClaims = { userId, deviceId, exp: now + SESSION_TTL_S };
  const body = b64url(claims);
  const sig = sign(body);
  const sessionToken = `${body}.${sig}`;

  const refreshClaims = { userId, deviceId, exp: now + REFRESH_TTL_S, t: 'refresh', n: randomBytes(8).toString('base64url') };
  const rb = b64url(refreshClaims);
  const refreshToken = `${rb}.${sign(rb)}`;
  return { sessionToken, refreshToken };
}

export function verifySession(token: string): SessionClaims | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  if (sign(body) !== sig) return null;
  try {
    const claims = unb64url<SessionClaims>(body);
    if (claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}
