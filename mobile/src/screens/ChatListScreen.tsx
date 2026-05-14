import React, { useEffect, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, ChatRow, TransportBadge } from '@/components';
import { useChatStore } from '@/services/chatStore';
import { colors, spacing, type } from '@/utils/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ChatList'>;

export function ChatListScreen({ navigation }: Props) {
  const chats = useChatStore((s) => s.chats);
  const presence = useChatStore((s) => s.presenceByUser);
  const loadFromDisk = useChatStore((s) => s.loadFromDisk);

  useEffect(() => {
    loadFromDisk();
  }, [loadFromDisk]);

  const ordered = useMemo(
    () =>
      Object.values(chats).sort(
        (a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0),
      ),
    [chats],
  );

  return (
    <Screen padded={false} noKeyboardAvoid>
      <View style={styles.header}>
        <Text style={type.h1}>Messages</Text>
        <TransportBadge />
      </View>
      <FlatList
        data={ordered}
        keyExtractor={(c) => c.chatId}
        renderItem={({ item }) => (
          <ChatRow
            chat={item}
            online={presence[item.peerUserId]?.online}
            onPress={() =>
              navigation.navigate('Chat', {
                chatId: item.chatId,
                peerPhoneNumber: item.peerPhoneNumber,
              })
            }
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[type.body, { color: colors.textMuted }]}>
              No conversations yet. Tap + to start one.
            </Text>
          </View>
        }
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('NewChat')}
        style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.fabText}>+</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  empty: { padding: spacing.xl, alignItems: 'center' },
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  fabText: { color: '#FFFFFF', fontSize: 28, fontWeight: '600', marginTop: -2 },
});
