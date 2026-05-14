/**
 * Re-export shared protocol types so mobile code never reaches across the
 * package boundary directly.
 */
export * from '@apm/shared';

export type RootStackParamList = {
  Welcome: undefined;
  PhoneNumber: undefined;
  OtpVerification: { phoneNumber: string };
  ChatList: undefined;
  Chat: { chatId: string; peerPhoneNumber: string };
  Settings: undefined;
  NewChat: undefined;
};
