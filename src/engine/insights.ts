import type { Candle } from '@/types';

// What five years of daily closes say about a portfolio and about each holding
// in it. Pure arithmetic: no fetching, no formatting, no React. Every figure is
// price only (dividends are left out on both sides of a comparison) and runs to
// the last daily close, not the live price.
//
// Two ways of looking back are used, and each result says which:
//  - "path": today's share counts held all along, as the portfolio chart draws
//    it. This answers "how has what I own done?".
//  - "today's mix": today's weights applied to each past day. This answers "how
//    does what I own now behave?", which is the right question for risk.

const YEAR = 252;
const MONTH = 21;

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

function variance(a: number[]): number {
  if (a.length < 2) return 0;
  const m = mean(a);
  return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1);
}

function covariance(a: number[], b: number[]): number {
  if (a.length < 2 || a.length !== b.length) return 0;
  const ma = mean(a);
  const mb = mean(b);
  return a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / (a.length - 1);
}

/** The value a share `q` of the numbers fall below, read between neighbours. */
function quantile(a: number[], q: number): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const at = (s.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.min(s.length - 1, lo + 1);
  return s[lo] + (s[hi] - s[lo]) * (at - lo);
}

const volatility = (r: number[]) => Math.sqrt(variance(r)) * Math.sqrt(YEAR) * 100;

const change = (from: number, to: number) => (from > 0 ? (to / from - 1) * 100 : 0);

/** Each day's close on `axis`: the last one on or before it, NaN before the first. */
function closesOn(axis: string[], candles: Candle[]): number[] {
  const out: number[] = [];
  let j = 0;
  let last = NaN;
  for (const d of axis) {
    while (j < candles.length && candles[j].date <= d) last = candles[j++].close;
    out.push(last);
  }
  return out;
}

// ---------------------------------------------------------------- the path

export interface Owned {
  symbol: string;
  shares: number;
  /** Worth today, for the weights. */
  value: number;
}

export interface Path {
  dates: string[];
  /** Growth of 1. Same length as `dates`. */
  level: number[];
  /** Holdings that only join partway, and from when. */
  shortHistory: { symbol: string; since: string }[];
}

/**
 * Today's shares held all along. A holding with a shorter history joins on its
 * first day; before that the others stand in for it, so a recent listing
 * neither counts as cash nor cuts everyone else's history short. The path
 * starts once at least half of today's money has prices.
 */
export function portfolioPath(owned: Owned[], candles: Record<string, Candle[]>, days = 1300): Path {
  const rows = owned.filter((o) => o.shares > 0 && candles[o.symbol]?.length > 1);
  const all = new Set<string>();
  for (const o of rows) for (const c of candles[o.symbol]) all.add(c.date);
  const axis = [...all].sort().slice(-days);
  const total = rows.reduce((s, o) => s + o.value, 0);
  if (!rows.length || axis.length < 2 || total <= 0) return { dates: [], level: [], shortHistory: [] };

  const closes = rows.map((o) => closesOn(axis, candles[o.symbol]));
  const covered = (t: number) =>
    rows.reduce((s, o, i) => s + (Number.isNaN(closes[i][t]) ? 0 : o.value), 0) / total;
  let start = 0;
  while (start < axis.length && covered(start) < 0.5) start++;
  if (start >= axis.length - 1) return { dates: [], level: [], shortHistory: [] };

  const level = [1];
  for (let t = start + 1; t < axis.length; t++) {
    let before = 0;
    let after = 0;
    rows.forEach((o, i) => {
      const p = closes[i][t - 1];
      if (Number.isNaN(p)) return;
      before += o.shares * p;
      after += o.shares * closes[i][t];
    });
    level.push(level[level.length - 1] * (before > 0 ? after / before : 1));
  }
  const shortHistory = rows
    .filter((_, i) => Number.isNaN(closes[i][start]))
    .map((o) => ({ symbol: o.symbol, since: candles[o.symbol][0].date }));
  return { dates: axis.slice(start), level, shortHistory };
}

const returnsOf = (level: number[]) => level.slice(1).map((v, i) => (level[i] > 0 ? v / level[i] - 1 : 0));

// ------------------------------------------------------------------- pieces

