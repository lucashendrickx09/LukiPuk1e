import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

/** Native: a full-screen view over the navigator. See LockLayer.web.tsx. */
export function LockLayer({ through, children }: { through: boolean; children: React.ReactNode }) {
  return (
    <View
      accessibilityViewIsModal
      pointerEvents={through ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, { zIndex: 1000 }, !through && { backgroundColor: colors.bg }]}>
      {children}
    </View>
  );
}

/** Uncover the page once it is known what to show. Only the web has a cover. */
export function dropBootCover() {}
