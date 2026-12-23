import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  LayoutChangeEvent,
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, spacing } from '@/theme';

// Expanding a graph to fill the window (the web layout). The modal measures
// the space it has and hands it to the graph, which draws at that size rather
// than being scaled up. Esc, the close button or a click outside closes it.

export interface ExpandSize {
  width: number;
  height: number;
  /** Close the expanded view, e.g. before following a link out of it. */
  close: () => void;
}

/** The small "expand" button that sits in a graph's corner. */
export function ExpandButton({
  onPress,
  label = 'Expand chart',
  style,
}: {
  onPress: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(s) => [styles.btn, (s as { hovered?: boolean }).hovered && styles.btnHover, style]}>
      {(s) => (
        <>
          <Ionicons name="expand" size={14} color={(s as { hovered?: boolean }).hovered ? colors.text : colors.muted} />
          <Text style={[styles.btnTxt, (s as { hovered?: boolean }).hovered && { color: colors.text }]}>Expand</Text>
        </>
      )}
    </Pressable>
  );
}

export function ExpandModal({
  visible,
  onClose,
  title,
  subtitle,
  right,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: (size: ExpandSize) => React.ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const gap = width < 700 ? 8 : 28;
  const [body, setBody] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    const h = Math.floor(e.nativeEvent.layout.height);
    if (!body || body.w !== w || body.h !== h) setBody({ w, h });
  };
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {/* A click outside the panel closes it. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        <View
          accessibilityViewIsModal
          style={[styles.panel, { width: Math.min(1480, width - gap * 2), height: height - gap * 2 }]}>
          <View style={styles.head}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {title ? (
                <Text style={styles.title} numberOfLines={1}>
                  {title}
                </Text>
              ) : null}
              {subtitle ? (
                <Text style={styles.sub} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {right}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close expanded view"
              style={(s) => [styles.close, (s as { hovered?: boolean }).hovered && styles.btnHover]}>
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.body}>
            <View style={{ flex: 1, minHeight: 0 }} onLayout={onLayout}>
              {body ? children({ width: body.w, height: body.h, close: onClose }) : null}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  btnHover: { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
  btnTxt: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(3,5,8,0.78)',
  },
  panel: {
    backgroundColor: colors.bg,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  sub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  body: { flex: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, minHeight: 0 },
});
