import { CompanyProfile, KeyMetrics, Quote } from '@/types';
import { UNIVERSE_BY_SYMBOL } from '@/data/universe';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = 'https://finnhub.io/api/v1';

// Finnhub free tier allows 60 calls/min. All requests go through one promise
// chain spaced ~1.1s apart so a full deck build can never trip the limit.
let chain: Promise<unknown> = Promise.resolve();
let lastCall = 0;
const MIN_GAP_MS = 1100;

function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(async () => {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    return fn();
  });
  chain = next.catch(() => undefined);
  return next as Promise<T>;
}

async function get<T>(key: string, path: string, params: Record<string, string>): Promise<T> {
  return throttled(async () => {
    const qs = new URLSearchParams({ ...params, token: key }).toString();
    const res = await fetch(`${BASE}${path}?${qs}`);
    if (res.status === 429) throw new Error('Finnhub rate limit hit — try again in a minute');
    if (res.status === 401 || res.status === 403) throw new Error('Finnhub API key rejected');
    if (!res.ok) throw new Error(`Finnhub error ${res.status}`);
    return (await res.json()) as T;
  });
}

export async function fetchQuote(key: string, symbol: string): Promise<Quote | null> {
  const q = await get<{ c: number; d: number; dp: number; pc: number }>(key, '/quote', {
    symbol,
  });
  if (!q || !q.c) return null;
  return {
    price: q.c,
    change: q.d ?? 0,
    changePct: q.dp ?? 0,
    prevClose: q.pc ?? q.c,
    updatedAt: Date.now(),
  };
}

export async function fetchProfile(key: string, symbol: string): Promise<CompanyProfile> {
  const fallback = UNIVERSE_BY_SYMBOL.get(symbol);
  try {
    const p = await get<{
      name?: string;
      finnhubIndustry?: string;
      marketCapitalization?: number;
      logo?: string;
      weburl?: string;
      exchange?: string;
    }>(key, '/stock/profile2', { symbol });
    return {
      symbol,
      name: p.name || fallback?.fallbackName || symbol,
      sector: p.finnhubIndustry || fallback?.fallbackSector || 'Unknown',
      marketCapM: p.marketCapitalization ?? 0,
      logo: p.logo || undefined,
      weburl: p.weburl,
      exchange: p.exchange,
    };
  } catch {
    return {
      symbol,
      name: fallback?.fallbackName || symbol,
      sector: fallback?.fallbackSector || 'Unknown',
      marketCapM: 0,
    };
  }
}

export interface RecommendationTrend {
  buy: number;
  hold: number;
  sell: number;
  strongBuy: number;
  strongSell: number;
  period: string;
}

export async function fetchRecommendations(
  key: string,
  symbol: string,
): Promise<RecommendationTrend[]> {
  const rows = await get<RecommendationTrend[]>(key, '/stock/recommendation', { symbol });
  return Array.isArray(rows) ? rows : [];
}

// Analyst recommendation trends change slowly (roughly monthly), so cache them
// for a few days. This turns the universe-wide stage-1 scan from a ~minute of
// throttled calls into an instant lookup on subsequent deck builds.
const REC_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export async function fetchRecommendationsCached(
  key: string,
  symbol: string,
): Promise<RecommendationTrend[]> {
  const cacheKey = 'stockpile.rec.' + symbol;
  try {
    const cached = await AsyncStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { t: number; d: RecommendationTrend[] };
      if (Date.now() - parsed.t < REC_TTL_MS && Array.isArray(parsed.d)) return parsed.d;
    }
  } catch {
    // fall through to network
  }
  const d = await fetchRecommendations(key, symbol);
  if (d.length > 0) {
    try {
      await AsyncStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), d }));
    } catch {
      // cache write best-effort
    }
  }
  return d;
}

export interface NewsItem {
  datetime: number;
  headline: string;
  source: string;
  summary: string;
  url: string;
}

export async function fetchCompanyNews(
  key: string,
  symbol: string,
  from: string,
  to: string,
): Promise<NewsItem[]> {
  const rows = await get<NewsItem[]>(key, '/company-news', { symbol, from, to });
  return Array.isArray(rows) ? rows : [];
}

export async function fetchMarketNews(key: string): Promise<NewsItem[]> {
  const rows = await get<NewsItem[]>(key, '/news', { category: 'general' });
  return Array.isArray(rows) ? rows : [];
}

export async function fetchMetrics(key: string, symbol: string): Promise<KeyMetrics> {
  try {
    const m = await get<{ metric?: Record<string, number | null> }>(key, '/stock/metric', {
      symbol,
      metric: 'all',
    });
    const metric = m.metric ?? {};
    const num = (k: string) => {
      const v = metric[k];
      return typeof v === 'number' && isFinite(v) ? v : undefined;
    };
    return {
      peTTM: num('peTTM'),
      week52High: num('52WeekHigh'),
      week52Low: num('52WeekLow'),
      grossMarginTTM: num('grossMarginTTM'),
      revenueGrowthTTMYoy: num('revenueGrowthTTMYoy'),
      dividendYield: num('dividendYieldIndicatedAnnual'),
      beta: num('beta'),
      netMarginTTM: num('netProfitMarginTTM'),
      epsGrowthTTMYoy: num('epsGrowthTTMYoy'),
      returnOnEquityTTM: num('roeTTM'),
    };
  } catch {
    return {};
  }
}

/** One reported quarter against what analysts expected, per share. */
export interface EarningsQuarter {
  period: string;
  actual: number | null;
  estimate: number | null;
  surprisePercent: number | null;
}

/** The last few reported quarters, newest first. */
export async function fetchEarnings(key: string, symbol: string): Promise<EarningsQuarter[]> {
  const rows = await get<EarningsQuarter[]>(key, '/stock/earnings', { symbol });
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => typeof r.period === 'string')
    .sort((a, b) => b.period.localeCompare(a.period))
    .slice(0, 4);
}

export interface NextEarnings {
  date: string;
  /** Before the market opens, after it closes, or during the day. */
  hour?: string;
  epsEstimate?: number | null;
}

/** The next date the company is due to report, if one is announced. */
export async function fetchNextEarnings(key: string, symbol: string): Promise<NextEarnings | null> {
  const from = new Date().toISOString().slice(0, 10);
  const to = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
  const res = await get<{ earningsCalendar?: NextEarnings[] }>(key, '/calendar/earnings', { from, to, symbol });
  const due = (res.earningsCalendar ?? []).filter((e) => typeof e.date === 'string' && e.date >= from);
  return due.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

export interface SearchHit {
  symbol: string;
  description: string;
}

export async function searchSymbols(key: string, query: string): Promise<SearchHit[]> {
  const res = await get<{ result?: { symbol: string; description: string; type: string }[] }>(
    key,
    '/search',
    { q: query },
  );
  return (res.result ?? [])
    .filter((r) => !r.symbol.includes('.') || r.symbol.endsWith('.B'))
    .slice(0, 8)
    .map((r) => ({ symbol: r.symbol, description: r.description }));
}
