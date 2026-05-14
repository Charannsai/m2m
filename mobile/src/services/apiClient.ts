/**
 * Thin HTTP client. Centralized so retry / auth header / error mapping
 * lives in exactly one place.
 */

import { config } from '@/utils/config';
import { SECURE_KEYS, secureStore } from '@/storage/secureStore';
import { log } from '@/utils/logger';

export interface ApiError {
  status: number;
  body: unknown;
}

async function request<T>(
  path: string,
  init: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const url = `${config.apiBaseUrl}${path}`;
  const headers = new Headers(init.headers ?? {});
  headers.set('Content-Type', 'application/json');
  if (init.auth) {
    const tok = await secureStore.get(SECURE_KEYS.sessionToken);
    if (tok) headers.set('Authorization', `Bearer ${tok}`);
  }
  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    log.warn('api', 'request failed', { path, status: res.status });
    const err: ApiError = { status: res.status, body };
    throw err;
  }
  return body as T;
}

export const api = {
  get: <T>(path: string, opts: { auth?: boolean } = {}) =>
    request<T>(path, { method: 'GET', ...opts }),
  post: <T>(path: string, body: unknown, opts: { auth?: boolean } = {}) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body), ...opts }),
};
