/* eslint-disable no-console */
// Price-history builder: Twelve Data, nightly, on a GitHub runner.
//
// The web app cannot fetch price history itself: Stooq and Yahoo send no CORS
// headers, and Twelve Data asks that its keys never ship in browser code. So
// this job fetches history and commits it under public/data/, which Pages
// serves beside the app.
//
// Two outputs, because the repo, the site and the Actions logs are public:
//   charts/{SYMBOL}.json     plain, for the app's general candidate list —
//                            a generic list of large companies says nothing
//                            about you
//   portfolio-charts.enc.json  your holdings' history, encrypted with your
//                            portfolio password. Plain files for those would
//                            tell anyone which stocks you own.
// For the same reason, nothing below ever prints one of your holdings' tickers.
//
// Stooq and both Yahoo hosts refuse GitHub's runners outright (403 / 429), so
// without TWELVE_DATA_KEY they are tried, and fail fast.

import * as fs from 'fs';
import * as path from 'path';
import { UNIVERSE as APP_UNIVERSE } from '../../src/data/universe';
import { Candle, candle, ChartBundle, packSeries, parseVolume, unpackSeries } from '../../src/lib/chartBundle';
import { decryptJson, encryptJson, VaultFile, WrongPasswordError } from '../../src/lib/vault';
import { EXTRA_SYMBOLS } from './extra';

const OUT_DIR = path.join(process.cwd(), 'public', 'data');
const CHART_DIR = path.join(OUT_DIR, 'charts');
const MANIFEST_PATH = path.join(OUT_DIR, 'charts.json');
const PORTFOLIO_PATH = path.join(OUT_DIR, 'portfolio.enc.json');
const BUNDLE_PATH = path.join(OUT_DIR, 'portfolio-charts.enc.json');

const TD_KEY = process.env.TWELVE_DATA_KEY ?? '';
const TD_BASE = (process.env.TWELVE_DATA_URL ?? 'https://api.twelvedata.com').replace(/\/+$/, '');
/** The free plan allows 8 requests a minute; one every 7.8 s stays under it. */
const TD_SPACING_MS = Number(process.env.TWELVE_DATA_SPACING_MS ?? 7_800);
const TD_RATE_WAIT_MS = Number(process.env.TWELVE_DATA_RATE_WAIT_MS ?? 62_000);

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

/** Daily closes kept per public symbol — about 19 months, so 1Y has headroom. */
const KEEP_DAYS = 400;
/** Your holdings' bundle keeps a little over a year: it is re-committed whole. */
const KEEP_DAYS_PRIVATE = 270;
const MAX_RETRIES = 2;
/** No single request may hang the run; GitHub would otherwise stop it at the job timeout. */
const REQUEST_TIMEOUT_MS = 30_000;
const timeout = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Twelve Data's daily allowance is spent; nothing more will work today. */
class OutOfCredits extends Error {}
/** The key itself was rejected. */
class BadKey extends Error {}

// ------------------------------------------------------------------ sources

/**
 * Twelve Data's /time_series. One credit per symbol. Errors often arrive as
 * HTTP 200 with `status: "error"`, so the body decides, not the status code.
 */
