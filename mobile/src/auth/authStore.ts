/**
 * Authentication store + flow (TRD §5.1).
 *
 * Flow:
 *   1. user enters phone number → POST /api/auth/request-otp
 *   2. user enters OTP → encryption.ensureIdentity() generates device key
 *      pair (private stays in Secure Enclave / Keystore)
 *   3. POST /api/auth/verify-otp { phone, code, deviceId, devicePublicKey }
 *   4. session + refresh tokens stored in secure storage
 */

import { create } from 'zustand';
import type {
  PublicDevice,
  RequestOtpResponse,
  VerifyOtpResponse,
} from '@apm/shared';
import { api } from '@/services/apiClient';
import { SECURE_KEYS, secureStore } from '@/storage/secureStore';
import { encryptionService } from '@/encryption';
import { newId } from '@/utils/id';
import { log } from '@/utils/logger';

export interface AuthState {
  status: 'unknown' | 'unauthenticated' | 'authenticating' | 'authenticated';
  userId: string | null;
  deviceId: string | null;
  phoneNumber: string | null;
  devices: PublicDevice[];
  pendingPhoneNumber: string | null;
  /** When backend echoes the dev OTP, surface it in the UI for testing. */
  devOtp: string | null;
  error: string | null;
}

interface AuthActions {
  hydrate(): Promise<void>;
  requestOtp(phoneNumber: string): Promise<void>;
  verifyOtp(code: string, pushToken?: string): Promise<void>;
  signOut(): Promise<void>;
}

export const useAuthStore = create<AuthState & AuthActions>((set, get) => ({
  status: 'unknown',
  userId: null,
  deviceId: null,
  phoneNumber: null,
  devices: [],
  pendingPhoneNumber: null,
  devOtp: null,
  error: null,

  async hydrate() {
    const [deviceId, token] = await Promise.all([
      secureStore.get(SECURE_KEYS.deviceId),
      secureStore.get(SECURE_KEYS.sessionToken),
    ]);
    if (deviceId && token) {
      set({ status: 'authenticated', deviceId });
    } else {
      set({ status: 'unauthenticated' });
    }
  },

  async requestOtp(phoneNumber: string) {
    set({ status: 'authenticating', error: null, pendingPhoneNumber: phoneNumber, devOtp: null });
    try {
      const r = await api.post<RequestOtpResponse>('/api/auth/request-otp', { phoneNumber });
      set({ devOtp: r.devOtp ?? null });
    } catch (err) {
      log.error('auth', 'request-otp failed', { phoneNumber: '<redacted>' });
      set({ status: 'unauthenticated', error: 'Could not send code. Try again.' });
      throw err;
    }
  },

  async verifyOtp(code: string, pushToken?: string) {
    const phone = get().pendingPhoneNumber;
    if (!phone) {
      set({ error: 'Phone number missing.' });
      throw new Error('no_pending_phone');
    }
    set({ error: null });
    let deviceId = await secureStore.get(SECURE_KEYS.deviceId);
    if (!deviceId) {
      deviceId = newId();
      await secureStore.set(SECURE_KEYS.deviceId, deviceId);
    }
    const { publicKey } = await encryptionService.ensureIdentity();
    try {
      const r = await api.post<VerifyOtpResponse>('/api/auth/verify-otp', {
        phoneNumber: phone,
        code,
        devicePublicKey: publicKey,
        deviceId,
        pushToken,
      });
      await Promise.all([
        secureStore.set(SECURE_KEYS.sessionToken, r.sessionToken),
        secureStore.set(SECURE_KEYS.refreshToken, r.refreshToken),
      ]);
      set({
        status: 'authenticated',
        userId: r.userId,
        deviceId,
        phoneNumber: phone,
        devices: r.devices,
        pendingPhoneNumber: null,
        devOtp: null,
      });
    } catch (err) {
      log.warn('auth', 'verify-otp failed');
      set({ error: 'Invalid or expired code.' });
      throw err;
    }
  },

  async signOut() {
    await Promise.all([
      secureStore.delete(SECURE_KEYS.sessionToken),
      secureStore.delete(SECURE_KEYS.refreshToken),
    ]);
    set({
      status: 'unauthenticated',
      userId: null,
      phoneNumber: null,
      devices: [],
      pendingPhoneNumber: null,
      devOtp: null,
      error: null,
    });
  },
}));
