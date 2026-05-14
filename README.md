# Adaptive Privacy Messaging Platform

A privacy-first messaging application designed to maintain reliable communication across unstable or
unavailable internet conditions, combining encrypted internet-based messaging with adaptive
fallback systems (SMS transport and offline message queuing).

> "Private messaging built for unreliable networks."
> "Secure communication that adapts to connectivity."

## Repository layout

```
.
├── mobile/      # React Native (Expo) + TypeScript app
├── backend/     # Next.js (TypeScript) + Supabase coordination + relay services
└── shared/      # Shared TypeScript types and protocol definitions
```

## Architecture (per TRD §2)

Five major architectural layers:

1. **Mobile Client Layer** — `mobile/`
2. **Encryption Layer** — `mobile/src/encryption/`
3. **Transport Management Layer** — `mobile/src/transports/`
4. **Relay Coordination Layer** — `backend/src/lib/relay/`
5. **Infrastructure & Persistence Layer** — Supabase + SQLite/SQLCipher

Messages are always:
1. generated locally
2. encrypted locally
3. transmitted through the best available transport
4. decrypted only on the recipient device

**No backend service has access to plaintext user messages.**

## Transport priority

1. **Internet Transport** — persistent WebSocket to relay (primary)
2. **SMS Transport** — chunked/encoded encrypted payloads via telecom (fallback)
3. **Offline Queue** — encrypted local persistence with retry orchestration (tertiary)

Transport switching is automatic, seamless, and invisible to users.

## MVP Scope (per PRD + TRD §21)

Included:
- Phone-number authentication (OTP)
- Realtime encrypted messaging
- Adaptive transport switching
- SMS fallback transport
- Offline queueing
- Push notifications
- Polished mobile UX

Excluded: group chats, calls, media-heavy systems, federation, mesh, blockchain.

## Getting started

```bash
# Backend
cd backend
cp .env.example .env.local       # fill in Supabase keys
npm install
npm run dev

# Mobile
cd mobile
cp .env.example .env             # fill in API + relay URLs
npm install
npm run start
```

See per-package READMEs for details.
