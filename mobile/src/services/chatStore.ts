/**
 * Chat domain store (TRD §5.2).
 *
 * Holds chats + messages for the active conversation set. Persistence is
 * delegated to chatRepo (SQLite). Optimistic updates: a new outgoing
 * message lands in state immediately as 'encrypting' and transitions
 * through 'sending' → 'relayed'/'queued' → 'delivered' → 'read'.
 */

import { create } from 'zustand';
import type {
  Chat,
  Message,
  MessageState,
  PublicUser,
  TransportType,
} from '@apm/shared';
import { chatRepo } from '@/storage/chatRepo';
import { encryptionService } from '@/encryption';
import { counterService } from './counter';
import { transportManager } from '@/transports';
import { smsTransport } from '@/transports/smsTransport';
import { api } from './apiClient';
import { newId } from '@/utils/id';
import { useAuthStore } from '@/auth';
import { log } from '@/utils/logger';

interface PresenceInfo {
  online: boolean;
  lastSeen?: number;
}

interface ChatState {
  chats: Record<string, Chat>;
  messagesByChat: Record<string, Message[]>;
  presenceByUser: Record<string, PresenceInfo>;
  typingByChat: Record<string, boolean>;
  isLoaded: boolean;
}

interface ChatActions {
  loadFromDisk(): Promise<void>;
  loadMessages(chatId: string): Promise<void>;
  startOrGetChatForPhone(peerPhoneNumber: string): Promise<Chat>;
  sendMessage(chatId: string, body: string): Promise<void>;
  ingestIncoming(message: Message): Promise<void>;
  applyAck(packetId: string, state: MessageState): void;
  setPeerTyping(chatId: string, isTyping: boolean): void;
  setPeerPresence(userId: string, online: boolean, lastSeen?: number): void;
  emitTyping(chatId: string, isTyping: boolean): void;
  markRead(chatId: string): Promise<void>;
}

