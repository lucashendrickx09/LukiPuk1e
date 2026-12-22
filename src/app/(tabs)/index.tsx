import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { AlertsBell } from '@/components/AlertsBell';
import { fetchDailyCandles, useCandlesVersion } from '@/api/stooq';
import { HistoryNotice } from '@/components/HistoryNotice';
import { showDialog } from '@/components/Dialog';
import {
  Donut,
  DonutLegend,
  HBar,
  InteractiveChart,
  RangeStats,
  RangePills,
  Sparkline,
} from '@/components/charts';
import { Heatmap, HeatmapLegend } from '@/components/Heatmap';
import { easeOut, Enter, Reveal, Ticker, useMotionOK } from '@/components/motion';
import { HeroGlow, Screen } from '@/components/Screen';
import { UnlockBanner } from '@/components/PortfolioFile';
import { PortfolioDashboard } from '@/components/PortfolioDashboard';
import {
  Button,
  Card,
  ChangePill,
  Chip,
  EmptyState,
  Logo,
  SectionHeader,
  Segmented,
  StatusLine,
} from '@/components/ui';
import { UNIVERSE_BY_SYMBOL } from '@/data/universe';
import { buildRecommendations, recKindLabel, Recommendation } from '@/engine/recommend';
import { buildHoldings, SORT_OPTIONS, sortHoldings } from '@/lib/holdings';
import { useLayout } from '@/lib/layout';
import { capSlices, friendlyError } from '@/lib/portfolioStats';
import { useAnalytics } from '@/store/analytics';
import { useCatalog } from '@/store/catalog';
import { useMarket } from '@/store/market';
import { useNotifications } from '@/store/notifications';
import { usePortfolio } from '@/store/portfolio';
import { useResearch } from '@/store/research';
import { useSettings } from '@/store/settings';
import { usePortfolioFile } from '@/store/portfolioFile';
import { useSyncLabel } from '@/store/sync';
import { colors, plColor, spacing, tabular } from '@/theme';
import { Candle, Position } from '@/types';
import { dirGlyph, fmtClock, fmtDay, fmtMoney, fmtMoneySigned, fmtPct } from '@/utils/format';

const POLL_MS = 3 * 60 * 1000;

const RANGES = { '1M': 21, '3M': 63, '6M': 126, '1Y': 252, '2Y': 504 } as const;
type RangeKey = keyof typeof RANGES;
const RANGE_LABEL: Record<RangeKey, string> = {
  '1M': 'past month',
  '3M': 'past 3 months',
  '6M': 'past 6 months',
  '1Y': 'past year',
  '2Y': 'past 2 years',
};

const sevColor = (s: Recommendation['severity']) =>
  s === 'high' ? colors.red : s === 'medium' ? colors.gold : colors.blue;

/** Same history, so the chart need not redraw. */
function sameSeries(a: Candle[] | undefined, b: Candle[]) {
  if (!a || a.length !== b.length) return false;
  const x = a[a.length - 1];
  const y = b[b.length - 1];
  return x.date === y.date && x.close === y.close && a[0].date === b[0].date;
}

