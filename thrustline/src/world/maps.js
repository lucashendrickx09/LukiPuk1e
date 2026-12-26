// The theatres. All are invented places; heights repeat every SIZE metres
// so the horizon never ends.
import { clamp, lerp, smooth } from '../lib/util.js';
import { makeNoise } from '../lib/noise.js';

export const SIZE = 131072;

/** Noise toolbox for one map. P is the number of cells across the map. */
export function tools(seed) {
  const n = makeNoise(seed), u = (v) => v / SIZE + 0.5;
  const t = {
    n: (x, z, P, o = 0) => n(u(x) * P + o * 3.17, u(z) * P + o * 7.31, P),
    fbm(x, z, P, oct, o = 0, gain = 0.5) { let s = 0, a = 1, w = 0; const X = u(x), Z = u(z); for (let i = 0; i < oct; i++) { s += n(X * P + o + i * 5.3, Z * P + o * 2 + i * 9.7, P) * a; w += a; a *= gain; P *= 2; } return s / w; },
    /** Eroded-looking mountains: octaves are damped where the slope is already steep. The slope fades through zero on a crest, where a sudden change of sign would tear a cliff along every ridge. */
    alps(x, z, P, oct, o = 0) { let s = 0, a = 1, w = 0, dx = 0, dz = 0; const X = u(x), Z = u(z); for (let i = 0; i < oct; i++) { const v = n(X * P + o + i * 5.3, Z * P + o * 2 + i * 9.7, P), r = 1 - Math.abs(v), g = -v / Math.sqrt(v * v + 0.012); dx += n.d[0] * g * a * 0.55; dz += n.d[1] * g * a * 0.55; s += (r * r * a) / (1 + dx * dx + dz * dz); w += a; a *= 0.52; P *= 2; } return s / w; },
    /** Steep-sided rocks, at most one to a cell: how far they rise above the ground here. many (0..1) is the share of cells that hold one. */
    rocks(x, z, P, o, r0, r1, h0, h1, many) {
      const c = SIZE / P, X = u(x) * P, Z = u(z) * P, i0 = Math.floor(X), j0 = Math.floor(Z); let best = 0;
      for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const a = ((i % P) + P) % P, b = ((j % P) + P) % P; if (dice(a, b, o) > many) continue; const dx = X - (i + 0.5 + (dice(a, b, o + 1) - 0.5) * 0.72), dz = Z - (j + 0.5 + (dice(a, b, o + 2) - 0.5) * 0.72), q = dice(a, b, o + 3), R = lerp(r0, r1, q), d = (Math.sqrt(dx * dx + dz * dz) * c) / R; if (d >= 1) continue; const H = lerp(h0, h1, q * 0.45 + dice(a, b, o + 4) * 0.55); best = Math.max(best, H * (1 - smooth(0.36, 1, d)) * (0.42 + 0.58 * Math.sqrt(1 - d * d))); }
      return best;
    },
  };
  const dice = (i, j, k) => { let q = Math.imul(i + 1, 374761393) ^ Math.imul(j + 1, 668265263) ^ Math.imul(k + 7, 2147483647) ^ Math.imul(seed, 1274126177); q = Math.imul(q ^ (q >>> 13), 1274126177); q = Math.imul(q ^ (q >>> 16), 0x5bd1e995); return ((q ^ (q >>> 15)) >>> 0) / 4294967296; };
  return t;
}