async function fromTwelveData(symbol: string): Promise<Candle[] | null> {
  const url =
    `${TD_BASE}/time_series?symbol=${encodeURIComponent(symbol)}` +
    `&interval=1day&outputsize=${KEEP_DAYS}&order=asc`;
  for (let attempt = 0; ; attempt++) {
    // Every request — retries included — waits its turn under the per-minute limit.
    await pace();
    const res = await fetch(url, { headers: { Authorization: `apikey ${TD_KEY}` }, signal: timeout() });
    const text = await res.text();
    let body: {
      status?: string;
      code?: number;
      message?: string;
      values?: { datetime: string; close: string; volume?: string }[];
    };
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error(`twelvedata HTTP ${res.status}`);
    }
    if (body.status === 'error' || !res.ok) {
      const code = body.code ?? res.status;
      const msg = body.message ?? '';
      if (code === 429) {
        if (/day|daily/i.test(msg)) throw new OutOfCredits(msg);
        // The per-minute allowance: wait it out once or twice, then move on.
        if (attempt >= 2) throw new Error('twelvedata: still rate-limited after waiting');
        console.log(`  (rate-limited by Twelve Data — waiting ${Math.round(TD_RATE_WAIT_MS / 1000)} s)`);
        await sleep(TD_RATE_WAIT_MS);
        continue;
      }
      if (code === 401 || code === 403) throw new BadKey(msg || 'key rejected');
      if (code === 400 || code === 404) return null; // unknown or unsupported symbol
      throw new Error(`twelvedata ${code}: ${msg.slice(0, 80)}`);
    }
    const out: Candle[] = [];
    for (const v of body.values ?? []) {
      const c = Number.parseFloat(v.close);
      if (v.datetime && Number.isFinite(c)) out.push(candle(v.datetime.slice(0, 10), c, parseVolume(v.volume)));
    }
    out.sort((a, b) => a.date.localeCompare(b.date));
    return out.length >= 2 ? out : null;
  }
}

