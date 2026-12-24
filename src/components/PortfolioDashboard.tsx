import { HistoryNotice } from '@/components/HistoryNotice';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StandoutPeek } from '@/components/insightCards';
import { Standout } from '@/lib/standouts';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ExpandedChart, PORTFOLIO } from '@/components/chartExplorer';
import { Donut, InteractiveChart, RangePills, Sparkline } from '@/components/charts';
import {
  BentoRow,
  BreadthBar,
  BubbleScatter,
  CompositionBar,
  DivergingBars,
  Kpi,
  Measured,
  MiniStat,
  PairedBars,
  ReturnColumns,
  sectorColors,
  StackedBar,
  Tile,
} from '@/components/dashboard';
import { Heatmap, HeatmapCell, HeatmapLegend, HeatMode } from '@/components/Heatmap';
import { UnlockBanner } from '@/components/PortfolioFile';
import { Button, Chip, Logo, Segmented, StatusLine } from '@/components/ui';
import { recKindLabel, Recommendation } from '@/engine/recommend';
import { Holding, SortKey, sortHoldings } from '@/lib/holdings';
import { friendlyError, portfolioStats } from '@/lib/portfolioStats';
import { useSyncLabel } from '@/store/sync';
import { chartPalette, colors, plColor, radius, spacing, tabular } from '@/theme';
import { Candle, ResearchRun } from '@/types';
import { dirGlyph, fmtClock, fmtMoney, fmtMoneySigned, fmtPct } from '@/utils/format';

// The Portfolio tab on a wide screen.
//
// Laid out top to bottom the way dashboards are read: the headline figures
// first, then how they are moving, then what they are made of, then the
// detail. Tiles in a row take different shares of the width, so the eye has a
// place to land instead of a grid of identical boxes.

const RANGE_KEYS = ['1M', '3M', '6M', '1Y', '2Y', '5Y'] as const;
type RangeKey = (typeof RANGE_KEYS)[number];
const RANGE_WORD: Record<RangeKey, string> = {
  '1M': 'past month',
  '3M': 'past 3 months',
  '6M': 'past 6 months',
  '1Y': 'past year',
  '2Y': 'past 2 years',
  '5Y': 'past 5 years',
};

const sevColor = (s: Recommendation['severity']) =>
  s === 'high' ? colors.red : s === 'medium' ? colors.warn : colors.frost;