/** Cliffs and ledges: 0..1 climbs in n steps. */
const steps = (t, n) => { const v = clamp(t) * n, i = Math.min(n - 1, Math.floor(v)); return (i + smooth(0.32, 0.78, v - i) * 0.82 + (v - i) * 0.18) / n; };
/** The volcanoes of Ember Reach: place, foot, height, crater, and whether they are awake. */
const FIRES = [[-14500, 2500, 9800, 2050, 520, 1], [21500, -5200, 7600, 1480, 380, 1], [-29000, -21500, 8600, 1700, 460, 0], [3500, 33500, 7000, 1250, 420, 1], [33000, 24500, 8200, 1580, 430, 0]];
const wrap = (d) => d - SIZE * Math.round(d / SIZE);
/** The winding line that the gorges of Corrada follow. */
const gorge = (x, z, T) => T.fbm(x + T.fbm(x, z, 22, 2, 1) * 1500, z + T.fbm(x, z, 22, 2, 2) * 1500, 6, 2, 3, 0.45), side = (x, z, T) => T.fbm(x + T.fbm(x, z, 40, 2, 4) * 700, z + T.fbm(x, z, 40, 2, 5) * 700, 15, 2, 6, 0.4);
/** How far a point is from the line where f crosses zero, in metres. */
const away = (f, x, z, T) => { const a = f(x, z, T), e = 60, gx = (f(x + e, z, T) - a) / e, gz = (f(x, z + e, T) - a) / e; return Math.abs(a) / Math.max(1.6e-5, Math.hypot(gx, gz)); };

const hx = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const pal = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hx(v)]));