export interface PeriodRow {
  label: string;
  you: number;
  /** Null when the market's history is missing or shorter. */
  market: number | null;
}

/** The same windows the charts use, so "1Y" is one number everywhere. */
const PERIODS: [string, number][] = [
  ['1W', 6],
  ['1M', 21],
  ['3M', 63],
  ['6M', 126],
  ['1Y', 252],
  ['3Y', 756],
  ['5Y', 1260],
];

function periodRows(dates: string[], you: number[], market: number[] | null): PeriodRow[] {
  const n = you.length;
  const row = (label: string, from: number): PeriodRow => ({
    label,
    you: change(you[from], you[n - 1]),
    market: market && market[from] > 0 ? change(market[from], market[n - 1]) : null,
  });
  const out = PERIODS.filter(([, d]) => n >= d).map(([label, d]) => ({ d, r: row(label, n - d) }));
  // This year so far, from last year's final close.
  const year = dates[n - 1].slice(0, 4);
  const first = dates.findIndex((d) => d.startsWith(year));
  if (first > 0 && n - first > 1) out.push({ d: n - first + 1, r: row('This year', first - 1) });
  return out.sort((a, b) => a.d - b.d).map((x) => x.r);
}

export interface YearColumn {
  year: string;
  /** Twelve entries; null where there is no full start to measure from. */
  months: (number | null)[];
  total: number;
  market: number | null;
  /** The year is only partly covered: the first one, or this one so far. */
  partial: boolean;
}

function yearColumns(dates: string[], you: number[], market: number[] | null): YearColumn[] {
  const n = you.length;
  const years = [...new Set(dates.map((d) => d.slice(0, 4)))];
  return years.map((year) => {
    const lastOf = (prefix: string) => {
      for (let i = n - 1; i >= 0; i--) if (dates[i].startsWith(prefix)) return i;
      return -1;
    };
    const firstOf = (prefix: string) => dates.findIndex((d) => d.startsWith(prefix));
    const months = Array.from({ length: 12 }, (_, m) => {
      const prefix = `${year}-${String(m + 1).padStart(2, '0')}`;
      const from = firstOf(prefix) - 1; // the close before the month began
      const to = lastOf(prefix);
      return from >= 0 && to >= 0 ? change(you[from], you[to]) : null;
    });
    const from = Math.max(0, firstOf(year) - 1);
    const to = lastOf(year);
    return {
      year,
      months,
      total: change(you[from], you[to]),
      market: market && market[from] > 0 ? change(market[from], market[to]) : null,
      partial: firstOf(year) === 0 || (to === n - 1 && dates[to].slice(5) < '12-28'),
    };
  });
}

export interface Drop {
  from: string;
  bottom: string;
  /** Null while it is still below the old high. */
  back: string | null;
  depth: number;
  /** The other side's move over the same days. */
  other: number | null;
  /** Trading days down to the bottom, and from there back to the old high. */
  daysDown: number;
  daysBack: number | null;
}

/** Falls from a high, deepest first. Each ends once the old high is reached again. */
export function drops(dates: string[], level: number[], other: number[] | null, count: number, least: number): Drop[] {
  const out: Drop[] = [];
  let peak = 0;
  let low = 0;
  const close = (back: number | null) => {
    if (low > peak) {
      out.push({
        from: dates[peak],
        bottom: dates[low],
        back: back === null ? null : dates[back],
        depth: change(level[peak], level[low]),
        other: other && other[peak] > 0 ? change(other[peak], other[low]) : null,
        daysDown: low - peak,
        daysBack: back === null ? null : back - low,
      });
    }
  };
  for (let i = 1; i < level.length; i++) {
    if (level[i] >= level[peak]) {
      close(i);
      peak = i;
      low = i;
    } else if (level[i] < level[low]) low = i;
  }
  close(null);
  return out
    .filter((d) => d.depth <= -least)
    .sort((a, b) => a.depth - b.depth)
    .slice(0, count);
}

export interface RiskShare {
  symbol: string;
  /** Percent of today's money, and percent of the portfolio's daily swings. */
  money: number;
  risk: number;
}

