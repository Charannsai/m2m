import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Button } from '@/components';
import { colors, spacing, type } from '@/utils/theme';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Welcome'>;

export function WelcomeScreen({ navigation }: Props) {
  return (
    <Screen padded>
      <View style={styles.hero}>
        <View style={styles.glyph} />
        <Text style={type.h1}>Private messaging</Text>
        <Text style={[type.h1, { color: colors.primary }]}>built for unreliable networks.</Text>
        <Text style={[type.body, styles.tagline]}>
          End-to-end encrypted, with adaptive transport switching that keeps your messages
          moving — over the internet, SMS, or offline queue.
        </Text>
      </View>
      <View style={styles.actions}>
        <Button label="Continue with phone" onPress={() => navigation.navigate('PhoneNumber')} />
        <Text style={[type.small, styles.fine]}>
          We use your phone number as your identity. Your private encryption key is generated
          on this device and never leaves it.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, justifyContent: 'center', gap: spacing.md },
  glyph: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.primaryMuted,
    marginBottom: spacing.lg,
  },
  tagline: { color: colors.textMuted, marginTop: spacing.lg },
  actions: { paddingBottom: spacing.xl, gap: spacing.md },
  fine: { textAlign: 'center' },
});
