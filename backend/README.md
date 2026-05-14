# @apm/backend

Coordination service for the Adaptive Privacy Messaging Platform.

- **Next.js** App Router HTTP API: OTP auth, directory lookup, push token registration, HTTP relay fallback.
- **WebSocket relay** (`src/relay/server.ts`): persistent realtime delivery between devices.
- **Supabase** for: user/device metadata, encrypted-only message queue, presence.

> The backend never decrypts, analyzes, or stores plaintext messages
> (PRD/TRD §9.2, §10).

## Running locally

```bash
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
npm install
# Apply schema to your Supabase project (SQL editor) — supabase/schema.sql
npm run dev:all   # runs Next.js (3000) + relay WS (4000)
```

## HTTP endpoints

- `POST /api/auth/request-otp` — `{ phoneNumber }`
- `POST /api/auth/verify-otp` — `{ phoneNumber, code, deviceId, devicePublicKey, pushToken? }`
- `GET  /api/directory/lookup?phone=+...` (auth)
- `POST /api/devices/push-token` — `{ pushToken }` (auth)
- `POST /api/relay/enqueue` — `EncryptedPacket` (auth)
- `GET  /api/relay/pending` — fetch undelivered packets (auth)

## WebSocket frames

See `shared/src/index.ts` — `ClientFrame` / `ServerFrame`.

Handshake:

```
client → { type:"hello", deviceId, userId, token }
server → { type:"welcome", deviceId, sessionId }
```

## Security guarantees implemented

- Service-role Supabase access scoped to backend.
- `message_queue` RLS = client-deny; ciphertext only.
- Auto-expiry on queued packets (default 7d via schema).
- HMAC-signed session tokens; service role secret is the signing key.
- Push payloads carry only `{ type, chatId }` (TRD §12.3).