export interface BadDay {
  /** Percent moves of today's mix. All are losses unless it never lost. */
  oneIn20: number;
  worstAverage: number;
  worst: number;
  worstDate: string;
  monthOneIn20: number;
  days: number;
  bins: { from: number; to: number; count: number }[];
}

/** Today's weights applied to each of the last `days` days, holding by holding. */
function todaysMix(owned: Owned[], candles: Record<string, Candle[]>, days: number) {
  const rows = owned.filter((o) => o.value > 0 && candles[o.symbol]?.length > 1);
  const all = new Set<string>();
  for (const o of rows) for (const c of candles[o.symbol].slice(-days - 10)) all.add(c.date);
  const axis = [...all].sort().slice(-days - 1);
  const closes = rows.map((o) => closesOn(axis, candles[o.symbol]));
  const dates: string[] = [];
  const total: number[] = [];
  const parts: number[][] = rows.map(() => []);
  const everything = rows.reduce((s, o) => s + o.value, 0);
  for (let t = 1; t < axis.length; t++) {
    const w = rows.map((o, i) => (Number.isNaN(closes[i][t - 1]) ? 0 : o.value));
    const sum = w.reduce((s, x) => s + x, 0);
    if (sum < everything * 0.5) continue;
    let day = 0;
    w.forEach((x, i) => {
      const part = x > 0 ? (x / sum) * (closes[i][t] / closes[i][t - 1] - 1) : 0;
      parts[i].push(part);
      day += part;
    });
    dates.push(axis[t]);
    total.push(day);
  }
  return { rows, dates, total, parts, everything };
}

function riskShares(owned: Owned[], candles: Record<string, Candle[]>): RiskShare[] {
  const mix = todaysMix(owned, candles, YEAR);
  if (mix.total.length < 60) return [];
  const m = mean(mix.total);
  const all = mix.total.reduce((s, x) => s + (x - m) ** 2, 0);
  if (all <= 0) return [];
  // Each holding's part in the portfolio's own ups and downs. These add up to
  // 100 by construction; one that moves against the rest comes out negative.
  return mix.rows
    .map((o, i) => ({
      symbol: o.symbol,
      money: (o.value / mix.everything) * 100,
      risk: (mix.parts[i].reduce((s, x, t) => s + x * (mix.total[t] - m), 0) / all) * 100,
    }))
    .sort((a, b) => b.risk - a.risk);
}

function badDay(owned: Owned[], candles: Record<string, Candle[]>): BadDay | null {
  const { dates, total } = todaysMix(owned, candles, YEAR * 2);
  if (total.length < 120) return null;
  const pct = total.map((r) => r * 100);
  const cut = quantile(pct, 0.05);
  const tail = pct.filter((r) => r <= cut);
  const worst = Math.min(...pct);
  const months: number[] = [];
  for (let i = MONTH; i <= total.length; i++) {
    months.push((total.slice(i - MONTH, i).reduce((g, r) => g * (1 + r), 1) - 1) * 100);
  }
  // Half-percent steps, with everything beyond the edge gathered in the end bars.
  const reach = Math.max(1.5, Math.min(6, Math.ceil(Math.max(-quantile(pct, 0.01), quantile(pct, 0.99)) * 2) / 2));
  const steps = Math.round((reach * 2) / 0.5);
  const bins = Array.from({ length: steps }, (_, i) => ({
    from: -reach + i * 0.5,
    to: -reach + (i + 1) * 0.5,
    count: 0,
  }));
  for (const r of pct) bins[Math.max(0, Math.min(steps - 1, Math.floor((r + reach) / 0.5)))].count++;
  return {
    oneIn20: cut,
    worstAverage: mean(tail),
    worst,
    worstDate: dates[pct.indexOf(worst)],
    monthOneIn20: quantile(months, 0.05),
    days: pct.length,
    bins,
  };
}

export interface Capture {
  /** Your total move over the market's, on its up days and on its down days. 1 = the same. */
  up: number;
  down: number;
}

function captureOf(you: number[], market: number[]): Capture | null {
  const take = (up: boolean) => {
    let a = 0;
    let b = 0;
    market.forEach((m, i) => {
      if (up ? m > 0 : m < 0) {
        a += you[i];
        b += m;
      }
    });
    return b !== 0 ? a / b : null;
  };
  const up = take(true);
  const down = take(false);
  return up === null || down === null ? null : { up, down };
}

