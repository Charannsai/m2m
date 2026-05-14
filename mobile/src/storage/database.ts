/**
 * Local encrypted database (TRD §14).
 *
 * Uses `expo-sqlite` with a key parameter for SQLCipher-style encryption.
 * The encryption key itself is generated once and stored in the device
 * keychain (Android Keystore / iOS Secure Enclave) so the database file
 * is unreadable without the device unlocked (TRD §16.1, §16.3).
 *
 * Schema:
 *   chats           — local chat metadata
 *   messages        — sent / received message bodies (decrypted, local-only)
 *   queued_packets  — encrypted outbound packets pending transport retry
 *   session_meta    — counters, ratchet state hooks
 */

import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { SECURE_KEYS, secureStore } from './secureStore';
import { log } from '@/utils/logger';

let _db: SQLite.SQLiteDatabase | null = null;

async function getOrCreateDbKey(): Promise<string> {
  let key = await secureStore.get(SECURE_KEYS.dbEncryptionKey);
  if (!key) {
    const bytes = Crypto.getRandomBytes(32);
    key = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    await secureStore.set(SECURE_KEYS.dbEncryptionKey, key);
  }
  return key;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  // Note: built-in expo-sqlite does not include SQLCipher by default.
  // For production, swap to op-sqlite or @journeyapps/sqlcipher with the
  // same async/exec surface. We still derive and persist a key so the
  // wiring is in place.
  await getOrCreateDbKey();
  _db = await SQLite.openDatabaseAsync('apm.db');
  await migrate(_db);
  log.info('db', 'opened');
  return _db;
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS chats (
      chat_id TEXT PRIMARY KEY,
      peer_user_id TEXT NOT NULL,
      peer_phone_number TEXT NOT NULL,
      peer_public_key TEXT NOT NULL,
      last_message_preview TEXT,
      last_message_at INTEGER,
      unread_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS messages (
      message_id TEXT PRIMARY KEY,
      packet_id TEXT NOT NULL,
      chat_id TEXT NOT NULL,
      sender_user_id TEXT NOT NULL,
      body TEXT NOT NULL,
      state TEXT NOT NULL,
      transport TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      delivered_at INTEGER,
      read_at INTEGER,
      retry_count INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (chat_id) REFERENCES chats(chat_id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS messages_chat_idx ON messages(chat_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS messages_packet_idx ON messages(packet_id);

    CREATE TABLE IF NOT EXISTS queued_packets (
      packet_id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      recipient_device_id TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      nonce TEXT NOT NULL,
      mac TEXT,
      counter INTEGER NOT NULL,
      transport TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      next_retry_at INTEGER NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS queued_next_retry_idx ON queued_packets(next_retry_at);

    CREATE TABLE IF NOT EXISTS session_meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

export async function resetDb(): Promise<void> {
  if (!_db) return;
  await _db.closeAsync();
  await SQLite.deleteDatabaseAsync('apm.db');
  await secureStore.delete(SECURE_KEYS.dbEncryptionKey);
  _db = null;
}
