import { useEffect, useMemo, useState } from 'react';
import { computeInsights, holdingFacts, HoldingFacts, Insights, togetherness } from '@/engine/insights';
import { useHistory } from '@/lib/history';
import { Holding } from '@/lib/holdings';
import { Standout, standouts } from '@/lib/standouts';
import { Candle } from '@/types';

export interface PortfolioInsights {
  insights: Insights | null;
  facts: Record<string, HoldingFacts>;
  findings: Standout[];
  /** The market's history, or your holdings', is still on its way. */
  loading: boolean;
}

const JUST_THE_MARKET = ['SPY'];

/** The two of your six largest holdings that moved most alike this past year. */
function closestPair(symbols: string[], candles: Record<string, Candle[]>) {
  let best: { a: string; b: string; value: number } | null = null;
  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      const [a, b] = [symbols[i], symbols[j]];
      const value = candles[a] && candles[b] ? togetherness(candles[a], candles[b]) : null;
      if (value !== null && (!best || value > best.value)) best = { a, b, value };
    }
  }
  return best;
}

/**
 * The analysis behind Analytics and the Portfolio tab, from price history the
 * caller already has. `delay` holds the sums back so they never land in the
 * middle of a screen's entrance.
 */
export function useInsights(
  holdings: Holding[],
  candles: Record<string, Candle[]>,
  candlesLoading: boolean,
  delay = 0,
): PortfolioInsights {
  const market = useHistory(JUST_THE_MARKET);
  const spy = market.candles.SPY;
  const loading = candlesLoading || market.loading;
  const totalValue = holdings.reduce((s, h) => s + h.value, 0);

  // Prices tick all day and the answers hardly change with them, so the sums
  // are only done again once a holding's share of the total has moved.
  const mix = JSON.stringify(
    holdings.map((h) => [h.symbol, h.shares, totalValue > 0 ? Math.round((h.value / totalValue) * 500) / 500 : 0]),
  );
  const [done, setDone] = useState<{
    insights: Insights | null;
    facts: Record<string, HoldingFacts>;
    pair: ReturnType<typeof closestPair>;
  } | null>(null);
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      const owned = (JSON.parse(mix) as [string, number, number][]).map(([symbol, shares, value]) => ({ symbol, shares, value }));
      const facts: Record<string, HoldingFacts> = {};
      for (const { symbol } of owned) {
        const f = candles[symbol] ? holdingFacts(candles[symbol], spy) : null;
        if (f) facts[symbol] = f;
      }
      const largest = [...owned].sort((a, b) => b.value - a.value).slice(0, 6).map((o) => o.symbol);
      setDone({ insights: computeInsights(owned, candles, spy), facts, pair: closestPair(largest, candles) });
    }, delay);
    return () => clearTimeout(timer);
  }, [mix, candles, spy, loading, delay]);

  const findings = useMemo(() => {
    if (!done?.insights) return [];
    const share = (v: number) => (totalValue > 0 ? (v / totalValue) * 100 : 0);
    const bySector = new Map<string, number>();
    for (const h of holdings) bySector.set(h.sector, (bySector.get(h.sector) ?? 0) + h.value);
    const [name, value] = [...bySector.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['Other', 0];
    return standouts({
      insights: done.insights,
      facts: done.facts,
      weights: Object.fromEntries(holdings.map((h) => [h.symbol, share(h.value)])),
      totalValue,
      sector: name && name !== 'Other' ? { name, pct: share(value) } : null,
      pair: done.pair,
    });
  }, [done, holdings, totalValue]);

  return {
    insights: done?.insights ?? null,
    facts: done?.facts ?? {},
    findings,
    loading: loading || done === null,
  };
}
