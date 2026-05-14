/**
 * Push notifications (TRD §12). Payload contains MINIMAL metadata only —
 * never plaintext or sensitive info.
 */

import type { PushPayload } from '@apm/shared';
import { env } from './env';

export async function dispatchPush(opts: { pushToken: string; payload: PushPayload }): Promise<void> {
  if (!env.fcmServerKey) {
    // Dev: just log routing intent.
    // eslint-disable-next-line no-console
    console.log('[push] dev — would send', opts.payload, 'to', opts.pushToken);
    return;
  }
  // Minimal FCM dispatch — real impl would also handle APNS via apns2.
  try {
    await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        Authorization: `key=${env.fcmServerKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: opts.pushToken,
        data: opts.payload, // data-only — no notification body (privacy)
        priority: 'high',
      }),
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[push] dispatch failed', err);
  }
}
