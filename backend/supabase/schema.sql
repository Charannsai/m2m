-- Adaptive Privacy Messaging Platform — Supabase schema (TRD §13)
--
-- IMPORTANT: This database stores ONLY ciphertext and metadata.
-- Plaintext message bodies must NEVER be persisted server-side.

-- =====================================================================
-- §13.1 User Table
-- =====================================================================
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  phone_number text not null unique,
  -- Long-term identity public key (base64). Private key stays on device.
  public_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists users_phone_number_idx on public.users (phone_number);

-- =====================================================================
-- §13.2 Device Table
-- =====================================================================
create table if not exists public.devices (
  device_id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  device_public_key text not null,
  push_token text,
  last_seen timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists devices_user_id_idx on public.devices (user_id);

-- =====================================================================
-- §13.3 Encrypted Message Queue (relay temporary storage)
-- 11.3 retention: 7 days max, auto-expire, delete after delivery.
-- =====================================================================
create table if not exists public.message_queue (
  packet_id uuid primary key,
  sender_device_id uuid not null,
  recipient_device_id uuid not null,
  chat_id uuid not null,
  -- Opaque ciphertext blob; server cannot decrypt.
  encrypted_payload text not null,
  nonce text not null,
  mac text,
  counter bigint not null,
  transport_type text not null check (transport_type in ('internet','sms','offline')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  delivered_at timestamptz
);

create index if not exists mq_recipient_idx on public.message_queue (recipient_device_id) where delivered_at is null;
create index if not exists mq_expires_idx on public.message_queue (expires_at);

-- Periodic cleanup job (run via pg_cron in real deployments).
create or replace function public.purge_expired_packets() returns void
language sql security definer as $$
  delete from public.message_queue where expires_at < now();
$$;

-- =====================================================================
-- Presence (TRD §15) — throttled, last-seen only
-- =====================================================================
create table if not exists public.presence (
  user_id uuid primary key references public.users(id) on delete cascade,
  online boolean not null default false,
  last_seen timestamptz not null default now()
);

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.users enable row level security;
alter table public.devices enable row level security;
alter table public.message_queue enable row level security;
alter table public.presence enable row level security;

-- Users: anyone authenticated can look up by phone (directory) — read-only
-- of public columns. Writes require service role.
drop policy if exists users_select on public.users;
create policy users_select on public.users for select using (true);

drop policy if exists devices_select on public.devices;
create policy devices_select on public.devices for select using (true);

-- Message queue: never readable from client. Relay/service role only.
drop policy if exists mq_no_client on public.message_queue;
create policy mq_no_client on public.message_queue for all using (false) with check (false);

drop policy if exists presence_select on public.presence;
create policy presence_select on public.presence for select using (true);
