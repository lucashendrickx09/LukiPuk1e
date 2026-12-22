import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlertsBell } from '@/components/AlertsBell';
import { ChartMarker, HBar, InteractiveChart, RangePills, RangeStats } from '@/components/charts';
import { HistoryNotice } from '@/components/HistoryNotice';
import { Enter, PressableScale, Reveal, Ticker } from '@/components/motion';
import { HeroGlow, Screen } from '@/components/Screen';
import { Card, EmptyState, Logo, SectionHeader } from '@/components/ui';
import { portfolioValueSeries, ShortHistory, useHistory } from '@/lib/history';
import { buildHoldings } from '@/lib/holdings';
import { readableColumn, useLayout } from '@/lib/layout';
import { useMarket } from '@/store/market';
import { usePortfolio } from '@/store/portfolio';
import { useSettings } from '@/store/settings';
import { colors, plColor, radius, spacing, tabular } from '@/theme';
import { dirGlyph, fmtDay, fmtMoney, fmtMoneySigned, fmtPct } from '@/utils/format';

// The detailed charts: your portfolio or any one holding, with the price
// scale, dates, high and low, a crosshair, your average cost and the days you
// bought. The Portfolio tab and stock pages keep the simple line and link here.

const RANGES = { '1M': 21, '3M': 63, '6M': 126, '1Y': 252, '2Y': 504, '5Y': 1260 } as const;
type RangeKey = keyof typeof RANGES;
const RANGE_KEYS = Object.keys(RANGES) as RangeKey[];
const RANGE_WORD: Record<RangeKey, string> = {
  '1M': 'past month',
  '3M': 'past 3 months',
  '6M': 'past 6 months',
  '1Y': 'past year',
  '2Y': 'past 2 years',
  '5Y': 'past 5 years',
};
const PORTFOLIO = 'portfolio';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (d: string) => `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

export default function ChartsScreen() {
  const layout = useLayout();
  const params = useLocalSearchParams<{ symbol?: string; t?: string }>();
  const positions = usePortfolio((s) => s.positions);
  const quotes = useMarket((s) => s.quotes);
  const profiles = useMarket((s) => s.profiles);
  const fullHistoryUntil = useSettings((s) => s.fullHistoryUntil);

  // What to chart. A link from a stock page sets it; `t` makes the same link
  // work twice in a row after you have picked something else here.
  const [sel, setSel] = useState<string>(params.symbol?.toUpperCase() || PORTFOLIO);
  useEffect(() => {
    if (params.symbol) setSel(params.symbol.toLowerCase() === PORTFOLIO ? PORTFOLIO : params.symbol.toUpperCase());
  }, [params.symbol, params.t]);
  const [range, setRange] = useState<RangeKey>('1Y');
  const [scrub, setScrub] = useState<number | null>(null);

  const holdings = useMemo(
    () => buildHoldings({ positions, quotes, profiles }).sort((a, b) => b.value - a.value),
    [positions, quotes, profiles],
  );
  const holding = holdings.find((h) => h.symbol === sel);
  // A company from Discover, not in your portfolio: charted all the same.
  const extra = sel !== PORTFOLIO && !holding ? sel : null;
  // The one you are looking at loads first.
  const symbols = useMemo(() => {
    const all = holdings.map((h) => h.symbol);
    if (extra) all.push(extra);
    return sel !== PORTFOLIO ? [sel, ...all.filter((s) => s !== sel)] : all;
  }, [holdings, extra, sel]);
  const { candles, loading, loadingText } = useHistory(symbols);

  const days = RANGES[range];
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

  // Each holding's move over the same range, for the list under the portfolio.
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
  const movesMax = Math.max(1, ...moves.map((m) => Math.abs(m.pct)));

  if (positions.length === 0 && !extra) {
    return (
      <Screen title="Charts" right={<AlertsBell />} contentStyle={{ flexGrow: 1 }}>
        <View style={styles.center}>
          <Enter>
            <EmptyState
              icon="stats-chart"
              title="Nothing to chart yet"
              body="Add your holdings and this is where their detailed charts live: price scale, highs and lows, your average cost and the days you bought."
              action="Go to Portfolio"
              onAction={() => router.push('/')}
            />
          </Enter>
        </View>
      </Screen>
    );
  }

  const start = values[0];
  const end = values[values.length - 1];
  const scrubbed = scrub !== null && values[scrub] !== undefined ? values[scrub] : null;
  const shown = scrubbed ?? (sel === PORTFOLIO ? holdings.reduce((s, h) => s + h.value, 0) : (quotes[sel]?.price ?? end));
  const delta = values.length > 1 ? (scrubbed ?? end) - start : 0;
  const deltaPct = start ? (delta / start) * 100 : 0;
  const up = values.length > 1 ? end >= start : true;
  const tint = up ? colors.green : colors.red;
  const name =
    sel === PORTFOLIO ? 'Your portfolio' : (holding?.name ?? profiles[sel]?.name ?? sel);

  const chartW = layout.desktop ? Math.min(layout.readableWidth, 760) - spacing.lg * 2 : layout.width - spacing.lg - 6;

  return (
    <Screen title="Charts" right={<AlertsBell />} contentStyle={readableColumn}>
      {!layout.desktop ? <HeroGlow color={tint} height={420} /> : null}

      {/* What to chart: the whole portfolio, or one holding. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.pickerBleed}
        contentContainerStyle={styles.picker}>
        <Pick label="Portfolio" icon="pie-chart" active={sel === PORTFOLIO} onPress={() => { setScrub(null); setSel(PORTFOLIO); }} />
        {holdings.map((h) => (
          <Pick
            key={h.symbol}
            label={h.symbol}
            sub={fmtPct(h.dayChangePct)}
            subColor={plColor(h.dayChangePct)}
            active={sel === h.symbol}
            onPress={() => {
              setScrub(null);
              setSel(h.symbol);
            }}
          />
        ))}
        {extra ? <Pick label={extra} active onPress={() => {}} /> : null}
      </ScrollView>

      <Enter key={sel}>
        <View style={styles.titleRow}>
          {sel !== PORTFOLIO ? <Logo uri={profiles[sel]?.logo} symbol={sel} size={28} /> : null}
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
        </View>
        <Text style={styles.label}>
          {scrubbed !== null && dates[scrub as number] ? fmtDay(dates[scrub as number]) : sel === PORTFOLIO ? 'Value' : 'Price'}
        </Text>
        <Ticker value={fmtMoney(shown)} style={styles.value} />
        {values.length > 1 ? (
          <Text style={[styles.change, { color: plColor(delta) }]}>
            {dirGlyph(delta)} {fmtMoneySigned(delta)} ({fmtPct(deltaPct)}){' '}
            <Text style={styles.changeWord}>{scrubbed !== null ? `since ${fmtDay(dates[0])}` : RANGE_WORD[range]}</Text>
          </Text>
        ) : null}
      </Enter>

      {values.length > 1 || selLoading ? (
        <>
          <View style={{ marginLeft: layout.desktop ? 0 : -spacing.lg, marginTop: spacing.lg }}>
            <InteractiveChart
              detailed
              values={values}
              dates={dates}
              width={chartW}
              height={layout.desktop ? 340 : 300}
              loading={selLoading}
              loadingText={sel === PORTFOLIO ? loadingText : undefined}
              onScrub={setScrub}
              refLines={holding ? [{ value: holding.avgCost, label: 'Avg cost', color: colors.gold }] : undefined}
              markers={markers}
              volumes={volumes}
            />
          </View>
          <View style={{ marginTop: spacing.sm }}>
            <RangePills
              ranges={RANGE_KEYS}
              value={range}
              accent={tint}
              onChange={(r) => {
                setScrub(null);
                setRange(r);
              }}
            />
          </View>
          <RangeStats values={values} />
          {sel === PORTFOLIO && fullHistoryUntil && values.length > 1 ? (
            <Text style={styles.note}>
              Holdings you had on {fmtDay(fullHistoryUntil)} are shown as if held the whole time. Stocks you add
              after that count from the day you bought them.
              {shortHistory.length
                ? ` ${shortHistory.map((h) => `${h.symbol} (${monthYear(h.since)})`).join(', ')} ${
                    shortHistory.length === 1 ? 'has' : 'have'
                  } prices only from then, so ${shortHistory.length === 1 ? 'it is' : 'they are'} held at the first price before that.`
                : ''}
            </Text>
          ) : null}
        </>
      ) : (
        <HistoryNotice what="Charts" style={{ marginTop: spacing.lg }} />
      )}

      {holding ? (
        <Reveal>
          <Card style={{ marginTop: spacing.lg }}>
            <View style={styles.legendRow}>
              <View style={[styles.legendDash, { borderColor: colors.gold }]} />
              <Text style={styles.legendTxt}>
                Avg cost <Text style={styles.legendVal}>{fmtMoney(holding.avgCost)}</Text>
              </Text>
              {markers.length ? (
                <>
                  <View style={[styles.legendDot, { backgroundColor: colors.gold }]} />
                  <Text style={styles.legendTxt}>{markers.length === 1 ? 'Bought' : `${markers.length} buys`}</Text>
                </>
              ) : null}
              {volumes ? (
                <>
                  <View style={[styles.legendBar, { backgroundColor: colors.green }]} />
                  <View style={[styles.legendBar, { backgroundColor: colors.red, marginLeft: 0, height: 7 }]} />
                  <Text style={styles.legendTxt}>Volume</Text>
                </>
              ) : null}
            </View>
            <Text style={styles.positionLine}>
              {holding.shares} shares worth {fmtMoney(holding.value, 0)} ·{' '}
              <Text style={{ color: plColor(holding.pl) }}>
                {fmtMoneySigned(holding.pl, 0)} ({fmtPct(holding.plPct)})
              </Text>{' '}
              since you bought
            </Text>
            <PressableScale onPress={() => router.push(`/holding/${holding.symbol}`)} style={styles.openLink}>
              <Text style={styles.openLinkTxt}>Open {holding.symbol} →</Text>
            </PressableScale>
          </Card>
        </Reveal>
      ) : null}

      {sel === PORTFOLIO && moves.length > 1 ? (
        <>
          <SectionHeader title={`Each holding, ${RANGE_WORD[range]}`} />
          <Reveal>
            <Card>
              {moves.map((m) => (
                <Pressable
                  key={m.symbol}
                  accessibilityRole="button"
                  accessibilityLabel={`Chart ${m.symbol}`}
                  onPress={() => {
                    setScrub(null);
                    setSel(m.symbol);
                  }}>
                  <HBar label={m.symbol} value={m.pct} maxAbs={movesMax} suffix={fmtPct(m.pct)} />
                </Pressable>
              ))}
              <Text style={styles.hint}>Tap one to chart it.</Text>
            </Card>
          </Reveal>
        </>
      ) : null}
    </Screen>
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
      {icon ? <Ionicons name={icon} size={13} color={active ? colors.blue : colors.muted} /> : null}
      <Text style={[styles.pickTxt, active && { color: colors.blue }]}>{label}</Text>
      {sub ? <Text style={[styles.pickSub, { color: subColor }]}>{sub}</Text> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
  pickerBleed: { marginHorizontal: -spacing.lg, flexGrow: 0 },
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
  pickActive: { backgroundColor: colors.blue + '1F', borderColor: colors.blue + '66' },
  pickTxt: { color: colors.text, fontSize: 13, fontWeight: '700' },
  pickSub: { fontSize: 11, fontWeight: '700', ...tabular },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.lg },
  name: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 },
  label: { color: colors.muted, fontSize: 13, marginTop: spacing.md },
  value: { color: colors.text, fontSize: 40, fontWeight: '800', letterSpacing: -1.3, lineHeight: 48 },
  change: { fontSize: 15, fontWeight: '700', marginTop: 2, ...tabular },
  changeWord: { color: colors.muted, fontWeight: '600' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  legendDash: { width: 16, borderTopWidth: 2, borderStyle: 'dashed' },
  legendDot: { width: 9, height: 9, borderRadius: 5, marginLeft: spacing.md },
  legendTxt: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  legendVal: { color: colors.text, fontWeight: '700', ...tabular },
  positionLine: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: spacing.sm, ...tabular },
  openLink: { alignSelf: 'flex-start', marginTop: spacing.sm, paddingVertical: 4 },
  openLinkTxt: { color: colors.blue, fontSize: 14, fontWeight: '700' },
  hint: { color: colors.faint, fontSize: 12, marginTop: spacing.sm },
  note: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: spacing.md },
  legendBar: { width: 4, height: 11, borderRadius: 1, marginLeft: spacing.md, opacity: 0.8 },
});
