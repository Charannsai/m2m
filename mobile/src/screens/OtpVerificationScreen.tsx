import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, TextField, Button } from '@/components';
import { useAuthStore } from '@/auth';
import { ensurePushToken } from '@/notifications';
import { colors, spacing, type } from '@/utils/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'OtpVerification'>;

export function OtpVerificationScreen({ route }: Props) {
  const { phoneNumber } = route.params;
  const verifyOtp = useAuthStore((s) => s.verifyOtp);
  const error = useAuthStore((s) => s.error);
  const devOtp = useAuthStore((s) => s.devOtp);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  // Convenience for dev/test: prefill the auto-generated OTP.
  useEffect(() => {
    if (devOtp) setCode(devOtp);
  }, [devOtp]);

  async function onVerify() {
    if (code.length < 4) return;
    setLoading(true);
    try {
      const pushToken = await ensurePushToken().catch(() => null);
      await verifyOtp(code, pushToken ?? undefined);
      // The root navigator will swap to authenticated stack automatically.
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen padded>
      <View style={styles.body}>
        <Text style={type.h2}>Verify {phoneNumber}</Text>
        <Text style={[type.small, styles.help]}>
          Enter the 6-digit code we just sent you. Verifying generates your device's encryption
          keys; the private key stays on this device.
        </Text>
        <TextField
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          placeholder="123456"
          style={styles.input}
        />
        {devOtp ? (
          <Text style={[type.micro, styles.dev]}>Dev OTP: {devOtp}</Text>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      <Button label="Verify" onPress={onVerify} loading={loading} disabled={code.length < 4} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: spacing.md, paddingTop: spacing.xl },
  help: { color: colors.textMuted },
  input: { marginTop: spacing.lg, fontSize: 24, letterSpacing: 4, textAlign: 'center' },
  dev: { color: colors.warning, marginTop: spacing.sm },
  error: { color: colors.danger, marginTop: spacing.sm },
});
