// Price history for your holdings, packed small for the encrypted bundle.
//
// Shared by the nightly job that writes the bundle and the app that reads it,
// so the two cannot drift. The bundle is re-encrypted on every update and
// encrypted bytes do not diff, so each version lands in git whole; packing
// dates as day gaps keeps that to roughly 20 KB a day for a dozen holdings.

export interface Candle {
  date: string; // YYYY-MM-DD
  close: number;
  /** Shares traded that day, when the source gives it. */
  volume?: number;
}

/** A source's volume field as whole shares, or undefined when it has none. */
export function parseVolume(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseFloat(v) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

/** A price record, with `volume` only when there is one (keeps files small). */
export function candle(date: string, close: number, volume?: number): Candle {
  return volume ? { date, close, volume } : { date, close };
}

/** First date, then the gap in days to each following close. */
export interface PackedSeries {
  d0: string;
  dd: number[];
  c: number[];
  /** Volume per close (0 = unknown). Left out when the source gave none. */
  v?: number[];
}

export interface ChartBundle {
  schema: 1;
  /** When the job built it (ISO). */
  built: string;
  charts: Record<string, PackedSeries>;
}

const DAY = 86_400_000;
const toUtc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));

export function packSeries(candles: Candle[]): PackedSeries {
  const dd: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    dd.push(Math.round((toUtc(candles[i].date) - toUtc(candles[i - 1].date)) / DAY));
  }
  const packed: PackedSeries = { d0: candles[0]?.date ?? '', dd, c: candles.map((x) => +x.close.toFixed(4)) };
  if (candles.some((x) => x.volume)) packed.v = candles.map((x) => x.volume ?? 0);
  return packed;
}

export function unpackSeries(p: PackedSeries): Candle[] {
  if (!p?.d0 || !Array.isArray(p.c) || !Array.isArray(p.dd) || p.dd.length !== p.c.length - 1) return [];
  const out: Candle[] = [];
  const vols = Array.isArray(p.v) && p.v.length === p.c.length ? p.v : null;
  let t = toUtc(p.d0);
  for (let i = 0; i < p.c.length; i++) {
    if (i > 0) t += p.dd[i - 1] * DAY;
    out.push(candle(new Date(t).toISOString().slice(0, 10), p.c[i], vols ? parseVolume(vols[i]) : undefined));
  }
  return out;
}
