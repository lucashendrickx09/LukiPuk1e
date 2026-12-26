// The four theatres. All are invented places; heights repeat every SIZE metres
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
  };
  return t;
}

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
};
