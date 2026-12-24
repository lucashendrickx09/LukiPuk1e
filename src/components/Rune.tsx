import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { RUNE_H, RUNE_W, RUNES, TITLE_RUNES } from '@/lib/runes';
import { colors, spacing } from '@/theme';

// Every rune outside the passcode pad is decoration: small, quiet, and hidden
// from screen readers. None of them is ever labelled with its name.

/** One rune, drawn as strokes. */
export function RuneGlyph({ index, size, color }: { index: number; size: number; color: string }) {
  return (
    <Svg width={(size * RUNE_W) / RUNE_H} height={size} viewBox={`0 0 ${RUNE_W} ${RUNE_H}`}>
      <Path
        d={RUNES[index].path}
        fill="none"
        stroke={color}
        strokeWidth={2.3}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}

/** The rune that stands in front of a tab's title. Nothing for other titles. */
export function TitleRune({ title, size = 25 }: { title: string; size?: number }) {
  const index = TITLE_RUNES[title];
  if (index === undefined) return null;
  return (
    <View aria-hidden testID="title-rune">
      <RuneGlyph index={index} size={size} color={colors.accent} />
    </View>
  );
}

/** Ten runes in a circle, the first `lit` of them in gold. */
export function RuneRing({ size, lit = 0 }: { size: number; lit?: number }) {
  const r = size / 2;
  const h = size * 0.13;
  const k = h / RUNE_H;
  return (
    <View aria-hidden testID="rune-ring">
      <Svg width={size} height={size}>
        <Circle cx={r} cy={r} r={r - 0.5} fill="none" stroke={colors.accent} strokeOpacity={0.16} />
        <Circle cx={r} cy={r} r={r - h * 1.7} fill="none" stroke={colors.accent} strokeOpacity={0.16} />
        {RUNES.map((rune, i) => (
          <G
            key={rune.digit}
            transform={`rotate(${i * 36} ${r} ${r}) translate(${r - (RUNE_W / 2) * k} ${h * 0.35}) scale(${k})`}>
            <Path
              d={rune.path}
              fill="none"
              stroke={i < lit ? colors.accent : colors.faint}
              strokeOpacity={i < lit ? 1 : 0.4}
              strokeWidth={2.6}
            />
          </G>
        ))}
      </Svg>
    </View>
  );
}

/**
 * A quiet close to a tab, like the inscription along the foot of a runestone:
 * the first six runes, whose sounds give the alphabet its name.
 */
export function EndMark() {
  return (
    <View aria-hidden testID="end-mark" style={styles.end}>
      <View style={styles.endLine} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <RuneGlyph key={i} index={i} size={14} color={colors.accent} />
      ))}
      <View style={styles.endLine} />
    </View>
  );
}

const styles = StyleSheet.create({
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    opacity: 0.45,
    marginTop: 36,
    marginBottom: spacing.sm,
  },
  endLine: { width: 48, height: StyleSheet.hairlineWidth, marginHorizontal: 5, backgroundColor: colors.accent },
});
