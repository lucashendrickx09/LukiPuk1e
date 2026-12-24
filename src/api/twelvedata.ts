import { useSyncExternalStore } from 'react';
import { getSecret, KEYS } from '@/lib/secure';
import { candle, parseVolume } from '@/lib/chartBundle';
import { Candle } from '@/types';
import { todayKey } from '@/utils/format';

// Daily price history straight from Twelve Data, on this device.
//
// Twelve Data answers browsers (it sends Access-Control-Allow-Origin: *), so
// the PWA can call it directly with the key saved in Settings — no nightly
// job and no repository secret needed. Your holdings go from this device to
// Twelve Data and nowhere else.
//
// The free plan allows 8 requests a minute and 800 a day, one per symbol, so
// every request waits its turn in one queue shared by the whole app. A screen
// you are looking at can jump that queue.

const BASE = 'https://api.twelvedata.com';
/** 8 a minute is one every 7.5 s; a little slack keeps us under it. */
const GAP_MS = 7_800;
const KEEP_DAYS = 1300; // about five years: one credit either way
const TIMEOUT_MS = 30_000;

export type TwelveDataState = 'idle' | 'working' | 'waiting' | 'day-limit' | 'bad-key';

interface Job {
  symbol: string;
  priority: boolean;
  run: () => Promise<void>;
  /** The key it was queued with, and how to give up on it unsent. */
  key: string;
  drop: () => void;
}

const queue: Job[] = [];
const inflight = new Map<string, Promise<Candle[] | null>>();
/** Symbols Twelve Data had nothing for today; not asked again until tomorrow. */
const missingToday = new Map<string, string>();
let pumping = false;
let lastStart = 0;
let dayLimitOn: string | null = null;
let rejectedKey: string | null = null;
let waiting = false;

// --- status, for the screens that explain an empty chart -------------------

let snapshot: { state: TwelveDataState; pending: number } = { state: 'idle', pending: 0 };
const listeners = new Set<() => void>();

function emit() {
  const state: TwelveDataState =
    rejectedKey !== null
      ? 'bad-key'
      : dayLimitOn === todayKey()
        ? 'day-limit'
        : waiting
          ? 'waiting'
          : inflight.size > 0
            ? 'working'
            : 'idle';
  const pending = inflight.size;
  if (state !== snapshot.state || pending !== snapshot.pending) {
    snapshot = { state, pending };
    listeners.forEach((l) => l());
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** What the history queue is doing: fetching, waiting out a limit, or stopped. */
export function useTwelveDataStatus() {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

/** A new key was saved: forget the old key's failures and try again. */
export function resetTwelveData() {
  rejectedKey = null;
  dayLimitOn = null;
  missingToday.clear();
  emit();
}

export async function hasTwelveDataKey(): Promise<boolean> {
  return !!(await getSecret(KEYS.twelveData));
}

// --- the queue -------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Asking again today is pointless: the key was refused or its allowance is spent. */
const pointless = (key: string) => key === rejectedKey || dayLimitOn === todayKey();

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (queue.length) {
      // Whatever was already in line when the limit hit is let go, not sent.
      if (pointless(queue[0].key)) {
        queue.shift()!.drop();
        continue;
      }
      const wait = lastStart + GAP_MS - Date.now();
      if (wait > 0) {
        await sleep(wait);
        continue; // the line may have changed meanwhile
      }
      const job = queue.shift()!;
      lastStart = Date.now();
      await job.run();
    }
  } finally {
    pumping = false;
  }
}

/** Moves a queued symbol to the front, behind any other jumper. */
function promote(symbol: string) {
  const i = queue.findIndex((j) => j.symbol === symbol);
  if (i < 0 || queue[i].priority) return;
  const [job] = queue.splice(i, 1);
  job.priority = true;
  const at = queue.findIndex((j) => !j.priority);
  queue.splice(at < 0 ? queue.length : at, 0, job);
}

/** Twelve Data writes a class-B share with a dot: BRK.B. */
const tdSymbol = (s: string) => s.toUpperCase().replace(/-/g, '.');

/**
 * One symbol's daily closes, oldest first, or null when there is no key,
 * Twelve Data has nothing for it, or today's allowance is spent.
 */
export async function fetchTwelveData(
  symbol: string,
  opts: { priority?: boolean } = {},
): Promise<Candle[] | null> {
  const sym = symbol.toUpperCase();
  const existing = inflight.get(sym);
  if (existing) {
    if (opts.priority) promote(sym);
    return existing;
  }
  const key = await getSecret(KEYS.twelveData);
  const today = todayKey();
  if (!key || pointless(key) || missingToday.get(sym) === today) {
    return null;
  }

  const p = new Promise<Candle[] | null>((resolve) => {
    const job: Job = {
      symbol: sym,
      priority: !!opts.priority,
      run: () => request(sym, key).then(resolve, () => resolve(null)),
      key,
      drop: () => resolve(null),
    };
    if (job.priority) {
      const at = queue.findIndex((j) => !j.priority);
      queue.splice(at < 0 ? queue.length : at, 0, job);
    } else {
      queue.push(job);
    }
  }).finally(() => {
    inflight.delete(sym);
    emit();
  });
  inflight.set(sym, p);
  emit();
  pump();
  return p;
}

async function request(symbol: string, key: string): Promise<Candle[] | null> {
  const url =
    `${BASE}/time_series?symbol=${encodeURIComponent(tdSymbol(symbol))}` +
    `&interval=1day&outputsize=${KEEP_DAYS}&order=asc&apikey=${encodeURIComponent(key)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    let body: {
      status?: string;
      code?: number;
      message?: string;
      values?: { datetime: string; close: string; volume?: string }[];
    };
    let httpStatus = 0;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        httpStatus = res.status;
        body = await res.json();
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return null; // offline, timed out, or not JSON: try again another time
    }

    // Errors usually arrive as HTTP 200 with status "error", so the body decides.
    if (body.status === 'error' || httpStatus >= 400) {
      const code = body.code ?? httpStatus;
      const msg = body.message ?? '';
      if (code === 429) {
        if (/day|daily/i.test(msg) && !/minute/i.test(msg)) {
          dayLimitOn = todayKey();
          emit();
          return null;
        }
        // This minute's allowance (the key may be in use elsewhere too): wait
        // for the next minute, then try again. The queue waits with us.
        waiting = true;
        emit();
        const now = Date.now();
        await sleep(60_000 - (now % 60_000) + 1_500);
        waiting = false;
        lastStart = Date.now();
        emit();
        continue;
      }
      if (code === 401) {
        rejectedKey = key;
        emit();
        return null;
      }
      // 400/404: unknown symbol; 403: not on the free plan. Either way, not today.
      missingToday.set(symbol, todayKey());
      return null;
    }

    const out: Candle[] = [];
    for (const v of body.values ?? []) {
      const c = Number.parseFloat(v.close);
      if (v.datetime && Number.isFinite(c)) out.push(candle(v.datetime.slice(0, 10), c, parseVolume(v.volume)));
    }
    out.sort((a, b) => a.date.localeCompare(b.date));
    if (out.length < 2) missingToday.set(symbol, todayKey());
    return out.length >= 2 ? out : null;
  }
  return null;
}
