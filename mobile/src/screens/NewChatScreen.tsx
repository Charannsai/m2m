import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, TextField, Button } from '@/components';
import { useChatStore } from '@/services/chatStore';
import { colors, spacing, type } from '@/utils/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'NewChat'>;

export function NewChatScreen({ navigation }: Props) {
  const startOrGetChatForPhone = useChatStore((s) => s.startOrGetChatForPhone);
  const [phone, setPhone] = useState('+');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onStart() {
    setBusy(true);
    setError(null);
    try {
      const chat = await startOrGetChatForPhone(phone.trim());
      navigation.replace('Chat', { chatId: chat.chatId, peerPhoneNumber: chat.peerPhoneNumber });
    } catch (e) {
      setError('Could not start chat. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen padded>
      <View style={styles.body}>
        <Text style={type.h2}>New conversation</Text>
        <Text style={[type.small, { color: colors.textMuted }]}>
          Enter the recipient's phone number in E.164 format.
        </Text>
        <TextField
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoFocus
          placeholder="+15551234567"
          style={{ marginTop: spacing.lg }}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      <Button label="Start chat" loading={busy} onPress={onStart} disabled={phone.length < 6} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: spacing.md, paddingTop: spacing.xl },
  error: { color: colors.danger, marginTop: spacing.sm },
});
