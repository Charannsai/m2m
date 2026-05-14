/**
 * Fast, synchronous KV storage — used for UI state and small caches.
 * Wraps `react-native-mmkv`. NEVER store secrets or plaintext messages here.
 */

import { MMKV } from 'react-native-mmkv';

export const fastStore = new MMKV({ id: 'apm.fast' });

export const FAST_KEYS = {
  lastSyncedAt: 'last_synced_at',
  uiTheme: 'ui_theme',
  hasOnboarded: 'has_onboarded',
};
