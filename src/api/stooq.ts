import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { fetchTwelveData, hasTwelveDataKey } from '@/api/twelvedata';
import { Candle } from '@/types';
import { todayKey } from '@/utils/format';

// Daily price history.
//
// Neither Stooq nor Yahoo sends CORS headers, so the web build cannot read
// them. It reads, in order: the files a nightly job publishes under
// public/data/charts/ (served from the app's own origin), then Twelve Data,
// which does answer browsers, with the key saved in Settings (see
// twelvedata.ts). Native builds have no CORS restriction and try Stooq first.

/** Per-day cache of daily closes. The encrypted holdings bundle fills it too. */
export const CANDLE_CACHE_PREFIX = 'stockpile.candles.';
const CACHE_PREFIX = CANDLE_CACHE_PREFIX;

function toStooqSymbol(symbol: string): string {
  // BRK.B -> brk-b.us
  return symbol.toLowerCase().replace(/[.]/g, '-') + '.us';
}

/** Base path the app is served under ('' locally, '/LukiPuk1e' on Pages). */
function baseUrl(): string {
  const w = globalThis as { __STOCKPILE_BASE__?: string };
  return w.__STOCKPILE_BASE__ ?? '';
}

/**
 * Filenames follow whichever form the symbol was published under, and the
 * separator in a class-B ticker is written both ways depending on the source.
 */
function candidateNames(symbol: string): string[] {
  const upper = symbol.toUpperCase();
  const swapped = upper.includes('.')
    ? upper.replace(/[.]/g, '-')
    : upper.includes('-')
      ? upper.replace(/-/g, '.')
      : null;
  return swapped ? [upper, swapped] : [upper];
}

async function fromPublishedCache(symbol: string): Promise<Candle[] | null> {
  for (const name of candidateNames(symbol)) {
    try {
      const res = await fetch(`${baseUrl()}/data/charts/${encodeURIComponent(name)}.json`);
      if (!res.ok) continue;
      const json = (await res.json()) as { candles?: [string, number][] };
      const rows = json.candles;
      if (!Array.isArray(rows) || rows.length === 0) continue;
      const candles = rows
        .filter((r) => Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(r[1]))
        .map(([date, close]) => ({ date, close }));
      if (candles.length) return candles;
    } catch {
      // try the next spelling, then the live source
    }
  }
  return null;
}

async function fromStooq(symbol: string): Promise<Candle[] | null> {
  try {
    const res = await fetch(`https://stooq.com/q/d/l/?s=${toStooqSymbol(symbol)}&i=d`);
    if (!res.ok) return null;
    const csv = await res.text();
    const lines = csv.trim().split('\n');
    if (lines.length < 30 || !lines[0].startsWith('Date')) return null;
    const candles: Candle[] = [];
    for (const line of lines.slice(1).slice(-520)) {
      const [date, , , , close] = line.split(',');
      const c = parseFloat(close);
      if (date && isFinite(c)) candles.push({ date, close: c });
    }
    return candles.length ? candles : null;
  } catch {
    return null;
  }
}

// --- "history changed" signal ------------------------------------------------
//
// A chart shows what it has at once and the fresh copy lands later, so the
// screens listen for this and read the cache again.

let candlesVersion = 0;
const candleListeners = new Set<() => void>();

export function notifyCandlesChanged() {
  candlesVersion++;
  candleListeners.forEach((l) => l());
}

/** Bumps whenever fresher history lands in the cache. Put it in an effect's deps. */
export function useCandlesVersion(): number {
  return useSyncExternalStore(
    (l) => {
      candleListeners.add(l);
      return () => candleListeners.delete(l);
    },
    () => candlesVersion,
    () => candlesVersion,
  );
}

// --- cache -------------------------------------------------------------------

async function readCache(symbol: string): Promise<{ day: string; candles: Candle[] } | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_PREFIX + symbol);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { day: string; candles: Candle[] };
    return Array.isArray(parsed.candles) && parsed.candles.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function save(symbol: string, candles: Candle[]): Promise<Candle[]> {
  try {
    await AsyncStorage.setItem(CACHE_PREFIX + symbol, JSON.stringify({ day: todayKey(), candles }));
  } catch {
    // a full quota should not cost us the data we just fetched
  }
  return candles;
}

const DAY_MS = 86_400_000;
const lastDate = (c: Candle[] | null | undefined) => c?.[c.length - 1]?.date ?? '';

/**
 * Recent enough to stop looking: the last close is within five days, which
 * covers a weekend plus a market holiday.
 */
function isFresh(c: Candle[] | null): c is Candle[] {
  const d = lastDate(c);
  return !!d && Date.now() - Date.parse(d + 'T00:00:00Z') < 5 * DAY_MS;
}

/** Whichever of two series reaches the later date. */
const newest = (a: Candle[] | null | undefined, b: Candle[] | null | undefined) =>
  (lastDate(a) >= lastDate(b) ? a : b) ?? null;

const refreshing = new Set<string>();

/** Fetch from Twelve Data behind a chart that is already showing older data. */
function refreshInBackground(symbol: string, priority: boolean) {
  if (refreshing.has(symbol)) return;
  refreshing.add(symbol);
  fetchTwelveData(symbol, { priority })
    .then(async (c) => {
      if (c) {
        await save(symbol, c);
        notifyCandlesChanged();
      }
    })
    .finally(() => refreshing.delete(symbol));
}

/**
 * Daily closes for a symbol, oldest first.
 *
 * Today's cache, then the free sources (on native, Stooq; everywhere, the
 * files the nightly job publishes), then Twelve Data with the key saved in
 * Settings. When there is older history to show, it is returned at once and
 * Twelve Data refreshes it in the background — `useCandlesVersion` says when.
 *
 * `live: false` keeps a caller off Twelve Data's small daily allowance (the
 * Discover deck looks at dozens of companies). `priority` jumps the queue for
 * the screen you are looking at.
 */
export async function fetchDailyCandles(
  symbol: string,
  opts: { live?: boolean; priority?: boolean } = {},
): Promise<Candle[] | null> {
  const live = opts.live ?? true;
  const cached = await readCache(symbol);
  if (cached && cached.day === todayKey()) return cached.candles;

  // Native builds can read Stooq directly (no CORS), and it is free.
  if (Platform.OS !== 'web') {
    const c = await fromStooq(symbol);
    if (c && c.length) return save(symbol, c);
  }

  const published = await fromPublishedCache(symbol);
  if (isFresh(published)) return save(symbol, published);

  const older = newest(published, cached?.candles);
  if (live && (await hasTwelveDataKey())) {
    if (older) {
      refreshInBackground(symbol, !!opts.priority);
      return older;
    }
    const c = await fetchTwelveData(symbol, { priority: opts.priority });
    if (c) return save(symbol, c);
  }
  // Out-of-date history beats none, but is not cached as today's, so a key
  // added later still fetches a fresh copy.
  return older;
}

export function lastNCandles(candles: Candle[], days: number): Candle[] {
  return candles.slice(-days);
}

export function pctReturn(candles: Candle[], days: number): number | null {
  if (candles.length < 2) return null;
  const recent = candles[candles.length - 1].close;
  const past = candles[Math.max(0, candles.length - 1 - days)].close;
  if (!past) return null;
  return ((recent - past) / past) * 100;
}

export function sma(candles: Candle[], days: number): number | null {
  if (candles.length < days) return null;
  const window = candles.slice(-days);
  return window.reduce((s, c) => s + c.close, 0) / days;
}