export const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  chats: {},
  messagesByChat: {},
  presenceByUser: {},
  typingByChat: {},
  isLoaded: false,

  async loadFromDisk() {
    const chats = await chatRepo.listChats();
    const byId: Record<string, Chat> = {};
    for (const c of chats) byId[c.chatId] = c;
    set({ chats: byId, isLoaded: true });
  },

  async loadMessages(chatId: string) {
    const messages = await chatRepo.listMessages(chatId);
    set((s) => ({
      messagesByChat: { ...s.messagesByChat, [chatId]: messages.reverse() },
    }));
  },

  async startOrGetChatForPhone(peerPhoneNumber) {
    const existing = Object.values(get().chats).find(
      (c) => c.peerPhoneNumber === peerPhoneNumber,
    );
    if (existing) return existing;
    let peer: PublicUser | null = null;
    try {
      peer = await api.get<PublicUser>(`/api/directory/lookup?phone=${encodeURIComponent(peerPhoneNumber)}`, { auth: true });
    } catch (err) {
      log.warn('chat', 'directory lookup failed; creating offline chat shell');
    }
    const chat: Chat = {
      chatId: newId(),
      peerUserId: peer?.userId ?? 'unknown',
      peerPhoneNumber,
      peerPublicKey: peer?.publicKey ?? '',
      unreadCount: 0,
    };
    await chatRepo.upsertChat(chat);
    set((s) => ({ chats: { ...s.chats, [chat.chatId]: chat } }));
    return chat;
  },

  async sendMessage(chatId, body) {
    const chat = get().chats[chatId];
    if (!chat) throw new Error('chat_not_found');
    const auth = useAuthStore.getState();

    // Optimistic message row.
    const optimisticId = newId();
    const optimistic: Message = {
      messageId: optimisticId,
      packetId: '', // filled after encrypt
      chatId,
      senderUserId: auth.userId ?? 'me',
      body,
      state: 'encrypting',
      transport: 'internet',
      createdAt: Date.now(),
      retryCount: 0,
    };
    set((s) => ({
      messagesByChat: {
        ...s.messagesByChat,
        [chatId]: [...(s.messagesByChat[chatId] ?? []), optimistic],
      },
    }));

    try {
      const counter = await counterService.next(chatId);
      const packet = await encryptionService.encrypt({
        chatId,
        plaintext: body,
        recipientUserId: chat.peerUserId,
        recipientDeviceId: chat.peerUserId, // MVP: 1 device per user
        recipientPublicKey: chat.peerPublicKey,
        senderDeviceId: auth.deviceId ?? 'unknown',
        counter,
      });

      // Provide phone number to SMS transport if/when it is selected.
      smsTransport.recipientPhoneNumber = chat.peerPhoneNumber;

      const updated: Message = {
        ...optimistic,
        packetId: packet.packetId,
        state: 'sending',
      };
      set((s) => ({
        messagesByChat: {
          ...s.messagesByChat,
          [chatId]: (s.messagesByChat[chatId] ?? []).map((m) =>
            m.messageId === optimisticId ? updated : m,
          ),
        },
      }));
      await chatRepo.insertMessage(updated);

      const result = await transportManager.sendMessage(packet);
      const after: MessageState =
        result.state === 'queued' ? 'queued' :
        result.via === 'sms' ? 'sms_fallback_active' :
        'relayed';
      await chatRepo.updateMessageState(packet.packetId, after, { transport: result.via });
      set((s) => ({
        messagesByChat: {
          ...s.messagesByChat,
          [chatId]: (s.messagesByChat[chatId] ?? []).map((m) =>
            m.packetId === packet.packetId ? { ...m, state: after, transport: result.via } : m,
          ),
        },
        chats: {
          ...s.chats,
          [chatId]: {
            ...chat,
            lastMessagePreview: body.slice(0, 80),
            lastMessageAt: Date.now(),
          },
        },
      }));
      await chatRepo.upsertChat({
        ...chat,
        lastMessagePreview: body.slice(0, 80),
        lastMessageAt: Date.now(),
      });
    } catch (err) {
      log.error('chat', 'sendMessage failed', { err: String(err) });
      set((s) => ({
        messagesByChat: {
          ...s.messagesByChat,
          [chatId]: (s.messagesByChat[chatId] ?? []).map((m) =>
            m.messageId === optimisticId ? { ...m, state: 'failed' } : m,
          ),
        },
      }));
    }
  },

  async ingestIncoming(message) {
    let chat = get().chats[message.chatId];
    if (!chat) {
      chat = {
        chatId: message.chatId,
        peerUserId: message.senderUserId,
        peerPhoneNumber: 'unknown',
        peerPublicKey: '',
        unreadCount: 0,
      };
      await chatRepo.upsertChat(chat);
    }
    const next: Chat = {
      ...chat,
      lastMessagePreview: message.body.slice(0, 80),
      lastMessageAt: message.createdAt,
      unreadCount: chat.unreadCount + 1,
    };
    await chatRepo.upsertChat(next);
    await chatRepo.insertMessage(message);
    set((s) => ({
      chats: { ...s.chats, [next.chatId]: next },
      messagesByChat: {
        ...s.messagesByChat,
        [message.chatId]: [...(s.messagesByChat[message.chatId] ?? []), message],
      },
    }));
  },

  applyAck(packetId, state) {
    const now = Date.now();
    const deliveredAt = state === 'delivered' || state === 'read' ? now : undefined;
    const readAt = state === 'read' ? now : undefined;
    set((s) => {
      const next = { ...s.messagesByChat };
      for (const cid of Object.keys(next)) {
        next[cid] = next[cid].map((m) =>
          m.packetId === packetId
            ? {
                ...m,
                state,
                deliveredAt: m.deliveredAt ?? deliveredAt,
                readAt: m.readAt ?? readAt,
              }
            : m,
        );
      }
      return { messagesByChat: next };
    });
    chatRepo.updateMessageState(packetId, state, { deliveredAt, readAt }).catch(() => undefined);
  },

  setPeerTyping(chatId, isTyping) {
    set((s) => ({ typingByChat: { ...s.typingByChat, [chatId]: isTyping } }));
  },

  setPeerPresence(userId, online, lastSeen) {
    set((s) => ({ presenceByUser: { ...s.presenceByUser, [userId]: { online, lastSeen } } }));
  },

  emitTyping(chatId, isTyping) {
    // Routed through the socket directly — typing is ephemeral, no need
    // to involve the transport manager.
    import('@/sockets').then(({ socketClient }) =>
      socketClient.send({ type: 'typing', chatId, isTyping }),
    );
  },

  async markRead(chatId) {
    await chatRepo.markChatRead(chatId);
    set((s) => ({
      chats: {
        ...s.chats,
        [chatId]: s.chats[chatId] ? { ...s.chats[chatId], unreadCount: 0 } : s.chats[chatId],
      },
    }));
  },
}));

type TransportTypeAlias = TransportType; // keep import used
export type { TransportTypeAlias };