/** 2025-03-14 → "Mar 14, 2025". An ISO date wraps badly at a hyphen. */
function prettyDate(iso: string): string {
  const d = new Date(iso + 'T12:00:00Z');
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function PortfolioDashboard({
  holdings,
  heatCells,
  candles,
  loadingCandles,
  loadingText,
  valueSeries,
  valueDates,
  range,
  onRange,
  sortKey,
  onSort,
  lastUpdated,
  lastError,
  onRetry,
  hasKey,
  recs,
  latestRun,
  findings,
  logos,
}: {
  holdings: Holding[];
  heatCells: HeatmapCell[];
  candles: Record<string, Candle[]>;
  loadingCandles: boolean;
  loadingText?: string;
  valueSeries: number[];
  valueDates: string[];
  range: RangeKey;
  onRange: (r: RangeKey) => void;
  sortKey: SortKey;
  onSort: (k: SortKey) => void;
  lastUpdated: number;
  lastError: string | null;
  onRetry: () => void;
  hasKey: boolean;
  recs: Recommendation[];
  latestRun?: ResearchRun;
  /** Null while they are being worked out. */
  findings: Standout[] | null;
  logos: Record<string, string | undefined>;
}) {
  const stats = useMemo(() => portfolioStats(holdings), [holdings]);
  const syncLabel = useSyncLabel();
  const [mapMode, setMapMode] = useState<HeatMode>('today');
  const [scrub, setScrub] = useState<number | null>(null);

  const colorOf = useMemo(
    () => sectorColors(stats.sectors.map((s) => s.label)),
    [stats.sectors],
  );

  const byValue = useMemo(() => sortHoldings(holdings, 'value'), [holdings]);
  const hasHistory = valueSeries.length > 1;

  // Concentration: the biggest positions, the rest folded together.
  const weightSegments = useMemo(() => {
    const head = byValue.slice(0, 6);
    const rest = byValue.slice(6).reduce((s, h) => s + h.value, 0);
    const segs = head.map((h, i) => ({
      label: h.symbol,
      value: h.value,
      color: chartPalette[i % chartPalette.length],
    }));
    if (rest > 0) segs.push({ label: `Other ${byValue.length - 6}`, value: rest, color: colors.faint });
    return segs;
  }, [byValue]);

  const tierColors: Record<string, string> = {
    'Mega-cap': chartPalette[0],
    'Large-cap': chartPalette[1],
    'Mid-cap': chartPalette[2],
    'Small-cap': chartPalette[3],
    'Fund / unknown': colors.faint,
  };

  const scrubbed = scrub !== null && valueSeries[scrub] !== undefined ? valueSeries[scrub] : null;
  const rangeBase = valueSeries[0] ?? 0;
  const rangeEnd = scrubbed ?? valueSeries[valueSeries.length - 1] ?? 0;
  const rangeChange = rangeEnd - rangeBase;
  const rangeChangePct = rangeBase > 0 ? (rangeChange / rangeBase) * 100 : 0;

  const open = (symbol: string) => router.push(`/holding/${symbol}`);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={{ maxWidth: 640 }}>
        <UnlockBanner />
      </View>
      {/* ---- top bar: freshness on the left, actions on the right */}
      <View style={styles.topBar}>
        <View style={{ flex: 1, minWidth: 240 }}>
          <Text style={styles.overline}>Overview</Text>
          {lastError ? (
            <StatusLine text={friendlyError(lastError)} tone="warn" onRetry={onRetry} />
          ) : (
            <Text style={styles.fresh}>
              {holdings.length} holdings
              {lastUpdated > 0 ? ` · prices updated ${fmtClock(lastUpdated)}` : ''}
              {hasKey ? '' : ' · demo prices'}
              {syncLabel ? ` · ${syncLabel}` : ''}
            </Text>
          )}
        </View>
        <View style={styles.actions}>
          <Button label="Import" variant="secondary" size="sm" onPress={() => router.push('/import-portfolio')} />
          <Button label="+ Add position" size="sm" onPress={() => router.push('/add-position')} />
        </View>
      </View>

      {/* ---- 1. headline figures */}
      <BentoRow>
        <Tile grow={2.4} basis={340}>
          <Kpi
            size="lg"
            label="Total value"
            value={fmtMoney(stats.totalValue)}
            delta={`${fmtMoneySigned(stats.dayChange)} (${fmtPct(stats.dayChangePct)}) today`}
            deltaColor={plColor(stats.dayChange)}
          />
          <CompositionBar cost={stats.totalCost} value={stats.totalValue} />
        </Tile>
        <Tile grow={1} basis={170}>
          <Kpi
            label="Today"
            value={fmtMoneySigned(stats.dayChange, 0)}
            delta={`${dirGlyph(stats.dayChangePct)} ${fmtPct(stats.dayChangePct)}`}
            deltaColor={plColor(stats.dayChange)}
          />
          <BreadthBar up={stats.up} down={stats.down} flat={stats.flat} />
        </Tile>
        <Tile grow={1} basis={170}>
          <Kpi
            label="Total return"
            value={fmtPct(stats.totalPlPct)}
            delta={fmtMoneySigned(stats.totalPl, 0)}
            deltaColor={plColor(stats.totalPl)}
            foot={stats.firstBuy ? `Since your first buy on ${prettyDate(stats.firstBuy)}` : undefined}
          />
        </Tile>
        <Tile grow={1.3} basis={210}>
          <Text style={styles.kpiLabel}>Leaders and laggards</Text>
          {stats.best ? (
            <ExtremeRow label="Best" h={stats.best} logo={logos[stats.best.symbol]} onPress={open} />
          ) : null}
          {stats.worst ? (
            <ExtremeRow label="Worst" h={stats.worst} logo={logos[stats.worst.symbol]} onPress={open} />
          ) : null}
          {stats.biggestToday ? (
            <Text style={styles.footNote}>
              Biggest mover today:{' '}
              <Text style={{ color: plColor(stats.biggestToday.dayChange), fontWeight: '700' }}>
                {stats.biggestToday.symbol} {fmtPct(stats.biggestToday.dayChangePct)}
              </Text>
            </Text>
          ) : null}
        </Tile>
      </BentoRow>

      {/* ---- 2. how it is moving */}
      <BentoRow>
        <Tile
          grow={2.2}
          basis={460}
          title={hasHistory || loadingCandles ? 'Portfolio value' : 'Return by holding'}
          subtitle={
            hasHistory
              ? 'Point at the chart to read any day'
              : loadingCandles
                ? undefined
                : 'Since you bought each one. Value over time needs price history — see below.'
          }
          right={
            hasHistory ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.readValue}>{fmtMoney(rangeEnd)}</Text>
                <Text style={[styles.readDelta, { color: plColor(rangeChange) }]}>
                  {fmtMoneySigned(rangeChange, 0)} ({fmtPct(rangeChangePct)}){' '}
                  {scrubbed !== null ? `to ${valueDates[scrub as number]}` : RANGE_WORD[range]}
                </Text>
              </View>
            ) : null
          }
          expand={
            hasHistory || loadingCandles
              ? ({ width, height, close }) => (
                  <ExpandedChart initialSel={PORTFOLIO} initialRange={range} width={width} height={height} close={close} />
                )
              : undefined
          }
          expandTitle="Charts"
          expandSubtitle="Your portfolio or any holding, with volume, your average cost and every range"
          expandRight={null}>
          {hasHistory || loadingCandles ? (
            <>
              <Measured height={220}>
                {(w) => (
                  <InteractiveChart
                    hover
                    values={valueSeries}
                    dates={valueDates}
                    width={w}
                    height={220}
                    loading={loadingCandles}
                    loadingText={loadingText}
                    onScrub={setScrub}
                  />
                )}
              </Measured>
              <View style={{ marginTop: spacing.md, maxWidth: 360 }}>
                <RangePills
                  ranges={RANGE_KEYS}
                  value={range}
                  onChange={(r) => {
                    setScrub(null);
                    onRange(r);
                  }}
                />
              </View>
            </>
          ) : (
            <>
            <HistoryNotice what="Value charts" style={{ marginTop: 0, marginBottom: spacing.md }} />
            <Measured height={270}>
              {(w) => (
                <ReturnColumns
                  width={w}
                  height={270}
                  items={[...holdings]
                    .sort((a, b) => b.plPct - a.plPct)
                    .slice(0, 14)
                    .map((h) => ({ label: h.symbol, value: h.plPct }))}
                />
              )}
            </Measured>
            </>
          )}
        </Tile>
        <Tile
          grow={1}
          basis={300}
          title="Today's movers"
          subtitle="Dollar move per holding since yesterday's close"
          expand={({ height }) => (
            <BigList height={height}>
              <DivergingBars
                labelWidth={72}
                rowHeight={rowFor(height, holdings.length)}
                items={[...holdings]
                  .sort((a, b) => b.dayChange - a.dayChange)
                  .map((h) => ({
                    label: h.symbol,
                    value: h.dayChange,
                    text: fmtMoneySigned(h.dayChange, 0),
                    sub: fmtPct(h.dayChangePct),
                  }))}
              />
            </BigList>
          )}>
          <DivergingBars
            items={[...holdings]
              .sort((a, b) => b.dayChange - a.dayChange)
              .slice(0, 9)
              .map((h) => ({
                label: h.symbol,
                value: h.dayChange,
                text: fmtMoneySigned(h.dayChange, 0),
                sub: fmtPct(h.dayChangePct),
              }))}
          />
        </Tile>
      </BentoRow>

      {/* ---- 3. what it is made of */}
      <BentoRow>
        <Tile
          grow={1.75}
          basis={440}
          title="Market map"
          subtitle="Area is what each position is worth"
          right={
            <Segmented
              options={['today', 'total'] as const}
              value={mapMode}
              onChange={setMapMode}
              format={(m) => (m === 'today' ? 'Today' : 'Total')}
              style={{ width: 170 }}
            />
          }
          expand={({ width, height, close }) => (
            <>
              <Heatmap
                cells={heatCells}
                width={width}
                height={height - 36}
                mode={mapMode}
                onPress={(s) => {
                  close();
                  open(s);
                }}
              />
              <HeatmapLegend mode={mapMode} />
            </>
          )}>
          <Measured height={330}>
            {(w) => (
              <Heatmap
                cells={heatCells}
                width={w}
                height={Math.min(420, Math.max(260, w * 0.52))}
                mode={mapMode}
                onPress={open}
              />
            )}
          </Measured>
          <HeatmapLegend mode={mapMode} />
        </Tile>
        <Tile
          grow={1}
          basis={320}
          title="Allocation"
          subtitle="By sector, then by company size"
          expand={({ width, height }) => {
            const size = Math.round(Math.max(180, Math.min(height - 150, width * 0.38, 400)));
            return (
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <View style={styles.bigDonutRow}>
                  <View style={{ width: size, height: size }}>
                    <Donut slices={stats.sectors} size={size} />
                    <View style={styles.donutCenter} pointerEvents="none">
                      <Text style={[styles.donutBig, { fontSize: 40 }]}>{stats.sectors.length}</Text>
                      <Text style={[styles.donutSmall, { fontSize: 13 }]}>
                        {stats.sectors.length === 1 ? 'sector' : 'sectors'}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flex: 1, gap: 12, minWidth: 260, maxWidth: 460 }}>
                    {stats.sectors.map((s) => (
                      <View key={s.label} style={styles.legendRow}>
                        <View style={[styles.dot, { backgroundColor: colorOf[s.label] ?? colors.faint }]} />
                        <Text style={[styles.legendLabel, { fontSize: 15 }]} numberOfLines={1}>
                          {s.label}
                        </Text>
                        <Text style={[styles.legendPct, { fontSize: 15, color: colors.muted, fontWeight: '600' }]}>
                          {fmtMoney(s.value, 0)}
                        </Text>
                        <Text style={[styles.legendPct, { fontSize: 15, width: 62, textAlign: 'right' }]}>
                          {stats.totalValue > 0 ? ((s.value / stats.totalValue) * 100).toFixed(1) : '0'}%
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
                <View style={{ marginTop: 36, maxWidth: 980, width: '100%', alignSelf: 'center' }}>
                  <Text style={[styles.kpiLabel, { marginBottom: 10 }]}>Company size</Text>
                  <StackedBar
                    height={22}
                    segments={stats.capTiers.map((t) => ({
                      label: t.label.replace('-cap', ''),
                      value: t.value,
                      color: tierColors[t.label] ?? colors.faint,
                    }))}
                  />
                </View>
              </View>
            );
          }}>
          <View style={styles.donutRow}>
            <View style={{ width: 150, height: 150 }}>
              <Donut slices={stats.sectors} size={150} />
              <View style={styles.donutCenter} pointerEvents="none">
                <Text style={styles.donutBig}>{stats.sectors.length}</Text>
                <Text style={styles.donutSmall}>{stats.sectors.length === 1 ? 'sector' : 'sectors'}</Text>
              </View>
            </View>
            <View style={{ flex: 1, gap: 7, minWidth: 140 }}>
              {stats.sectors.map((s) => (
                <View key={s.label} style={styles.legendRow}>
                  <View style={[styles.dot, { backgroundColor: colorOf[s.label] ?? colors.faint }]} />
                  <Text style={styles.legendLabel} numberOfLines={1}>
                    {s.label}
                  </Text>
                  <Text style={styles.legendPct}>
                    {stats.totalValue > 0 ? ((s.value / stats.totalValue) * 100).toFixed(1) : '0'}%
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <View style={styles.divider} />
          <Text style={[styles.kpiLabel, { marginBottom: 8 }]}>Company size</Text>
          <StackedBar
            segments={stats.capTiers.map((t) => ({
              label: t.label.replace('-cap', ''),
              value: t.value,
              color: tierColors[t.label] ?? colors.faint,
            }))}
          />
        </Tile>
      </BentoRow>

      {/* ---- 4. breakdowns */}
      <BentoRow>
        <Tile
          grow={1.2}
          basis={330}
          title="Where your return came from"
          subtitle={`Each holding's share of ${fmtMoneySigned(stats.totalPl, 0)} since purchase`}
          expand={({ height }) => (
            <BigList height={height}>
              <DivergingBars
                labelWidth={72}
                rowHeight={rowFor(height, holdings.length)}
                items={[...holdings]
                  .sort((a, b) => b.pl - a.pl)
                  .map((h) => ({
                    label: h.symbol,
                    value: h.pl,
                    text: fmtMoneySigned(h.pl, 0),
                    sub: fmtPct(h.plPct),
                  }))}
              />
            </BigList>
          )}>
          <DivergingBars
            items={[...holdings]
              .sort((a, b) => b.pl - a.pl)
              .slice(0, 10)
              .map((h) => ({
                label: h.symbol,
                value: h.pl,
                text: fmtMoneySigned(h.pl, 0),
                sub: fmtPct(h.plPct),
              }))}
          />
        </Tile>
        <Tile
          grow={1.45}
          basis={380}
          title="Size vs return"
          subtitle="Are your biggest positions the ones that are working? Bubble size is value; colour is sector."
          expand={({ width, height }) => (
            <BubbleScatter
              width={width}
              height={height}
              xLabel="Share of portfolio"
              yLabel="Return"
              points={holdings.map((h) => ({
                label: h.symbol,
                x: stats.weightOf(h.symbol),
                y: h.plPct,
                size: h.value,
                color: colorOf[h.sector] ?? colors.faint,
              }))}
            />
          )}>
          <Measured height={270}>
            {(w) => (
              <BubbleScatter
                width={w}
                height={270}
                xLabel="Share of portfolio"
                yLabel="Return"
                points={holdings.map((h) => ({
                  label: h.symbol,
                  x: stats.weightOf(h.symbol),
                  y: h.plPct,
                  size: h.value,
                  color: colorOf[h.sector] ?? colors.faint,
                }))}
              />
            )}
          </Measured>
        </Tile>
        <Tile grow={1} basis={270} title="Concentration" subtitle="How much rides on a few names">
          <StackedBar segments={weightSegments} height={18} />
          <View style={styles.miniGrid}>
            <MiniStat
              label="Largest"
              value={`${stats.top1.toFixed(0)}%`}
              color={stats.top1 > 30 ? colors.warn : undefined}
            />
            <MiniStat label="Top 3" value={`${stats.top3.toFixed(0)}%`} />
            <MiniStat
              label="Acts like"
              value={`${stats.effectiveHoldings.toFixed(1)} names`}
            />
            <MiniStat label="Sectors" value={String(stats.sectors.length)} />
          </View>
          <Text style={styles.footNote}>
            “Acts like” is how many equal-sized positions would carry the same concentration risk.
          </Text>
        </Tile>
      </BentoRow>

      {/* ---- 5. the detail */}
      <BentoRow>
        <Tile grow={1} basis={600} title="Holdings" subtitle="Click a column to sort · click a row to open">
          <Measured>
            {(w) => (
              <HoldingsTable
                width={w}
                holdings={sortHoldings(holdings, sortKey)}
                sortKey={sortKey}
                onSort={onSort}
                weightOf={stats.weightOf}
                candles={candles}
                logos={logos}
                onOpen={open}
              />
            )}
          </Measured>
        </Tile>
      </BentoRow>

      {/* ---- 6. going further */}
      <BentoRow>
        <Tile
          grow={1.3}
          basis={340}
          title="Invested vs worth now"
          subtitle="What you put in against what it is worth today"
          expand={({ height }) => (
            <BigList height={height}>
              <PairedBars items={byValue.map((h) => ({ label: h.symbol, cost: h.cost, value: h.value }))} />
            </BigList>
          )}>
          <PairedBars
            items={byValue.slice(0, 7).map((h) => ({ label: h.symbol, cost: h.cost, value: h.value }))}
          />
        </Tile>
        {/* Stacked tiles sit at their natural height; a numeric basis would
            turn into a minimum height in a column and leave empty boxes. */}
        <View style={{ flexGrow: 1, flexBasis: 320, gap: 16 }}>
          {!findings || findings.length > 0 ? (
            <Tile grow={0} basis="auto" title="What stands out" onPress={() => router.push('/analytics')}>
              <View style={{ marginVertical: -8 }}>
                <StandoutPeek items={findings} />
              </View>
            </Tile>
          ) : null}
          {recs.length > 0 ? (
            <Tile grow={0} basis="auto" title="Suggestions" subtitle="From your holdings and catalog — not financial advice">
              <View style={{ gap: 10 }}>
                {recs.slice(0, 3).map((r) => (
                  <Pressable
                    key={r.id}
                    disabled={r.symbols.length === 0}
                    onPress={() => r.symbols[0] && router.push(`/company/${r.symbols[0]}`)}
                    style={(s) => [
                      styles.rec,
                      { borderLeftColor: sevColor(r.severity) },
                      (s as { hovered?: boolean }).hovered && { backgroundColor: colors.surfaceAlt },
                    ]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Chip label={recKindLabel(r.kind)} color={sevColor(r.severity)} />
                      <Text style={styles.recTitle} numberOfLines={1}>
                        {r.title}
                      </Text>
                    </View>
                    <Text style={styles.recDetail} numberOfLines={2}>
                      {r.detail}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Tile>
          ) : null}
          <Tile grow={0} basis="auto" title="Go deeper">
            <LinkRow
              title="Portfolio analytics"
              sub="Risk, drawdown and diversification against the S&P 500"
              onPress={() => router.push('/analytics')}
            />
            <LinkRow
              title="Deep research"
              accent={colors.purple}
              sub={
                latestRun
                  ? latestRun.actions[0]?.headline ?? 'Researched — nothing worth changing right now.'
                  : 'Filings, bank research, institutional and congressional positioning'
              }
              onPress={() => router.push('/research')}
            />
            <LinkRow
              title="Full market map"
              sub="Grouped by sector, with per-holding detail"
              onPress={() => router.push('/market-map')}
              last
            />
          </Tile>
        </View>
      </BentoRow>
    </ScrollView>
  );
}

/** Every holding, in a centred column that scrolls if it must. */
function BigList({ height, children }: { height: number; children: React.ReactNode }) {
  return (
    <ScrollView style={{ height }} contentContainerStyle={{ alignItems: 'center', paddingVertical: 8 }}>
      <View style={{ width: '100%', maxWidth: 1000 }}>{children}</View>
    </ScrollView>
  );
}

/** Rows that fill the window when they fit, and stay readable when not. */
const rowFor = (height: number, rows: number) => Math.round(Math.max(30, Math.min(48, (height - 24) / Math.max(1, rows))));

function LinkRow({
  title,
  sub,
  onPress,
  accent,
  last,
}: {
  title: string;
  sub: string;
  onPress: () => void;
  accent?: string;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={(s) => [
        styles.link,
        !last && styles.linkDivider,
        (s as { hovered?: boolean }).hovered && { backgroundColor: colors.surfaceAlt },
      ]}>
      {accent ? <View style={[styles.linkAccent, { backgroundColor: accent }]} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.linkTitle}>{title}</Text>
        <Text style={styles.linkSub} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      <Text style={styles.arrow}>→</Text>
    </Pressable>
  );
}

function ExtremeRow({
  label,
  h,
  logo,
  onPress,
}: {
  label: string;
  h: Holding;
  logo?: string;
  onPress: (s: string) => void;
}) {
  return (
    <Pressable onPress={() => onPress(h.symbol)} style={styles.extreme} accessibilityRole="button">
      <Logo uri={logo} symbol={h.symbol} size={30} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.extremeLabel}>{label}</Text>
        <Text style={styles.extremeSym} numberOfLines={1}>
          {h.symbol}
        </Text>
      </View>
      <Text style={[styles.extremePct, { color: plColor(h.plPct) }]}>{fmtPct(h.plPct)}</Text>
    </Pressable>
  );
}

// ------------------------------------------------------------ holdings table

interface Column {
  key: string;
  title: string;
  width: number | 'flex';
  sort?: SortKey;
  align?: 'left' | 'right';
}

function HoldingsTable({
  width,
  holdings,
  sortKey,
  onSort,
  weightOf,
  candles,
  logos,
  onOpen,
}: {
  width: number;
  holdings: Holding[];
  sortKey: SortKey;
  onSort: (k: SortKey) => void;
  weightOf: (s: string) => number;
  candles: Record<string, Candle[]>;
  logos: Record<string, string | undefined>;
  onOpen: (s: string) => void;
}) {
  const anyHistory = holdings.some((h) => (candles[h.symbol]?.length ?? 0) > 1);
  // Columns drop away as the table narrows, least important first.
  const cols: Column[] = [
    { key: 'name', title: 'Holding', width: 'flex', sort: 'alpha', align: 'left' },
    { key: 'price', title: 'Price', width: 92, align: 'right' },
    { key: 'today', title: 'Today', width: 112, sort: 'dayChangePct', align: 'right' },
    { key: 'value', title: 'Value', width: 104, sort: 'value', align: 'right' },
    ...(width >= 760 ? [{ key: 'weight', title: 'Weight', width: 132, align: 'left' } as Column] : []),
    { key: 'return', title: 'Total return', width: 126, sort: 'pl', align: 'right' },
    ...(width >= 980 && anyHistory ? [{ key: 'spark', title: '30 days', width: 96, align: 'right' } as Column] : []),
  ];
  const maxWeight = Math.max(1, ...holdings.map((h) => weightOf(h.symbol)));

  const cellStyle = (c: Column) => [
    c.width === 'flex' ? { flex: 1, minWidth: 150 } : { width: c.width },
    { alignItems: c.align === 'right' ? ('flex-end' as const) : ('flex-start' as const) },
  ];

  return (
    <View>
      <View style={styles.thead}>
        {cols.map((c) => {
          const active = c.sort === sortKey;
          return (
            <Pressable
              key={c.key}
              disabled={!c.sort}
              onPress={() => c.sort && onSort(c.sort)}
              style={cellStyle(c)}>
              <Text style={[styles.th, active && { color: colors.text }]} numberOfLines={1}>
                {c.title}
                {active ? ' ▾' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {holdings.map((h) => {
        const w = weightOf(h.symbol);
        const spark = (candles[h.symbol] ?? []).slice(-30).map((c) => c.close);
        return (
          <Pressable
            key={h.symbol}
            onPress={() => onOpen(h.symbol)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${h.symbol}`}
            style={(s) => [styles.tr, (s as { hovered?: boolean }).hovered && styles.trHover]}>
            {cols.map((c) => (
              <View key={c.key} style={cellStyle(c)}>
                {c.key === 'name' ? (
                  <View style={styles.nameCell}>
                    <Logo uri={logos[h.symbol]} symbol={h.symbol} size={32} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.sym}>{h.symbol}</Text>
                      <Text style={styles.name} numberOfLines={1}>
                        {h.shares} sh · {h.name}
                      </Text>
                    </View>
                  </View>
                ) : c.key === 'price' ? (
                  <Text style={styles.num}>{fmtMoney(h.price)}</Text>
                ) : c.key === 'today' ? (
                  <>
                    <Text style={[styles.num, { color: plColor(h.dayChangePct) }]}>
                      {fmtPct(h.dayChangePct)}
                    </Text>
                    <Text style={[styles.numSub, { color: plColor(h.dayChange) }]}>
                      {fmtMoneySigned(h.dayChange, 0)}
                    </Text>
                  </>
                ) : c.key === 'value' ? (
                  <>
                    <Text style={[styles.num, { fontWeight: '700' }]}>{fmtMoney(h.value, 0)}</Text>
                    <Text style={styles.numSub}>cost {fmtMoney(h.cost, 0)}</Text>
                  </>
                ) : c.key === 'weight' ? (
                  <View style={styles.weightCell}>
                    <View style={styles.weightTrack}>
                      <View style={[styles.weightFill, { width: `${(w / maxWeight) * 100}%` }]} />
                    </View>
                    <Text style={styles.weightTxt}>{w.toFixed(1)}%</Text>
                  </View>
                ) : c.key === 'return' ? (
                  <>
                    <Text style={[styles.num, { color: plColor(h.pl), fontWeight: '700' }]}>
                      {fmtMoneySigned(h.pl, 0)}
                    </Text>
                    <Text style={[styles.numSub, { color: plColor(h.plPct) }]}>{fmtPct(h.plPct)}</Text>
                  </>
                ) : spark.length > 1 ? (
                  <Sparkline values={spark} width={84} height={28} />
                ) : (
                  <Text style={styles.numSub}>—</Text>
                )}
              </View>
            ))}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, paddingBottom: 56 },
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
    marginBottom: 18,
  },
  overline: { color: colors.text, fontSize: 20, fontWeight: '800' },
  fresh: { color: colors.muted, fontSize: 13, marginTop: 4, ...tabular },
  actions: { flexDirection: 'row', gap: 10 },
  kpiLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  extreme: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  extremeLabel: { color: colors.faint, fontSize: 11, fontWeight: '600' },
  extremeSym: { color: colors.text, fontSize: 15, fontWeight: '800' },
  extremePct: { fontSize: 15, fontWeight: '800', ...tabular },
  footNote: { color: colors.faint, fontSize: 12, marginTop: 12, lineHeight: 17 },
  readValue: { color: colors.text, fontSize: 20, fontWeight: '800', ...tabular },
  readDelta: { fontSize: 12, fontWeight: '700', marginTop: 2, ...tabular },
  donutRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20 },
  bigDonutRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 56 },
  donutCenter: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutBig: { color: colors.text, fontSize: 26, fontWeight: '800' },
  donutSmall: { color: colors.muted, fontSize: 11 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  legendLabel: { color: colors.muted, fontSize: 13, flex: 1 },
  legendPct: { color: colors.text, fontSize: 13, fontWeight: '700', ...tabular },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 16 },
  miniGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  rec: {
    borderLeftWidth: 3,
    borderRadius: radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.bg,
  },
  recTitle: { color: colors.text, fontSize: 13, fontWeight: '700', flex: 1 },
  recDetail: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 6 },
  arrow: { color: colors.accent, fontSize: 20, fontWeight: '700' },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 8,
  },
  linkDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  linkAccent: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  linkTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  linkSub: { color: colors.muted, fontSize: 12, marginTop: 2, lineHeight: 17 },
  thead: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  th: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    borderRadius: 8,
  },
  trHover: { backgroundColor: colors.surfaceAlt },
  nameCell: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
  sym: { color: colors.text, fontSize: 14, fontWeight: '800' },
  name: { color: colors.faint, fontSize: 12 },
  num: { color: colors.text, fontSize: 14, ...tabular },
  numSub: { color: colors.faint, fontSize: 12, marginTop: 2, ...tabular },
  weightCell: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%' },
  weightTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  weightFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  weightTxt: { color: colors.text, fontSize: 12, width: 44, textAlign: 'right', ...tabular },
});
