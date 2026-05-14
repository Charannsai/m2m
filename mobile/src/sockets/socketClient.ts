/**
 * Persistent WebSocket client (TRD §6 Internet Transport, §6.3 Socket Layer).
 *
 *  - Heartbeat (ping/pong every 25s)
 *  - Exponential backoff on reconnect
 *  - Connection-state and message events for the rest of the app
 */

import type { ClientFrame, ServerFrame } from '@apm/shared';
import { config } from '@/utils/config';
import { SECURE_KEYS, secureStore } from '@/storage/secureStore';
import { connectivity } from '@/services/connectivity';
import { log } from '@/utils/logger';

type FrameListener = (frame: ServerFrame) => void;
type StateListener = (state: SocketState) => void;

export type SocketState = 'disconnected' | 'connecting' | 'connected';

const HEARTBEAT_MS = 25_000;
const MAX_BACKOFF_MS = 30_000;

class SocketClient {
  private ws: WebSocket | null = null;
  private state: SocketState = 'disconnected';
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoff = 1_000;
  private frameListeners = new Set<FrameListener>();
  private stateListeners = new Set<StateListener>();
  private currentUserId: string | null = null;
  private currentDeviceId: string | null = null;
  private wantConnected = false;

  async connect(opts: { userId: string; deviceId: string }): Promise<void> {
    this.currentUserId = opts.userId;
    this.currentDeviceId = opts.deviceId;
    this.wantConnected = true;
    this.openSocket();
  }

  disconnect(): void {
    this.wantConnected = false;
    this.clearReconnect();
    this.clearHeartbeat();
    this.ws?.close(1000, 'client_disconnect');
    this.ws = null;
    this.setState('disconnected');
  }

  send(frame: ClientFrame): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(frame));
      return true;
    } catch (err) {
      log.warn('socket', 'send failed', { err: String(err) });
      return false;
    }
  }

  onFrame(fn: FrameListener): () => void {
    this.frameListeners.add(fn);
    return () => this.frameListeners.delete(fn);
  }

  onState(fn: StateListener): () => void {
    this.stateListeners.add(fn);
    fn(this.state);
    return () => this.stateListeners.delete(fn);
  }

  private async openSocket(): Promise<void> {
    if (!this.wantConnected) return;
    this.clearReconnect();
    this.setState('connecting');
    const token = await secureStore.get(SECURE_KEYS.sessionToken);
    if (!token || !this.currentUserId || !this.currentDeviceId) {
      log.warn('socket', 'cannot connect — missing credentials');
      this.setState('disconnected');
      return;
    }
    const ws = new WebSocket(config.relayWsUrl);
    this.ws = ws;
    ws.onopen = () => {
      log.info('socket', 'open');
      this.send({
        type: 'hello',
        deviceId: this.currentDeviceId!,
        userId: this.currentUserId!,
        token,
      });
      this.backoff = 1_000;
      this.setState('connected');
      this.startHeartbeat();
    };
    ws.onmessage = (event) => {
      let frame: ServerFrame;
      try {
        frame = JSON.parse(event.data as string) as ServerFrame;
      } catch {
        log.warn('socket', 'bad frame');
        return;
      }
      this.frameListeners.forEach((fn) => fn(frame));
    };
    ws.onerror = () => {
      log.warn('socket', 'error');
    };
    ws.onclose = (ev) => {
      log.info('socket', 'closed', { code: ev.code });
      this.clearHeartbeat();
      this.setState('disconnected');
      if (this.wantConnected) this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    this.clearReconnect();
    const delay = Math.min(this.backoff, MAX_BACKOFF_MS);
    this.reconnectTimer = setTimeout(() => this.openSocket(), delay);
    this.backoff = Math.min(this.backoff * 2, MAX_BACKOFF_MS);
  }

  private clearReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private startHeartbeat(): void {
    this.clearHeartbeat();
    this.heartbeat = setInterval(() => {
      this.send({ type: 'ping', t: Date.now() });
    }, HEARTBEAT_MS);
  }

  private clearHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  private setState(s: SocketState): void {
    if (this.state === s) return;
    this.state = s;
    connectivity.setSocketHealthy(s === 'connected');
    this.stateListeners.forEach((fn) => fn(s));
  }
}

export const socketClient = new SocketClient();
