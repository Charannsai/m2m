import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;

export const config = {
  apiBaseUrl:
    process.env.EXPO_PUBLIC_API_BASE_URL || extra.apiBaseUrl || 'http://localhost:3000',
  relayWsUrl:
    process.env.EXPO_PUBLIC_RELAY_WS_URL || extra.relayWsUrl || 'ws://localhost:4000',
};
