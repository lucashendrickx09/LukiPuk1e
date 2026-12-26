// A small analytic landscape so battles can run without a browser.
import { computeRows } from '../src/world/fields.js';
import { MAPS, SIZE } from '../src/world/maps.js';

export const fakeTerrain = (tree = 'conifer') => {
  const h = (x, z) => { const r = Math.min(Math.hypot(x + 4500, z - 21500), Math.hypot(x - 9500, z + 21500)); const k = Math.min(1, Math.max(0, (r - 2600) / 3200)); return 40 + k * (180 * Math.sin(x / 3300) * Math.cos(z / 4100) + 420 * Math.max(0, Math.sin(x / 7000 + 1) * Math.sin(z / 8000)) ** 2) - (x > 22000 ? (x - 22000) * 0.05 : 0); };
  const T = { map: { tree }, bases: [{ x: -4500, z: 21500, y: 40, heading: 0.35, side: 0 }, { x: 9500, z: -21500, y: 40, heading: -0.25, side: 1 }], towns: [], base: h, height: h, surface: (x, z) => Math.max(0, h(x, z)), water: (x, z) => h(x, z) < 0,
    normal(x, z, o) { const e = 12; return o.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize(); },
    blocked(a, b) { const n = Math.min(40, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 300)); for (let i = 1; i < n; i++) { const t = i / n; if (h(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > a.y + (b.y - a.y) * t) return true; } return false; } };
  return T;
};
export const flat = () => ({ map: { tree: 'broad' }, bases: [{ x: 0, z: 40000, y: 0, heading: 0 }, { x: 0, z: -40000, y: 0, heading: 0 }], towns: [], base: () => 0, height: () => 0, surface: () => 0, water: () => false, normal: (x, z, o) => o.set(0, 1, 0), blocked: () => false });
/** Open water with one airfield island far away on each side. */
export const sea = () => { const T = flat(); T.map = { tree: 'palm' }; T.base = T.height = () => -60; T.surface = () => 0; T.water = () => true; return T; };
/** One of the real maps, coarser than in the game, so that missions can be tried out without a browser. */
const kept = new Map();
export function mapTerrain(id, n = 512) {
  if (!kept.has(id)) { const { h } = computeRows(id, n, 0, n), m = MAPS[id], c = SIZE / n, raw = (i, j) => h[(j & (n - 1)) * n + (i & (n - 1))], at = (x, z) => { const gx = (x / SIZE + 0.5) * n, gz = (z / SIZE + 0.5) * n, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j; return (raw(i, j) * (1 - u) + raw(i + 1, j) * u) * (1 - v) + (raw(i, j + 1) * (1 - u) + raw(i + 1, j + 1) * u) * v; }; const bases = m.bases.map((b, i) => { const y = Math.min(m.baseMax ?? 420, Math.max(9, at(b.x, b.z))); const g = [(b.x / SIZE + 0.5) * n, (b.z / SIZE + 0.5) * n], R = Math.ceil(5200 / c); for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) { const a = Math.round(g[0]) + p, e = Math.round(g[1]) + q, d = Math.hypot(a - g[0], e - g[1]) * c; if (d < 5200) { const k = (e & (n - 1)) * n + (a & (n - 1)), s = Math.min(1, Math.max(0, (d - 2300) / 2900)); h[k] = y + (h[k] - y) * s * s * (3 - 2 * s); } } return { x: b.x, z: b.z, y, heading: b.h, side: i }; }); kept.set(id, { at, bases, map: m }); }
  const { at, bases, map } = kept.get(id), sf = (x, z) => Math.max(0, at(x, z)); return { id, map, bases, towns: [], base: at, height: at, surface: sf, water: (x, z) => at(x, z) < 0, normal(x, z, o) { const e = 24; return o.set(at(x - e, z) - at(x + e, z), 2 * e, at(x, z - e) - at(x, z + e)).normalize(); }, blocked(a, b) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, q = Math.min(48, Math.ceil(Math.hypot(dx, dz) / 260)); for (let i = 1; i < q; i++) { const t = i / q, y = a.y + dy * t; if (y < 2600 && at(a.x + dx * t, a.z + dz * t) > y) return true; } return false; } };
}