/** Yearly volatility over a sliding quarter, one value per day from the 63rd on. */
function slidingVol(returns: number[], span = 63): number[] {
  const out: number[] = [];
  for (let i = span; i <= returns.length; i++) out.push(volatility(returns.slice(i - span, i)));
  return out;
}

// ------------------------------------------------------------- the whole lot

export interface Insights {
  asOf: string;
  dates: string[];
  you: number[];
  market: number[] | null;
  shortHistory: Path['shortHistory'];
  /** Holdings with no price history at all, left out of everything here. */
  missing: string[];
  periods: PeriodRow[];
  years: YearColumn[];
  drops: Drop[];
  marketDrops: Drop[];
  belowPeak: number;
  peakDate: string;
  risk: RiskShare[];
  badDay: BadDay | null;
  capture: Capture | null;
  bumpiness: { dates: string[]; you: number[]; market: number[] | null } | null;
}

export function computeInsights(
  owned: Owned[],
  candles: Record<string, Candle[]>,
  benchmark: Candle[] | null | undefined,
): Insights | null {
  const path = portfolioPath(owned, candles);
  let { dates, level } = path;
  if (dates.length < 30) return null;

  // Compare like with like: if the market's history stops a few days early,
  // stop both there. If it is far behind, it is no use as a comparison.
  let market: number[] | null = null;
  if (benchmark && benchmark.length > 30) {
    const end = benchmark[benchmark.length - 1].date;
    const keep = dates.filter((d) => d <= end).length;
    if (dates.length - keep <= 10 && keep >= 30) {
      dates = dates.slice(0, keep);
      level = level.slice(0, keep);
      const m = closesOn(dates, benchmark);
      const from = m.findIndex((v) => !Number.isNaN(v));
      if (from === 0) market = m.map((v) => v / m[0]);
      else if (from > 0 && from < dates.length - 30) market = m.map((v) => (Number.isNaN(v) ? 0 : v / m[from]));
    }
  }

  const n = level.length;
  const you = returnsOf(level);
  const whole = market && market[0] > 0 ? market : null;
  const marketReturns = market ? returnsOf(market) : null;
  let peak = 0;
  level.forEach((v, i) => {
    if (v >= level[peak]) peak = i;
  });
  const recent = Math.min(YEAR, you.length);
  const comparable = !!market && market[n - 1 - recent] > 0;

  return {
    asOf: dates[n - 1],
    dates,
    you: level,
    market,
    shortHistory: path.shortHistory,
    missing: owned.filter((o) => !(candles[o.symbol]?.length > 1)).map((o) => o.symbol),
    periods: periodRows(dates, level, market),
    years: yearColumns(dates, level, market),
    drops: drops(dates, level, whole, 4, 3),
    marketDrops: whole ? drops(dates, whole, level, 4, 4) : [],
    belowPeak: change(level[peak], level[n - 1]),
    peakDate: dates[peak],
    risk: riskShares(owned, candles),
    badDay: badDay(owned, candles),
    capture:
      comparable && marketReturns && recent >= 60 ? captureOf(you.slice(-recent), marketReturns.slice(-recent)) : null,
    bumpiness:
      you.length >= 126
        ? {
            dates: dates.slice(63),
            you: slidingVol(you),
            market: whole && marketReturns ? slidingVol(marketReturns) : null,
          }
        : null,
  };
}

// --------------------------------------------------------------- one holding

export interface HoldingFacts {
  asOf: string;
  last: number;
  /** By daily close, over the past year. */
  high: number;
  highDate: string;
  low: number;
  lowDate: string;
  fromHigh: number;
  average50: number | null;
  average200: number | null;
  /** 0 to 100, Wilder's 14-day RSI. */
  momentum: number | null;
  /** Average size of a day's move over the past quarter, percent. */
  typicalMove: number;
  volatility: number;
  beta: number | null;
  bestDay: { date: string; pct: number };
  worstDay: { date: string; pct: number };
  /** Deepest fall from a high within the past year. */
  worstDrop: number;
  /** The last day's volume over the past quarter's daily average. */
  volumeRatio: number | null;
  periods: PeriodRow[];
}

