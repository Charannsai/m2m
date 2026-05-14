import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, TextField, Button } from '@/components';
import { useAuthStore } from '@/auth';
import { colors, spacing, type } from '@/utils/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PhoneNumber'>;

function normalize(input: string): string {
  // Crude E.164 helper — keep + and digits only.
  return '+' + input.replace(/[^0-9]/g, '');
}

export function PhoneNumberScreen({ navigation }: Props) {
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const error = useAuthStore((s) => s.error);
  const [phone, setPhone] = useState('+');
  const [loading, setLoading] = useState(false);

  async function onContinue() {
    const e164 = normalize(phone);
    if (e164.length < 8) return;
    setLoading(true);
    try {
      await requestOtp(e164);
      navigation.navigate('OtpVerification', { phoneNumber: e164 });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen padded>
      <View style={styles.body}>
        <Text style={type.h2}>Enter your phone number</Text>
        <Text style={[type.small, styles.help]}>
          We'll send a 6-digit code via SMS to verify it's you.
        </Text>
        <TextField
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoFocus
          placeholder="+1 555 555 0123"
          style={styles.input}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      <Button label="Send code" onPress={onContinue} loading={loading} disabled={phone.length < 6} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: spacing.md, paddingTop: spacing.xl },
  help: { color: colors.textMuted },
  input: { marginTop: spacing.lg, fontSize: 20 },
  error: { color: colors.danger, marginTop: spacing.sm },
});
