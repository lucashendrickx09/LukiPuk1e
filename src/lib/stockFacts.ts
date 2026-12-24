import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import {
  EarningsQuarter,
  fetchEarnings,
  fetchMetrics,
  fetchNextEarnings,
  fetchRecommendationsCached,
  NextEarnings,
  RecommendationTrend,
} from '@/api/finnhub';
import { getSecret, KEYS } from '@/lib/secure';
import { KeyMetrics } from '@/types';
import { todayKey } from '@/utils/format';

/** What Finnhub knows about a company, for its holding page. Any part may be missing. */
export interface StockFacts {
  metrics: KeyMetrics;
  analysts: RecommendationTrend[];
  earnings: EarningsQuarter[];
  next: NextEarnings | null;
}

const PREFIX = 'stockpile.facts.';

/**
 * Four small requests, kept for the day. Null until there is something to
 * show, and for good without a Finnhub key.
 */
export function useStockFacts(symbol: string | undefined): StockFacts | null {
  const [facts, setFacts] = useState<{ symbol: string; data: StockFacts } | null>(null);
  useEffect(() => {
    if (!symbol) return;
    let live = true;
    (async () => {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(PREFIX + symbol)) ?? 'null') as
          | { day: string; data: StockFacts }
          | null;
        if (saved?.data && live) setFacts({ symbol, data: saved.data });
        if (saved?.day === todayKey()) return;
      } catch {
        // unreadable: fetch it again
      }
      const key = await getSecret(KEYS.finnhub);
      if (!key || !live) return;
      let failed = false;
      const or = <T,>(p: Promise<T>, fallback: T) =>
        p.catch(() => {
          failed = true;
          return fallback;
        });
      const [metrics, analysts, earnings, next] = await Promise.all([
        fetchMetrics(key, symbol),
        or(fetchRecommendationsCached(key, symbol), []),
        or(fetchEarnings(key, symbol), []),
        or(fetchNextEarnings(key, symbol), null),
      ]);
      const data = { metrics, analysts: analysts.slice(0, 4), earnings, next };
      const any = Object.values(metrics).some((v) => v !== undefined) || analysts.length || earnings.length || next;
      if (!any) return;
      if (live) setFacts({ symbol, data });
      // A part that failed is asked for again next time.
      if (!failed) await AsyncStorage.setItem(PREFIX + symbol, JSON.stringify({ day: todayKey(), data })).catch(() => {});
    })();
    return () => {
      live = false;
    };
  }, [symbol]);
  return facts && facts.symbol === symbol ? facts.data : null;
}
