import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertsBell } from '@/components/AlertsBell';
import {
  CHART_RANGE_KEYS,
  CHART_RANGE_WORD,
  ChartRange,
  chartReadout,
  ExpandChart,
  HoldingPicker,
  PORTFOLIO,
  PortfolioNote,
  useChartData,
} from '@/components/chartExplorer';
import { HBar, InteractiveChart, RangePills, RangeStats } from '@/components/charts';
import { HistoryNotice } from '@/components/HistoryNotice';
import { Enter, PressableScale, Reveal, Ticker } from '@/components/motion';
import { HeroGlow, Screen } from '@/components/Screen';
import { Card, EmptyState, Logo, SectionHeader } from '@/components/ui';
import { readableColumn, useLayout } from '@/lib/layout';
import { colors, plColor, spacing, tabular } from '@/theme';
import { dirGlyph, fmtDay, fmtMoney, fmtMoneySigned, fmtPct } from '@/utils/format';

// The detailed charts: your portfolio or any one holding, with the price
// scale, dates, high and low, a crosshair, volume, your average cost and the
// days you bought. The Portfolio tab and stock pages keep the simple line and
// link here. On the web layout an Expand button opens it full-window.

export default function ChartsScreen() {
  const layout = useLayout();
  const params = useLocalSearchParams<{ symbol?: string; t?: string }>();

  // What to chart. A link from a stock page sets it; `t` makes the same link
  // work twice in a row after you have picked something else here.
  const [sel, setSel] = useState<string>(params.symbol?.toUpperCase() || PORTFOLIO);
  useEffect(() => {
    if (params.symbol) setSel(params.symbol.toLowerCase() === PORTFOLIO ? PORTFOLIO : params.symbol.toUpperCase());
  }, [params.symbol, params.t]);
  const [range, setRange] = useState<ChartRange>('1Y');
  const [scrub, setScrub] = useState<number | null>(null);

  const {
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
    logo,
  } = useChartData(sel, range);
  const movesMax = Math.max(1, ...moves.map((m) => Math.abs(m.pct)));
  const pick = (s: string) => {
    setScrub(null);
    setSel(s);
  };

  if (positions.length === 0 && !extra) {
    return (
      <Screen title="Charts" right={<AlertsBell />} contentStyle={{ flexGrow: 1 }} endMark={false}>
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

  const { scrubbed, shown, delta, deltaPct, up } = chartReadout(values, dates, scrub, current);
  const tint = up ? colors.green : colors.red;

  const chartW = layout.desktop ? Math.min(layout.readableWidth, 760) - spacing.lg * 2 : layout.width - spacing.lg - 6;

  return (
    <Screen title="Charts" right={<AlertsBell />} contentStyle={readableColumn} sky={false}>
      {!layout.desktop ? <HeroGlow color={tint} height={420} /> : null}

      {/* What to chart: the whole portfolio, or one holding. */}
      <HoldingPicker sel={sel} holdings={holdings} extra={extra} onSel={pick} style={styles.pickerBleed} />

      <Enter key={sel}>
        <View style={styles.titleRow}>
          {sel !== PORTFOLIO ? <Logo uri={logo} symbol={sel} size={28} /> : null}
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {layout.desktop ? <ExpandChart sel={sel} range={range} style={{ marginLeft: 'auto' }} /> : null}
        </View>
        <Text style={styles.label}>
          {scrubbed !== null && dates[scrub as number] ? fmtDay(dates[scrub as number]) : sel === PORTFOLIO ? 'Value' : 'Price'}
        </Text>
        <Ticker value={fmtMoney(shown)} style={styles.value} />
        {values.length > 1 ? (
          <Text style={[styles.change, { color: plColor(delta) }]}>
            {dirGlyph(delta)} {fmtMoneySigned(delta)} ({fmtPct(deltaPct)}){' '}
            <Text style={styles.changeWord}>{scrubbed !== null ? `since ${fmtDay(dates[0])}` : CHART_RANGE_WORD[range]}</Text>
          </Text>
        ) : null}
      </Enter>

      {values.length > 1 || selLoading ? (
        <>
          <View style={{ marginLeft: layout.desktop ? 0 : -spacing.lg, marginTop: spacing.lg }}>
            <InteractiveChart
              detailed
              hover={layout.desktop}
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
              ranges={CHART_RANGE_KEYS}
              value={range}
              accent={tint}
              onChange={(r) => {
                setScrub(null);
                setRange(r);
              }}
            />
          </View>
          <RangeStats values={values} />
          {sel === PORTFOLIO && values.length > 1 ? (
            <PortfolioNote fullHistoryUntil={fullHistoryUntil} shortHistory={shortHistory} />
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
          <SectionHeader title={`Each holding, ${CHART_RANGE_WORD[range]}`} />
          <Reveal>
            <Card>
              {moves.map((m) => (
                <Pressable
                  key={m.symbol}
                  accessibilityRole="button"
                  accessibilityLabel={`Chart ${m.symbol}`}
                  onPress={() => pick(m.symbol)}>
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

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
  pickerBleed: { marginHorizontal: -spacing.lg, flexGrow: 0 },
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
  openLinkTxt: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  hint: { color: colors.faint, fontSize: 12, marginTop: spacing.sm },
  legendBar: { width: 4, height: 11, borderRadius: 1, marginLeft: spacing.md, opacity: 0.8 },
});
