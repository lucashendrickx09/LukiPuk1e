import React, { useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { ExpandButton, ExpandModal, ExpandSize } from '@/components/expand';
import { chartPalette, colors, plColor, radius, spacing, tabular } from '@/theme';
import { fmtMoney, fmtMoneySigned, fmtPct, MINUS } from '@/utils/format';

// Building blocks for the wide (web) dashboard.
//
// Every chart here is drawn from positions and live quotes alone. Price
// history is the one input the web build cannot rely on, so nothing on the
// dashboard goes blank when it is missing.

// ------------------------------------------------------------------ layout

/**
 * A row of tiles that share the width by `grow` and wrap onto a new line when
 * a tile would drop below its `basis`. Different grows per row is what makes
 * the grid read as a bento rather than a spreadsheet of identical boxes.
 */
export function BentoRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Tile({
  title,
  subtitle,
  right,
  grow = 1,
  basis = 260,
  minHeight,
  onPress,
  children,
  style,
  accent,
  expand,
  expandTitle,
  expandSubtitle,
  expandRight,
}: {
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  /**
   * Draws the tile's graph at the size of an expanded window. When given, an
   * "Expand" button sits in the tile's corner.
   */
  expand?: (size: ExpandSize) => React.ReactNode;
  /** Header of the expanded window; defaults to the tile's own. */
  expandTitle?: string;
  expandSubtitle?: string;
  /** Controls in the expanded header; defaults to `right`. Null for none. */
  expandRight?: React.ReactNode | null;
  grow?: number;
  /**
   * Narrowest the tile may get before the row wraps. Pass 'auto' (with
   * grow 0) for a tile stacked in a column, where flex runs vertically and a
   * numeric basis would become a minimum height.
   */
  basis?: number | 'auto';
  minHeight?: number;
  onPress?: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Tints the border, e.g. purple for research. */
  accent?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const body = (
    <>
      {title || right || expand ? (
        <View style={styles.tileHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {title ? (
              <Text style={styles.tileTitle} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            {subtitle ? (
              <Text style={styles.tileSub} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {right}
          {expand ? <ExpandButton onPress={() => setExpanded(true)} label={`Expand ${title ?? 'chart'}`} /> : null}
        </View>
      ) : null}
      {children}
      {expand ? (
        <ExpandModal
          visible={expanded}
          onClose={() => setExpanded(false)}
          title={expandTitle ?? title}
          subtitle={expandSubtitle ?? subtitle}
          right={expandRight === undefined ? right : expandRight}>
          {expand}
        </ExpandModal>
      ) : null}
    </>
  );
  const box: StyleProp<ViewStyle> = [
    styles.tile,
    { flexGrow: grow, flexBasis: basis, minHeight },
    accent ? { borderColor: accent + '55' } : null,
    style,
  ];
  if (!onPress) return <View style={box}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={(s) => [box, (s as { hovered?: boolean }).hovered && styles.tileHover]}>
      {body}
    </Pressable>
  );
}

/**
 * Renders its children once it knows how wide it is. SVG charts need a
 * number, and a tile's width depends on the row it lands in.
 */
export function Measured({
  children,
  height,
}: {
  children: (width: number) => React.ReactNode;
  /** Reserved before the first measurement, so the page does not jump. */
  height?: number;
}) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.floor(e.nativeEvent.layout.width);
    if (next !== w) setW(next);
  };
  return (
    <View onLayout={onLayout} style={{ width: '100%', minHeight: w ? undefined : height }}>
      {w > 0 ? children(w) : null}
    </View>
  );
}

/** Consistent colour per sector, so the donut and the bubble chart agree. */
export function sectorColors(sectorsByWeight: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  sectorsByWeight.forEach((s, i) => {
    out[s] = chartPalette[i % chartPalette.length];
  });
  return out;
}

// --------------------------------------------------------------- KPI tiles

export function Kpi({
  label,
  value,
  delta,
  deltaColor,
  foot,
  size = 'md',
}: {
  label: string;
  value: string;
  delta?: string;
  deltaColor?: string;
  foot?: string;
  size?: 'lg' | 'md';
}) {
  return (
    <View>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={[styles.kpiValue, size === 'lg' && styles.kpiValueLg]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {delta ? (
        <Text style={[styles.kpiDelta, { color: deltaColor ?? colors.muted }]} numberOfLines={1}>
          {delta}
        </Text>
      ) : null}
      {foot ? (
        <Text style={styles.kpiFoot} numberOfLines={2}>
          {foot}
        </Text>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------ composition

/**
 * What the total is made of: money put in, and what it has earned (or lost)
 * on top. Readable without any price history.
 */
export function CompositionBar({ cost, value }: { cost: number; value: number }) {
  const gain = value - cost;
  const total = Math.max(cost, value) || 1;
  const costShare = (Math.min(cost, value) / total) * 100;
  const deltaShare = (Math.abs(gain) / total) * 100;
  return (
    <View style={{ marginTop: spacing.md }}>
      <View style={styles.compBar}>
        <View style={{ width: `${costShare}%`, backgroundColor: colors.frost + 'AA' }} />
        <View
          style={{
            width: `${deltaShare}%`,
            backgroundColor: gain >= 0 ? colors.green : colors.red + '88',
          }}
        />
      </View>
      <View style={styles.compLegend}>
        <LegendDot color={colors.frost + 'AA'} label="Invested" value={fmtMoney(cost, 0)} />
        <LegendDot
          color={gain >= 0 ? colors.green : colors.red}
          label={gain >= 0 ? 'Gain' : 'Loss'}
          value={fmtMoneySigned(gain, 0)}
        />
      </View>
    </View>
  );
}

function LegendDot({ color, label, value }: { color: string; label: string; value?: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendTxt} numberOfLines={1}>
        {label}
        {value ? <Text style={styles.legendVal}>{'  ' + value}</Text> : null}
      </Text>
    </View>
  );
}

// --------------------------------------------------------- diverging bars

export interface BarItem {
  label: string;
  value: number;
  /** Text printed at the end of the bar. */
  text: string;
  /** Second line under the label, e.g. a percentage. */
  sub?: string;
}

/**
 * Horizontal bars around zero: gains to the right, losses to the left. When
 * every value has the same sign the axis moves to the edge so the bars get
 * the full width rather than half of it.
 */
export function DivergingBars({
  items,
  labelWidth = 56,
  rowHeight = 30,
}: {
  items: BarItem[];
  labelWidth?: number;
  rowHeight?: number;
}) {
  const maxAbs = Math.max(1e-9, ...items.map((i) => Math.abs(i.value)));
  const hasNeg = items.some((i) => i.value < 0);
  const hasPos = items.some((i) => i.value > 0);
  const split = hasNeg && hasPos;
  // Leave room at the bar's end for its value.
  const reach = split ? 62 : 72;

  return (
    <View style={{ gap: 2 }}>
      {items.map((it) => {
        const pct = (Math.abs(it.value) / maxAbs) * reach;
        const color = it.value >= 0 ? colors.green : colors.red;
        const bar = (
          <View
            style={{
              width: `${Math.max(1.5, pct)}%`,
              height: 12,
              borderRadius: 3,
              backgroundColor: color + 'CC',
              // The bar gives way before its number does: a truncated
              // "+$2,7…" is worse than a slightly shorter bar.
              flexShrink: 1,
            }}
          />
        );
        const label = (
          <Text style={[styles.barValue, { color, flexShrink: 0 }]} numberOfLines={1}>
            {it.text}
          </Text>
        );
        return (
          <View key={it.label} style={[styles.divRow, { height: rowHeight }]}>
            <View style={{ width: labelWidth }}>
              <Text style={styles.barLabel} numberOfLines={1}>
                {it.label}
              </Text>
              {it.sub ? (
                <Text style={styles.barSub} numberOfLines={1}>
                  {it.sub}
                </Text>
              ) : null}
            </View>
            {split ? (
              <>
                <View style={styles.divHalfLeft}>
                  {it.value < 0 ? (
                    <>
                      {label}
                      {bar}
                    </>
                  ) : null}
                </View>
                <View style={styles.divAxis} />
                <View style={styles.divHalfRight}>
                  {it.value >= 0 ? (
                    <>
                      {bar}
                      {label}
                    </>
                  ) : null}
                </View>
              </>
            ) : hasNeg ? (
              <View style={[styles.divHalfLeft, { flex: 1 }]}>
                {label}
                {bar}
                <View style={styles.divAxis} />
              </View>
            ) : (
              <View style={[styles.divHalfRight, { flex: 1 }]}>
                <View style={styles.divAxis} />
                {bar}
                {label}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------- return columns

/** Vertical bars of total return per holding, sorted, with value labels. */
export function ReturnColumns({
  items,
  width,
  height = 230,
}: {
  items: { label: string; value: number }[];
  width: number;
  height?: number;
}) {
  if (items.length === 0) return null;
  const max = Math.max(0, ...items.map((i) => i.value));
  const min = Math.min(0, ...items.map((i) => i.value));
  const top = max > 0 ? 22 : 8;
  // A losing bar prints its value underneath, so leave a lane for it above the
  // ticker labels or the two collide.
  const bottom = 26 + (min < 0 ? 18 : 0);
  const plotH = height - top - bottom;
  const span = max - min || 1;
  const zeroY = top + (max / span) * plotH;
  const slot = width / items.length;
  const barW = Math.max(10, Math.min(46, slot * 0.56));
  const y = (v: number) => top + ((max - v) / span) * plotH;

  return (
    <Svg width={width} height={height}>
      <Line x1={0} x2={width} y1={zeroY} y2={zeroY} stroke={colors.border} strokeWidth={1} />
      {items.map((it, i) => {
        const cx = i * slot + slot / 2;
        const yv = y(it.value);
        const h = Math.max(1.5, Math.abs(zeroY - yv));
        const up = it.value >= 0;
        const color = up ? colors.green : colors.red;
        return (
          <React.Fragment key={it.label}>
            <Rect
              x={cx - barW / 2}
              y={up ? zeroY - h : zeroY}
              width={barW}
              height={h}
              rx={4}
              fill={color}
              opacity={0.85}
            />
            <SvgText
              x={cx}
              y={up ? zeroY - h - 7 : zeroY + h + 14}
              fill={color}
              fontSize={11}
              fontWeight="700"
              textAnchor="middle">
              {(up ? '+' : MINUS) + Math.abs(it.value).toFixed(1) + '%'}
            </SvgText>
            <SvgText
              x={cx}
              y={height - 6}
              fill={colors.muted}
              fontSize={11}
              fontWeight="600"
              textAnchor="middle">
              {it.label}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

// ---------------------------------------------------------- bubble scatter

export interface Bubble {
  label: string;
  x: number;
  y: number;
  size: number;
  color: string;
}

/**
 * Position size against return. The question it answers at a glance: are the
 * big bets the ones that are working? Bubble area follows position value.
 */
export function BubbleScatter({
  points,
  width,
  height = 260,
  xLabel,
  yLabel,
}: {
  points: Bubble[];
  width: number;
  height?: number;
  xLabel: string;
  yLabel: string;
}) {
  if (points.length === 0) return null;
  const m = { l: 46, r: 14, t: 14, b: 34 };
  const plotW = width - m.l - m.r;
  const plotH = height - m.t - m.b;
  const xMax = Math.max(1, ...points.map((p) => p.x)) * 1.15;
  const yHi = Math.max(0, ...points.map((p) => p.y));
  const yLo = Math.min(0, ...points.map((p) => p.y));
  const pad = (yHi - yLo || 10) * 0.18;
  const y0 = yLo - pad;
  const y1 = yHi + pad;
  const sx = (v: number) => m.l + (v / xMax) * plotW;
  const sy = (v: number) => m.t + ((y1 - v) / (y1 - y0)) * plotH;
  const sizeMax = Math.max(1e-9, ...points.map((p) => p.size));
  // Bubbles grow with the chart, so an expanded one is not a scatter of dots.
  const rCap = Math.min(Math.max(26, Math.min(plotW, height) / 14), plotW / 14);
  const r = (s: number) => 7 + Math.sqrt(s / sizeMax) * rCap;

  const yTicks = niceTicks(y0, y1, 4);
  const xTicks = niceTicks(0, xMax, 4).filter((t) => t >= 0);

  // Draw the largest first so small bubbles stay on top and clickable to the eye.
  const ordered = [...points].sort((a, b) => b.size - a.size);

  return (
    <Svg width={width} height={height}>
      {yTicks.map((t) => (
        <React.Fragment key={'y' + t}>
          <Line
            x1={m.l}
            x2={width - m.r}
            y1={sy(t)}
            y2={sy(t)}
            stroke={t === 0 ? colors.faint : colors.border}
            strokeWidth={1}
            strokeDasharray={t === 0 ? undefined : '3,4'}
          />
          <SvgText x={m.l - 8} y={sy(t) + 4} fill={colors.faint} fontSize={10} textAnchor="end">
            {(t > 0 ? '+' : t < 0 ? MINUS : '') + Math.abs(t).toFixed(0) + '%'}
          </SvgText>
        </React.Fragment>
      ))}
      {xTicks.map((t) => (
        <SvgText
          key={'x' + t}
          x={sx(t)}
          y={height - m.b + 16}
          fill={colors.faint}
          fontSize={10}
          textAnchor="middle">
          {t.toFixed(0) + '%'}
        </SvgText>
      ))}
      <SvgText x={m.l + plotW / 2} y={height - 3} fill={colors.muted} fontSize={10} textAnchor="middle">
        {xLabel}
      </SvgText>
      <SvgText x={4} y={m.t - 2} fill={colors.muted} fontSize={10}>
        {yLabel}
      </SvgText>
      {ordered.map((p) => {
        const rr = r(p.size);
        const inside = rr >= 15;
        return (
          <React.Fragment key={p.label}>
            <Circle
              cx={sx(p.x)}
              cy={sy(p.y)}
              r={rr}
              fill={p.color}
              fillOpacity={0.28}
              stroke={p.color}
              strokeWidth={1.5}
            />
            <SvgText
              x={sx(p.x)}
              y={inside ? sy(p.y) + 4 : sy(p.y) - rr - 4}
              fill={colors.text}
              fontSize={inside ? 11 : 10}
              fontWeight="700"
              textAnchor="middle">
              {p.label}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

function niceTicks(lo: number, hi: number, count: number): number[] {
  const span = hi - lo || 1;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  if (lo < 0 && hi > 0 && !out.includes(0)) out.push(0);
  return out.sort((a, b) => a - b);
}

// ------------------------------------------------------------ stacked bar

export interface Segment {
  label: string;
  value: number;
  color: string;
}

/** One 100% bar split into parts, with a legend that carries the numbers. */
export function StackedBar({
  segments,
  height = 16,
  showLegend = true,
}: {
  segments: Segment[];
  height?: number;
  showLegend?: boolean;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <View>
      <View style={[styles.stack, { height, borderRadius: height / 2 }]}>
        {segments.map((s, i) => (
          <View
            key={s.label}
            style={{
              flex: s.value,
              backgroundColor: s.color,
              marginLeft: i === 0 ? 0 : 2,
            }}
          />
        ))}
      </View>
      {showLegend ? (
        <View style={styles.stackLegend}>
          {segments.map((s) => (
            <LegendDot
              key={s.label}
              color={s.color}
              label={s.label}
              value={((s.value / total) * 100).toFixed(1) + '%'}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------- paired bars

/** Money in against what it is worth now, per holding. */
export function PairedBars({
  items,
}: {
  items: { label: string; cost: number; value: number }[];
}) {
  const max = Math.max(1, ...items.flatMap((i) => [i.cost, i.value]));
  return (
    <View style={{ gap: 12 }}>
      {items.map((it) => {
        const up = it.value >= it.cost;
        return (
          <View key={it.label}>
            <View style={styles.pairHead}>
              <Text style={styles.barLabel}>{it.label}</Text>
              <Text style={styles.pairNums}>
                {fmtMoney(it.cost, 0)}
                <Text style={{ color: colors.faint }}>{'  →  '}</Text>
                <Text style={{ color: plColor(it.value - it.cost), fontWeight: '700' }}>
                  {fmtMoney(it.value, 0)}
                </Text>
              </Text>
            </View>
            <View style={styles.pairTrack}>
              <View
                style={[styles.pairBar, { width: `${(it.cost / max) * 100}%`, backgroundColor: colors.frost + '88' }]}
              />
            </View>
            <View style={[styles.pairTrack, { marginTop: 3 }]}>
              <View
                style={[
                  styles.pairBar,
                  {
                    width: `${(it.value / max) * 100}%`,
                    backgroundColor: up ? colors.green : colors.red,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
      <View style={[styles.compLegend, { marginTop: 0 }]}>
        <LegendDot color={colors.frost + '88'} label="Invested" />
        <LegendDot color={colors.green} label="Worth now" />
      </View>
    </View>
  );
}

// ------------------------------------------------------------ small stats

/** A labelled figure inside a tile, e.g. "Top 3 · 62%". */
export function MiniStat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={styles.mini}>
      <Text style={styles.miniLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.miniValue, color ? { color } : null]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Up / down / flat counts as one thin bar. */
export function BreadthBar({ up, down, flat }: { up: number; down: number; flat: number }) {
  return (
    <View style={{ marginTop: spacing.sm }}>
      <View style={[styles.stack, { height: 8, borderRadius: 4 }]}>
        {up ? <View style={{ flex: up, backgroundColor: colors.green }} /> : null}
        {flat ? <View style={{ flex: flat, backgroundColor: colors.faint, marginLeft: up ? 2 : 0 }} /> : null}
        {down ? (
          <View style={{ flex: down, backgroundColor: colors.red, marginLeft: up || flat ? 2 : 0 }} />
        ) : null}
      </View>
      <Text style={styles.kpiFoot}>
        <Text style={{ color: colors.green }}>{up} up</Text>
        {'  ·  '}
        <Text style={{ color: colors.red }}>{down} down</Text>
        {flat ? `  ·  ${flat} flat` : ''}
      </Text>
    </View>
  );
}

export const pctText = (v: number) => fmtPct(v);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 16, alignItems: 'stretch' },
  tile: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    minWidth: 0,
  },
  tileHover: { borderColor: colors.faint + '88' },
  tileHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: 14 },
  tileTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  tileSub: { color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  kpiLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  kpiValue: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 6, ...tabular },
  kpiValueLg: { fontSize: 38, marginTop: 4 },
  kpiDelta: { fontSize: 14, fontWeight: '700', marginTop: 4, ...tabular },
  kpiFoot: { color: colors.faint, fontSize: 12, marginTop: 6, lineHeight: 17, ...tabular },
  compBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
  },
  compLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 3 },
  legendTxt: { color: colors.muted, fontSize: 12 },
  legendVal: { color: colors.text, fontWeight: '700', ...tabular },
  divRow: { flexDirection: 'row', alignItems: 'center' },
  divHalfLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  divHalfRight: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  divAxis: { width: 1, alignSelf: 'stretch', backgroundColor: colors.border },
  barLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  barSub: { color: colors.faint, fontSize: 11, ...tabular },
  barValue: { fontSize: 12, fontWeight: '700', ...tabular },
  stack: { flexDirection: 'row', overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  stackLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, marginTop: 10 },
  pairHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  pairNums: { color: colors.muted, fontSize: 12, ...tabular },
  pairTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  pairBar: { height: 6, borderRadius: 3 },
  mini: {
    flexGrow: 1,
    flexBasis: 90,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  miniLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  miniValue: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 3, ...tabular },
});
