/**
 * Per-chat outbound message counter. Used for replay protection
 * (TRD §16.1). Persisted via session_meta.
 */

import { getDb } from '@/storage/database';

const KEY_PREFIX = 'counter:';

export const counterService = {
  async next(chatId: string): Promise<number> {
    const db = await getDb();
    const r = await db.getFirstAsync<{ value: string | null }>(
      `SELECT value FROM session_meta WHERE key = ?`,
      [KEY_PREFIX + chatId],
    );
    const current = r?.value ? Number(r.value) : 0;
    const next = current + 1;
    await db.runAsync(
      `INSERT INTO session_meta(key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [KEY_PREFIX + chatId, String(next)],
    );
    return next;
  },
};
