import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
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

// ---- Knotwork

const BRAID_H = 12;
/** Between two crossings. */
const BRAID_STEP = 13;

/**
 * Two strands plaited over and under each other, as on a carved doorpost.
 * Where a strand passes under, it is simply left out for a moment, so the
 * braid works on any background.
 */
function braidPath(length: number): string {
  const steps = Math.max(2, Math.round(length / BRAID_STEP));
  const step = length / steps;
  const mid = BRAID_H / 2;
  const amp = BRAID_H / 2 - 1.2;
  const gap = 2.7;
  let d = '';
  for (const strand of [0, 1]) {
    let pen = false;
    for (let x = 0; x <= length + 0.01; x += 0.8) {
      const k = Math.round(x / step);
      // At every other crossing it is the other strand's turn to go under.
      const under = (k + strand) % 2 === 0 && Math.abs(x - k * step) < gap && k > 0 && k < steps;
      if (under) {
        pen = false;
        continue;
      }
      const y = mid + (strand ? -1 : 1) * amp * Math.sin((x / step) * Math.PI);
      d += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      pen = true;
    }
  }
  return d;
}

/** A strip of knotwork, lying down or standing up. */
export function Braid({ length, vertical, opacity = 0.5 }: { length: number; vertical?: boolean; opacity?: number }) {
  if (length < 30) return null;
  const w = vertical ? BRAID_H : length;
  const h = vertical ? length : BRAID_H;
  return (
    <View aria-hidden testID="braid" style={{ width: w, height: h, opacity }}>
      <Svg width={w} height={h}>
        <G transform={vertical ? `translate(${BRAID_H} 0) rotate(90)` : undefined}>
          <Path d={braidPath(length)} fill="none" stroke={colors.accent} strokeWidth={1.5} strokeLinecap="round" />
        </G>
      </Svg>
    </View>
  );
}

/** The carved line after a section's title: a stroke that ends in a lozenge. */
export function HeadingLine() {
  return (
    <View aria-hidden testID="heading-line" style={styles.heading}>
      <View style={styles.headingStroke} />
      <View style={styles.lozenge} />
    </View>
  );
}

// ---- The foot of a page

const RIDGE_FAR = 'M0 78L26 62L44 68L78 36L96 50L118 40L150 64L176 52L204 26L226 46L244 38L282 66L306 54L336 30L360 52L378 46L400 60V96H0Z';
const RIDGE_NEAR = 'M0 88L34 74L58 82L92 60L124 84L158 78L186 88L226 86L262 72L292 84L326 62L352 78L376 70L400 82V96H0Z';
/** Snow on the three highest peaks. */
const SNOW = 'M78 36L70 44L76 43L80 47L85 42L89 44.500Z M204 26L195 35L201 34L205 38.500L210 33L215 36Z M336 30L328 38L334 37L338 41L343 36L347 40Z';

/**
 * How a tab ends: a fjord at night with a longship on the water, and the
 * first six runes beneath it, like the inscription along the foot of a
 * runestone (their sounds give the alphabet its name).
 */
export function EndMark() {
  return (
    <View aria-hidden testID="end-mark" style={styles.end}>
      <Svg width="100%" height={118} viewBox="0 0 400 118" preserveAspectRatio="xMidYMax meet">
        <Defs>
          <LinearGradient id="fjord-far" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#24404A" stopOpacity={0} />
            <Stop offset="0.22" stopColor="#24404A" stopOpacity={0.6} />
            <Stop offset="0.78" stopColor="#24404A" stopOpacity={0.6} />
            <Stop offset="1" stopColor="#24404A" stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id="fjord-near" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#14262E" stopOpacity={0} />
            <Stop offset="0.2" stopColor="#14262E" stopOpacity={1} />
            <Stop offset="0.8" stopColor="#14262E" stopOpacity={1} />
            <Stop offset="1" stopColor="#14262E" stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id="fjord-water" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.accent} stopOpacity={0} />
            <Stop offset="0.5" stopColor={colors.accent} stopOpacity={0.55} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={RIDGE_FAR} fill="url(#fjord-far)" />
        <Path d={SNOW} fill={colors.text} opacity={0.22} />
        <Path d={RIDGE_NEAR} fill="url(#fjord-near)" />
        <Rect x={0} y={95.5} width={400} height={1} fill="url(#fjord-water)" />
        <Rect x={90} y={104} width={220} height={0.8} fill="url(#fjord-water)" opacity={0.6} />
        <Rect x={140} y={111} width={120} height={0.7} fill="url(#fjord-water)" opacity={0.4} />
        {/* The longship: hull with curled stem and stern, shields, mast and striped sail. */}
        <G transform="translate(172 56)">
          <Path d="M28 4V34" stroke={colors.accent} strokeWidth={1.1} />
          <Path d="M13 7H43L41 27Q28 23 15 27Z" fill="#2A2416" stroke={colors.accent} strokeWidth={0.9} />
          <Path d="M20.500 7L21 25.200 M28 7V24.300 M35.500 7L35 25.200" stroke={colors.accent} strokeWidth={0.8} opacity={0.7} />
          <Path
            d="M1 20Q-1.500 16 1.500 14Q4.500 13 4 16.500Q3 20 5 26Q7 33 13 34H43Q49 33 51 26Q53 20 52 16.500Q51.500 13 54.500 14Q57.500 16 55 20Q54 26 52 32Q49 41 41 41H15Q7 41 4 32Q2 26 1 20Z"
            fill="#1A1710"
            stroke={colors.accent}
            strokeWidth={0.9}
          />
          {[14, 21, 28, 35, 42].map((x) => (
            <Circle key={x} cx={x} cy={35.5} r={2.3} fill="#2A2416" stroke={colors.accent} strokeWidth={0.8} />
          ))}
        </G>
      </Svg>
      <View style={styles.endRunes}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <RuneGlyph key={i} index={i} size={13} color={colors.accent} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  end: { alignItems: 'center', marginTop: 40, marginBottom: spacing.sm, opacity: 0.75 },
  endRunes: { flexDirection: 'row', gap: 8, marginTop: 10, opacity: 0.6 },
  heading: { flex: 1, minWidth: 24, flexDirection: 'row', alignItems: 'center', marginLeft: 2, opacity: 0.4 },
  headingStroke: { flex: 1, height: 1, backgroundColor: colors.accent, opacity: 0.45 },
  lozenge: { width: 6, height: 6, borderWidth: 1, borderColor: colors.accent, transform: [{ rotate: '45deg' }] },
});
