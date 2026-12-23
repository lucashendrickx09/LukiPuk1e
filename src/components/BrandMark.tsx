import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '@/theme';

/**
 * The Stockpile mark — the same drawing as the app icon (three rising bars and
 * an upward trend line), so the sidebar matches the home-screen icon.
 *
 * Coordinates are on the icon's 1024 grid, placed the way the icon places them
 * (scaled 0.9 about the mark's centre). At sidebar size the strokes are drawn a
 * little heavier than the icon's so they don't vanish.
 */
const S = 0.9;
const px = (x: number) => 512 + S * (x - 512);
const py = (y: number) => 530 + S * (y - 432);

const BASE = 760;
const W = 150;
const BARS = [
  { x: 231, h: 250 },
  { x: 437, h: 380 },
  { x: 643, h: 520 },
].map((b) => ({ x: px(b.x), y: py(BASE - b.h), w: W * S, h: b.h * S }));
const TREND = BARS.map((b) => [b.x + b.w / 2, b.y - 82 * S] as const);
const TREND_PATH = `M ${TREND.map(([x, y]) => `${x} ${y}`).join(' L ')}`;
const END = TREND[TREND.length - 1];

export function BrandMark({ size = 32 }: { size?: number }) {
  const id = `brandmark${size}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Defs>
        <RadialGradient id={`${id}-bg`} cx="50%" cy="34%" r="70%">
          <Stop offset="0" stopColor="#18263A" />
          <Stop offset="1" stopColor={colors.bg} />
        </RadialGradient>
        <LinearGradient id={`${id}-bar`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#8CC8FF" />
          <Stop offset="0.55" stopColor={colors.blue} />
          <Stop offset="1" stopColor="#2F7FE0" />
        </LinearGradient>
      </Defs>
      <Rect x={12} y={12} width={1000} height={1000} rx={224} fill={`url(#${id}-bg)`} stroke={colors.border} strokeWidth={24} />
      {BARS.map((b) => (
        <Rect key={b.x} x={b.x} y={b.y} width={b.w} height={b.h} rx={34} fill={`url(#${id}-bar)`} />
      ))}
      <Path d={TREND_PATH} fill="none" stroke={colors.green} strokeWidth={44} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={END[0]} cy={END[1]} r={36} fill={colors.green} />
    </Svg>
  );
}
