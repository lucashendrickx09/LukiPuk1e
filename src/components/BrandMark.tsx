import React from 'react';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '@/theme';

/**
 * The Stockpile mark, the same drawing as the app icon: Fehu, the rune for
 * wealth, cut in gold against the northern lights. Its two arms point up and
 * to the right.
 *
 * Coordinates are on the icon's 1024 grid (assets/images/icon-source.svg).
 * Each cut has a lit facet and a shaded one, which is what makes it look carved.
 */
const SHADE = [
  'M408 474L439.7 509.8L683.9 293.5L688 226Z',
  'M408 672L439.7 707.8L683.9 491.5L688 424Z',
  'M408 190L460 242L460 782L408 834Z',
];
const LIT = [
  'M408 474L376.3 438.2L620.5 221.9L688 226Z',
  'M408 672L376.3 636.2L620.5 419.9L688 424Z',
  'M408 190L356 242L356 782L408 834Z',
];

export function BrandMark({ size = 32 }: { size?: number }) {
  const id = `brandmark${size}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Defs>
        <RadialGradient id={`${id}-green`} cx="12%" cy="38%" r="52%">
          <Stop offset="0" stopColor="#2FA377" stopOpacity={0.6} />
          <Stop offset="1" stopColor="#2FA377" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${id}-blue`} cx="74%" cy="8%" r="58%">
          <Stop offset="0" stopColor="#3F7FA8" stopOpacity={0.65} />
          <Stop offset="1" stopColor="#3F7FA8" stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={`${id}-lit`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFEDBE" />
          <Stop offset="1" stopColor="#FFC95C" />
        </LinearGradient>
        <LinearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#E0A038" />
          <Stop offset="1" stopColor="#A96E1C" />
        </LinearGradient>
      </Defs>
      <Rect x={12} y={12} width={1000} height={1000} rx={224} fill={colors.bg} />
      <Rect x={12} y={12} width={1000} height={1000} rx={224} fill={`url(#${id}-green)`} />
      <Rect
        x={12}
        y={12}
        width={1000}
        height={1000}
        rx={224}
        fill={`url(#${id}-blue)`}
        stroke={colors.border}
        strokeWidth={24}
      />
      <G transform="translate(512 512) scale(1.16) translate(-525 -512)">
        {SHADE.map((d) => (
          <Path key={d} d={d} fill={`url(#${id}-shade)`} />
        ))}
        {LIT.map((d) => (
          <Path key={d} d={d} fill={`url(#${id}-lit)`} />
        ))}
      </G>
    </Svg>
  );
}
