/**
 * Push notifications (TRD §12).
 *
 * Per §12.3: payloads contain MINIMAL metadata only. Never plaintext.
 * On receipt we wake the app, trigger pending fetch, and the realtime
 * service decrypts locally.
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from '@/services/apiClient';
import { log } from '@/utils/logger';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

export async function ensurePushToken(): Promise<string | null> {
  if (!Device.isDevice) {
    log.info('push', 'simulator — skipping push registration');
    return null;
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('messages', {
      name: 'Messages',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const tokenData = await Notifications.getDevicePushTokenAsync();
  const token = tokenData.data;
  try {
    await api.post('/api/devices/push-token', { pushToken: token }, { auth: true });
  } catch (err) {
    log.warn('push', 'failed to register token', { err: String(err) });
  }
  return token;
}
