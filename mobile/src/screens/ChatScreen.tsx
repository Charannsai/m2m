import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, MessageBubble } from '@/components';
import { useChatStore } from '@/services/chatStore';
import { useAuthStore } from '@/auth';
import { colors, radii, spacing, type } from '@/utils/theme';
import type { Message } from '@apm/shared';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

export function ChatScreen({ route, navigation }: Props) {
  const { chatId, peerPhoneNumber } = route.params;
  const myUserId = useAuthStore((s) => s.userId);
  const messages = useChatStore((s) => s.messagesByChat[chatId] ?? []);
  const typing = useChatStore((s) => s.typingByChat[chatId]);
  const loadMessages = useChatStore((s) => s.loadMessages);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const emitTyping = useChatStore((s) => s.emitTyping);
  const markRead = useChatStore((s) => s.markRead);

  const [text, setText] = useState('');
  const listRef = useRef<FlatList<Message>>(null);

  useEffect(() => {
    loadMessages(chatId);
    markRead(chatId);
    navigation.setOptions({ title: peerPhoneNumber });
  }, [chatId, loadMessages, markRead, navigation, peerPhoneNumber]);

  const data = useMemo(() => [...messages].reverse(), [messages]);

  function onChangeText(v: string) {
    setText(v);
    emitTyping(chatId, v.length > 0);
  }

  async function onSend() {
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    emitTyping(chatId, false);
    await sendMessage(chatId, trimmed);
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
  }

  return (
    <Screen padded={false}>
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={(m) => m.messageId}
        renderItem={({ item }) => (
          <MessageBubble message={item} isOutgoing={item.senderUserId === myUserId} />
        )}
        inverted
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      />
      {typing ? (
        <View style={styles.typing}>
          <Text style={[type.small, { color: colors.textMuted }]}>typing…</Text>
        </View>
      ) : null}
      <View style={styles.composer}>
        <TextInput
          value={text}
          onChangeText={onChangeText}
          placeholder="Message"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          multiline
        />
        <Pressable
          onPress={onSend}
          disabled={!text.trim()}
          style={({ pressed }) => [
            styles.send,
            !text.trim() && { opacity: 0.5 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: spacing.md, paddingBottom: spacing.xl },
  typing: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 160,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontSize: 16,
  },
  send: {
    height: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
