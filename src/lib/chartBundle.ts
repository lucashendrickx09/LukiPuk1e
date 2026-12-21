// Price history for your holdings, packed small for the encrypted bundle.
//
// Shared by the nightly job that writes the bundle and the app that reads it,
// so the two cannot drift. The bundle is re-encrypted on every update and
// encrypted bytes do not diff, so each version lands in git whole; packing
// dates as day gaps keeps that to roughly 20 KB a day for a dozen holdings.

export interface Candle {
  date: string; // YYYY-MM-DD
  close: number;
}

/** First date, then the gap in days to each following close. */
export interface PackedSeries {
  d0: string;
  dd: number[];
  c: number[];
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
  return { d0: candles[0]?.date ?? '', dd, c: candles.map((x) => +x.close.toFixed(4)) };
}

export function unpackSeries(p: PackedSeries): Candle[] {
  if (!p?.d0 || !Array.isArray(p.c) || !Array.isArray(p.dd) || p.dd.length !== p.c.length - 1) return [];
  const out: Candle[] = [];
  let t = toUtc(p.d0);
  for (let i = 0; i < p.c.length; i++) {
    if (i > 0) t += p.dd[i - 1] * DAY;
    out.push({ date: new Date(t).toISOString().slice(0, 10), close: p.c[i] });
  }
  return out;
}
