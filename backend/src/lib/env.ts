/**
 * Centralized env access. Avoid scattering `process.env.X` across the codebase.
 */

function read(name: string, fallback?: string): string {
  const v = process.env[name];
  if (v && v.length > 0) return v;
  if (fallback !== undefined) return fallback;
  // Don't throw at import time in dev — return a clearly-invalid placeholder.
  return '';
}

export const env = {
  supabaseUrl: read('NEXT_PUBLIC_SUPABASE_URL'),
  supabaseAnonKey: read('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  supabaseServiceRoleKey: read('SUPABASE_SERVICE_ROLE_KEY'),

  relayPort: Number(read('RELAY_PORT', '4000')),
  relayPacketTtlDays: Number(read('RELAY_PACKET_TTL_DAYS', '7')),

  fcmServerKey: read('FCM_SERVER_KEY'),
  apnsKeyId: read('APNS_KEY_ID'),
  apnsTeamId: read('APNS_TEAM_ID'),
  apnsBundleId: read('APNS_BUNDLE_ID'),

  devFakeOtp: read('DEV_FAKE_OTP', ''),
  isDev: process.env.NODE_ENV !== 'production',
};
