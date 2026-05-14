import React, { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/utils/theme';

interface Props {
  children: ReactNode;
  padded?: boolean;
  style?: ViewStyle;
  noKeyboardAvoid?: boolean;
}

export function Screen({ children, padded = true, style, noKeyboardAvoid }: Props) {
  const content = (
    <View style={[styles.root, padded && styles.padded, style]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {noKeyboardAvoid ? content : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          {content}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  root: { flex: 1 },
  padded: { paddingHorizontal: spacing.lg },
});