/** Stooq: free EOD CSV, no key. Refuses GitHub runners (403); kept for local runs. */
async function fromStooq(symbol: string): Promise<Candle[] | null> {
  const s = symbol.toLowerCase().replace(/[.]/g, '-') + '.us';
  const res = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(s)}&i=d`, {
    headers: { 'User-Agent': UA },
    signal: timeout(),
  });
  if (!res.ok) throw new Error(`stooq HTTP ${res.status}`);
  const csv = (await res.text()).trim();
  if (!csv.startsWith('Date')) throw new Error(`stooq: ${csv.slice(0, 60).replace(/\s+/g, ' ')}`);
  const out: Candle[] = [];
  for (const line of csv.split('\n').slice(1)) {
    const [date, , , , close, volume] = line.split(',');
    const c = Number.parseFloat(close);
    if (date && Number.isFinite(c)) out.push(candle(date, c, parseVolume(volume)));
  }
  return out.length >= 30 ? out : null;
}

/** Yahoo's chart endpoint. Answers 429 to GitHub runners; kept for local runs. */
async function fromYahoo(symbol: string): Promise<Candle[] | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=2y&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: timeout() });
  if (!res.ok) throw new Error(`yahoo HTTP ${res.status}`);
  const json = (await res.json()) as {
    chart?: {
      result?: {
        timestamp?: number[];
        indicators?: { quote?: { close?: (number | null)[]; volume?: (number | null)[] }[] };
      }[];
    };
  };
  const r = json.chart?.result?.[0];
  const ts = r?.timestamp;
  const closes = r?.indicators?.quote?.[0]?.close;
  const volumes = r?.indicators?.quote?.[0]?.volume;
  if (!ts || !closes || ts.length !== closes.length) return null;
  const out: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const c = closes[i];
    if (typeof c === 'number' && Number.isFinite(c)) {
      out.push(candle(new Date(ts[i] * 1000).toISOString().slice(0, 10), +c.toFixed(4), parseVolume(volumes?.[i])));
    }
  }
  return out.length >= 30 ? out : null;
}

const SOURCES: { name: string; get: (s: string) => Promise<Candle[] | null> }[] = [
  ...(TD_KEY ? [{ name: 'twelvedata', get: fromTwelveData }] : []),
  { name: 'stooq', get: fromStooq },
  { name: 'yahoo', get: fromYahoo },
];

/** Consecutive symbols a source may throw on before it is skipped for the run. */
const GIVE_UP_AFTER = 8;

async function fetchHistory(
  symbol: string,
  health: Map<string, number>,
): Promise<{ candles: Candle[]; source: string } | { error: string }> {
  const errors: string[] = [];
  for (const src of SOURCES) {
    if ((health.get(src.name) ?? 0) >= GIVE_UP_AFTER) continue;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const candles = await src.get(symbol);
        health.set(src.name, 0);
        if (candles && candles.length) return { candles, source: src.name };
        errors.push(`${src.name}: no data`);
        break;
      } catch (e) {
        if (e instanceof OutOfCredits || e instanceof BadKey) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        if (attempt === MAX_RETRIES) {
          const n = (health.get(src.name) ?? 0) + 1;
          health.set(src.name, n);
          errors.push(`${src.name}: ${msg}`);
          if (n === GIVE_UP_AFTER) console.log(`  (${src.name} has failed ${n} symbols running — skipping it from here)`);
        } else {
          await sleep(800 * (attempt + 1));
        }
      }
    }
  }
  return { error: errors.join(' | ') || 'no source produced data' };
}

let lastPaced = 0;
async function pace() {
  const wait = lastPaced + TD_SPACING_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastPaced = Date.now();
}

// ------------------------------------------------------------ your holdings

/** Your holdings' tickers, read from the encrypted portfolio file. */
async function privateHoldings(): Promise<{ symbols: string[]; password: string; salt: string } | null> {
  const password = process.env.PORTFOLIO_PASSWORD ?? '';
  if (!password) {
    console.log('PORTFOLIO_PASSWORD not set — skipping the encrypted history for your holdings.');
    return null;
  }
  if (!fs.existsSync(PORTFOLIO_PATH)) {
    console.log('No portfolio.enc.json — skipping the encrypted history for your holdings.');
    return null;
  }
  const file = JSON.parse(fs.readFileSync(PORTFOLIO_PATH, 'utf8')) as VaultFile;
  try {
    const doc = await decryptJson<{ positions?: { symbol?: string }[] }>(file, password);
    const symbols = [...new Set((doc.positions ?? []).map((p) => String(p.symbol ?? '').toUpperCase()).filter(Boolean))];
    return { symbols, password, salt: file.salt };
  } catch (e) {
    if (e instanceof WrongPasswordError) {
      console.log('PORTFOLIO_PASSWORD does not open portfolio.enc.json — skipping your holdings. Update the secret.');
      return null;
    }
    throw e;
  }
}

/** The bundle as last published, so an unchanged one is not re-committed. */
async function previousBundle(password: string): Promise<ChartBundle | null> {
  if (!fs.existsSync(BUNDLE_PATH)) return null;
  try {
    return await decryptJson<ChartBundle>(JSON.parse(fs.readFileSync(BUNDLE_PATH, 'utf8')), password);
  } catch {
    return null;
  }
}

// -------------------------------------------------------------------- main

function publicSymbols(): string[] {
  const set = new Set<string>();
  // The deck's own candidate list, so every company that can reach a card or
  // the catalog has a chart, plus benchmarks.
  for (const e of APP_UNIVERSE) set.add(e.symbol.toUpperCase());
  for (const s of EXTRA_SYMBOLS) set.add(s.toUpperCase());
  for (const s of (process.env.EXTRA_SYMBOLS ?? '').split(/[,\s]+/)) {
    const t = s.trim().toUpperCase();
    if (t) set.add(t);
  }
  return [...set].sort();
}

async function main() {
  fs.mkdirSync(CHART_DIR, { recursive: true });
  if (!TD_KEY && process.env.GITHUB_ACTIONS === 'true') {
    // The keyless sources refuse GitHub's runners, so there is nothing to try.
    // Not a failure: the app fetches history on the device with the key saved
    // in its Settings. This job only pre-publishes it when the secret is set.
    console.log('TWELVE_DATA_KEY not set — skipping. The app loads history on the device instead.');
    return;
  }
  if (!TD_KEY) console.log('TWELVE_DATA_KEY not set — trying the keyless sources.');

  const mine = await privateHoldings();
  const pub = publicSymbols();
  const privateOnly = new Set((mine?.symbols ?? []).filter((s) => !pub.includes(s)));
  const all = [...new Set([...pub, ...(mine?.symbols ?? [])])];
  console.log(`fetching ${pub.length} public symbols and ${mine?.symbols.length ?? 0} holdings (${all.length} requests)`);

  const health = new Map<string, number>();
  const got = new Map<string, Candle[]>();
  const failedPublic: string[] = [];
  let failedPrivate = 0;
  const bySource: Record<string, number> = {};
  let outOfCredits = false;

  // Your holdings first: if the day's allowance runs out, they matter most.
  const order = [...(mine?.symbols ?? []), ...pub.filter((s) => !(mine?.symbols ?? []).includes(s))];
  for (const symbol of order) {
    const secret = privateOnly.has(symbol);
    let res;
    try {
      res = await fetchHistory(symbol, health);
    } catch (e) {
      if (e instanceof BadKey) {
        console.error(`FATAL: Twelve Data rejected the key (${e.message}). Check the TWELVE_DATA_KEY secret.`);
        process.exit(1);
      }
      if (e instanceof OutOfCredits) {
        console.log("Out of Twelve Data credits for today — publishing what was fetched.");
        outOfCredits = true;
        break;
      }
      throw e;
    }
    if ('error' in res) {
      if (secret) failedPrivate++;
      else failedPublic.push(symbol);
      // Never name one of your holdings in a public log.
      console.log(`  ${secret ? 'one of your holdings' : symbol}: ${res.error}`);
      continue;
    }
    bySource[res.source] = (bySource[res.source] ?? 0) + 1;
    got.set(symbol, res.candles);
  }

  // ---- public chart files
  let written = 0;
  for (const symbol of pub) {
    const candles = got.get(symbol)?.slice(-KEEP_DAYS);
    if (!candles?.length) continue;
    fs.writeFileSync(
      path.join(CHART_DIR, `${symbol}.json`),
      JSON.stringify({
        symbol,
        updated: candles[candles.length - 1].date,
        // [date, close] or [date, close, volume]; the app reads either.
        candles: candles.map((c) => (c.volume ? [c.date, c.close, c.volume] : [c.date, c.close])),
      }),
    );
    written++;
  }
  // A plain file must never exist for a symbol outside the public list: that
  // covers your holdings, and stale files from older, wider lists.
  const pubSet = new Set(pub);
  for (const f of fs.readdirSync(CHART_DIR)) {
    if (f.endsWith('.json') && !pubSet.has(f.slice(0, -5))) fs.unlinkSync(path.join(CHART_DIR, f));
  }
  const published = fs.existsSync(CHART_DIR)
    ? fs.readdirSync(CHART_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort()
    : [];
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify({ count: published.length, symbols: published }));

  // ---- your holdings, encrypted
  let bundled = 0;
  if (mine) {
    const prev = await previousBundle(mine.password);
    const charts: ChartBundle['charts'] = {};
    for (const symbol of mine.symbols) {
      const fresh = got.get(symbol);
      if (fresh?.length) charts[symbol] = packSeries(fresh.slice(-KEEP_DAYS_PRIVATE));
      // A failed fetch keeps yesterday's history rather than dropping the chart.
      else if (prev?.charts[symbol]) charts[symbol] = prev.charts[symbol];
    }
    bundled = Object.keys(charts).length;
    const unchanged = prev && JSON.stringify(prev.charts) === JSON.stringify(charts);
    if (bundled && !unchanged) {
      const bundle: ChartBundle = { schema: 1, built: new Date().toISOString(), charts };
      // Same salt as the portfolio file, so the app derives one key for both.
      const enc = await encryptJson(bundle, mine.password, { salt: mine.salt });
      const check = await decryptJson<ChartBundle>(enc, mine.password);
      if (unpackSeries(Object.values(check.charts)[0]).length === 0) throw new Error('bundle round-trip failed');
      fs.writeFileSync(BUNDLE_PATH, JSON.stringify(enc) + '\n');
    }
    console.log(
      `holdings: ${bundled}/${mine.symbols.length} in the encrypted bundle` +
        (unchanged ? ' (unchanged, not rewritten)' : '') +
        (failedPrivate ? `, ${failedPrivate} kept from the last run or missing` : ''),
    );
  }

  const sources = Object.entries(bySource).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
  console.log(`public: wrote ${written}/${pub.length} chart files (${sources})`);
  if (failedPublic.length) console.log(`public missing: ${failedPublic.join(', ')}`);

  if (written === 0 && bundled === 0) {
    console.error('FATAL: no history fetched from any source.');
    process.exit(1);
  }
  if (outOfCredits) console.log('Stopped early: out of credits.');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
