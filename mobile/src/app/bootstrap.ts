/**
 * Application bootstrap. Wires the layered architecture in the order
 * recommended by TRD §23 (auth → realtime → transport → queue → SMS):
 *
 *   1. Open local encrypted DB & ensure encryption identity exists
 *   2. Start connectivity monitor
 *   3. Start transport manager (consumes connectivity events)
 *   4. Start realtime service (bridges sockets/transports/chat store)
 *   5. If authenticated, open socket to relay
 */

import { getDb } from '@/storage/database';
import { encryptionService } from '@/encryption';
import { connectivity } from '@/services/connectivity';
import { transportManager } from '@/transports';
import { realtimeService } from '@/realtime';
import { socketClient } from '@/sockets';
import { useAuthStore } from '@/auth';
import { useChatStore } from '@/services/chatStore';
import { log } from '@/utils/logger';

let started = false;

export async function bootstrap(): Promise<void> {
  if (started) return;
  started = true;
  try {
    await getDb();
    await encryptionService.ensureIdentity();
    await connectivity.start();
    transportManager.start();
    realtimeService.start();

    // Subscribe to auth state changes to drive socket lifecycle.
    useAuthStore.subscribe((s, prev) => {
      if (s.status === 'authenticated' && prev.status !== 'authenticated' && s.userId && s.deviceId) {
        socketClient.connect({ userId: s.userId, deviceId: s.deviceId });
        useChatStore.getState().loadFromDisk();
      }
      if (s.status === 'unauthenticated' && prev.status === 'authenticated') {
        socketClient.disconnect();
      }
    });

    log.info('boot', 'app initialized');
  } catch (err) {
    log.error('boot', 'initialization failed', { err: String(err) });
  }
}
