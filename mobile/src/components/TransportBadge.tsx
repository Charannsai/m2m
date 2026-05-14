/**
 * Shows the current adaptive-transport state. Per TRD §17 transport
 * switching should be invisible to *normal* users — this badge is
 * intentionally low-key, surfaced only on the chat list header so power
 * users / debugging sessions can see what's happening.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTransportState } from '@/hooks/useTransportState';
import { colors, radii, spacing } from '@/utils/theme';

const LABEL: Record<string, string> = {
  connected: 'Online',
  connecting: 'Connecting…',
  degraded: 'Reconnecting',
  sms_fallback: 'SMS fallback',
  offline: 'Offline',
};

const TINT: Record<string, string> = {
  connected: colors.success,
  connecting: colors.warning,
  degraded: colors.warning,
  sms_fallback: colors.warning,
  offline: colors.danger,
};

export function TransportBadge() {
  const state = useTransportState();
  return (
    <View style={[styles.pill, { borderColor: TINT[state] }]}>
      <View style={[styles.dot, { backgroundColor: TINT[state] }]} />
      <Text style={styles.text}>{LABEL[state] ?? state}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  text: { color: colors.text, fontSize: 12, fontWeight: '500' },
});