export default function PortfolioScreen() {
  const layout = useLayout();
  const syncLabel = useSyncLabel();
  const chartsVersion = usePortfolioFile((s) => s.chartsVersion);
  const { width } = layout;
  const positions = usePortfolio((s) => s.positions);
  const removeSymbol = usePortfolio((s) => s.removeSymbol);
  const loadSample = usePortfolio((s) => s.loadSamplePortfolio);
  const quotes = useMarket((s) => s.quotes);
  const profiles = useMarket((s) => s.profiles);
  const lastError = useMarket((s) => s.lastError);
  const latestRun = useResearch((s) => s.runs[0]);
  const hasKey = useSettings((s) => s.hasFinnhubKey);
  const [candles, setCandles] = useState<Record<string, Candle[]>>({});
  // Which holdings have been asked for since this opened (or since a key was
  // saved). Until every one has, the chart shows a placeholder rather than a
  // line drawn from only the holdings that answered first.
  const [tried, setTried] = useState<Record<string, true>>({});
  const candlesVersion = useCandlesVersion();
  const hasHistoryKey = useSettings((s) => s.hasTwelveDataKey);
  const [scrub, setScrub] = useState<number | null>(null);
  const [allocMode, setAllocMode] = useState<'Industry' | 'Holding'>('Industry');

  const symbols = useMemo(() => [...new Set(positions.map((p) => p.symbol))], [positions]);

  // Live-ish prices: refresh on focus, then every few minutes while focused.
  useFocusEffect(
    useCallback(() => {
      if (symbols.length === 0) return;
      const { refreshQuotes, ensureProfiles } = useMarket.getState();
      refreshQuotes(symbols);
      ensureProfiles(symbols);
      const id = setInterval(() => refreshQuotes(symbols), POLL_MS);
      return () => clearInterval(id);
    }, [symbols]),
  );

  // On focus: generate today's notifications and pre-warm analytics in the
  // background so the Analytics screen opens instantly (both are staleness-throttled).
  useFocusEffect(
    useCallback(() => {
      useNotifications.getState().scan().then(() => {
        // Push anything generated today that the OS hasn't shown yet (e.g. the
        // user granted permission after the alerts were created).
        useNotifications.getState().deliverPending();
      });
      useAnalytics.getState().compute();
    }, []),
  );

  // Daily history for sparklines + the portfolio value line (cached per day).
  useEffect(() => {
    setTried({});
  }, [hasHistoryKey]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Every holding, not only the missing ones: a chart showing older
      // history picks up the fresh copy once it lands (candlesVersion).
      for (const symbol of symbols) {
        const c = await fetchDailyCandles(symbol);
        if (cancelled) return;
        if (c) setCandles((prev) => (sameSeries(prev[symbol], c) ? prev : { ...prev, [symbol]: c }));
        setTried((prev) => (prev[symbol] ? prev : { ...prev, [symbol]: true }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // chartsVersion: your holdings' encrypted history just arrived.
    // candlesVersion: fresher history landed in the cache.
  }, [symbols, chartsVersion, candlesVersion, hasHistoryKey]);
  const loadingCandles = symbols.some((s) => !candles[s] && !tried[s]);
  const historyDone = symbols.filter((s) => candles[s] || tried[s]).length;
  // First load of the day can take a minute or two on the free plan, so count.
  const loadingText =
    symbols.length > 1 ? `Loading price history · ${historyDone} of ${symbols.length}` : undefined;

  const priceOf = (p: Position) => quotes[p.symbol]?.price ?? p.buyPrice;
  const totalValue = positions.reduce((s, p) => s + p.shares * priceOf(p), 0);
  const totalCost = positions.reduce((s, p) => s + p.shares * p.buyPrice, 0);
  const totalPl = totalValue - totalCost;
  const totalPlPct = totalCost > 0 ? (totalPl / totalCost) * 100 : 0;
  const dayChange = positions.reduce((s, p) => s + p.shares * (quotes[p.symbol]?.change ?? 0), 0);

  const sectorOf = (symbol: string) =>
    profiles[symbol]?.sector ?? UNIVERSE_BY_SYMBOL.get(symbol)?.fallbackSector ?? 'Other';

  const sortKey = useSettings((s) => s.sortKey);
  const range = useSettings((s) => s.homeRange);
  const homeMetric = useSettings((s) => s.homeMetric);
  const setSettings = useSettings((s) => s.set);

  // One row per symbol (lots aggregated), then ordered by the chosen sort.
  const holdings = useMemo(
    () => buildHoldings({ positions, quotes, profiles }),
    [positions, quotes, profiles],
  );
  const sortedHoldings = useMemo(() => sortHoldings(holdings, sortKey), [holdings, sortKey]);

  const heatCells = useMemo(() => {
    const total = holdings.reduce((s, h) => s + h.value, 0);
    return holdings.map((h) => ({
      symbol: h.symbol,
      name: h.name,
      value: h.value,
      weightPct: total > 0 ? (h.value / total) * 100 : 0,
      sector: profiles[h.symbol]?.sector ?? h.sector,
      changePct: h.dayChangePct,
      dayChange: h.dayChange,
      plPct: h.plPct,
      pl: h.pl,
      logo: profiles[h.symbol]?.logo,
    }));
  }, [holdings, profiles]);
  // Taller with more holdings so the smallest tiles stay legible, up to a cap.
  const heatHeight = Math.min(340, Math.max(190, 130 + heatCells.length * 22));

  const catalogEntries = useCatalog((s) => s.entries);
  const recs = useMemo(
    () => buildRecommendations({ positions, priceOf, sectorOf, catalog: catalogEntries }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [positions, quotes, profiles, catalogEntries],
  );

  const sectorSlices = useMemo(() => {
    const bySector = new Map<string, number>();
    for (const p of positions) {
      const sector = sectorOf(p.symbol);
      bySector.set(sector, (bySector.get(sector) ?? 0) + p.shares * priceOf(p));
    }
    return capSlices(
      [...bySector.entries()].map(([label, value]) => ({ label, value })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions, quotes, profiles]);

  const weightSlices = useMemo(
    () => capSlices(holdings.map((h) => ({ label: h.symbol, value: h.value }))),
    [holdings],
  );

  // Portfolio value over the chosen range from daily closes. Positions only
  // contribute on dates after their buy date, so buys show up as steps.
  const { values: valueSeries, dates: valueDates } = useMemo(() => {
    const withData = positions.filter((p) => candles[p.symbol]?.length);
    if (withData.length === 0) return { values: [] as number[], dates: [] as string[] };
    const axis = candles[withData[0].symbol].slice(-RANGES[range]).map((c) => c.date);
    const closeMaps = new Map(
      withData.map((p) => [p.id, new Map(candles[p.symbol].map((c) => [c.date, c.close]))]),
    );
    const values = axis.map((date) => {
      let v = 0;
      for (const p of withData) {
        if (date < p.buyDate) continue;
        const close = closeMaps.get(p.id)?.get(date);
        if (close) v += p.shares * close;
      }
      return v;
    });
    return { values, dates: axis };
  }, [positions, candles, range]);

  // What the hero shows: live totals, or the point under the finger.
  const scrubbed = scrub !== null && valueSeries[scrub] !== undefined ? valueSeries[scrub] : null;
  const rangeBase = valueSeries[0] ?? 0;
  const heroValue = scrubbed ?? totalValue;
  const heroChange = scrubbed !== null ? scrubbed - rangeBase : dayChange;
  const heroChangePct =
    scrubbed !== null
      ? rangeBase > 0
        ? ((scrubbed - rangeBase) / rangeBase) * 100
        : 0
      : totalValue - dayChange > 0
        ? (dayChange / (totalValue - dayChange)) * 100
        : 0;
  const heroPeriod = scrubbed !== null ? RANGE_LABEL[range] : 'today';

  const lastUpdated = useMemo(
    () => Math.max(0, ...symbols.map((s) => quotes[s]?.updatedAt ?? 0)),
    [symbols, quotes],
  );

  const plMaxAbs = Math.max(1, ...holdings.map((h) => Math.abs(h.plPct)));

  if (positions.length === 0) {
    return (
      <Screen title="Portfolio" right={<AlertsBell />} contentStyle={{ flexGrow: 1 }}>
        <View style={{ flex: 1, justifyContent: 'center', width: '100%', maxWidth: 480, alignSelf: 'center' }}>
          <UnlockBanner />
          <Enter>
            <EmptyState
              icon="pie-chart"
              title="No positions yet"
              body="Track what you own: import a portfolio from a spreadsheet, add positions manually, or load the sample to explore."
            />
          </Enter>
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <Enter index={1}>
              <Button label="Import portfolio" onPress={() => router.push('/import-portfolio')} />
            </Enter>
            <Enter index={2}>
              <Button label="Add a position manually" variant="secondary" onPress={() => router.push('/add-position')} />
            </Enter>
            <Enter index={3}>
              <Button label="Load sample portfolio" variant="ghost" onPress={loadSample} />
            </Enter>
          </View>
        </View>
      </Screen>
    );
  }

  // A wide screen gets the dashboard: sections side by side rather than one
  // long column. The phone layout below is unchanged.
  if (layout.desktop) {
    return (
      <PortfolioDashboard
        holdings={holdings}
        heatCells={heatCells}
        candles={candles}
        loadingCandles={loadingCandles}
        loadingText={loadingText}
        valueSeries={valueSeries}
        valueDates={valueDates}
        range={range}
        onRange={(r) => setSettings({ homeRange: r })}
        sortKey={sortKey}
        onSort={(k) => setSettings({ sortKey: k })}
        lastUpdated={lastUpdated}
        lastError={lastError}
        onRetry={() => useMarket.getState().refreshQuotes(symbols, true)}
        hasKey={hasKey}
        recs={recs}
        latestRun={latestRun}
        logos={Object.fromEntries(symbols.map((s) => [s, profiles[s]?.logo]))}
      />
    );
  }

  const todayPct = totalValue - dayChange > 0 ? (dayChange / (totalValue - dayChange)) * 100 : 0;
  const chartUp = valueSeries.length > 1 ? valueSeries[valueSeries.length - 1] >= valueSeries[0] : dayChange >= 0;
  const chartColor = chartUp ? colors.green : colors.red;
  const byMove = [...holdings].sort((a, b) => b.dayChangePct - a.dayChangePct);
  const best = byMove[0];
  const worst = byMove[byMove.length - 1];
  const biggest = [...holdings].sort((a, b) => b.value - a.value)[0];
  const upCount = holdings.filter((h) => h.dayChangePct > 0).length;
  const allocSlices = allocMode === 'Industry' ? sectorSlices : weightSlices;

  return (
    <Screen
      title="Portfolio"
      right={<AlertsBell />}
      subtitle={`${fmtMoney(totalValue)}  ${dirGlyph(dayChange)} ${fmtPct(todayPct)}`}
      subtitleColor={plColor(dayChange)}
      subtitleAfter={120}>
      <HeroGlow color={dayChange >= 0 ? colors.green : colors.red} />
      <UnlockBanner />

      {/* The hero answers the three questions a returning user has, in the
          order they ask them: how much, how did it move, what shape. Hold the
          chart to read any day — the big numbers swap rather than a tooltip
          appearing under your finger, and the digits roll to each new value. */}
      <Enter>
        <Text style={styles.heroLabel}>
          {scrubbed !== null ? fmtDay(valueDates[scrub as number]) : 'Total value'}
          {hasKey || scrubbed !== null ? '' : ' · demo prices'}
        </Text>
        <Ticker value={fmtMoney(heroValue)} style={styles.heroValue} />
        <View style={styles.heroChangeRow}>
          <Text style={[styles.heroChange, { color: plColor(heroChange) }]}>
            {dirGlyph(heroChange)} {fmtMoneySigned(heroChange)} ({fmtPct(heroChangePct)})
          </Text>
          <Text style={styles.heroPeriod}>{heroPeriod === 'today' ? 'Today' : heroPeriod}</Text>
        </View>
        {/* Kept in the layout while scrubbing so nothing below jumps. */}
        <Text style={[styles.allTime, scrubbed !== null && { opacity: 0 }]}>
          {fmtMoneySigned(totalPl)} ({fmtPct(totalPlPct)}) all time
        </Text>
      </Enter>

      {/* When there is no history, say so in one line instead of holding
          230px of empty chart open above the holdings. */}
      {valueSeries.length > 1 || loadingCandles ? (
        <Enter index={1}>
          <View style={styles.chartBleed}>
            <InteractiveChart
              values={valueSeries}
              dates={valueDates}
              width={width - spacing.lg - 6}
              height={236}
              loading={loadingCandles}
              loadingText={loadingText}
              onScrub={setScrub}
            />
          </View>
          <RangePills
            ranges={['1M', '3M', '6M', '1Y', '2Y'] as const}
            value={range}
            accent={chartColor}
            onChange={(r) => {
              setScrub(null);
              setSettings({ homeRange: r });
            }}
          />
          <RangeStats values={valueSeries} />
        </Enter>
      ) : (
        <HistoryNotice what="Value charts" />
      )}

      {lastError ? (
        <StatusLine
          text={friendlyError(lastError)}
          tone="warn"
          onRetry={() => useMarket.getState().refreshQuotes(symbols, true)}
        />
      ) : lastUpdated > 0 ? (
        <StatusLine text={`Updated ${fmtClock(lastUpdated)}${syncLabel ? ` · ${syncLabel}` : ''}`} />
      ) : null}

      {/* Today at a glance: a strip of small tiles you can flick through. */}
      {holdings.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.stripBleed}
          contentContainerStyle={styles.strip}>
          <Enter index={2}>
            <StatTile
              label="Best today"
              value={best.symbol}
              sub={`${dirGlyph(best.dayChangePct)} ${fmtPct(best.dayChangePct)}`}
              tint={plColor(best.dayChangePct)}
              onPress={() => router.push(`/holding/${best.symbol}`)}
            />
          </Enter>
          <Enter index={3}>
            <StatTile
              label="Worst today"
              value={worst.symbol}
              sub={`${dirGlyph(worst.dayChangePct)} ${fmtPct(worst.dayChangePct)}`}
              tint={plColor(worst.dayChangePct)}
              onPress={() => router.push(`/holding/${worst.symbol}`)}
            />
          </Enter>
          <Enter index={4}>
            <StatTile
              label="Breadth"
              value={`${upCount} of ${holdings.length}`}
              sub="rising today"
              tint={colors.blue}
            />
          </Enter>
          <Enter index={5}>
            <StatTile
              label="Largest stake"
              value={biggest.symbol}
              sub={`${fmtPct(totalValue > 0 ? (biggest.value / totalValue) * 100 : 0, false)} of portfolio`}
              tint={colors.gold}
              onPress={() => router.push(`/holding/${biggest.symbol}`)}
            />
          </Enter>
        </ScrollView>
      ) : null}

      {/* Holdings come straight after the money. */}
      <SectionHeader title="Holdings">
        {/* What the right-hand number means: today's move or total gain. */}
        <Segmented
          options={['today', 'total'] as const}
          value={homeMetric}
          format={(m) => (m === 'today' ? 'Today' : 'Total')}
          onChange={(m) => setSettings({ homeMetric: m })}
          style={{ width: 132 }}
        />
      </SectionHeader>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.stripBleed}
        contentContainerStyle={[styles.strip, { paddingBottom: spacing.md }]}>
        {SORT_OPTIONS.map((opt) => {
          const active = opt.key === sortKey;
          return (
            <TouchableOpacity
              key={opt.key}
              onPress={() => setSettings({ sortKey: opt.key })}
              accessibilityRole="button"
              accessibilityState={active ? { selected: true } : {}}
              activeOpacity={0.7}
              style={[styles.sortChip, active && styles.sortChipActive]}>
              <Text style={[styles.sortChipTxt, active && styles.sortChipTxtActive]}>{opt.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* One grouped list, the way iOS and Robinhood do it, instead of a
          stack of separate boxes. Re-sorting slides rows to their new places. */}
      <View style={styles.list}>
        {sortedHoldings.map((h, i) => (
          <HoldingRow
            key={h.symbol}
            index={i}
            first={i === 0}
            symbol={h.symbol}
            shares={h.shares}
            price={h.price}
            value={h.value}
            pct={homeMetric === 'today' ? h.dayChangePct : h.plPct}
            spark={(candles[h.symbol] ?? []).slice(-30).map((c) => c.close)}
            logo={profiles[h.symbol]?.logo}
            onPress={() => router.push(`/holding/${h.symbol}`)}
            onLongPress={() =>
              showDialog(h.symbol, `Remove ${h.symbol} from your portfolio?`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => removeSymbol(h.symbol) },
              ])
            }
          />
        ))}
        <View style={styles.listFoot}>
          <TouchableOpacity style={styles.footBtn} activeOpacity={0.7} onPress={() => router.push('/add-position')}>
            <Ionicons name="add-circle" size={18} color={colors.blue} />
            <Text style={styles.footTxt}>Add position</Text>
          </TouchableOpacity>
          <View style={styles.footDivider} />
          <TouchableOpacity style={styles.footBtn} activeOpacity={0.7} onPress={() => router.push('/import-portfolio')}>
            <Ionicons name="cloud-upload-outline" size={18} color={colors.blue} />
            <Text style={styles.footTxt}>Import</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Market map: area = what the position is worth, colour = today's move.
          The full version with sector grouping and a Total P/L lens is on
          /market-map. */}
      <SectionHeader title="Market map" action="Expand" onAction={() => router.push('/market-map')} />
      <Reveal>
        <Card onPress={() => router.push('/market-map')} accessibilityLabel="Open the market map">
          <Text style={styles.cardSub}>Size is what it is worth, colour is today&apos;s move</Text>
          <View style={{ marginTop: spacing.md }} pointerEvents="none">
            <Heatmap cells={heatCells} width={width - spacing.lg * 4} height={heatHeight} />
          </View>
          <HeatmapLegend />
        </Card>
      </Reveal>

      <SectionHeader title="Allocation" action="Analytics" onAction={() => router.push('/analytics')} />
      <Reveal>
        <Card>
          <Segmented
            options={['Industry', 'Holding'] as const}
            value={allocMode}
            onChange={setAllocMode}
            style={{ marginBottom: spacing.lg }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
            <Donut
              key={allocMode}
              slices={allocSlices}
              center={String(allocMode === 'Industry' ? sectorSlices.length : holdings.length)}
              centerSub={allocMode === 'Industry' ? 'industries' : 'holdings'}
            />
            <DonutLegend slices={allocSlices} />
          </View>
        </Card>
      </Reveal>

      {/* One bar per company, matching the list above. Bars grow in as the
          card scrolls into view. */}
      <SectionHeader title="Profit & loss" />
      <Reveal>
        <Card>
          {sortedHoldings.map((h) => (
            <HBar key={h.symbol} label={h.symbol} value={h.plPct} maxAbs={plMaxAbs} suffix={fmtPct(h.plPct)} />
          ))}
        </Card>
      </Reveal>

      {recs.length > 0 ? (
        <>
          <SectionHeader title="Suggestions" />
          {recs.map((r, i) => (
            <Reveal key={r.id} delay={Math.min(i, 3) * 60}>
              <Card
                onPress={r.symbols.length > 0 ? () => router.push(`/company/${r.symbols[0]}`) : undefined}
                style={[styles.recCard, { opacity: r.symbols.length === 0 ? 0.7 : 1 }]}>
                <View style={[styles.recAccent, { backgroundColor: sevColor(r.severity) }]} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Chip label={recKindLabel(r.kind)} color={sevColor(r.severity)} />
                  <Text style={styles.recTitle}>{r.title}</Text>
                </View>
                <Text style={styles.recDetail}>{r.detail}</Text>
              </Card>
            </Reveal>
          ))}
          <Text style={styles.recNote}>
            Educational suggestions from your holdings + catalog — not financial advice.
          </Text>
        </>
      ) : null}

      <SectionHeader title="Go deeper" />
      <Reveal>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <DeeperTile
            icon="analytics"
            tint={colors.blue}
            title="Analytics"
            body="Risk, drawdown and diversification vs the S&P 500"
            onPress={() => router.push('/analytics')}
          />
          <DeeperTile
            icon="flask"
            tint={colors.purple}
            title="Deep research"
            body={
              latestRun
                ? latestRun.actions.length > 0
                  ? latestRun.actions[0].headline
                  : 'Researched — nothing worth changing right now.'
                : 'Filings, bank research and insider trades for what you own'
            }
            onPress={() => router.push('/research')}
          />
        </View>
      </Reveal>
    </Screen>
  );
}

/** One small "today at a glance" tile in the flickable strip. */
function StatTile({
  label,
  value,
  sub,
  tint,
  onPress,
}: {
  label: string;
  value: string;
  sub: string;
  tint: string;
  onPress?: () => void;
}) {
  return (
    <Card onPress={onPress} style={styles.statTile}>
      <View style={[styles.statDot, { backgroundColor: tint }]} />
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.statSub, { color: tint === colors.blue || tint === colors.gold ? colors.muted : tint }]} numberOfLines={1}>
        {sub}
      </Text>
    </Card>
  );
}

/** A row in the grouped holdings list. */
function HoldingRow({
  index,
  first,
  symbol,
  shares,
  price,
  value,
  pct,
  spark,
  logo,
  onPress,
  onLongPress,
}: {
  index: number;
  first: boolean;
  symbol: string;
  shares: number;
  price: number;
  value: number;
  pct: number;
  spark: number[];
  logo?: string;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const ok = useMotionOK();
  return (
    <Animated.View
      layout={ok ? LinearTransition.springify().damping(20).stiffness(180) : undefined}
      entering={
        ok && index < 12
          ? FadeInDown.delay(180 + index * 45).duration(480).easing(easeOut)
          : undefined
      }>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="button"
        accessibilityLabel={`${symbol}, ${fmtMoney(value)}, ${fmtPct(pct)}`}
        style={(s) => [styles.row, (s as { pressed?: boolean }).pressed && styles.rowPressed]}>
        {!first ? <View style={styles.rowDivider} /> : null}
        <Logo uri={logo} symbol={symbol} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.rowSymbol}>{symbol}</Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {shares} × {fmtMoney(price)}
          </Text>
        </View>
        {spark.length > 1 ? <Sparkline values={spark} width={60} height={26} /> : null}
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={styles.rowValue}>{fmtMoney(value, 0)}</Text>
          <ChangePill value={pct} size={12} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** A big friendly link tile into a deeper screen. */
function DeeperTile({
  icon,
  tint,
  title,
  body,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tint: string;
  title: string;
  body: string;
  onPress: () => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Card onPress={onPress} style={[styles.deeper, { borderColor: tint + '33', borderTopColor: tint + '55' }]}>
        <View style={[styles.deeperIcon, { backgroundColor: tint + '22' }]}>
          <Ionicons name={icon} size={20} color={tint} />
        </View>
        <Text style={styles.deeperTitle}>{title}</Text>
        <Text style={styles.deeperBody} numberOfLines={3}>
          {body}
        </Text>
        <Text style={[styles.deeperGo, { color: tint }]}>Open →</Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  heroLabel: { color: colors.muted, fontSize: 14, fontWeight: '600', ...tabular },
  heroValue: { color: colors.text, fontSize: 44, fontWeight: '800', letterSpacing: -1.5, lineHeight: 52 },
  heroChangeRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 },
  heroChange: { fontSize: 16, fontWeight: '700', ...tabular },
  heroPeriod: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  allTime: { color: colors.faint, fontSize: 13, marginTop: 3, ...tabular },
  // Bleeds off the left edge; stops short on the right so the live dot breathes.
  chartBleed: { marginLeft: -spacing.lg, marginTop: spacing.lg, marginBottom: spacing.xs },
  stripBleed: { marginHorizontal: -spacing.lg, marginTop: spacing.lg },
  strip: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  statTile: { width: 138, marginBottom: 0, padding: 14, paddingTop: 12 },
  statDot: { width: 6, height: 6, borderRadius: 3, marginBottom: 8 },
  statLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 3, letterSpacing: -0.3, ...tabular },
  statSub: { fontSize: 12, fontWeight: '700', marginTop: 2, ...tabular },
  sortChip: {
    paddingHorizontal: 14,
    height: 34,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  sortChipActive: { backgroundColor: colors.blue + '22', borderColor: colors.blue + '66' },
  sortChipTxt: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  sortChipTxtActive: { color: colors.blue, fontWeight: '700' },
  list: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderTopColor: colors.highlight,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 13,
    minHeight: 68,
  },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  rowDivider: {
    position: 'absolute',
    top: 0,
    left: 68,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  rowSymbol: { color: colors.text, fontWeight: '700', fontSize: 16, letterSpacing: -0.2 },
  rowSub: { color: colors.faint, fontSize: 12, marginTop: 2, ...tabular },
  rowValue: { color: colors.text, fontWeight: '700', fontSize: 15, ...tabular },
  listFoot: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  footBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  footDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 12 },
  footTxt: { color: colors.blue, fontSize: 14, fontWeight: '700' },
  cardSub: { color: colors.muted, fontSize: 13 },
  recCard: { overflow: 'hidden', paddingLeft: spacing.lg + 4 },
  recAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  recTitle: { color: colors.text, fontSize: 15, fontWeight: '700', flex: 1 },
  recDetail: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 8 },
  recNote: { color: colors.faint, fontSize: 11, marginBottom: spacing.md },
  deeper: { flex: 1, minHeight: 170, marginBottom: 0 },
  deeperIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  deeperTitle: { color: colors.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  deeperBody: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4, flex: 1 },
  deeperGo: { fontSize: 13, fontWeight: '800', marginTop: spacing.md },
});
