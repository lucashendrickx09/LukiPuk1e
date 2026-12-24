import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { RuneGlyph } from '@/components/Rune';
import { RUNES } from '@/lib/runes';
import { colors } from '@/theme';

/** One round key: a rune where the number would be. Only screen readers get its name. */
function Key({
  index,
  size,
  presses,
  onPress,
  keyRef,
  glyphRef,
}: {
  index: number;
  size: number;
  /** Goes up each time this key is used, however it was: touch, mouse or keyboard. */
  presses: number;
  onPress: (index: number) => void;
  keyRef: (v: View | null) => void;
  glyphRef: (v: View | null) => void;
}) {
  const lit = useSharedValue(0);
  useEffect(() => {
    if (presses > 0) lit.set(withSequence(withTiming(1, { duration: 40 }), withTiming(0, { duration: 420 })));
  }, [presses, lit]);
  const glow = useAnimatedStyle(() => ({ opacity: lit.get() }));

  // Fast typing puts a second thumb down before the first one lifts, and
  // React Native's press system follows one touch at a time, so it would drop
  // that rune. On the web the key acts on the touch itself; the press that
  // follows it is then ignored. Keyboards and screen readers only send the press.
  const touchedAt = useRef(0);
  const web = Platform.OS === 'web';

  const rune = RUNES[index];
  const glyph = size * 0.46;
  return (
    <Pressable
      ref={keyRef}
      accessibilityRole="button"
      accessibilityLabel={rune.name}
      onPointerDown={
        web
          ? (e) => {
              if (e.nativeEvent.button > 0) return;
              touchedAt.current = Date.now();
              onPress(index);
            }
          : undefined
      }
      onPointerUp={web ? () => (touchedAt.current = Date.now()) : undefined}
      onPress={() => {
        if (Date.now() - touchedAt.current > 350) onPress(index);
      }}
      style={(s) => [
        styles.key,
        { width: size, height: size, borderRadius: size / 2 },
        (s as { hovered?: boolean }).hovered && styles.keyHover,
      ]}>
      <Animated.View style={[styles.keyLit, { borderRadius: size / 2 }, glow]} />
      <View ref={glyphRef} collapsable={false}>
        <RuneGlyph index={index} size={glyph} color={colors.text} />
        <Animated.View style={[StyleSheet.absoluteFill, glow]}>
          <RuneGlyph index={index} size={glyph} color={colors.gold} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** The classic 3 × 4 number pad: 1–9, then 0 between two corner buttons. */
export function RuneKeypad({
  size,
  presses,
  disabled,
  onPress,
  left,
  right,
  keyRefs,
  glyphRefs,
}: {
  size: number;
  presses: readonly number[];
  disabled: boolean;
  onPress: (index: number) => void;
  left: React.ReactNode;
  right: React.ReactNode;
  keyRefs: React.RefObject<(View | null)[]>;
  glyphRefs: React.RefObject<(View | null)[]>;
}) {
  const key = (index: number) => (
    <Key
      key={index}
      index={index}
      size={size}
      presses={presses[index]}
      onPress={onPress}
      keyRef={(v) => {
        keyRefs.current[index] = v;
      }}
      glyphRef={(v) => {
        glyphRefs.current[index] = v;
      }}
    />
  );
  const corner = (child: React.ReactNode) => <View style={[styles.corner, { width: size, height: size }]}>{child}</View>;
  const row = [styles.row, { gap: size * 0.32 }];
  return (
    <View style={[{ gap: size * 0.2 }, disabled && { opacity: 0.35 }]}>
      {[0, 3, 6].map((from) => (
        <View key={from} style={row}>
          {[from, from + 1, from + 2].map(key)}
        </View>
      ))}
      <View style={row}>
        {corner(left)}
        {key(9)}
        {corner(right)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center' },
  corner: { alignItems: 'center', justifyContent: 'center' },
  key: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(230, 237, 243, 0.09)' },
  keyHover: { backgroundColor: 'rgba(230, 237, 243, 0.14)' },
  keyLit: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255, 201, 92, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 201, 92, 0.6)',
  },
});