export const MAPS = {
  skarnvik: {
    sea: true, name: 'Skarnvik', blurb: 'Fjords, snow peaks and a cold sea', seed: 71, tree: 'conifer',
    pal: pal({ grassA: '#4f5a35', grassB: '#6e6a42', dry: '#7d7048', forest: '#3a4a2c', rockA: '#5a5852', rockB: '#7a766d', sand: '#8d8672', soil: '#5b4c39', deep: '#0a2733', shallow: '#2f6a6d', cropA: '#6d7340', cropB: '#8b8250', cropC: '#5a6a3a' }),
    snow: 720, farm: 0.3, wood: 0.5, ground: [0.09, 0.1, 0.07], clouds: { cover: 0.52, base: 1500, top: 3600 },
    bases: [{ x: -4500, z: 21500, h: 0.35 }, { x: 9500, z: -21500, h: -0.25 }],
    height(x, z, T) {
      const wx = x + T.fbm(x, z, 14, 3, 1) * 3200, wz = z + T.fbm(x, z, 14, 3, 2) * 3200;
      const L = Math.sin((x / SIZE) * Math.PI * 2 + 0.55) * 0.85 + T.fbm(wx, wz, 5, 4, 3) * 0.62 + 0.14;
      const land = smooth(-0.1, 0.32, L), m = T.alps(wx, wz, 11, 8, 4);
      let h = lerp(-70, 60, smooth(-0.32, 0.06, L)) + land * (40 + 2350 * Math.pow(m, 1.5) * lerp(0.45, 1, smooth(0.15, 0.9, L)));
      const f = Math.abs(T.n(wx, wz, 7, 5) + T.fbm(x, z, 40, 3, 6) * 0.08), fj = smooth(0.02, 0.2, f);
      h = lerp(-55 + land * 25, h, clamp(fj + smooth(0.75, 1.15, L)));
      return h + T.fbm(x, z, 160, 4, 7) * 16 * land;
    },
    river: (x, z, T) => T.fbm(x, z, 9, 3, 21), riverMax: 220,
  },
  ostermark: {
    name: 'Ostermark', blurb: 'Farmland, forest and a wide river', seed: 23, tree: 'broad',
    pal: pal({ grassA: '#5d6f35', grassB: '#7a8246', dry: '#928a55', forest: '#425528', rockA: '#6a655a', rockB: '#87806f', sand: '#a59a7a', soil: '#75634a', deep: '#12313a', shallow: '#3f6a62', cropA: '#a5975c', cropB: '#6d7f42', cropC: '#8a7a52' }),
    snow: 9000, farm: 1, wood: 0.42, ground: [0.12, 0.14, 0.07], clouds: { cover: 0.46, base: 1700, top: 3400 },
    bases: [{ x: -7000, z: 21000, h: 0.2 }, { x: 6000, z: -22000, h: 0.5 }],
    height(x, z, T) {
      const wx = x + T.fbm(x, z, 12, 3, 1) * 2400, wz = z + T.fbm(x, z, 12, 3, 2) * 2400;
      const b = T.fbm(wx, wz, 6, 4, 3), up = smooth(0.08, 0.6, T.fbm(wx, wz, 4, 3, 4) + 0.12);
      let h = 78 + b * 105 + T.fbm(wx, wz, 30, 5, 5) * 34;
      h += up * (120 + 640 * Math.pow(T.alps(wx, wz, 16, 7, 6), 1.35));
      const lake = smooth(0.42, 0.6, T.fbm(wx, wz, 9, 2, 8)); h = lerp(h, -14, lake * (1 - up));
      return h + T.fbm(x, z, 150, 3, 7) * 5;
    },
    river: (x, z, T) => T.fbm(x, z, 4, 4, 31, 0.42), riverMax: 190,
  },
  dahrat: {
    sea: true, name: 'Dahrat Basin', blurb: 'Mesas, dunes and a warm gulf', seed: 57, tree: 'scrub',
    pal: pal({ grassA: '#a08a5e', grassB: '#b89e6d', dry: '#c7a873', forest: '#6d6a3e', rockA: '#7d5a40', rockB: '#a87c56', sand: '#d0b27c', soil: '#96754f', deep: '#0d3d4e', shallow: '#3f9a93', cropA: '#5f7a3a', cropB: '#7f8a45', cropC: '#a48b5a' }),
    snow: 9000, farm: 0.14, wood: 0.12, ground: [0.3, 0.22, 0.13], clouds: { cover: 0.24, base: 2600, top: 4300 }, haze: 1.7,
    bases: [{ x: -9000, z: 20500, h: 0.1 }, { x: 3000, z: -22500, h: -0.4 }],
    height(x, z, T) {
      const wx = x + T.fbm(x, z, 16, 3, 1) * 2600, wz = z + T.fbm(x, z, 16, 3, 2) * 2600;
      const L = -Math.sin((x / SIZE) * Math.PI * 2 - 0.35) * 0.8 + T.fbm(wx, wz, 5, 3, 3) * 0.5 + 0.42, land = smooth(-0.12, 0.12, L);
      const m = T.fbm(wx, wz, 13, 4, 4), mesa = smooth(0.12, 0.17, m) * 150 + smooth(0.27, 0.31, m) * 130 + smooth(0.42, 0.455, m) * 120;
      const mt = smooth(0.35, 0.85, L) * smooth(0.0, 0.45, T.fbm(wx, wz, 4, 3, 9) + 0.08);
      const dn = smooth(0.05, 0.32, T.fbm(x, z, 7, 2, 6)) * (1 - mt), dr = 1 - Math.abs(T.n(x + z * 0.35 + T.fbm(x, z, 60, 2, 5) * 500, z * 0.32, 120, 7));
      let h = 50 + T.fbm(wx, wz, 9, 4, 10) * 50 + mesa * (1 - dn * 0.8) + mt * (160 + 1750 * Math.pow(T.alps(wx, wz, 14, 8, 8), 1.5)) + dn * Math.pow(dr, 1.6) * 34;
      h += T.fbm(x, z, 190, 4, 11) * lerp(4, 13, mt);
      return lerp(-46, h, land);
    },
    river: (x, z, T) => T.fbm(x, z, 5, 3, 41), riverMax: 70, dryRiver: true,
  },
  meridian: {
    sea: true, name: 'Meridian Isles', blurb: 'Volcanic islands and shallow lagoons', seed: 91, tree: 'palm',
    pal: pal({ grassA: '#465f31', grassB: '#687a45', dry: '#8b8655', forest: '#38562b', rockA: '#4a443d', rockB: '#6b6156', sand: '#e2d3a8', soil: '#5f4630', deep: '#06405c', shallow: '#35b5ab', cropA: '#6f8a3c', cropB: '#8c9a4a', cropC: '#7a6a44' }),
    snow: 9000, farm: 0.4, wood: 0.66, ground: [0.05, 0.1, 0.11], clouds: { cover: 0.42, base: 900, top: 3000 },
    bases: [{ x: -11000, z: 20000, h: 0.55 }, { x: 8500, z: -20500, h: 0.2 }],
    height(x, z, T) {
      const wx = x + T.fbm(x, z, 16, 3, 1) * 2300, wz = z + T.fbm(x, z, 16, 3, 2) * 2300;
      const b = T.fbm(wx, wz, 8, 4, 3, 0.46), near = (cx, cz, r) => 1 - smooth(r * 0.35, r, Math.hypot(wx - cx, wz - cz));
      const L = b + 0.42 * near(-12500, 17500, 13500) + 0.42 * near(10500, -18500, 12500) + 0.3 * near(1500, 1500, 9000) - 0.17;
      const up = smooth(0.02, 0.5, L), m = T.alps(wx, wz, 22, 7, 4);
      let h = lerp(-150, -5, smooth(-0.42, -0.03, L)) + smooth(-0.045, 0.02, L) * 11 + up * (60 + 1500 * Math.pow(m, 1.35) * lerp(0.35, 1, up));
      h += T.fbm(x, z, 150, 4, 7) * lerp(2.5, 18, up);
      return h;
    },
    river: (x, z, T) => T.fbm(x, z, 12, 3, 51), riverMax: 60,
  },
  luma: {
    sea: true, karst: 1, cliff: 210, name: 'Luma Bay', blurb: 'Limestone towers in a jade sea', seed: 133, tree: 'broad', style: 'palm', names: 'bay',
    pal: pal({ grassA: '#3e6b2c', grassB: '#61853a', dry: '#8a8242', forest: '#2b5325', rockA: '#77766c', rockB: '#a5a294', sand: '#d9cda6', soil: '#6c5638', deep: '#0a4547', shallow: '#4cb093', cropA: '#7da145', cropB: '#a0b152', cropC: '#5e9660' }),
    snow: 9000, farm: 0.9, wood: 0.74, ground: [0.08, 0.13, 0.08], clouds: { cover: 0.5, base: 1300, top: 3300 }, haze: 1.6,
    bases: [{ x: -13500, z: 19500, h: 0.3 }, { x: -9000, z: -22000, h: -0.2 }],
    height(x, z, T) {
      const L = -Math.sin((x / SIZE) * Math.PI * 2 + 0.35) * 0.62 + T.fbm(x, z, 6, 4, 3) * 0.62 + 0.05, land = smooth(-0.05, 0.03, L), far = smooth(0.5, 1, L);
      let g = lerp(-36 - 26 * smooth(-0.2, -0.9, L), 8 + T.fbm(x, z, 26, 4, 4) * 12, land); if (far > 0) g += far * (30 + 1150 * Math.pow(T.alps(x, z, 14, 7, 9), 1.5));
      const wx = x + T.fbm(x, z, 110, 4, 1) * 520, wz = z + T.fbm(x, z, 110, 4, 2) * 520, crag = 0.72 + 0.62 * T.alps(x, z, 210, 3, 12), many = (0.1 + smooth(-0.22, 0.2, T.fbm(x, z, 11, 3, 5)) * 0.85) * (1 - far) * smooth(-0.6, -0.36, L + T.fbm(x, z, 30, 2, 13) * 0.12);
      return g + (many > 0.01 ? Math.max(T.rocks(wx, wz, 92, 10, 300, 660, 260, 690, many), T.rocks(wx, wz, 150, 20, 190, 360, 170, 470, many)) * crag : 0) + T.fbm(x, z, 170, 3, 7) * 5 * land;
    },
    river: (x, z, T) => T.fbm(x, z, 7, 3, 61), riverMax: 60,
  },
  isfall: {
    sea: true, ice: 1, aurora: 1, name: 'Isfall', blurb: 'Glaciers, drift ice and northern lights', seed: 211, tree: 'conifer', names: 'ice', chart: 'ice', townMax: 90,
    pal: pal({ grassA: '#6d7468', grassB: '#85897a', dry: '#8c8872', forest: '#475243', rockA: '#3f434a', rockB: '#656a72', sand: '#8f979b', soil: '#5a5954', deep: '#061c2b', shallow: '#3f8b9c', cropA: '#7a7f70', cropB: '#878a78', cropC: '#6f7566' }),
    snow: -260, farm: 0, wood: 0, ground: [0.4, 0.45, 0.52], clouds: { cover: 0.42, base: 1500, top: 3000 }, haze: 0.8,
    bases: [{ x: 9000, z: 21000, h: 0.45 }, { x: 14500, z: -21500, h: 0.1 }],
    height(x, z, T) {
      const wx = x + T.fbm(x, z, 12, 3, 1) * 3100, wz = z + T.fbm(x, z, 12, 3, 2) * 3100, f = Math.abs(T.n(wx, wz, 9, 5) + T.fbm(x, z, 44, 3, 6) * 0.1), L0 = Math.sin((x / SIZE) * Math.PI * 2 - 0.1) * 0.42 + T.fbm(wx, wz, 6, 5, 3) * 1.05 + 0.1, L = L0 - (1 - smooth(0.03, 0.17, f)) * 0.75 * (1 - smooth(0.45, 0.95, L0));
      const m = T.alps(wx, wz, 13, 8, 4), up = smooth(0.02, 0.5, L), rock = lerp(-75, 26, smooth(-0.16, 0.05, L)) + up * (20 + 2500 * Math.pow(m, 1.7) * lerp(0.6, 1, up)) + T.fbm(x, z, 140, 4, 7) * 12 * up;
      const gl = smooth(-0.12, 0.16, T.fbm(wx, wz, 8, 3, 8)), dome = lerp(46, 430, smooth(0.0, 0.95, L)) + T.fbm(wx, wz, 26, 4, 6) * 34, front = smooth(-0.03, 0.0, L + T.fbm(x, z, 70, 3, 9) * 0.05), ice = lerp(-80, dome, front) - (1 - gl) * 420, d = rock - ice, k = 46;
      return d > k ? rock : d < -k ? ice : (rock + ice) / 2 + (d * d) / (4 * k) + k / 4; // the ice lies in the valleys and joins the rock smoothly
    },
    river: () => 1, riverMax: 1,
  },
  corrada: {
    strata: 1, cliff: 170, name: 'Corrada Canyons', blurb: 'A red plateau cut by deep, winding gorges', seed: 307, tree: 'scrub', names: 'mesa', townMax: 700, baseMax: 620,
    pal: pal({ grassA: '#9c6e49', grassB: '#b98556', dry: '#c89663', forest: '#6a6340', rockA: '#87402a', rockB: '#c0703f', sand: '#d6a26c', soil: '#955a38', deep: '#1f4a48', shallow: '#6a9a80', cropA: '#66803a', cropB: '#8a8f48', cropC: '#ad8a58' }),
    snow: 9000, farm: 0.1, wood: 0.05, ground: [0.34, 0.21, 0.12], clouds: { cover: 0.24, base: 3000, top: 4700 }, haze: 1.3,
    bases: [{ x: -6000, z: 21500, h: -0.35 }, { x: 7500, z: -21000, h: 0.3 }],
    height(x, z, T) {
      const a = away(gorge, x, z, T), b = away(side, x, z, T), w = 1 + T.fbm(x, z, 60, 3, 11) * 0.5, main = steps((a / w - 420) / 1150, 4), sub = steps((b / w - 130) / 520, 3), near = 1 - smooth(5200, 9000, a);
      const v = Math.min(main, lerp(1, sub, near)), m = T.fbm(x, z, 12, 4, 7), mesa = (smooth(0.13, 0.17, m) * 135 + smooth(0.3, 0.335, m) * 120 + smooth(0.45, 0.48, m) * 110) * smooth(1700, 2700, a) * smooth(650, 1100, b + (1 - near) * 900);
      const top = 455 + T.fbm(x, z, 14, 4, 8) * 55; return lerp(15 + T.fbm(x, z, 90, 3, 9) * 5, top, v) + mesa + T.fbm(x, z, 180, 4, 10) * lerp(2, 9, v);
    },
    river: gorge, riverMax: 60,
  },
  ember: {
    sea: true, fires: FIRES, name: 'Ember Reach', blurb: 'Smoking volcanoes in a deep, dark ocean', seed: 401, tree: 'broad', names: 'ember',
    pal: pal({ grassA: '#506329', grassB: '#7c8a3c', dry: '#6b6538', forest: '#38512a', rockA: '#262426', rockB: '#4a4442', sand: '#37342f', soil: '#38302a', deep: '#03202f', shallow: '#1d6b72', cropA: '#76883e', cropB: '#8d9148', cropC: '#5f7a3c' }),
    snow: 9000, farm: 0.3, wood: 0.34, ground: [0.05, 0.08, 0.08], clouds: { cover: 0.56, base: 1100, top: 3500 }, haze: 1.2,
    bases: [{ x: -11500, z: 19000, h: 0.2 }, { x: 11500, z: -19500, h: -0.35 }],
    height(x, z, T) {
      const wx = x + T.fbm(x, z, 18, 4, 1) * 2100, wz = z + T.fbm(x, z, 18, 4, 2) * 2100, near = (cx, cz, r) => 1 - smooth(r * 0.45, r, Math.hypot(wrap(wx - cx), wrap(wz - cz))); const b = T.fbm(wx, wz, 9, 5, 3); let L = b - 0.4 + 0.95 * near(-11500, 19000, 9500) + 0.95 * near(11500, -19500, 9500), cone = 0, pit = 0;
      const rib = T.alps(x, z, 40, 6, 4), sx = T.fbm(x, z, 13, 3, 20) * 5200, sz = T.fbm(x, z, 13, 3, 21) * 5200; for (const [cx, cz, r, h, c] of FIRES) { const ex = wrap(x - cx), ez = wrap(z - cz), e = Math.hypot(ex, ez); if (e > r * 1.9) continue; const q = smooth(c, r * 0.75, e), d = Math.hypot(ex + sx * q, ez + sz * q); const t = clamp(1 - d / (r * 1.25)), k = clamp(t + (b * 0.62 + T.fbm(x, z, 30, 3, 8) * 0.14) * (1 - t) * 1.1); L = Math.max(L, k * 1.1 - 0.2 - 0.8 * (1 - smooth(0, 0.2, t))); cone = Math.max(cone, h * (Math.pow(t, 2.1) * 0.8 + Math.pow(k, 2) * 0.42) * (0.8 + 0.3 * rib) * smooth(0.02, 0.3, k)); if (d < c * 1.6) pit = Math.max(pit, (1 - smooth(c * 0.45, c * 1.15, d)) * 330); }
      const up = smooth(0, 0.3, L); return lerp(-320, -6, smooth(-0.55, -0.02, L)) + smooth(-0.03, 0.03, L) * 14 + cone - pit + up * (30 + 520 * Math.pow(T.alps(wx, wz, 24, 6, 5), 1.5)) * (1 - smooth(200, 900, cone)) + T.fbm(x, z, 150, 4, 7) * lerp(2, 12, up);
    },
    river: (x, z, T) => T.fbm(x, z, 12, 3, 71), riverMax: 40,
  },
};
