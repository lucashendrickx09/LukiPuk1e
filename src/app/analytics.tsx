import { Stack } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CompareBars,
  CorrelationHeatmap,
  Donut,
  DonutLegend,
  DrawdownChart,
  HBar,
  InteractiveChart,
  RangePills,
} from '@/components/charts';
import { HistoryNotice } from '@/components/HistoryNotice';
import {
  BadDays,
  DropList,
  HoldingsGrid,
  Legend,
  MARKET,
  MonthGrid,
  PeriodTable,
  RiskBars,
  StandoutList,
  YOU,
} from '@/components/insightCards';
import { Enter, Skeleton } from '@/components/motion';
import { Button, Card, EmptyState, SectionTitle, Segmented } from '@/components/ui';
import { Insights } from '@/engine/insights';
import { useHistory } from '@/lib/history';
import { buildHoldings } from '@/lib/holdings';
import { readableColumn, useLayout } from '@/lib/layout';
import { useInsights } from '@/lib/useInsights';
import { useAnalytics } from '@/store/analytics';
import { useMarket } from '@/store/market';
import { usePortfolio } from '@/store/portfolio';
import { colors, plColor, spacing } from '@/theme';
import { fmtDay, fmtMoney, fmtPct } from '@/utils/format';

const VIEWS = ['Overview', 'Returns', 'Risk', 'Holdings'] as const;
type View4 = (typeof VIEWS)[number];

const SPANS = { '6M': 126, '1Y': 252, '3Y': 756, '5Y': 1260 } as const;
type Span = keyof typeof SPANS;

// Plain-English explanation for each metric (shown in the tap-through sheet).
const EXPL: Record<string, string> = {
  Sharpe:
    'Excess return per unit of total risk (volatility), versus a risk-free rate. It tells you whether your returns came from smart strategy or reckless risk-taking. Above 1.0 is good; above 2.0 is excellent.',
  Sortino:
    'Like Sharpe, but it only penalises downside volatility (losses), ignoring big upside swings. If you don’t mind wild moves to the upside, this is the fairer measure of your downside protection.',
  Volatility:
    'Annualised standard deviation of your daily returns — how much your portfolio bounces around. Higher means a wilder ride.',
  'Max drawdown':
    'The largest peak-to-trough drop over the period — the worst-case historical pain. It stress-tests how far your portfolio fell from a high before recovering.',
  Beta:
    'Your systematic market risk. 1.0 moves in sync with the market; 1.3 swings ~30% more than the market; 0.7 cushions you in a crash but lags in a rally. Below 1.0 is more defensive.',
  Alpha:
    'The value your specific choices added beyond what Beta predicted. If the market rose 10%, Beta predicted 10%, but you made 12%, your Alpha is +2%. Zero or negative Alpha means a cheap index fund would have served you better.',
  'R²':
    'How much of your portfolio’s movement is explained by the benchmark (0–100%). 95% means you’ve essentially built an index fund; 50% means your portfolio marches to its own beat.',
  'Information ratio':
    'How consistently you beat the benchmark per unit of tracking error. A high IR is evidence of real, repeatable skill rather than one lucky month.',
  'Effective holdings':
    'Your true diversification (1 / Herfindahl index). Ten equal positions = 10; if one position dominates, this drops well below your headline count.',
  'Top position':
    'The share of your portfolio in your single largest holding. Heavy concentration means one stock drives your outcome.',
  'Sector concentration':
    'The share of your portfolio in your largest sector. High concentration means a sector shock hits you hard.',
  'When it rises':
    'Your total gain on the days the S&P 500 went up, divided by its own gain on those days, over the past year. 1.10 means you gained about 1.10% for each 1% it gained.',
  'When it falls':
    'The same for the days the S&P 500 went down. Lower is gentler: 0.80 means you lost about 0.80% for each 1% it lost, and 1.20 means you fell harder than the market.',
  Correlation:
    'How holdings move together, from -1 (opposite) to +1 (identical). If everything is +0.8 or higher, you’re not diversified — you own different versions of the same risk.',
  'Weighted P/E':
    'Your portfolio’s value-weighted price-to-earnings ratio — a rough gauge of how expensively your holdings are priced.',
  'Dividend yield':
    'The value-weighted annual dividend income your holdings pay, as a percent of value.',
};

function ratio(n: number): string {
  return isFinite(n) ? n.toFixed(2) : '–';
}

