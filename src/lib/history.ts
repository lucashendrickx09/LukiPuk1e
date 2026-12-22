import { useEffect, useState } from 'react';
import { fetchDailyCandles, useCandlesVersion } from '@/api/stooq';
import { usePortfolioFile } from '@/store/portfolioFile';
import { useSettings } from '@/store/settings';
import { Candle, Position } from '@/types';

// Daily history for a set of symbols, shared by the Portfolio and Charts tabs
// so both read one cache and one Twelve Data queue.

/** Same history, so a chart need not redraw. */
export function sameSeries(a: Candle[] | undefined, b: Candle[]) {
  if (!a || a.length !== b.length) return false;
  const x = a[a.length - 1];
  const y = b[b.length - 1];
  return x.date === y.date && x.close === y.close && a[0].date === b[0].date;
}

/**
 * Daily closes for each symbol, kept fresh: it reads the cache again when
 * your holdings' encrypted history arrives, when a fresher copy lands, and
 * when a Twelve Data key is saved.
 *
 * `loading` holds until every symbol has been asked for once, so a portfolio
 * line is never drawn from only the holdings that answered first.
 */
export function useHistory(symbols: string[], opts: { priority?: boolean } = {}) {
  const chartsVersion = usePortfolioFile((s) => s.chartsVersion);
  const candlesVersion = useCandlesVersion();
  const hasKey = useSettings((s) => s.hasTwelveDataKey);
  const [candles, setCandles] = useState<Record<string, Candle[]>>({});
  const [tried, setTried] = useState<Record<string, true>>({});
  const key = symbols.join(',');
  const priority = !!opts.priority;

  useEffect(() => {
    setTried({});
  }, [hasKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Every symbol, not only the missing ones: a chart showing older
      // history picks up the fresh copy once it lands.
      for (const symbol of key ? key.split(',') : []) {
        const c = await fetchDailyCandles(symbol, { priority });
        if (cancelled) return;
        if (c) setCandles((prev) => (sameSeries(prev[symbol], c) ? prev : { ...prev, [symbol]: c }));
        setTried((prev) => (prev[symbol] ? prev : { ...prev, [symbol]: true }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, priority, chartsVersion, candlesVersion, hasKey]);

  const loading = symbols.some((s) => !candles[s] && !tried[s]);
  const done = symbols.filter((s) => candles[s] || tried[s]).length;
  // The first load of the day can take a minute or two on the free plan, so count.
  const loadingText =
    symbols.length > 1 ? `Loading price history · ${done} of ${symbols.length}` : undefined;
  return { candles, loading, loadingText };
}

/** A holding whose history starts after the chart does. */
export interface ShortHistory {
  symbol: string;
  since: string;
}

/**
 * Your portfolio's value on each of the last `days` trading days, from daily
 * closes.
 *
 * Lots bought on or before `fullHistoryUntil` count for the whole range, as
 * if held all along: the trend of what you own now. One with less history
 * than that (a recent listing) is held at its first price before it. Lots
 * bought later count from their buy date, so new money shows as a step.
 */
export function portfolioValueSeries(
  positions: Position[],
  candles: Record<string, Candle[]>,
  days: number,
  fullHistoryUntil?: string | null,
): { values: number[]; dates: string[]; shortHistory: ShortHistory[] } {
  const withData = positions.filter((p) => candles[p.symbol]?.length);
  if (withData.length === 0) return { values: [], dates: [], shortHistory: [] };
  const symbols = [...new Set(withData.map((p) => p.symbol))];

  // Every trading day any holding has, the newest `days` of them.
  const all = new Set<string>();
  for (const s of symbols) for (const c of candles[s]) all.add(c.date);
  const axis = [...all].sort().slice(-days);

  // Each symbol's close on each of those days: the last close on or before
  // it (NaN before its first), so a day one source skipped is not a dip.
  const closes = new Map<string, number[]>();
  for (const s of symbols) {
    const cs = candles[s];
    const out: number[] = [];
    let j = 0;
    let last = NaN;
    for (const d of axis) {
      while (j < cs.length && cs[j].date <= d) last = cs[j++].close;
      out.push(last);
    }
    closes.set(s, out);
  }

  const always = (p: Position) => !!fullHistoryUntil && p.buyDate <= fullHistoryUntil;
  const values = axis.map((date, i) => {
    let v = 0;
    for (const p of withData) {
      const c = (closes.get(p.symbol) as number[])[i];
      if (always(p)) v += p.shares * (Number.isNaN(c) ? candles[p.symbol][0].close : c);
      else if (date >= p.buyDate && !Number.isNaN(c)) v += p.shares * c;
    }
    return v;
  });

  const shortHistory = symbols
    .filter((s) => withData.some((p) => p.symbol === s && always(p)) && candles[s][0].date > axis[0])
    .map((s) => ({ symbol: s, since: candles[s][0].date }));
  return { values, dates: axis, shortHistory };
}
