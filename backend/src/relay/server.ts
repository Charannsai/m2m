/**
 * Realtime relay (TRD §6 Internet Transport, §11 Relay Service).
 *
 * Standalone Node process. Holds persistent WebSockets, routes ciphertext
 * between devices, and falls back to enqueueing if the recipient is offline.
 *
 * Run: `npm run relay` (port = env.RELAY_PORT, default 4000)
 */

/* eslint-disable no-console */
import { WebSocket, WebSocketServer } from 'ws';
import { randomUUID } from 'crypto';
import { env } from '@/lib/env';
import { verifySession } from '@/lib/session';
import { enqueue, fetchPending, markDelivered } from '@/lib/relay/queue';
import { adminClient } from '@/lib/supabase';
import { dispatchPush } from '@/lib/push';
import type { ClientFrame, ServerFrame, EncryptedPacket } from '@apm/shared';

interface Connection {
  ws: WebSocket;
  deviceId: string;
  userId: string;
  sessionId: string;
  lastPing: number;
}

const connsByDevice = new Map<string, Connection>();
const connsByUser = new Map<string, Set<string>>(); // user -> deviceIds

function send(ws: WebSocket, frame: ServerFrame): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
}

function attachUserDevice(userId: string, deviceId: string): void {
  let set = connsByUser.get(userId);
  if (!set) {
    set = new Set();
    connsByUser.set(userId, set);
  }
  set.add(deviceId);
}

function detachUserDevice(userId: string, deviceId: string): void {
  const set = connsByUser.get(userId);
  if (!set) return;
  set.delete(deviceId);
  if (set.size === 0) connsByUser.delete(userId);
}

async function broadcastPresence(userId: string, online: boolean): Promise<void> {
  // TRD §15: throttle aggressively. For MVP we simply update DB + announce.
  await adminClient()
    .from('presence')
    .upsert({ user_id: userId, online, last_seen: new Date().toISOString() });
  // Tell everyone who shares a chat... for MVP we naively broadcast to all conns.
  const frame: ServerFrame = { type: 'presence', userId, online, lastSeen: Date.now() };
  for (const c of connsByDevice.values()) send(c.ws, frame);
}

async function deliverPacket(packet: EncryptedPacket): Promise<'forwarded' | 'queued'> {
  const target = connsByDevice.get(packet.recipientDeviceId);
  if (target) {
    send(target.ws, { type: 'deliver', packet });
    return 'forwarded';
  }
  // Recipient offline: persist encrypted blob for later, dispatch push (§12).
  await enqueue(packet);
  const { data: device } = await adminClient()
    .from('devices')
    .select('push_token')
    .eq('device_id', packet.recipientDeviceId)
    .maybeSingle();
  if (device?.push_token) {
    await dispatchPush({
      pushToken: device.push_token,
      payload: { type: 'new_message', chatId: packet.chatId },
    });
  }
  return 'queued';
}

async function flushPending(conn: Connection): Promise<void> {
  const packets = await fetchPending(conn.deviceId);
  for (const p of packets) {
    send(conn.ws, { type: 'deliver', packet: p });
  }
}

async function handleHello(ws: WebSocket, frame: Extract<ClientFrame, { type: 'hello' }>): Promise<Connection | null> {
  const claims = verifySession(frame.token);
  if (!claims || claims.userId !== frame.userId || claims.deviceId !== frame.deviceId) {
    send(ws, { type: 'error', code: 'unauthorized', message: 'invalid session token' });
    ws.close(4001, 'unauthorized');
    return null;
  }
  const conn: Connection = {
    ws,
    deviceId: frame.deviceId,
    userId: frame.userId,
    sessionId: randomUUID(),
    lastPing: Date.now(),
  };
  // Single session per device — kick the previous.
  const existing = connsByDevice.get(conn.deviceId);
  if (existing && existing.ws !== ws) {
    send(existing.ws, { type: 'error', code: 'replaced', message: 'another session opened' });
    existing.ws.close(4002, 'replaced');
  }
  connsByDevice.set(conn.deviceId, conn);
  attachUserDevice(conn.userId, conn.deviceId);
  send(ws, { type: 'welcome', deviceId: conn.deviceId, sessionId: conn.sessionId });
  await broadcastPresence(conn.userId, true);
  await flushPending(conn);
  return conn;
}

