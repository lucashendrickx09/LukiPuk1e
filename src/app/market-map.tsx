import { router, Stack } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  cellPct,
  HeatMode,
  Heatmap,
  HeatmapCell,
  HeatmapLegend,
  SectorHeatmap,
} from '@/components/Heatmap';
import { HoldingStatsSheet } from '@/components/HoldingStatsSheet';
import { EmptyState } from '@/components/ui';
import { UNIVERSE_BY_SYMBOL } from '@/data/universe';
import { buildHoldings } from '@/lib/holdings';
import { useMarket } from '@/store/market';
import { usePortfolio } from '@/store/portfolio';
import { colors, plColor, radius, spacing } from '@/theme';
import { fmtMoney, fmtPct } from '@/utils/format';

// The zoomed market map. The card on the Portfolio tab is the thumbnail; this
// is the whole thing — full height, sector grouping, and enough room per tile
// for the dollar move and the position's weight.

/** Legend strip plus the one-line footnote under the map. */
const LEGEND_AND_FOOTNOTE = 62;

export default function MarketMapScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const positions = usePortfolio((s) => s.positions);
  const quotes = useMarket((s) => s.quotes);
  const profiles = useMarket((s) => s.profiles);

  const [mode, setMode] = useState<HeatMode>('today');
  const [grouped, setGrouped] = useState(false);
  const [detailSymbol, setDetailSymbol] = useState<string | null>(null);
  // Measured, not assumed — see the mapH comment below.
  const [viewportH, setViewportH] = useState(0);
  const [chromeH, setChromeH] = useState(0);

  const holdings = useMemo(
    () => buildHoldings({ positions, quotes, profiles }),
    [positions, quotes, profiles],
  );
  // From the positions, not the holdings: those change with every price, so the
  // refresh below would set itself off again. Without a Finnhub key, where the
  // demo prices arrive at once, that never ended and the app froze.
  const symbols = useMemo(() => [...new Set(positions.map((p) => p.symbol))], [positions]);

  useFocusEffect(
    useCallback(() => {
      if (symbols.length > 0) {
        useMarket.getState().refreshQuotes(symbols);
        useMarket.getState().ensureProfiles(symbols);
      }
    }, [symbols]),
  );

  const total = holdings.reduce((s, h) => s + h.value, 0);
  const cells: HeatmapCell[] = useMemo(
    () =>
      holdings.map((h) => ({
        symbol: h.symbol,
        name: h.name,
        value: h.value,
        weightPct: total > 0 ? (h.value / total) * 100 : 0,
        sector:
          profiles[h.symbol]?.sector ??
          UNIVERSE_BY_SYMBOL.get(h.symbol)?.fallbackSector ??
          h.sector ??
          'Other',
        changePct: h.dayChangePct,
        dayChange: h.dayChange,
        plPct: h.plPct,
        pl: h.pl,
        shares: h.shares,
        avgCost: h.avgCost,
        logo: profiles[h.symbol]?.logo,
      })),
    [holdings, profiles, total],
  );

  const dayChange = holdings.reduce((s, h) => s + h.dayChange, 0);
  const totalPl = holdings.reduce((s, h) => s + h.pl, 0);
  const headline = mode === 'today' ? dayChange : totalPl;
  const headlinePct =
    mode === 'today'
      ? total - dayChange !== 0
        ? (dayChange / (total - dayChange)) * 100
        : 0
      : total - totalPl !== 0
        ? (totalPl / (total - totalPl)) * 100
        : 0;

  // Best and worst movers under whichever lens is selected.
  const ranked = useMemo(
    () => [...cells].sort((a, b) => cellPct(b, mode) - cellPct(a, mode)),
    [cells, mode],
  );
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];

  if (cells.length === 0) {
    return (
      <>
        <Stack.Screen options={{ title: 'Market map' }} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            title="Nothing to map yet"
            body="The market map sizes each tile by what the position is worth. Add some holdings and it fills in."
          />
        </View>
      </>
    );
  }

  const mapW = width - spacing.lg * 2;
  // The chrome above the map is measured rather than guessed — a hard-coded
  // estimate is wrong on any device it wasn't tuned for, and being wrong here
  // clipped the map off the bottom of the screen.
  const mapH = Math.max(
    300,
    (viewportH || height) - chromeH - LEGEND_AND_FOOTNOTE - insets.bottom - spacing.lg,
  );

  const open = (symbol: string) => router.push(`/holding/${symbol}`);
  const detail = holdings.find((h) => h.symbol === detailSymbol) ?? null;
  const detailCell = cells.find((c) => c.symbol === detailSymbol);

  return (
    <>
      <Stack.Screen options={{ title: 'Market map' }} />
      <ScrollView
        style={styles.page}
        onLayout={(e) => setViewportH(e.nativeEvent.layout.height)}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: insets.bottom + spacing.xl,
        }}>
        <View onLayout={(e) => setChromeH(e.nativeEvent.layout.height)}>
        {/* Summary for the selected lens */}
        <View style={styles.summary}>
          <View>
            <Text style={styles.summaryLabel}>
              {mode === 'today' ? 'Today' : 'All time'}
            </Text>
            <Text style={[styles.summaryValue, { color: plColor(headline) }]}>
              {fmtMoney(headline)} ({fmtPct(headlinePct)})
            </Text>
          </View>
          {/* Best/worst is a ranking, but the arrow must follow the sign — on a
              day when everything is up, the laggard is not a loser. */}
          <View style={{ alignItems: 'flex-end' }}>
            {[best, worst].map((c, i) => {
              const pct = cellPct(c, mode);
              return (
                <Text key={i} style={styles.movers} numberOfLines={1}>
                  <Text style={{ color: plColor(pct) }}>
                    {pct >= 0 ? '▲' : '▼'} {c.symbol}
                  </Text>{' '}
                  {fmtPct(pct)}
                </Text>
              );
            })}
          </View>
        </View>

        {/* Colour lens */}
        <View style={styles.segment}>
          {(
            [
              ['today', "Today's move"],
              ['total', 'Total P/L'],
            ] as [HeatMode, string][]
          ).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={[styles.segmentBtn, mode === key && styles.segmentActive]}
              onPress={() => setMode(key)}>
              <Text style={[styles.segmentTxt, mode === key && styles.segmentTxtActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Layout */}
        <View style={styles.segment}>
          {[
            [false, 'All holdings'],
            [true, 'By sector'],
          ].map(([key, label]) => (
            <TouchableOpacity
              key={String(key)}
              style={[styles.segmentBtn, grouped === key && styles.segmentActive]}
              onPress={() => setGrouped(key as boolean)}>
              <Text style={[styles.segmentTxt, grouped === key && styles.segmentTxtActive]}>
                {label as string}
              </Text>
            </TouchableOpacity>
          ))}
          </View>
        </View>

        {grouped ? (
          <SectorHeatmap
            cells={cells}
            width={mapW}
            height={mapH}
            mode={mode}
            onPress={open}
            onLongPress={setDetailSymbol}
          />
        ) : (
          <Heatmap
            cells={cells}
            width={mapW}
            height={mapH}
            mode={mode}
            onPress={open}
            onLongPress={setDetailSymbol}
          />
        )}

        <HeatmapLegend mode={mode} />
        <Text style={styles.footnote}>Tap a tile to open it · hold for full stats</Text>
      </ScrollView>

      <HoldingStatsSheet
        holding={detail}
        weightPct={detailCell?.weightPct ?? 0}
        logo={detailCell?.logo}
        sector={detailCell?.sector}
        onClose={() => setDetailSymbol(null)}
        onOpen={open}
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  summaryLabel: { color: colors.muted, fontSize: 12 },
  summaryValue: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  movers: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: 3,
    gap: 3,
    marginBottom: spacing.sm,
  },
  segmentBtn: { flex: 1, paddingVertical: 12, borderRadius: radius.sm, alignItems: 'center' },
  segmentActive: { backgroundColor: colors.accent },
  segmentTxt: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  segmentTxtActive: { color: colors.onAccent, fontWeight: '800' },
  footnote: { color: colors.faint, fontSize: 11, textAlign: 'center', marginTop: spacing.sm },
});
