import { Holding } from '@/lib/holdings';
import { capTierOf } from '@/utils/format';

// Portfolio figures shared by the phone layout and the desktop dashboard, so
// the two can never disagree about a number.

export interface Slice {
  label: string;
  value: number;
}

/**
 * Keep the largest slices and roll the rest into "Other".
 *
 * Slicing to the top N and dropping the remainder made the legend divide by a
 * partial total, so eight holdings out of twelve summed to 100%.
 */
export function capSlices(slices: Slice[], max = 8): Slice[] {
  const sorted = [...slices].sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const head = sorted.slice(0, max - 1);
  const rest = sorted.slice(max - 1).reduce((s, x) => s + x.value, 0);
  return rest > 0 ? [...head, { label: `Other (${sorted.length - max + 1})`, value: rest }] : head;
}

/** Turn a raw fetch rejection into something a person can act on. */
export function friendlyError(raw: string): string {
  if (/failed to fetch|network|load failed/i.test(raw)) {
    return 'Could not reach the price service. Showing the last prices saved on this device.';
  }
  if (/rate|429|limit/i.test(raw)) {
    return 'The free data tier is rate-limiting requests. Prices will catch up shortly.';
  }
  if (/401|403|key/i.test(raw)) return 'The market-data key was rejected. Check it in Settings.';
  return 'Prices did not refresh. Showing the last ones saved on this device.';
}

export interface PortfolioStats {
  totalValue: number;
  totalCost: number;
  totalPl: number;
  totalPlPct: number;
  dayChange: number;
  dayChangePct: number;
  up: number;
  down: number;
  flat: number;
  best: Holding | null;
  worst: Holding | null;
  biggestToday: Holding | null;
  /**
   * 1 / Σw² — how many equally-sized positions this portfolio behaves like.
   * Six holdings where one is 60% behave like about two.
   */
  effectiveHoldings: number;
  top1: number;
  top3: number;
  sectors: Slice[];
  capTiers: Slice[];
  firstBuy: string | null;
  weightOf: (symbol: string) => number;
}

export function portfolioStats(holdings: Holding[]): PortfolioStats {
  const totalValue = holdings.reduce((s, h) => s + h.value, 0);
  const totalCost = holdings.reduce((s, h) => s + h.cost, 0);
  const dayChange = holdings.reduce((s, h) => s + h.dayChange, 0);
  const totalPl = totalValue - totalCost;
  const prevValue = totalValue - dayChange;

  const weights = holdings.map((h) => (totalValue > 0 ? h.value / totalValue : 0));
  const sortedW = [...weights].sort((a, b) => b - a);
  const hhi = weights.reduce((s, w) => s + w * w, 0);

  const bySector = new Map<string, number>();
  const byTier = new Map<string, number>();
  for (const h of holdings) {
    bySector.set(h.sector, (bySector.get(h.sector) ?? 0) + h.value);
    const tier =
      h.marketCapM > 0
        ? capTierOf(h.marketCapM)
        : h.capSize && /^(large|mid|small)$/i.test(h.capSize)
          ? `${h.capSize[0].toUpperCase()}${h.capSize.slice(1).toLowerCase()}-cap`
          : 'Fund / unknown';
    byTier.set(tier, (byTier.get(tier) ?? 0) + h.value);
  }
  const tierOrder = ['Mega-cap', 'Large-cap', 'Mid-cap', 'Small-cap', 'Fund / unknown'];

  const byPl = [...holdings].sort((a, b) => b.plPct - a.plPct);
  const byToday = [...holdings].sort((a, b) => Math.abs(b.dayChange) - Math.abs(a.dayChange));
  const weightMap = new Map(holdings.map((h, i) => [h.symbol, weights[i] * 100]));

  return {
    totalValue,
    totalCost,
    totalPl,
    totalPlPct: totalCost > 0 ? (totalPl / totalCost) * 100 : 0,
    dayChange,
    dayChangePct: prevValue > 0 ? (dayChange / prevValue) * 100 : 0,
    up: holdings.filter((h) => h.dayChangePct > 0.005).length,
    down: holdings.filter((h) => h.dayChangePct < -0.005).length,
    flat: holdings.filter((h) => Math.abs(h.dayChangePct) <= 0.005).length,
    best: byPl[0] ?? null,
    worst: byPl.length > 1 ? byPl[byPl.length - 1] : null,
    biggestToday: byToday[0] ?? null,
    effectiveHoldings: hhi > 0 ? 1 / hhi : 0,
    top1: (sortedW[0] ?? 0) * 100,
    top3: sortedW.slice(0, 3).reduce((s, w) => s + w, 0) * 100,
    sectors: capSlices([...bySector.entries()].map(([label, value]) => ({ label, value }))),
    capTiers: tierOrder
      .filter((t) => byTier.has(t))
      .map((t) => ({ label: t, value: byTier.get(t) as number })),
    firstBuy: holdings.reduce<string | null>(
      (min, h) => (min === null || h.firstBuyDate < min ? h.firstBuyDate : min),
      null,
    ),
    weightOf: (symbol) => weightMap.get(symbol) ?? 0,
  };
}
