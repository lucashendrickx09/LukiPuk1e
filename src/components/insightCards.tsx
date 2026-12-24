import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Skeleton } from '@/components/motion';
import { BadDay, Drop, HoldingFacts, PeriodRow, RiskShare, YearColumn } from '@/engine/insights';
import { points, Standout } from '@/lib/standouts';
import { chartPalette, colors, plColor, spacing, tabular } from '@/theme';
import { fmtDay, fmtMoney, fmtPct, MINUS } from '@/utils/format';

// The pieces of the Analytics page and the holding page that show what
// src/engine/insights.ts worked out. They draw; they do not calculate.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** You are always frost blue and the market always grey. */
export const YOU = colors.frost;
export const MARKET = colors.muted;

/** What each colour in a graph stands for. */
export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <View style={styles.legend}>
      {items.map((i) => (
        <View key={i.label} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: i.color }]} />
          <Text style={styles.legendTxt}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

const TONE: Record<Standout['tone'], { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  good: { icon: 'arrow-up-circle-outline', color: colors.green },
  careful: { icon: 'alert-circle-outline', color: colors.warn },
  note: { icon: 'information-circle-outline', color: colors.frost },
};

export function StandoutList({ items }: { items: Standout[] }) {
  return (
    <View>
      {items.map((s, i) => (
        <View key={s.id} style={[styles.standout, i > 0 && styles.ruled]}>
          <Ionicons name={TONE[s.tone].icon} size={20} color={TONE[s.tone].color} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.standoutTitle}>{s.title}</Text>
            <Text style={styles.standoutBody}>{s.detail}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const PEEK_ROWS = 3;
const PEEK_H = 54;

/**
 * The first few findings in brief, for the Portfolio page. Its height never
 * changes: it is there, shimmering, while the sums are done, so nothing below
 * it moves under your finger when the answers arrive.
 */
export function StandoutPeek({ items }: { items: Standout[] | null }) {
  return (
    <View testID="standout-peek" style={{ height: PEEK_ROWS * PEEK_H, justifyContent: items ? 'space-evenly' : 'flex-start' }}>
      {items
        ? items.slice(0, PEEK_ROWS).map((s, i) => (
            <View key={s.id} style={[styles.peek, i > 0 && styles.ruled]}>
              <Ionicons name={TONE[s.tone].icon} size={20} color={TONE[s.tone].color} />
              <Text style={[styles.standoutTitle, { flex: 1 }]} numberOfLines={2}>
                {s.title}
              </Text>
            </View>
          ))
        : Array.from({ length: PEEK_ROWS }, (_, i) => (
            <View key={i} style={[styles.peek, i > 0 && styles.ruled]}>
              <Skeleton width={20} height={20} radius={10} />
              <Skeleton width={`${78 - i * 12}%`} height={14} radius={7} />
            </View>
          ))}
    </View>
  );
}

/** Returns over each stretch of time, next to the market's. */
export function PeriodTable({ rows, name = 'You' }: { rows: PeriodRow[]; name?: string }) {
  const compared = rows.some((r) => r.market !== null);
  return (
    <View>
      <View style={styles.tr}>
        <Text style={[styles.th, styles.first]}> </Text>
        <Text style={styles.th}>{name}</Text>
        {compared ? (
          <>
            <Text style={styles.th}>S&P 500</Text>
            <Text style={styles.th}>Difference</Text>
          </>
        ) : null}
      </View>
      {rows.map((r) => (
        <View key={r.label} style={[styles.tr, styles.ruled]}>
          <Text style={[styles.td, styles.first, { color: colors.muted }]}>{r.label}</Text>
          <Text style={[styles.td, { color: plColor(r.you) }]}>{fmtPct(r.you)}</Text>
          {compared ? (
            <>
              <Text style={[styles.td, { color: colors.muted }]}>{r.market === null ? '–' : fmtPct(r.market)}</Text>
              <Text style={[styles.td, r.market !== null && { color: plColor(r.you - r.market) }]}>
                {r.market === null ? '–' : points(r.you - r.market)}
              </Text>
            </>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const heat = (v: number) => {
  // Full strength at ten percent, and never so strong that the figure on top is hard to read.
  const a = Math.min(0.46, 0.06 + (Math.abs(v) / 10) * 0.4);
  return v >= 0 ? `rgba(83, 215, 105, ${a.toFixed(3)})` : `rgba(255, 107, 107, ${a.toFixed(3)})`;
};
const short = (v: number) => `${v < -0.05 ? MINUS : ''}${Math.abs(v).toFixed(1)}`;

/** Every month of every year, a column per year. */
export function MonthGrid({ years }: { years: YearColumn[] }) {
  const cell = (v: number | null, key: string, strong = false) => (
    <View key={key} style={[styles.month, v !== null && { backgroundColor: heat(v) }]}>
      <Text style={[styles.monthTxt, strong && { fontWeight: '800', fontSize: 12 }, v === null && { color: colors.faint }]}>
        {v === null ? '·' : short(v)}
      </Text>
    </View>
  );
  return (
    <View testID="month-grid" style={{ gap: 3 }}>
      <View style={styles.monthRow}>
        <Text style={styles.monthName}> </Text>
        {years.map((y) => (
          <Text key={y.year} style={styles.yearName}>
            {y.year}
          </Text>
        ))}
      </View>
      {MONTHS.map((m, i) => (
        <View key={m} style={styles.monthRow}>
          <Text style={styles.monthName}>{m}</Text>
          {years.map((y) => cell(y.months[i], y.year))}
        </View>
      ))}
      <View style={[styles.monthRow, { marginTop: 5 }]}>
        <Text style={[styles.monthName, { color: colors.text, fontWeight: '700' }]}>Year</Text>
        {years.map((y) => cell(y.total, y.year, true))}
      </View>
      {years.some((y) => y.market !== null) ? (
        <View style={styles.monthRow}>
          <Text style={styles.monthName}>S&P</Text>
          {years.map((y) => (
            <Text key={y.year} style={[styles.yearName, { fontWeight: '600' }]}>
              {y.market === null ? '–' : short(y.market)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Each holding's part of the money beside its part of the swings. */
export function RiskBars({ rows }: { rows: RiskShare[] }) {
  const [all, setAll] = useState(false);
  const max = Math.max(1, ...rows.flatMap((r) => [r.money, r.risk]));
  const shown = all ? rows : rows.slice(0, 7);
  const bar = (v: number, color: string) => (
    <View style={styles.barLine}>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${(Math.max(0, v) / max) * 100}%`, backgroundColor: color }]} />
      </View>
      <Text style={styles.barNum}>
        {v < -0.5 ? MINUS : ''}
        {Math.abs(v).toFixed(0)}%
      </Text>
    </View>
  );
  return (
    <View>
      <Legend
        items={[
          { label: 'Share of your money', color: chartPalette[1] },
          { label: 'Share of your ups and downs', color: chartPalette[0] },
        ]}
      />
      {shown.map((r) => (
        <View key={r.symbol} style={styles.riskRow}>
          <Text style={styles.riskName} numberOfLines={1}>
            {r.symbol}
          </Text>
          <View style={{ flex: 1, gap: 3 }}>
            {bar(r.money, chartPalette[1])}
            {bar(r.risk, chartPalette[0])}
          </View>
        </View>
      ))}
      {rows.length > 7 ? (
        <Pressable onPress={() => setAll(!all)} accessibilityRole="button" style={styles.more}>
          <Text style={styles.moreTxt}>{all ? 'Show fewer' : `Show all ${rows.length}`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Bad days in dollars, over the spread of every day they were picked from. */
export function BadDays({ data, value, width }: { data: BadDay; value: number; width: number }) {
  const dollars = (pct: number) => `${MINUS}${fmtMoney(Math.abs(Math.min(0, pct) / 100) * value, 0)}`;
  const cells: [string, number, string][] = [
    ['1 day in 20', data.oneIn20, 'or worse'],
    ['1 month in 20', data.monthOneIn20, 'or worse'],
    ['The worst day', data.worst, fmtDay(data.worstDate)],
  ];
  const H = 92;
  const top = Math.max(1, ...data.bins.map((b) => b.count));
  const from = data.bins[0].from;
  const span = data.bins[data.bins.length - 1].to - from;
  const x = (v: number) => ((v - from) / span) * width;
  const step = width / data.bins.length;
  const cut = x(data.oneIn20);
  const marks = [from, from / 2, 0, -from / 2, -from];
  return (
    <View>
      <View style={styles.badRow}>
        {cells.map(([label, pct, note]) => (
          <View key={label} style={{ flex: 1 }}>
            <Text style={styles.badLabel}>{label}</Text>
            <Text style={styles.badValue} numberOfLines={1} adjustsFontSizeToFit>
              {dollars(pct)}
            </Text>
            <Text style={styles.badNote}>
              {fmtPct(pct)}
              {'\n'}
              {note}
            </Text>
          </View>
        ))}
      </View>
      <Svg width={width} height={H} aria-hidden>
        {data.bins.map((b, i) => {
          const h = b.count ? Math.max(2, (b.count / top) * (H - 6)) : 0;
          return (
            <Rect
              key={b.from}
              x={i * step + 1}
              y={H - h}
              width={Math.max(1, step - 2)}
              height={h}
              rx={2}
              fill={(b.from + b.to) / 2 < data.oneIn20 ? colors.red : colors.frost}
              opacity={(b.from + b.to) / 2 < data.oneIn20 ? 0.85 : 0.5}
            />
          );
        })}
        <Line x1={cut} x2={cut} y1={0} y2={H} stroke={colors.red} strokeWidth={1} strokeDasharray="3 3" />
      </Svg>
      <View style={{ height: 16 }}>
        {marks.map((m, i) => (
          <Text
            key={m}
            style={[
              styles.mark,
              i === 0
                ? { left: 0, textAlign: 'left' }
                : i === marks.length - 1
                  ? { right: 0, textAlign: 'right' }
                  : { left: x(m) - 24 },
            ]}>
            {m === 0 ? '0%' : `${m > 0 ? '+' : MINUS}${+Math.abs(m).toFixed(2)}%`}
          </Text>
        ))}
      </View>
    </View>
  );
}

const stretch = (days: number) =>
  days < 10 ? `${days} trading day${days === 1 ? '' : 's'}` : days < 45 ? `${Math.round(days / 5)} weeks` : `${Math.round(days / 21)} months`;

/** Falls from a high, each with how long it took and what the other side did. */
export function DropList({ rows, mode, value }: { rows: Drop[]; mode: 'yours' | 'market'; value: number }) {
  const max = Math.max(1, ...rows.flatMap((r) => [Math.abs(r.depth), Math.abs(r.other ?? 0)]));
  return (
    <View>
      {rows.map((d, i) => {
        const you = mode === 'yours' ? d.depth : d.other;
        const market = mode === 'yours' ? d.other : d.depth;
        const line = (label: string, v: number | null, color: string) =>
          v === null ? null : (
            <View style={styles.barLine}>
              <Text style={styles.dropWho}>{label}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(Math.abs(v) / max) * 100}%`, backgroundColor: color }]} />
              </View>
              <Text style={[styles.barNum, { width: 62 }]}>{fmtPct(v)}</Text>
            </View>
          );
        return (
          <View key={d.from} style={[styles.drop, i > 0 && styles.ruled]}>
            <Text style={styles.dropDates}>
              {fmtDay(d.from, d.from.slice(0, 4) !== d.bottom.slice(0, 4))} to {fmtDay(d.bottom, d.from.slice(0, 4) !== d.bottom.slice(0, 4))}
            </Text>
            <View style={{ gap: 4, marginVertical: 6 }}>
              {mode === 'yours' ? line('You', you, YOU) : line('S&P', market, MARKET)}
              {mode === 'yours' ? line('S&P', market, MARKET) : line('You', you, YOU)}
            </View>
            <Text style={styles.dropNote}>
              {mode === 'market' && you !== null
                ? `At today’s size that is ${you < 0 ? 'a loss' : 'a gain'} of about ${fmtMoney(Math.abs((you / 100) * value), 0)}.`
                : `${stretch(d.daysDown)} down. ${
                    d.daysBack === null ? 'Not back to that high yet.' : `Back to its old high ${stretch(d.daysBack)} later.`
                  }`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------- every holding at once

export interface HoldingRow {
  symbol: string;
  weight: number;
  today: number;
  facts: HoldingFacts | undefined;
}

const period = (f: HoldingFacts | undefined, label: string) => f?.periods.find((p) => p.label === label);

interface Column {
  key: string;
  label: string;
  width: number;
  value: (r: HoldingRow) => number | null;
  show: (v: number) => string;
  colored?: boolean;
}

const COLUMNS: Column[] = [
  { key: 'weight', label: 'Share', width: 62, value: (r) => r.weight, show: (v) => `${v.toFixed(1)}%` },
  { key: 'today', label: 'Today', width: 72, value: (r) => r.today, show: (v) => fmtPct(v), colored: true },
  { key: '1m', label: '1M', width: 72, value: (r) => period(r.facts, '1M')?.you ?? null, show: (v) => fmtPct(v), colored: true },
  { key: '1y', label: '1Y', width: 78, value: (r) => period(r.facts, '1Y')?.you ?? null, show: (v) => fmtPct(v), colored: true },
  {
    key: 'vs',
    label: 'vs S&P, 1Y',
    width: 88,
    value: (r) => {
      const p = period(r.facts, '1Y');
      return p && p.market !== null ? p.you - p.market : null;
    },
    show: points,
    colored: true,
  },
  { key: 'high', label: 'From high', width: 78, value: (r) => r.facts?.fromHigh ?? null, show: (v) => fmtPct(v) },
  { key: 'move', label: 'Usual day', width: 78, value: (r) => r.facts?.typicalMove ?? null, show: (v) => `±${v.toFixed(1)}%` },
  { key: 'beta', label: 'Beta', width: 56, value: (r) => r.facts?.beta ?? null, show: (v) => v.toFixed(2).replace('-', MINUS) },
  { key: 'drop', label: 'Worst drop', width: 84, value: (r) => r.facts?.worstDrop ?? null, show: (v) => fmtPct(v) },
];

/** One row per holding. The names stay put while the figures scroll sideways. */
export function HoldingsGrid({ rows }: { rows: HoldingRow[] }) {
  const [sort, setSort] = useState({ key: 'weight', down: true });
  // The fade on the right says there is more that way, until there isn't.
  const [more, setMore] = useState(true);
  const by = COLUMNS.find((c) => c.key === sort.key) as Column;
  const sorted = [...rows].sort((a, b) => {
    const x = by.value(a);
    const y = by.value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return sort.down ? y - x : x - y;
  });
  const open = (symbol: string) => router.push(`/holding/${symbol}`);
  return (
    <View style={{ flexDirection: 'row' }} testID="holdings-grid">
      <View style={styles.names}>
        <View style={styles.gridHead} />
        {sorted.map((r) => (
          <Pressable
            key={r.symbol}
            onPress={() => open(r.symbol)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${r.symbol}`}
            style={[styles.gridRow, styles.ruled]}>
            <Text style={styles.gridName} numberOfLines={1}>
              {r.symbol}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        scrollEventThrottle={32}
        onLayout={(e) => setMore(e.nativeEvent.layout.width < COLUMNS.reduce((s, c) => s + c.width, 0) - 4)}
        onScroll={(e) => {
          const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
          setMore(contentOffset.x + layoutMeasurement.width < contentSize.width - 4);
        }}>
        <View>
          <View style={[styles.gridHead, { flexDirection: 'row' }]}>
            {COLUMNS.map((c) => {
              const on = c.key === sort.key;
              return (
                <Pressable
                  key={c.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Sort by ${c.label}`}
                  onPress={() => setSort({ key: c.key, down: on ? !sort.down : true })}
                  style={{ width: c.width, height: '100%', justifyContent: 'center' }}>
                  <Text style={[styles.gridLabel, on && { color: colors.accent }]}>
                    {c.label}
                    {on ? (sort.down ? ' ↓' : ' ↑') : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {sorted.map((r) => (
            <Pressable key={r.symbol} onPress={() => open(r.symbol)} style={[styles.gridRow, styles.ruled]}>
              {COLUMNS.map((c) => {
                const v = c.value(r);
                return (
                  <Text
                    key={c.key}
                    style={[styles.gridNum, { width: c.width }, v !== null && c.colored && { color: plColor(v) }]}>
                    {v === null ? '–' : c.show(v)}
                  </Text>
                );
              })}
            </Pressable>
          ))}
        </View>
      </ScrollView>
      {more ? (
        <View pointerEvents="none" aria-hidden style={styles.fade}>
          <Svg width={44} height="100%">
            <Defs>
              <LinearGradient id="grid-fade" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={colors.surface} stopOpacity={0} />
                <Stop offset="0.8" stopColor={colors.surface} stopOpacity={0.96} />
                <Stop offset="1" stopColor={colors.surface} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={44} height="100%" fill="url(#grid-fade)" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

/** Where a price sits between the year's low and high, with your average cost. */
export function YearRange({ facts, price, cost }: { facts: HoldingFacts; price: number; cost: number }) {
  const low = Math.min(facts.low, price);
  const high = Math.max(facts.high, price);
  const at = (v: number) => (high > low ? Math.max(0, Math.min(1, (v - low) / (high - low))) * 100 : 50);
  const costInside = cost >= low && cost <= high;
  return (
    <View testID="year-range">
      <View style={{ height: 30, justifyContent: 'center' }}>
        <View style={styles.rangeTrack} />
        <View style={[styles.rangeFill, { width: `${at(price)}%` }]} />
        {costInside ? <View style={[styles.rangeCost, { left: `${at(cost)}%` }]} /> : null}
        <View style={[styles.rangeDot, { left: `${at(price)}%` }]} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={styles.rangeTxt}>
          Low {fmtMoney(facts.low)}
          {'\n'}
          <Text style={{ color: colors.faint }}>{fmtDay(facts.lowDate)}</Text>
        </Text>
        <Text style={[styles.rangeTxt, { textAlign: 'right' }]}>
          High {fmtMoney(facts.high)}
          {'\n'}
          <Text style={{ color: colors.faint }}>{fmtDay(facts.highDate)}</Text>
        </Text>
      </View>
      <Text style={styles.rangeNote}>
        {costInside
          ? 'The gold mark is your average cost.'
          : `Your average cost, ${fmtMoney(cost)}, is ${cost < low ? 'below' : 'above'} this whole range.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ruled: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginBottom: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendTxt: { color: colors.muted, fontSize: 12 },
  standout: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  peek: { height: PEEK_H, flexDirection: 'row', alignItems: 'center', gap: 12 },
  standoutTitle: { color: colors.text, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  standoutBody: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  first: { flex: 0.8, textAlign: 'left' },
  th: { flex: 1, textAlign: 'right', color: colors.faint, fontSize: 12, fontWeight: '600' },
  td: { flex: 1, textAlign: 'right', color: colors.text, fontSize: 14, fontWeight: '600', ...tabular },
  monthRow: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  monthName: { width: 34, color: colors.muted, fontSize: 12 },
  yearName: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '700', ...tabular },
  month: { flex: 1, height: 26, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  monthTxt: { color: colors.text, fontSize: 11.5, fontWeight: '600', ...tabular },
  riskRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 },
  riskName: { width: 52, color: colors.text, fontSize: 13, fontWeight: '700' },
  barLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255, 255, 255, 0.04)' },
  barFill: { height: 8, borderRadius: 4 },
  barNum: { width: 40, textAlign: 'right', color: colors.text, fontSize: 12, fontWeight: '600', ...tabular },
  more: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  moreTxt: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  badRow: { flexDirection: 'row', gap: 10, marginBottom: spacing.md },
  badLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  badValue: { color: colors.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.5, marginTop: 3, ...tabular },
  badNote: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: 2, ...tabular },
  mark: { position: 'absolute', top: 4, width: 48, textAlign: 'center', color: colors.faint, fontSize: 10, ...tabular },
  drop: { paddingVertical: 11 },
  dropDates: { color: colors.text, fontSize: 13, fontWeight: '700' },
  dropWho: { width: 32, color: colors.muted, fontSize: 12 },
  dropNote: { color: colors.faint, fontSize: 12, lineHeight: 17 },
  names: { width: 62, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.border },
  fade: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 44 },
  gridHead: { height: 34 },
  gridRow: { height: 42, flexDirection: 'row', alignItems: 'center' },
  gridName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  gridLabel: { textAlign: 'right', color: colors.faint, fontSize: 12, fontWeight: '600' },
  gridNum: { textAlign: 'right', color: colors.text, fontSize: 13, fontWeight: '600', ...tabular },
  rangeTrack: { position: 'absolute', left: 0, right: 0, height: 6, borderRadius: 3, backgroundColor: 'rgba(255, 255, 255, 0.07)' },
  rangeFill: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: colors.frost, opacity: 0.55 },
  rangeCost: { position: 'absolute', width: 3, height: 18, marginLeft: -1.5, borderRadius: 1.5, backgroundColor: colors.gold },
  rangeDot: { position: 'absolute', width: 14, height: 14, marginLeft: -7, borderRadius: 7, backgroundColor: colors.text, borderWidth: 3, borderColor: colors.frost },
  rangeTxt: { color: colors.muted, fontSize: 12, lineHeight: 17, ...tabular },
  rangeNote: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: spacing.sm },
});
