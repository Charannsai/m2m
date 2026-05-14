import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen, Button } from '@/components';
import { useAuthStore } from '@/auth';
import { useTransportState } from '@/hooks/useTransportState';
import { colors, radii, spacing, type } from '@/utils/theme';

export function SettingsScreen() {
  const signOut = useAuthStore((s) => s.signOut);
  const phone = useAuthStore((s) => s.phoneNumber);
  const userId = useAuthStore((s) => s.userId);
  const transportState = useTransportState();

  return (
    <Screen padded>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={type.h1}>Settings</Text>
        <View style={styles.card}>
          <Row label="Phone" value={phone ?? '—'} />
          <Row label="User ID" value={userId ?? '—'} />
          <Row label="Transport" value={transportState} />
        </View>

        <Text style={[type.h2, { marginTop: spacing.xl }]}>Security</Text>
        <View style={styles.card}>
          <Row label="End-to-end encryption" value="On (default)" />
          <Row label="Local database" value="SQLCipher-ready, key in Keystore" />
          <Row label="Private key" value="Stored in Secure Enclave / Keystore" />
          <Row label="Push payload" value="metadata only — no plaintext" />
        </View>

        <Text style={[type.h2, { marginTop: spacing.xl }]}>Transport priority</Text>
        <View style={styles.card}>
          <Row label="1. Internet" value="WebSocket relay (encrypted)" />
          <Row label="2. SMS" value="Encrypted, chunked fallback" />
          <Row label="3. Offline" value="Encrypted local queue + retry" />
        </View>

        <View style={{ marginTop: spacing.xl }}>
          <Button label="Sign out" variant="ghost" onPress={signOut} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[type.small, { color: colors.textMuted }]}>{label}</Text>
      <Text style={type.body} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingVertical: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: { gap: 2 },
});
