# @apm/mobile

React Native (Expo) + TypeScript implementation of the Adaptive Privacy
Messaging mobile client.

## Running

```bash
cp .env.example .env
# EXPO_PUBLIC_API_BASE_URL=http://localhost:3000
# EXPO_PUBLIC_RELAY_WS_URL=ws://localhost:4000
npm install
npm run start
```

Note: this package targets a custom dev client (Expo bare-prebuild) because
of `react-native-mmkv` and SQLCipher. For Expo Go, swap `react-native-mmkv`
for `expo-secure-store` + a JSON file shim during local exploration.

## Module map (matches TRD §4.2)

```
src/
├── app/             # entry, navigation, bootstrap wiring
├── components/      # reusable UI primitives
├── screens/         # Welcome / Phone / OTP / ChatList / Chat / NewChat / Settings
├── services/        # apiClient, chatStore, connectivity monitor, counter
├── transports/      # TransportManager, InternetTransport, SmsTransport
├── encryption/      # EncryptionService (stub, libsodium-ready interface)
├── realtime/        # bridges sockets ↔ transports ↔ chat store
├── queue/           # offline encrypted queue + retry orchestrator
├── storage/         # SecureStore, MMKV, SQLite (SQLCipher-ready) + repos
├── notifications/   # Expo Notifications + push token registration
├── contacts/        # phone-number → public-user directory lookup
├── auth/            # phone OTP flow + Zustand auth store
├── sockets/         # persistent WebSocket client with heartbeats & backoff
├── hooks/           # React hooks (useTransportState, etc.)
├── utils/           # config, theme, id, logger
└── types/           # re-exports of shared protocol types
```

## Message lifecycle (TRD §5.2)

`encrypting → sending → queued | relayed | sms_fallback_active → delivered → read`

Failures land in `failed` and can be retried.

## Security implementation summary

| Requirement (TRD §16)        | Implemented in                                |
|------------------------------|-----------------------------------------------|
| E2EE everywhere              | `encryption/` (interface ready; stub for MVP) |
| TLS transport                | `EXPO_PUBLIC_*_URL` should be https/wss in prod |
| Integrity validation         | MAC check in `stubEncryption.decrypt()`       |
| Replay protection            | Monotonic `counter` per chat via `counterService` |
| Key rotation                 | Hook in `EncryptionService.ensureIdentity()`  |
| Secure token storage         | `storage/secureStore.ts` → SecureStore        |
| Encrypted local persistence  | `storage/database.ts` (key in SecureStore)    |
| Keys never leave device      | Identity private key written only to SecureStore |

## Encryption stub

`src/encryption/stubEncryption.ts` implements the production interface but
is NOT secure. Swap with a real X25519 + Double Ratchet implementation
(libsodium / libsignal) before any production use. The wire format,
counters, MAC field, and Secure-Enclave key handling are already aligned
with that future swap.
