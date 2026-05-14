import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

let _admin: SupabaseClient | null = null;
let _anon: SupabaseClient | null = null;

/**
 * Service-role client for server-side operations. NEVER expose to clients.
 * Used for: writing user/device/queue tables, dispatching pushes.
 */
export function adminClient(): SupabaseClient {
  if (_admin) return _admin;
  _admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _admin;
}

/**
 * Anonymous client. Used when forwarding a user-supplied session token.
 */
export function anonClient(token?: string): SupabaseClient {
  if (!token && _anon) return _anon;
  const client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  });
  if (!token) _anon = client;
  return client;
}
