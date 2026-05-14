import { adminClient } from './supabase';
import type { PublicDevice, PublicUser } from '@apm/shared';

export async function upsertUser(phoneNumber: string): Promise<{ id: string }> {
  const supa = adminClient();
  const { data: existing } = await supa
    .from('users')
    .select('id')
    .eq('phone_number', phoneNumber)
    .maybeSingle();
  if (existing) return { id: existing.id };
  const { data, error } = await supa
    .from('users')
    .insert({ phone_number: phoneNumber })
    .select('id')
    .single();
  if (error) throw error;
  return { id: data.id };
}

export async function upsertDevice(args: {
  deviceId: string;
  userId: string;
  devicePublicKey: string;
  pushToken?: string;
}): Promise<void> {
  const supa = adminClient();
  const { error } = await supa.from('devices').upsert({
    device_id: args.deviceId,
    user_id: args.userId,
    device_public_key: args.devicePublicKey,
    push_token: args.pushToken ?? null,
    last_seen: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function setUserIdentityKey(userId: string, publicKey: string): Promise<void> {
  const supa = adminClient();
  await supa.from('users').update({ public_key: publicKey, updated_at: new Date().toISOString() }).eq('id', userId);
}

export async function listDevicesForUser(userId: string): Promise<PublicDevice[]> {
  const supa = adminClient();
  const { data, error } = await supa
    .from('devices')
    .select('device_id, user_id, device_public_key, last_seen')
    .eq('user_id', userId);
  if (error) throw error;
  return (data ?? []).map((d) => ({
    deviceId: d.device_id,
    userId: d.user_id,
    devicePublicKey: d.device_public_key,
    lastSeen: d.last_seen ? new Date(d.last_seen).getTime() : undefined,
  }));
}

export async function lookupByPhone(phone: string): Promise<PublicUser | null> {
  const supa = adminClient();
  const { data } = await supa
    .from('users')
    .select('id, phone_number, public_key, updated_at')
    .eq('phone_number', phone)
    .maybeSingle();
  if (!data) return null;
  return {
    userId: data.id,
    phoneNumber: data.phone_number,
    publicKey: data.public_key ?? '',
    lastSeen: data.updated_at ? new Date(data.updated_at).getTime() : undefined,
  };
}