async function handleFrame(conn: Connection, frame: ClientFrame): Promise<void> {
  switch (frame.type) {
    case 'ping':
      conn.lastPing = Date.now();
      send(conn.ws, { type: 'pong', t: Date.now() });
      return;
    case 'send': {
      const status = await deliverPacket(frame.packet);
      send(conn.ws, {
        type: 'ack',
        packetId: frame.packet.packetId,
        state: status === 'forwarded' ? 'relayed' : 'queued',
      });
      return;
    }
    case 'ack': {
      // Recipient confirms delivery — mark in DB so we don't re-deliver.
      await markDelivered(frame.packetId);
      // Forward ack back to the original sender if they're online.
      const sender = await adminClient()
        .from('message_queue')
        .select('sender_device_id')
        .eq('packet_id', frame.packetId)
        .maybeSingle();
      const senderId = sender.data?.sender_device_id;
      if (senderId) {
        const senderConn = connsByDevice.get(senderId);
        if (senderConn) send(senderConn.ws, { type: 'ack', packetId: frame.packetId, state: frame.state });
      }
      return;
    }
    case 'typing': {
      // Broadcast typing to recipient(s) sharing this chat. For MVP we
      // just relay to all conns of the same user pair — chat membership
      // resolution is the client's job (it knows the chat id).
      const frameOut: ServerFrame = {
        type: 'typing',
        chatId: frame.chatId,
        userId: conn.userId,
        isTyping: frame.isTyping,
      };
      for (const c of connsByDevice.values()) {
        if (c.deviceId !== conn.deviceId) send(c.ws, frameOut);
      }
      return;
    }
    case 'read':
      // Read receipts — best-effort forward.
      for (const c of connsByDevice.values()) {
        if (c.deviceId !== conn.deviceId) {
          send(c.ws, {
            type: 'ack',
            packetId: frame.upToPacketId,
            state: 'read',
          });
        }
      }
      return;
    case 'hello':
      // Already handled in onConnection.
      return;
  }
}

function setupHeartbeats(wss: WebSocketServer): void {
  // TRD §6.2 heartbeat / connection timeout detection.
  const INTERVAL = 30_000;
  const TIMEOUT = 90_000;
  setInterval(() => {
    const now = Date.now();
    for (const conn of connsByDevice.values()) {
      if (now - conn.lastPing > TIMEOUT) {
        conn.ws.close(4003, 'heartbeat_timeout');
      }
    }
  }, INTERVAL).unref();
}

function start(): void {
  const wss = new WebSocketServer({ port: env.relayPort });
  console.log(`[relay] listening on ws://0.0.0.0:${env.relayPort}`);
  setupHeartbeats(wss);

  wss.on('connection', (ws) => {
    let conn: Connection | null = null;
    ws.on('message', async (raw) => {
      let frame: ClientFrame;
      try {
        frame = JSON.parse(raw.toString()) as ClientFrame;
      } catch {
        send(ws, { type: 'error', code: 'bad_frame', message: 'invalid JSON' });
        return;
      }
      try {
        if (!conn) {
          if (frame.type !== 'hello') {
            send(ws, { type: 'error', code: 'expected_hello', message: 'send hello first' });
            ws.close(4000, 'expected_hello');
            return;
          }
          conn = await handleHello(ws, frame);
          return;
        }
        await handleFrame(conn, frame);
      } catch (err) {
        console.error('[relay] frame error', err);
        send(ws, { type: 'error', code: 'internal', message: 'unexpected server error' });
      }
    });
    ws.on('close', async () => {
      if (!conn) return;
      connsByDevice.delete(conn.deviceId);
      detachUserDevice(conn.userId, conn.deviceId);
      const stillOnline = connsByUser.has(conn.userId);
      if (!stillOnline) await broadcastPresence(conn.userId, false);
    });
    ws.on('error', (err) => console.warn('[relay] ws error', err.message));
  });
}

start();
