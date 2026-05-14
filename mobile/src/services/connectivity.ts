/**
 * Connectivity monitoring (TRD §17).
 *
 * Continuously observes:
 *   - internet availability (NetInfo)
 *   - SMS capability (expo-sms)
 *   - socket health (set by SocketClient)
 *
 * Emits transport-state changes for the Transport Manager.
 */

import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import * as SMS from 'expo-sms';
import type { TransportState } from '@apm/shared';
import { log } from '@/utils/logger';

type Listener = (state: ConnectivitySnapshot) => void;

export interface ConnectivitySnapshot {
  internetReachable: boolean;
  smsCapable: boolean;
  socketHealthy: boolean;
  transportState: TransportState;
}

class ConnectivityMonitor {
  private listeners = new Set<Listener>();
  private snapshot: ConnectivitySnapshot = {
    internetReachable: true,
    smsCapable: false,
    socketHealthy: false,
    transportState: 'connecting',
  };
  private unsubscribeNet?: () => void;

  async start(): Promise<void> {
    this.snapshot.smsCapable = await SMS.isAvailableAsync().catch(() => false);
    this.unsubscribeNet = NetInfo.addEventListener((s) => this.onNet(s));
    const initial = await NetInfo.fetch();
    this.onNet(initial);
  }

  stop(): void {
    this.unsubscribeNet?.();
    this.unsubscribeNet = undefined;
  }

  setSocketHealthy(ok: boolean): void {
    if (this.snapshot.socketHealthy === ok) return;
    this.snapshot = { ...this.snapshot, socketHealthy: ok };
    this.recomputeAndEmit();
  }

  current(): ConnectivitySnapshot {
    return this.snapshot;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.snapshot);
    return () => this.listeners.delete(fn);
  }

  private onNet(s: NetInfoState): void {
    const reachable = Boolean(s.isConnected && s.isInternetReachable !== false);
    if (reachable !== this.snapshot.internetReachable) {
      log.info('connectivity', 'internet', { reachable: reachable ? 'yes' : 'no' });
    }
    this.snapshot = { ...this.snapshot, internetReachable: reachable };
    this.recomputeAndEmit();
  }

  private recomputeAndEmit(): void {
    const { internetReachable, smsCapable, socketHealthy } = this.snapshot;
    let transportState: TransportState;
    if (internetReachable && socketHealthy) transportState = 'connected';
    else if (internetReachable) transportState = 'connecting';
    else if (smsCapable) transportState = 'sms_fallback';
    else transportState = 'offline';
    this.snapshot = { ...this.snapshot, transportState };
    this.listeners.forEach((fn) => fn(this.snapshot));
  }
}

export const connectivity = new ConnectivityMonitor();
