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

/**
 * Your portfolio's value on each day of the last `days` trading days, from
 * daily closes. A position counts only from its buy date, so buys show up as
 * steps.
 */
export function portfolioValueSeries(
  positions: Position[],
  candles: Record<string, Candle[]>,
  days: number,
): { values: number[]; dates: string[] } {
  const withData = positions.filter((p) => candles[p.symbol]?.length);
  if (withData.length === 0) return { values: [], dates: [] };
  const axis = candles[withData[0].symbol].slice(-days).map((c) => c.date);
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
}