/**
 * You and the market from the same starting line, as percent gained. Sits in
 * its own component so reading the chart redraws only the chart.
 */
function GrowthChart({ data, width }: { data: Insights; width: number }) {
  const spans = (Object.keys(SPANS) as Span[]).filter((k) => data.dates.length >= SPANS[k]);
  const [picked, setPicked] = useState<Span>('1Y');
  const [scrub, setScrub] = useState<number | null>(null);
  const span = spans.includes(picked) ? picked : spans[spans.length - 1];
  const { dates, you, market } = useMemo(() => {
    const take = span ? SPANS[span] : data.dates.length;
    const rebase = (a: number[]) => a.slice(-take).map((v, _, w) => (v / w[0] - 1) * 100);
    const from = data.dates.length - Math.min(take, data.dates.length);
    return {
      dates: data.dates.slice(-take),
      you: rebase(data.you),
      market: data.market && data.market[from] > 0 ? rebase(data.market) : null,
    };
  }, [data, span]);
  const at = scrub !== null && scrub < you.length ? scrub : you.length - 1;
  const figure = (label: string, v: number, color: string) => (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
        <Text style={styles.figureLabel}>{label}</Text>
      </View>
      <Text style={[styles.figure, { color: plColor(v) }]}>{fmtPct(v)}</Text>
    </View>
  );
  return (
    <>
      <View style={{ flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-end' }}>
        {figure('What you own', you[at], YOU)}
        {market ? figure('S&P 500', market[at], MARKET) : null}
        <Text style={styles.figureDate}>{scrub === null ? `since ${fmtDay(dates[0])}` : fmtDay(dates[at])}</Text>
      </View>
      <InteractiveChart
        detailed
        hover
        unit="percent"
        values={you}
        compare={market}
        dates={dates}
        color={YOU}
        width={width}
        height={220}
        onScrub={setScrub}
      />
      {spans.length > 1 ? (
        <View style={{ marginTop: spacing.sm }}>
          <RangePills
            ranges={spans}
            value={span}
            onChange={(v) => {
              setScrub(null);
              setPicked(v);
            }}
          />
        </View>
      ) : null}
    </>
  );
}

export default function AnalyticsScreen() {
  // Pushed over the tabs, so no sidebar; capped at the readable column so a
  // chart matches the card it sits in on a wide window.
  const width = useLayout(false).readableWidth;
  const chartW = width - spacing.lg * 4;
  const positions = usePortfolio((s) => s.positions);
  const quotes = useMarket((s) => s.quotes);
  const profiles = useMarket((s) => s.profiles);
  const result = useAnalytics((s) => s.result);
  const computing = useAnalytics((s) => s.computing);
  const status = useAnalytics((s) => s.status);
  const error = useAnalytics((s) => s.error);
  const [view, setView] = useState<View4>('Overview');
  const [sheet, setSheet] = useState<{ title: string; value: string; body: string } | null>(null);

  // Shows the cached result instantly; refreshes in the background if stale.
  useEffect(() => {
    useAnalytics.getState().compute();
  }, []);

  const holdings = useMemo(() => buildHoldings({ positions, quotes, profiles }), [positions, quotes, profiles]);
  const totalValue = holdings.reduce((s, h) => s + h.value, 0);
  const symbols = useMemo(() => [...new Set(positions.map((p) => p.symbol))].sort(), [positions]);
  const history = useHistory(symbols);
  const { insights, facts, findings, loading } = useInsights(holdings, history.candles, history.loading);
  const loadingText = history.loading ? history.loadingText : undefined;

  const Row = ({
    label,
    value,
    good,
    explKey,
  }: {
    label: string;
    value: string;
    good?: boolean | null;
    explKey?: string;
  }) => (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.6}
      onPress={() =>
        setSheet({ title: label, value, body: EXPL[explKey ?? label] ?? '' })
      }>
      <Text style={styles.rowLabel}>
        {label} <Text style={styles.info}>{'ⓘ'}</Text>
      </Text>
      <Text
        style={[
          styles.rowValue,
          good === true && { color: colors.green },
          good === false && { color: colors.red },
        ]}>
        {value}
      </Text>
    </TouchableOpacity>
  );

  if (positions.length === 0) {
    return (
      <>
        <Stack.Screen options={{ title: 'Analytics' }} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState title="Nothing to analyse yet" body="Add or import holdings, then come back for the full risk and diversification breakdown." />
        </View>
      </>
    );
  }

  // A failed run used to leave this screen spinning forever with nothing to
  // retry, because the catch cleared `computing` but never set `result`.
  if (!result && !insights && error && !computing && !loading) {
    return (
      <>
        <Stack.Screen options={{ title: 'Analytics' }} />
        <View style={styles.center}>
          <EmptyState
            title="Could not compute analytics"
            body={`${error}\n\nThis needs price history for each holding, which the free source often blocks in the browser.`}
          />
          <Button label="Try again" onPress={() => useAnalytics.getState().compute(true)} />
        </View>
      </>
    );
  }

  if (!insights && !result) {
    return (
      <>
        <Stack.Screen options={{ title: 'Analytics' }} />
        {/* The shape of the page that's coming, shimmering, instead of a lone
            spinner in an empty screen. */}
        <ScrollView contentContainerStyle={{ ...readableColumn, padding: spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md }}>
            <ActivityIndicator color={colors.accent} size="small" />
            <Text style={styles.status}>{(loading && loadingText) || status || 'Crunching the numbers…'}</Text>
          </View>
          <Text style={[styles.statusSub, { textAlign: 'left', marginBottom: spacing.lg }]}>
            Pulling fundamentals and price history for each holding (free-tier rate limits make this
            take a moment).
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md }}>
            <Skeleton width="48%" height={96} radius={18} />
            <Skeleton width="48%" height={96} radius={18} />
          </View>
          <Skeleton width="100%" height={190} radius={20} style={{ marginBottom: spacing.md }} />
          <Skeleton width="60%" height={18} radius={6} style={{ marginBottom: spacing.sm }} />
          <Skeleton width="100%" height={140} radius={20} style={{ marginBottom: spacing.md }} />
          <Skeleton width="100%" height={110} radius={20} />
        </ScrollView>
      </>
    );
  }

  const r = result;
  const x = insights;
  const weights = Object.fromEntries(holdings.map((h) => [h.symbol, totalValue > 0 ? (h.value / totalValue) * 100 : 0]));
  // What the figures rest on, said once per view that uses them.
  const basis = x
    ? `As if you had held today’s shares all along, up to the close on ${fmtDay(x.asOf)}. Dividends are not counted${x.market ? ', for you or the S&P 500' : ''}.`
    : '';
  const joined = x?.shortHistory.length
    ? ` ${x.shortHistory.map((h) => `${h.symbol} counts from ${fmtDay(h.since)}`).join(', ')}, when its price history starts.`
    : '';
  // Still on its way is not the same as missing.
  const noHistory = (what: string) =>
    loading ? (
      <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
        <Text style={styles.chartCaption}>{loadingText ?? 'Loading price history…'}</Text>
        <Skeleton width="100%" height={190} radius={20} />
        <Skeleton width="100%" height={120} radius={20} />
      </View>
    ) : (
      <HistoryNotice what={what} style={{ marginTop: spacing.md }} />
    );
  const left = x?.missing.length ? ` Left out for now, with no price history: ${x.missing.join(', ')}.` : '';

  const overview = (
    <>
      {findings.length ? (
        <>
          <SectionTitle>What stands out</SectionTitle>
          <Card style={{ paddingVertical: 6 }}>
            <StandoutList items={findings} />
          </Card>
        </>
      ) : null}

      {x ? (
        <>
          <SectionTitle>Growth</SectionTitle>
          <Card>
            <GrowthChart data={x} width={chartW} />
            <Text style={styles.note}>
              {basis}
              {joined}
              {left}
            </Text>
          </Card>
          <SectionTitle>{x.market ? 'You against the market' : 'Returns so far'}</SectionTitle>
          <Card>
            <PeriodTable rows={x.periods} />
            <Text style={styles.note}>
              {x.periods.some((p) => p.market !== null)
                ? 'Difference is in percentage points: green where what you own did better than the S&P 500.'
                : 'The S&P 500’s price history has not loaded, so there is nothing to compare with yet.'}
            </Text>
          </Card>
        </>
      ) : (
        noHistory('Growth and returns')
      )}

      {r && r.contributors.length > 0 ? (
        <>
          <SectionTitle>What drove your P/L</SectionTitle>
          <Card>
            {r.contributors.slice(0, 10).map((c) => (
              <HBar
                key={c.symbol}
                label={c.symbol}
                value={c.pl}
                maxAbs={Math.max(...r.contributors.map((o) => Math.abs(o.pl)), 1)}
                suffix={fmtMoney(c.pl, 0)}
              />
            ))}
          </Card>
        </>
      ) : null}
    </>
  );

  const returns = (
    <>
      {x ? (
        <>
          <SectionTitle>Month by month</SectionTitle>
          <Card>
            <MonthGrid years={x.years} />
            <Text style={styles.note}>
              Percent gained or lost each month. {basis}
              {x.years[0]?.partial ? ` ${x.years[0].year} starts partway through.` : ''}
              {joined}
            </Text>
          </Card>
        </>
      ) : (
        noHistory('Monthly returns')
      )}

      {r && r.hasHistory && r.benchEquityCurve.length > 2 ? (
        <>
          <SectionTitle>You vs the market</SectionTitle>
          <Card>
            <Legend
              items={[
                { label: 'What you own', color: YOU },
                { label: 'S&P 500', color: MARKET },
              ]}
            />
            <CompareBars
              width={chartW}
              rows={[
                { label: 'Annualised return', a: r.annReturnPct, b: r.benchAnnReturnPct, format: (n) => fmtPct(n) },
                { label: 'Volatility', a: r.annVolPct, b: r.benchAnnVolPct, format: (n) => fmtPct(n, false) },
                { label: 'Max drawdown', a: r.maxDrawdownPct, b: r.benchMaxDrawdownPct, format: (n) => fmtPct(n) },
              ]}
            />
            <Text style={styles.note}>Over the last {r.windowDays} trading days.</Text>
          </Card>
        </>
      ) : null}

      {r ? (
        <>
          <SectionTitle>Risk-adjusted return</SectionTitle>
          <Card>
            {r.hasHistory ? (
              <>
                <Row label="Sharpe" value={ratio(r.sharpe)} good={r.sharpe >= 1} />
                <Row label="Sortino" value={ratio(r.sortino)} good={r.sortino >= 1} />
                <Row label="Volatility" value={fmtPct(r.annVolPct, false)} />
                <Row label="Max drawdown" value={fmtPct(r.maxDrawdownPct)} good={r.maxDrawdownPct > -20} />
                <Text style={styles.note}>
                  Based on the last {r.windowDays} trading days. {r.upDaysPct.toFixed(0)}% of days were
                  up; best {fmtPct(r.bestDayPct)}, worst {fmtPct(r.worstDayPct)}.
                </Text>
              </>
            ) : (
              <Text style={styles.note}>These need daily price history for your holdings, which has not loaded yet.</Text>
            )}
          </Card>
        </>
      ) : null}
    </>
  );

  const risk = (
    <>
      {x?.badDay ? (
        <>
          <SectionTitle>What a bad day looks like</SectionTitle>
          <Card>
            <BadDays data={x.badDay} value={totalValue} width={chartW} />
            <Text style={styles.note}>
              Each bar counts days by how far they moved, over the last {x.badDay.days} trading days, for the mix you own
              now. Red marks the worst 1 in 20, which averaged {fmtPct(x.badDay.worstAverage)}. The dollars are at today’s
              value, and a worse day than any of these is always possible.
            </Text>
          </Card>
        </>
      ) : null}

      {x && x.risk.length > 1 ? (
        <>
          <SectionTitle>Where your risk comes from</SectionTitle>
          <Card>
            <RiskBars rows={x.risk} />
            <Text style={styles.note}>
              When the second bar is longer, that holding moves your total more than its size suggests. Over the past year.
            </Text>
          </Card>
        </>
      ) : null}

      {!x ? noHistory('Risk figures') : null}

      {x && x.marketDrops.length ? (
        <>
          <SectionTitle>When the market fell</SectionTitle>
          <Card>
            <DropList rows={x.marketDrops} mode="market" value={totalValue} />
            <Text style={styles.note}>The S&P 500’s deepest falls in your price history, and what you own now over the same days.</Text>
          </Card>
        </>
      ) : null}

      {x && x.drops.length ? (
        <>
          <SectionTitle>Your deepest falls</SectionTitle>
          <Card>
            <DropList rows={x.drops} mode="yours" value={totalValue} />
            {r && r.drawdownSeries.length > 2 ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.chartCaption}>How far below your high you were, each day of the past year</Text>
                <DrawdownChart values={r.drawdownSeries} width={chartW} height={100} />
              </View>
            ) : null}
            <Text style={styles.note}>
              {basis}
              {joined}
            </Text>
          </Card>
        </>
      ) : null}

      {x?.bumpiness ? (
        <>
          <SectionTitle>How bumpy it has been</SectionTitle>
          <Card>
            <Legend
              items={[
                { label: 'What you own', color: YOU },
                ...(x.bumpiness.market ? [{ label: 'S&P 500', color: MARKET }] : []),
              ]}
            />
            <InteractiveChart
              detailed
              hover
              live={false}
              unit="rate"
              values={x.bumpiness.you}
              compare={x.bumpiness.market}
              dates={x.bumpiness.dates}
              color={YOU}
              width={chartW}
              height={190}
            />
            <Text style={styles.note}>
              Volatility over the three months before each day, as a yearly figure. Higher means bigger swings, up as well as down.
            </Text>
          </Card>
        </>
      ) : null}

      {r || x?.capture ? (
        <>
          <SectionTitle>Market sensitivity</SectionTitle>
          <Card>
            {x?.capture ? (
              <>
                <Row label="When it rises" value={`${ratio(x.capture.up)}×`} />
                <Row label="When it falls" value={`${ratio(x.capture.down)}×`} good={x.capture.down <= 1} />
              </>
            ) : null}
            {r && r.weightedBeta !== null ? <Row label="Beta" value={ratio(r.weightedBeta)} explKey="Beta" /> : null}
            {r?.hasBenchmark ? (
              <>
                <Row label="Alpha" value={fmtPct(r.alphaPct)} good={r.alphaPct > 0} />
                <Row label="R²" value={fmtPct(r.rSquaredPct, false)} explKey="R²" />
                <Row label="Information ratio" value={ratio(r.informationRatio)} good={r.informationRatio > 0} />
                <Text style={styles.note}>Measured against SPY (S&P 500) over {r.windowDays} days.</Text>
              </>
            ) : r && r.weightedBeta !== null ? (
              <Text style={styles.note}>
                Beta is value-weighted from each stock’s fundamentals. Alpha, R² and the
                information ratio need price history versus SPY.
              </Text>
            ) : !x?.capture ? (
              <Text style={styles.note}>Add a Finnhub key in Settings to compute Beta and valuation.</Text>
            ) : null}
          </Card>
        </>
      ) : null}
    </>
  );

  const breakdown = r
    ? [
        { title: 'By sector', slices: r.sectorWeights.slice(0, 8) },
        ...(r.capWeights.some((c) => c.label !== 'Unclassified') ? [{ title: 'By company size', slices: r.capWeights }] : []),
        { title: 'By position', slices: r.positionWeights.slice(0, 8) },
      ]
    : [];
  const each = (
    <>
      <SectionTitle>Every holding</SectionTitle>
      <Card>
        <HoldingsGrid
          rows={holdings.map((h) => ({
            symbol: h.symbol,
            weight: weights[h.symbol] ?? 0,
            today: h.dayChangePct,
            facts: facts[h.symbol],
          }))}
        />
        <Text style={styles.note}>
          Tap a heading to sort, or a row to open it. Usual day is the average size of a day’s move over three months. Beta
          is how much it moves for each 1% the S&P 500 moves.
        </Text>
      </Card>

      {breakdown.length ? <SectionTitle>Breakdown</SectionTitle> : null}
      {breakdown.map((b) => (
        <Card key={b.title}>
          <Text style={styles.chartCaption}>{b.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
            <Donut slices={b.slices} />
            <DonutLegend slices={b.slices} />
          </View>
        </Card>
      ))}

      {r ? (
        <>
          <SectionTitle>Diversification</SectionTitle>
          <Card>
            <Row label="Holdings" value={String(r.holdings)} />
            <Row label="Effective holdings" value={ratio(r.effectiveHoldings)} explKey="Effective holdings" />
            <Row
              label="Top position"
              value={`${r.topWeightSymbol} ${r.topWeightPct.toFixed(0)}%`}
              good={r.topWeightPct < 25}
              explKey="Top position"
            />
            <Row
              label="Sector concentration"
              value={`${r.topSector} ${r.topSectorPct.toFixed(0)}%`}
              good={r.topSectorPct < 40}
              explKey="Sector concentration"
            />
          </Card>
        </>
      ) : null}

      {r && r.correlations.length > 0 ? (
        <>
          <SectionTitle>Correlation</SectionTitle>
          <Card>
            {r.corrSymbols.length > 1 ? (
              <View style={{ marginBottom: spacing.md }}>
                <CorrelationHeatmap
                  symbols={r.corrSymbols}
                  width={chartW}
                  valueFor={(a, b) =>
                    r.correlations.find(
                      (c) => (c.a === a && c.b === b) || (c.a === b && c.b === a),
                    )?.value ?? null
                  }
                />
                <Text style={styles.note}>
                  Green = moves independently · red = moves together (less diversification).
                </Text>
              </View>
            ) : null}
            <Text style={styles.note}>
              How your top holdings move together (-1 opposite, +1 identical). Lower is better
              diversification.
            </Text>
            {r.correlations.map((c) => (
              <TouchableOpacity
                key={c.a + c.b}
                style={styles.row}
                activeOpacity={0.6}
                onPress={() => setSheet({ title: `${c.a} ↔ ${c.b}`, value: c.value.toFixed(2), body: EXPL.Correlation })}>
                <Text style={styles.rowLabel}>
                  {c.a} {'↔'} {c.b}
                </Text>
                <Text
                  style={[
                    styles.rowValue,
                    { color: c.value >= 0.8 ? colors.red : c.value <= 0.4 ? colors.green : colors.warn },
                  ]}>
                  {c.value.toFixed(2)}
                </Text>
              </TouchableOpacity>
            ))}
          </Card>
        </>
      ) : null}

      {r && (r.weightedPE !== null || r.weightedDivYield !== null) ? (
        <>
          <SectionTitle>Valuation</SectionTitle>
          <Card>
            {r.weightedPE !== null ? (
              <Row label="Weighted P/E" value={ratio(r.weightedPE)} explKey="Weighted P/E" />
            ) : null}
            {r.weightedDivYield !== null ? (
              <Row label="Dividend yield" value={`${r.weightedDivYield.toFixed(2)}%`} explKey="Dividend yield" />
            ) : null}
          </Card>
        </>
      ) : null}
    </>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Analytics' }} />
      <ScrollView contentContainerStyle={{ ...readableColumn, padding: spacing.lg, paddingBottom: 56 }}>
        <Segmented options={VIEWS} value={view} onChange={setView} />
        {computing || loading ? <Text style={styles.updating}>Updating with the latest data…</Text> : null}
        <Enter key={view}>
          {view === 'Overview' ? overview : view === 'Returns' ? returns : view === 'Risk' ? risk : each}
        </Enter>
        <Text style={styles.footer}>Educational analysis, not financial advice.</Text>
      </ScrollView>

      <Modal visible={sheet !== null} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <TouchableOpacity style={styles.sheetBg} activeOpacity={1} onPress={() => setSheet(null)}>
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>{sheet?.title}</Text>
            <Text style={styles.sheetValue}>{sheet?.value}</Text>
            <Text style={styles.sheetBody}>{sheet?.body}</Text>
            <TouchableOpacity style={styles.sheetClose} onPress={() => setSheet(null)}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>Got it</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  status: { color: colors.text, fontSize: 14, fontWeight: '600' },
  statusSub: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  figureLabel: { color: colors.muted, fontSize: 12 },
  figure: { fontSize: 22, fontWeight: '800', letterSpacing: -0.6, marginTop: 2, fontVariant: ['tabular-nums'] },
  figureDate: { flex: 1, textAlign: 'right', color: colors.faint, fontSize: 12, marginBottom: 4 },
  chartCaption: { color: colors.muted, fontSize: 12, marginBottom: spacing.sm },
  updating: { color: colors.frost, fontSize: 12, marginTop: spacing.md },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLabel: { color: colors.text, fontSize: 14 },
  info: { color: colors.faint, fontSize: 13 },
  rowValue: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  note: { color: colors.faint, fontSize: 12, lineHeight: 18, marginTop: spacing.sm },
  footer: { color: colors.faint, fontSize: 11, textAlign: 'center', marginTop: spacing.lg },
  sheetBg: { flex: 1, backgroundColor: '#000000AA', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    paddingBottom: spacing.xl * 2,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.lg },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  sheetValue: { color: colors.accent, fontSize: 28, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  sheetBody: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: spacing.md },
  sheetClose: { alignSelf: 'flex-end', marginTop: spacing.lg, paddingVertical: 6 },
});
