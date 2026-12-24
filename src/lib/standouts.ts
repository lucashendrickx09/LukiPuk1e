import { HoldingFacts, Insights } from '@/engine/insights';
import { fmtDay, fmtMoney, fmtPct, MINUS } from '@/utils/format';

/** One thing worth knowing about the portfolio, in a sentence. */
export interface Standout {
  id: string;
  /** Good news, worth a look, or simply a fact. */
  tone: 'good' | 'careful' | 'note';
  title: string;
  detail: string;
}

const whole = (v: number) => `${Math.abs(v).toFixed(0)}%`;
const one = (v: number) => Math.abs(v).toFixed(1);

/**
 * The few findings that stand out, most useful first. Each has a threshold, so
 * an ordinary portfolio gets a short list rather than a padded one. They
 * describe what happened and never say what to do about it.
 */
export function standouts(args: {
  insights: Insights;
  facts: Record<string, HoldingFacts>;
  weights: Record<string, number>;
  totalValue: number;
  sector: { name: string; pct: number } | null;
  pair: { a: string; b: string; value: number } | null;
}): Standout[] {
  const { insights, facts, weights, totalValue, sector, pair } = args;
  const out: Standout[] = [];

  const year = insights.periods.find((p) => p.label === '1Y');
  if (year && year.market !== null) {
    const gap = year.you - year.market;
    if (Math.abs(gap) >= 1) {
      out.push({
        id: 'market',
        tone: gap > 0 ? 'good' : 'careful',
        title: `${one(gap)} points ${gap > 0 ? 'ahead of' : 'behind'} the S&P 500 this past year`,
        detail: `${fmtPct(year.you)} for what you own, ${fmtPct(year.market)} for the market.`,
      });
    }
  }

  const heavy = insights.risk[0];
  if (heavy && insights.risk.length > 2 && heavy.risk >= 15 && heavy.risk >= heavy.money * 1.3) {
    out.push({
      id: 'risk',
      tone: 'careful',
      title: `${heavy.symbol} causes ${whole(heavy.risk)} of your ups and downs`,
      detail: `It is ${whole(heavy.money)} of your money, so it moves your total more than its size suggests.`,
    });
  }

  const bad = insights.badDay;
  if (bad && bad.oneIn20 < 0) {
    out.push({
      id: 'bad-day',
      tone: 'note',
      title: `About one day in 20 costs you ${fmtMoney((-bad.oneIn20 / 100) * totalValue, 0)} or more`,
      detail: `That is a ${one(bad.oneIn20)}% day, going by how what you own now moved over the past ${
        bad.days >= 480 ? 'two years' : `${bad.days} trading days`
      }.`,
    });
  }

  if (insights.belowPeak <= -5) {
    out.push({
      id: 'peak',
      tone: 'careful',
      title: `${one(insights.belowPeak)}% below your high point`,
      detail: `By daily closes, the shares you own now were worth the most on ${fmtDay(insights.peakDate)}.`,
    });
  } else if (insights.belowPeak >= -1) {
    out.push({
      id: 'peak',
      tone: 'good',
      title: insights.belowPeak === 0 ? 'At its highest point yet' : 'Within 1% of its highest point',
      detail: 'Going by daily closes, for the shares you own now.',
    });
  }

  const cap = insights.capture;
  if (cap && cap.down >= 1.15) {
    out.push({
      id: 'capture',
      tone: 'careful',
      title: 'You fall harder than the market',
      detail: `For every 1% the S&P 500 lost on its down days, you lost about ${cap.down.toFixed(2)}%. On up days you gained about ${cap.up.toFixed(2)}%.`,
    });
  } else if (cap && cap.down <= 0.85) {
    out.push({
      id: 'capture',
      tone: 'good',
      title: 'You fall less than the market',
      detail: `For every 1% the S&P 500 lost on its down days, you ${
        cap.down < 0 ? `gained about ${Math.abs(cap.down).toFixed(2)}%` : `lost about ${cap.down.toFixed(2)}%`
      }. On up days you ${cap.up < 0 ? 'lost' : 'gained'} about ${Math.abs(cap.up).toFixed(2)}%.`,
    });
  }

  const fallen = Object.entries(facts)
    .filter(([s, f]) => (weights[s] ?? 0) >= 4 && f.fromHigh <= -25)
    .sort((a, b) => (weights[b[0]] ?? 0) - (weights[a[0]] ?? 0))[0];
  if (fallen) {
    out.push({
      id: 'fallen',
      tone: 'careful',
      title: `${fallen[0]} is ${whole(fallen[1].fromHigh)} below its high of the past year`,
      detail: `It closed at ${fmtMoney(fallen[1].high)} on ${fmtDay(fallen[1].highDate)} and is ${whole(weights[fallen[0]])} of your money.`,
    });
  }

  if (sector && sector.pct >= 45) {
    out.push({
      id: 'sector',
      tone: 'careful',
      title: `${whole(sector.pct)} of your money is in ${sector.name}`,
      detail: 'Bad news for that one sector would reach most of your portfolio at once.',
    });
  }

  if (pair && pair.value >= 0.75) {
    out.push({
      id: 'pair',
      tone: 'note',
      title: `${pair.a} and ${pair.b} move almost together`,
      detail: `Their match is ${pair.value.toFixed(2)} out of 1, so holding both spreads your risk less than it looks.`,
    });
  }
  return out.slice(0, 6);
}

/** "3.2% above" / "1.4% below". */
export function aboveBelow(value: number, reference: number): string {
  const d = (value / reference - 1) * 100;
  return Math.abs(d) < 0.05 ? 'level' : `${Math.abs(d).toFixed(1)}% ${d > 0 ? 'above' : 'below'}`;
}

/** A gap in percentage points: +3.2, −1.4, or 0.0 with no sign. */
export const points = (v: number) => `${v >= 0.05 ? '+' : v <= -0.05 ? MINUS : ''}${Math.abs(v).toFixed(1)}`;
