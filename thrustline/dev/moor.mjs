// Does any fitting on a ship hang in the air? Every surface is dotted with points; parts whose points come close are taken as joined.
//   node dev/moor.mjs [ids]
import { SHIPMODELS, ShipBlocks } from '../src/world/ships.js';
const KINDS = ['box', 'cyl', 'dome', 'dish', 'poly', 'house', 'vault'];
/** Parts of a ship that touch nothing else, as { n, x, y, z } with the span on each axis. cell: gap in metres that still counts as touching. */
export function loose(id, cell = 0.24) {
  const b = new ShipBlocks(), parts = []; let deep = 0;
  for (const n of KINDS) { const own = b[n]?.bind(b); if (own) b[n] = (...a) => { const i = b.p.length; deep++; const r = own(...a); deep--; if (!deep && b.p.length > i) parts.push([i, b.p.length, n]); return r; }; }
  // what is drawn inside a tilt is moved afterwards, so that call counts as one part
  { const own = b.tilt.bind(b); b.tilt = (...a) => { const i = b.p.length; deep++; const r = own(...a); deep--; if (!deep && b.p.length > i) parts.push([i, b.p.length, 'tilt']); return r; }; }
  SHIPMODELS[id](b); const P = b.p, up = parts.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, grid = new Map(), key = (x, y, z) => (x + 512) * 4194304 + (y + 512) * 4096 + (z + 2048);
  const dots = []; parts.forEach(([i0, i1], n) => { const seen = new Set(); for (let i = i0; i < i1; i += 9) { const e = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], f = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]], g = [f[0] - e[0], f[1] - e[1], f[2] - e[2]], m = Math.max(1, Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(...g)) / (cell * 0.9))); for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { const x = Math.floor((P[i] + (e[0] * u + f[0] * v) / m) / cell), y = Math.floor((P[i + 1] + (e[1] * u + f[1] * v) / m) / cell), z = Math.floor((P[i + 2] + (e[2] * u + f[2] * v) / m) / cell); seen.add(key(x, y, z)); } } dots.push(seen); for (const k of seen) { const o = grid.get(k); if (o === undefined) grid.set(k, n); else up[root(n)] = root(o); } });
  dots.forEach((seen, n) => { for (const k of seen) for (const d of [4194304, 4096, 1]) { const o = grid.get(k + d); if (o !== undefined && root(o) !== root(n)) up[root(o)] = root(n); } });
  const G = new Map(); parts.forEach((q, i) => { const r = root(i); (G.get(r) ?? G.set(r, []).get(r)).push(q); });
  return [...G.values()].sort((p, q) => q.length - p.length).slice(1).map((g) => { const B = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; for (const [i, j] of g) for (let k = i; k < j; k++) { const a = (k % 3) * 2; B[a] = Math.min(B[a], P[k]); B[a + 1] = Math.max(B[a + 1], P[k]); } return { n: g.length, kind: g[0][2], x: [B[0], B[1]], y: [B[2], B[3]], z: [B[4], B[5]] }; });
}
if (process.argv[1]?.endsWith('moor.mjs')) for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SHIPMODELS)) { const t = Date.now(), L = loose(id); console.log(`${id}: ${L.length ? '' : 'everything stands on something'} (${Date.now() - t} ms)`); for (const q of L) console.log('   loose:', q.n, q.kind, ...['x', 'y', 'z'].map((a) => `${a} ${q[a].map((v) => v.toFixed(1)).join('…')}`)); }