function wilderRsi(closes: number[], span = 14): number | null {
  if (closes.length < span * 4) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const up = Math.max(d, 0);
    const down = Math.max(-d, 0);
    if (i <= span) {
      gain += up / span;
      loss += down / span;
    } else {
      gain = (gain * (span - 1) + up) / span;
      loss = (loss * (span - 1) + down) / span;
    }
  }
  if (gain + loss === 0) return 50;
  return (100 * gain) / (gain + loss);
}

export function holdingFacts(candles: Candle[], benchmark: Candle[] | null | undefined): HoldingFacts | null {
  if (candles.length < 30) return null;
  const dates = candles.map((c) => c.date);
  const closes = candles.map((c) => c.close);
  const n = closes.length;
  const yearFrom = Math.max(0, n - YEAR);
  const year = closes.slice(yearFrom);
  const returns = returnsOf(closes);
  const yearReturns = returns.slice(-(YEAR - 1));
  const hi = year.indexOf(Math.max(...year));
  const lo = year.indexOf(Math.min(...year));
  const best = yearReturns.indexOf(Math.max(...yearReturns));
  const worst = yearReturns.indexOf(Math.min(...yearReturns));
  // yearReturns ends at the last close, so its first entry sits this far in.
  const offset = n - yearReturns.length;

  let market: number[] | null = null;
  if (benchmark && benchmark.length > 30) {
    const late = dates.filter((d) => d > benchmark[benchmark.length - 1].date).length;
    if (late <= 10) market = closesOn(dates, benchmark).map((v) => (Number.isNaN(v) ? 0 : v));
  }
  let beta: number | null = null;
  if (market) {
    const pairs = returnsOf(market)
      .map((m, i) => ({ m, r: returns[i], ok: (market as number[])[i] > 0 }))
      .slice(-(YEAR - 1))
      .filter((p) => p.ok);
    const v = variance(pairs.map((p) => p.m));
    if (pairs.length >= 60 && v > 0) beta = covariance(pairs.map((p) => p.r), pairs.map((p) => p.m)) / v;
  }

  const average = (days: number) => (n >= days ? mean(closes.slice(-days)) : null);
  const volumes = candles.slice(-64).map((c) => c.volume ?? 0);
  const past = volumes.slice(0, -1).filter((v) => v > 0);
  const lastVolume = volumes[volumes.length - 1];
  const yearDrops = drops(dates.slice(yearFrom), year, null, 1, 0);

  return {
    asOf: dates[n - 1],
    last: closes[n - 1],
    high: year[hi],
    highDate: dates[yearFrom + hi],
    low: year[lo],
    lowDate: dates[yearFrom + lo],
    fromHigh: change(year[hi], closes[n - 1]),
    average50: average(50),
    average200: average(200),
    momentum: wilderRsi(closes.slice(-YEAR)),
    typicalMove: mean(returns.slice(-63).map(Math.abs)) * 100,
    volatility: volatility(yearReturns),
    beta,
    bestDay: { date: dates[offset + best], pct: yearReturns[best] * 100 },
    worstDay: { date: dates[offset + worst], pct: yearReturns[worst] * 100 },
    worstDrop: yearDrops[0]?.depth ?? 0,
    volumeRatio: lastVolume > 0 && past.length >= 40 ? lastVolume / mean(past) : null,
    periods: periodRows(dates, closes, market),
  };
}

/** How closely two holdings moved over the past year, -1 to 1. */
export function togetherness(a: Candle[], b: Candle[]): number | null {
  const at = new Map(b.map((c, i) => [c.date, i]));
  const x: number[] = [];
  const y: number[] = [];
  for (let i = Math.max(1, a.length - YEAR); i < a.length; i++) {
    const j = at.get(a[i].date);
    if (!j || b[j - 1].date !== a[i - 1].date) continue;
    x.push(a[i].close / a[i - 1].close - 1);
    y.push(b[j].close / b[j - 1].close - 1);
  }
  const spread = Math.sqrt(variance(x) * variance(y));
  return x.length >= 60 && spread > 0 ? covariance(x, y) / spread : null;
}
