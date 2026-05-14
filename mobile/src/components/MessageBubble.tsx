/**
 * Single chat message bubble with state-aware footer
 * (TRD §5.2 message states: sending/encrypting/queued/relayed/delivered/read/failed/sms_fallback_active).
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Message } from '@apm/shared';
import { colors, radii, spacing } from '@/utils/theme';

interface Props {
  message: Message;
  isOutgoing: boolean;
}

const STATE_LABEL: Record<Message['state'], string> = {
  encrypting: 'Encrypting…',
  sending: 'Sending…',
  queued: 'Queued',
  relayed: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
  failed: 'Failed',
  sms_fallback_active: 'Sent via SMS',
};

function timeLabel(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function MessageBubble({ message, isOutgoing }: Props) {
  return (
    <View
      style={[
        styles.row,
        { justifyContent: isOutgoing ? 'flex-end' : 'flex-start' },
      ]}
    >
      <View
        style={[
          styles.bubble,
          isOutgoing ? styles.out : styles.in,
          message.state === 'failed' && styles.failed,
        ]}
      >
        <Text style={styles.body}>{message.body}</Text>
        <View style={styles.footer}>
          <Text style={styles.meta}>{timeLabel(message.createdAt)}</Text>
          {isOutgoing ? (
            <Text style={[styles.meta, styles.state]}>
              {' '}· {STATE_LABEL[message.state]}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: spacing.md, marginVertical: 4 },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
  },
  out: { backgroundColor: colors.bubbleOut, borderTopRightRadius: 4 },
  in: { backgroundColor: colors.bubbleIn, borderTopLeftRadius: 4 },
  failed: { borderWidth: 1, borderColor: colors.danger },
  body: { color: '#FFFFFF', fontSize: 16, lineHeight: 22 },
  footer: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4 },
  meta: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
  state: { fontSize: 11 },
});
