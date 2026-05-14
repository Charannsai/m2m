import type { Chat, Message, MessageState, TransportType } from '@apm/shared';
import { getDb } from './database';

export const chatRepo = {
  async upsertChat(chat: Chat): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO chats(chat_id, peer_user_id, peer_phone_number, peer_public_key, last_message_preview, last_message_at, unread_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(chat_id) DO UPDATE SET
         peer_user_id=excluded.peer_user_id,
         peer_phone_number=excluded.peer_phone_number,
         peer_public_key=excluded.peer_public_key,
         last_message_preview=excluded.last_message_preview,
         last_message_at=excluded.last_message_at,
         unread_count=excluded.unread_count`,
      [
        chat.chatId,
        chat.peerUserId,
        chat.peerPhoneNumber,
        chat.peerPublicKey,
        chat.lastMessagePreview ?? null,
        chat.lastMessageAt ?? null,
        chat.unreadCount,
      ],
    );
  },

  async listChats(): Promise<Chat[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<{
      chat_id: string;
      peer_user_id: string;
      peer_phone_number: string;
      peer_public_key: string;
      last_message_preview: string | null;
      last_message_at: number | null;
      unread_count: number;
    }>(`SELECT * FROM chats ORDER BY COALESCE(last_message_at, 0) DESC`);
    return rows.map((r) => ({
      chatId: r.chat_id,
      peerUserId: r.peer_user_id,
      peerPhoneNumber: r.peer_phone_number,
      peerPublicKey: r.peer_public_key,
      lastMessagePreview: r.last_message_preview ?? undefined,
      lastMessageAt: r.last_message_at ?? undefined,
      unreadCount: r.unread_count,
    }));
  },

  async getChat(chatId: string): Promise<Chat | null> {
    const db = await getDb();
    const r = await db.getFirstAsync<{
      chat_id: string;
      peer_user_id: string;
      peer_phone_number: string;
      peer_public_key: string;
      last_message_preview: string | null;
      last_message_at: number | null;
      unread_count: number;
    }>(`SELECT * FROM chats WHERE chat_id = ?`, [chatId]);
    if (!r) return null;
    return {
      chatId: r.chat_id,
      peerUserId: r.peer_user_id,
      peerPhoneNumber: r.peer_phone_number,
      peerPublicKey: r.peer_public_key,
      lastMessagePreview: r.last_message_preview ?? undefined,
      lastMessageAt: r.last_message_at ?? undefined,
      unreadCount: r.unread_count,
    };
  },

  async insertMessage(message: Message): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT OR IGNORE INTO messages(message_id, packet_id, chat_id, sender_user_id, body, state, transport, created_at, delivered_at, read_at, retry_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        message.messageId,
        message.packetId,
        message.chatId,
        message.senderUserId,
        message.body,
        message.state,
        message.transport,
        message.createdAt,
        message.deliveredAt ?? null,
        message.readAt ?? null,
        message.retryCount,
      ],
    );
  },

  async updateMessageState(
    packetId: string,
    state: MessageState,
    extra?: { transport?: TransportType; deliveredAt?: number; readAt?: number; retryCount?: number },
  ): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE messages SET
         state = ?,
         transport = COALESCE(?, transport),
         delivered_at = COALESCE(?, delivered_at),
         read_at = COALESCE(?, read_at),
         retry_count = COALESCE(?, retry_count)
       WHERE packet_id = ?`,
      [
        state,
        extra?.transport ?? null,
        extra?.deliveredAt ?? null,
        extra?.readAt ?? null,
        extra?.retryCount ?? null,
        packetId,
      ],
    );
  },

  async listMessages(chatId: string, limit = 50, beforeTs?: number): Promise<Message[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<{
      message_id: string;
      packet_id: string;
      chat_id: string;
      sender_user_id: string;
      body: string;
      state: MessageState;
      transport: TransportType;
      created_at: number;
      delivered_at: number | null;
      read_at: number | null;
      retry_count: number;
    }>(
      beforeTs
        ? `SELECT * FROM messages WHERE chat_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?`
        : `SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at DESC LIMIT ?`,
      beforeTs ? [chatId, beforeTs, limit] : [chatId, limit],
    );
    return rows.map((r) => ({
      messageId: r.message_id,
      packetId: r.packet_id,
      chatId: r.chat_id,
      senderUserId: r.sender_user_id,
      body: r.body,
      state: r.state,
      transport: r.transport,
      createdAt: r.created_at,
      deliveredAt: r.delivered_at ?? undefined,
      readAt: r.read_at ?? undefined,
      retryCount: r.retry_count,
    }));
  },

  async markChatRead(chatId: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(`UPDATE chats SET unread_count = 0 WHERE chat_id = ?`, [chatId]);
  },
};
