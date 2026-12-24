import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ChartMarker, InteractiveChart, RangePills, RangeStats } from '@/components/charts';
import { ExpandButton, ExpandModal } from '@/components/expand';
import { HistoryNotice } from '@/components/HistoryNotice';
import { PressableScale, Ticker } from '@/components/motion';
import { Logo } from '@/components/ui';
import { Holding, buildHoldings } from '@/lib/holdings';
import { portfolioValueSeries, ShortHistory, useHistory } from '@/lib/history';
import { useMarket } from '@/store/market';
import { usePortfolio } from '@/store/portfolio';
import { useSettings } from '@/store/settings';
import { colors, plColor, radius, spacing, tabular } from '@/theme';
import { dirGlyph, fmtDay, fmtMoney, fmtMoneySigned, fmtPct } from '@/utils/format';

// What the Charts tab and the expanded chart share: which series to draw for
// "your portfolio" or one stock, the chips to pick it, and the expanded view.

export const CHART_RANGES = { '1M': 21, '3M': 63, '6M': 126, '1Y': 252, '2Y': 504, '5Y': 1260 } as const;
export type ChartRange = keyof typeof CHART_RANGES;
export const CHART_RANGE_KEYS = Object.keys(CHART_RANGES) as ChartRange[];
export const CHART_RANGE_WORD: Record<ChartRange, string> = {
  '1M': 'past month',
  '3M': 'past 3 months',
  '6M': 'past 6 months',
  '1Y': 'past year',
  '2Y': 'past 2 years',
  '5Y': 'past 5 years',
};
export const PORTFOLIO = 'portfolio';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (d: string) => `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

/** Everything a chart of `sel` (a symbol, or PORTFOLIO) over `range` needs. */
export function useChartData(sel: string, range: ChartRange) {
  const positions = usePortfolio((s) => s.positions);
  const quotes = useMarket((s) => s.quotes);
  const profiles = useMarket((s) => s.profiles);
  const fullHistoryUntil = useSettings((s) => s.fullHistoryUntil);

  const holdings = useMemo(
    () => buildHoldings({ positions, quotes, profiles }).sort((a, b) => b.value - a.value),
    [positions, quotes, profiles],
  );
  const holding: Holding | undefined = holdings.find((h) => h.symbol === sel);
  // A company from Discover, not in your portfolio: charted all the same.
  const extra = sel !== PORTFOLIO && !holding ? sel : null;
  // The one you are looking at loads first.
  const symbols = useMemo(() => {
    const all = holdings.map((h) => h.symbol);
    if (extra) all.push(extra);
    return sel !== PORTFOLIO ? [sel, ...all.filter((s) => s !== sel)] : all;
  }, [holdings, extra, sel]);
  const { candles, loading, loadingText } = useHistory(symbols);

  const days = CHART_RANGES[range];
  const { values, dates, volumes, shortHistory } = useMemo(() => {
    if (sel === PORTFOLIO) {
      return { ...portfolioValueSeries(positions, candles, days, fullHistoryUntil), volumes: undefined };
    }
    const c = (candles[sel] ?? []).slice(-days);
    return {
      values: c.map((x) => x.close),
      dates: c.map((x) => x.date),
      volumes: c.some((x) => x.volume) ? c.map((x) => x.volume ?? 0) : undefined,
      shortHistory: [] as ShortHistory[],
    };
  }, [sel, positions, candles, days, fullHistoryUntil]);
  const selLoading = sel === PORTFOLIO ? loading : !candles[sel] && loading;

  const markers = useMemo<ChartMarker[]>(() => {
    if (!holding || dates.length < 2) return [];
    const out: ChartMarker[] = [];
    for (const lot of holding.lots) {
      // Lots you already had are charted as held all along; their date is
      // only when they were imported, so it gets no dot.
      if (fullHistoryUntil && lot.buyDate <= fullHistoryUntil) continue;
      // The first trading day on or after the buy (a weekend buy settles Monday).
      const i = dates.findIndex((d) => d >= lot.buyDate);
      if (i < 0 || (i === 0 && dates[0] > lot.buyDate)) continue;
      if (!out.some((m) => m.index === i)) out.push({ index: i, color: colors.gold });
    }
    return out;
  }, [holding, dates, fullHistoryUntil]);

  // Each holding's move over the same range.
  const moves = useMemo(
    () =>
      holdings
        .map((h) => {
          const c = (candles[h.symbol] ?? []).slice(-days);
          const pct = c.length > 1 && c[0].close ? ((c[c.length - 1].close - c[0].close) / c[0].close) * 100 : null;
          return { symbol: h.symbol, pct };
        })
        .filter((m): m is { symbol: string; pct: number } => m.pct !== null)
        .sort((a, b) => b.pct - a.pct),
    [holdings, candles, days],
  );

  const end = values[values.length - 1];
  const name = sel === PORTFOLIO ? 'Your portfolio' : (holding?.name ?? profiles[sel]?.name ?? sel);
  // The number shown when nothing is under the finger: live, not the last close.
  const current = sel === PORTFOLIO ? holdings.reduce((s, h) => s + h.value, 0) : (quotes[sel]?.price ?? end);
  return {
    positions,
    holdings,
    holding,
    extra,
    values,
    dates,
    volumes,
    shortHistory,
    markers,
    moves,
    selLoading,
    loadingText,
    fullHistoryUntil,
    name,
    current,
    logo: profiles[sel]?.logo,
  };
}

/** The value or price, its change over the range, and the day under the finger. */
export function chartReadout(values: number[], dates: string[], scrub: number | null, current: number) {
  const start = values[0];
  const end = values[values.length - 1];
  const scrubbed = scrub !== null && values[scrub] !== undefined ? values[scrub] : null;
  const delta = values.length > 1 ? (scrubbed ?? end) - start : 0;
  return {
    scrubbed,
    shown: scrubbed ?? current,
    delta,
    deltaPct: start ? (delta / start) * 100 : 0,
    up: values.length > 1 ? end >= start : true,
    day: scrubbed !== null ? dates[scrub as number] : null,
  };
}

/** Chips across the top: the whole portfolio, then each holding. */
export function HoldingPicker({
  sel,
  holdings,
  extra,
  onSel,
  style,
  contentStyle,
}: {
  sel: string;
  holdings: Holding[];
  extra: string | null;
  onSel: (s: string) => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[{ flexGrow: 0 }, style]}
      contentContainerStyle={[styles.picker, contentStyle]}>
      <Pick label="Portfolio" icon="pie-chart" active={sel === PORTFOLIO} onPress={() => onSel(PORTFOLIO)} />
      {holdings.map((h) => (
        <Pick
          key={h.symbol}
          label={h.symbol}
          sub={fmtPct(h.dayChangePct)}
          subColor={plColor(h.dayChangePct)}
          active={sel === h.symbol}
          onPress={() => onSel(h.symbol)}
        />
      ))}
      {extra ? <Pick label={extra} active onPress={() => {}} /> : null}
    </ScrollView>
  );
}

function Pick({
  label,
  sub,
  subColor,
  icon,
  active,
  onPress,
}: {
  label: string;
  sub?: string;
  subColor?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.pick, active && styles.pickActive]}>
      {icon ? <Ionicons name={icon} size={13} color={active ? colors.accent : colors.muted} /> : null}
      <Text style={[styles.pickTxt, active && { color: colors.accent }]}>{label}</Text>
      {sub ? <Text style={[styles.pickSub, { color: subColor }]}>{sub}</Text> : null}
    </PressableScale>
  );
}

/** Under a portfolio chart: how the line is drawn. */
export function PortfolioNote({
  fullHistoryUntil,
  shortHistory,
  style,
}: {
  fullHistoryUntil: string | null;
  shortHistory: ShortHistory[];
  style?: StyleProp<ViewStyle>;
}) {
  if (!fullHistoryUntil) return null;
  return (
    <Text style={[styles.note, style]}>
      Holdings you had on {fmtDay(fullHistoryUntil)} are shown as if held the whole time. Stocks you add after that
      count from the day you bought them.
      {shortHistory.length
        ? ` ${shortHistory.map((h) => `${h.symbol} (${monthYear(h.since)})`).join(', ')} ${
            shortHistory.length === 1 ? 'has' : 'have'
          } prices only from then, so ${shortHistory.length === 1 ? 'it is' : 'they are'} held at the first price before that.`
        : ''}
    </Text>
  );
}

/**
 * The chart filling an expanded window: pick the portfolio or any holding,
 * every range, volume, average cost and buys, read by pointing. Keys: ← → for
 * the previous or next holding, 1–6 for the ranges, Esc to close.
 */
export function ExpandedChart({
  initialSel,
  initialRange,
  width,
  height,
  close,
}: {
  initialSel: string;
  initialRange: ChartRange;
  width: number;
  height: number;
  close: () => void;
}) {
  const [sel, setSel] = useState(initialSel);
  const [range, setRange] = useState<ChartRange>(initialRange);
  const [scrub, setScrub] = useState<number | null>(null);
  const d = useChartData(sel, range);
  const r = chartReadout(d.values, d.dates, scrub, d.current);
  const tint = r.up ? colors.green : colors.red;

  // Keyboard, while open.
  const order = useMemo(() => [PORTFOLIO, ...d.holdings.map((h) => h.symbol)], [d.holdings]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number.parseInt(e.key, 10);
      if (n >= 1 && n <= CHART_RANGE_KEYS.length) {
        setScrub(null);
        setRange(CHART_RANGE_KEYS[n - 1]);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const i = Math.max(0, order.indexOf(sel));
        const next = order[(i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
        if (next) {
          setScrub(null);
          setSel(next);
        }
        e.preventDefault();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [order, sel]);

  const pick = (s: string) => {
    setScrub(null);
    setSel(s);
  };
  const showNote = sel === PORTFOLIO && !!d.fullHistoryUntil && d.values.length > 1;
  // Fixed rows above and below; the chart takes what is left.
  const chartH = Math.max(240, height - 44 - 96 - 70 - (showNote ? 40 : 0) - 24);

  return (
    <View style={{ width, height }}>
      <HoldingPicker sel={sel} holdings={d.holdings} extra={d.extra} onSel={pick} contentStyle={{ paddingHorizontal: 0 }} />

      <View style={styles.heroRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            {sel !== PORTFOLIO ? <Logo uri={d.logo} symbol={sel} size={24} /> : null}
            <Text style={styles.name} numberOfLines={1}>
              {d.name}
            </Text>
            <Text style={styles.label}>
              {r.day ? fmtDay(r.day) : sel === PORTFOLIO ? 'Value' : 'Price'}
            </Text>
          </View>
          <View style={styles.valueRow}>
            <Ticker value={fmtMoney(r.shown)} style={styles.value} />
            {d.values.length > 1 ? (
              <Text style={[styles.change, { color: plColor(r.delta) }]}>
                {dirGlyph(r.delta)} {fmtMoneySigned(r.delta)} ({fmtPct(r.deltaPct)}){' '}
                <Text style={styles.changeWord}>
                  {r.scrubbed !== null ? `since ${fmtDay(d.dates[0])}` : CHART_RANGE_WORD[range]}
                </Text>
              </Text>
            ) : null}
          </View>
        </View>
        <View style={{ width: Math.min(420, width * 0.42) }}>
          <RangePills
            ranges={CHART_RANGE_KEYS}
            value={range}
            accent={tint}
            onChange={(k) => {
              setScrub(null);
              setRange(k);
            }}
          />
        </View>
      </View>

      {d.values.length > 1 || d.selLoading ? (
        <InteractiveChart
          detailed
          hover
          values={d.values}
          dates={d.dates}
          width={width}
          height={chartH}
          loading={d.selLoading}
          loadingText={sel === PORTFOLIO ? d.loadingText : undefined}
          onScrub={setScrub}
          refLines={d.holding ? [{ value: d.holding.avgCost, label: 'Avg cost', color: colors.gold }] : undefined}
          markers={d.markers}
          volumes={d.volumes}
        />
      ) : (
        <View style={{ height: chartH, justifyContent: 'center' }}>
          <HistoryNotice what="Charts" />
        </View>
      )}

      <View style={styles.footRow}>
        <View style={{ flex: 1, minWidth: 0, maxWidth: 640 }}>
          <RangeStats values={d.values} style={{ marginTop: 0 }} />
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          {d.holding ? (
            <PressableScale
              onPress={() => {
                close();
                router.push(`/holding/${d.holding!.symbol}`);
              }}
              style={styles.openLink}>
              <Text style={styles.openLinkTxt}>Open {d.holding.symbol} →</Text>
            </PressableScale>
          ) : null}
          <Text style={styles.keys}>← → holding · 1–6 range · Esc close</Text>
        </View>
      </View>
      {showNote ? <PortfolioNote fullHistoryUntil={d.fullHistoryUntil} shortHistory={d.shortHistory} style={{ marginTop: 8 }} /> : null}
    </View>
  );
}

/**
 * An "Expand" button plus the window it opens, for a chart outside the
 * dashboard (the Charts tab, a stock page). Web layout only.
 */
export function ExpandChart({
  sel,
  range,
  style,
}: {
  sel: string;
  range: ChartRange;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ExpandButton onPress={() => setOpen(true)} style={style} />
      <ExpandModal visible={open} onClose={() => setOpen(false)} title="Charts">
        {({ width, height, close }) => (
          <ExpandedChart initialSel={sel} initialRange={range} width={width} height={height} close={close} />
        )}
      </ExpandModal>
    </>
  );
}

const styles = StyleSheet.create({
  picker: { paddingHorizontal: spacing.lg, gap: 8, paddingVertical: 2 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  pickActive: { backgroundColor: colors.accent + '1F', borderColor: colors.accent + '66' },
  pickTxt: { color: colors.text, fontSize: 13, fontWeight: '700' },
  pickSub: { fontSize: 11, fontWeight: '700', ...tabular },
  note: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: spacing.md },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.lg, marginTop: spacing.md, height: 84 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { color: colors.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 },
  label: { color: colors.muted, fontSize: 13 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md, flexWrap: 'wrap' },
  value: { color: colors.text, fontSize: 36, fontWeight: '800', letterSpacing: -1.2, lineHeight: 44 },
  change: { fontSize: 15, fontWeight: '700', ...tabular },
  changeWord: { color: colors.muted, fontWeight: '600' },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  openLink: { paddingVertical: 2 },
  openLinkTxt: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  keys: { color: colors.faint, fontSize: 11, fontWeight: '600' },
});
