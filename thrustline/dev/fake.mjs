// A small analytic landscape so battles can run without a browser.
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
