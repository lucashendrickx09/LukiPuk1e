// Every sound effect, made from noise and arithmetic when the game starts.
// Nothing here is a recording: each function writes samples into a buffer.
import { GUNS } from '../data/weapons.js';
import { TAU, clamp, lerp, rng } from '../lib/util.js';

export const SR = 32000;
const N = (s) => Math.max(1, Math.round(s * SR)), exp = Math.exp;

// ---- building blocks ------------------------------------------------------------------------
export const white = (n, r) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = r() * 2 - 1; return x; };
/** Noise that loses 6 dB per octave: thunder, distance, weight. */
export const brown = (n, r, k = 0.996) => { const x = new Float32Array(n); let v = 0; for (let i = 0; i < n; i++) { v = v * k + (r() * 2 - 1) * 0.11; x[i] = v; } return x; };
/** Noise that loses 3 dB per octave, from a stack of slower and slower random steps. */
export const pink = (n, r) => { const x = new Float32Array(n), s = new Float64Array(12); let sum = 0; for (let i = 0; i < n; i++) { let c = i, b = 0; while (b < 11 && !(c & 1)) { c >>= 1; b++; } sum -= s[b]; s[b] = r() * 2 - 1; sum += s[b]; x[i] = (sum + r() * 2 - 1) * 0.16; } return x; };

/** Two-pole filter ('lp', 'hp' or 'bp'); the frequency may be a function of time. */
export function filt(x, type, f, q = 0.707) {
  const n = x.length, y = new Float32Array(n), moving = typeof f === 'function'; let a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (fc) => { const w = (TAU * clamp(fc, 8, SR * 0.47)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -1 - c; } else { b0 = al; b1 = 0; b2 = -al; } b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0; };
  set(moving ? f(0) : f); for (let i = 0; i < n; i++) { if (moving && !(i & 31)) set(f(i / SR)); const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; } return y;
}
/** Multiplies by an envelope given as a function of time. */
export const shape = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g(i / SR); return x; };
export const add = (to, x, at = 0, g = 1) => { const o = Math.round(at * SR), n = Math.min(x.length, to.length - o); for (let i = Math.max(0, -o); i < n; i++) to[i + o] += x[i] * g; return to; };
export const drive = (x, k) => { const t = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / t; return x; };
export const peak = (x) => { let m = 1e-9; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } return m; };
export const rms = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length) + 1e-9; };
export const scale = (x, k) => { for (let i = 0; i < x.length; i++) x[i] *= k; return x; };
export const norm = (x, p = 0.95) => scale(x, p / peak(x));
/** Fades the last few milliseconds so nothing ends with a click. */
export const tidy = (x, s = 0.02) => { const n = Math.min(x.length, N(s)); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; };
/** Turns a longer piece into a loop of n samples by blending its overhang into the start. */
export const loop = (x, n) => { const f = x.length - n, y = x.slice(0, n); for (let i = 0; i < f; i++) { const a = (i / f) * Math.PI * 0.5; y[i] = x[i] * Math.sin(a) + x[i + n] * Math.cos(a); } return y; };
/** A sine whose pitch follows f(t). */
export const tone = (s, f, g) => { const n = N(s), x = new Float32Array(n), mv = typeof f === 'function'; let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += (TAU * (mv ? f(t) : f)) / SR; x[i] = Math.sin(p) * g(t); } return x; };
/** Struck metal: a few damped sines that do not belong together. */
export const metal = (s, parts) => { const x = new Float32Array(N(s)); for (const [f, g, d] of parts) add(x, tone(s, f, (t) => g * exp(-t / d))); return x; };

// ---- the pieces -------------------------------------------------------------------------------
const make = {
  white: (r) => loop(white(N(2.1), r), N(2)),
  pink: (r) => loop(pink(N(4.3), r), N(4)),
  brown: (r) => { const x = loop(brown(N(5.4), r), N(5)); return scale(x, 0.3 / rms(x)); },
  /** The steady roar of a jet: weight below, tearing air above, never quite even. */
  roar: (r) => {
    const n = N(5.4), lo = filt(brown(n, r), 'lp', 260), mid = filt(pink(n, r), 'bp', 520, 0.5), hi = filt(white(n, r), 'bp', 1900, 0.6), wob = filt(brown(n, r, 0.9996), 'lp', 5), w = 1 / peak(wob), x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = (lo[i] * 1.5 + mid[i] * 2.1 + hi[i] * 0.16) * (1 + wob[i] * w * 0.3); const y = loop(x, N(5)); return drive(scale(y, 0.3 / rms(y)), 1.1);
  },
  /** Reheat: hundreds of small shock waves a second, each with a hard front and a soft back. */
  crackle: (r) => {
    const n = N(4), x = new Float32Array(n), hits = Math.round(n / SR * 210); for (let k = 0; k < hits; k++) { const at = Math.floor(r() * n), a = (-Math.log(1 - r() * 0.985)) ** 1.35 * 0.32, len = N(lerp(0.0016, 0.0075, r() ** 2)); for (let i = 0; i < len; i++) { const u = i / len; x[(at + i) % n] += a * (1 - u * 1.55) * (1 - u) ** 0.4; } }
    const low = loop(filt(brown(N(4.3), r), 'lp', 150), n), tear = loop(filt(pink(N(4.3), r), 'bp', 900, 0.6), n); const y = filt(filt(x, 'hp', 45), 'lp', 5200); for (let i = 0; i < n; i++) y[i] = y[i] * 0.95 + low[i] * 1.15 + tear[i] * 0.75; return drive(scale(y, 0.32 / rms(y)), 1.25);
  },
  /** An aircraft or missile going up. */
  boom: (r, k) => {
    const s = 4.2, n = N(s), x = new Float32Array(n), c = 0.85 + r() * 0.3; add(x, shape(filt(white(N(0.09), r), 'hp', 1500), (t) => exp(-t / 0.011)), 0, 1.3);
    add(x, shape(filt(pink(n, r), 'lp', (t) => 110 + 3600 * exp(-t / 0.16) + 500 * exp(-t / 0.7), 0.8), (t) => (1 - exp(-t / 0.002)) * (exp(-t / (0.26 * c)) + 0.22 * exp(-t / 0.95))), 0, 3.4);
    add(x, tone(0.9, (t) => 34 + 74 * exp(-t / 0.085), (t) => exp(-t / 0.21)), 0, 1.05); const wob = filt(white(n, r), 'lp', 7), w = 1 / peak(wob); add(x, shape(filt(brown(n, r), 'lp', 130), (t) => clamp(t * 9) * exp(-t / 1.25) * (0.7 + 0.9 * Math.abs(wob[Math.min(n - 1, Math.floor(t * SR))] * w))), 0, 1.9);
    for (let i = 0; i < 26; i++) { const at = 0.12 + r() ** 1.6 * 1.7; add(x, shape(filt(white(N(0.03), r), 'bp', 700 + r() * 2300, 2.5), (t) => exp(-t / 0.006)), at, 0.5 * exp(-at / 0.8) * r()); } void k; return tidy(norm(drive(scale(x, 1 / peak(x)), 2.6), 0.97), 0.4);
  },
  /** A bomb or wreck hitting the ground: less crack, more earth. */
  thud: (r) => {
    const s = 4.6, n = N(s), x = new Float32Array(n); add(x, tone(1.4, (t) => 27 + 60 * exp(-t / 0.1), (t) => (1 - exp(-t / 0.004)) * exp(-t / 0.36)), 0, 1.3); add(x, shape(filt(pink(n, r), 'lp', (t) => 75 + 1500 * exp(-t / 0.13) + 300 * exp(-t / 0.8), 0.8), (t) => (1 - exp(-t / 0.004)) * (exp(-t / 0.34) + 0.25 * exp(-t / 1.2))), 0, 3.6); add(x, shape(filt(brown(n, r), 'lp', 95), (t) => clamp(t * 6) * exp(-t / 1.4)), 0, 2);
    for (let i = 0; i < 60; i++) { const at = 0.5 + r() * 2.2; add(x, shape(filt(white(N(0.025), r), 'bp', 350 + r() * 1500, 1.6), (t) => exp(-t / 0.007)), at, 0.22 * exp(-at / 1.1) * r()); } return tidy(norm(drive(scale(x, 1 / peak(x)), 2.3), 0.97), 0.5);
  },
  splash: (r) => { const s = 3, n = N(s), x = new Float32Array(n); add(x, tone(0.5, (t) => 36 + 50 * exp(-t / 0.06), (t) => exp(-t / 0.14)), 0, 1); add(x, shape(filt(white(n, r), 'bp', (t) => 500 + 1900 * exp(-t / 0.35), 0.5), (t) => (1 - exp(-t / 0.03)) * exp(-t / 0.5)), 0, 1.5); add(x, shape(filt(white(n, r), 'hp', 2600), (t) => clamp((t - 0.25) * 4) * exp(-t / 0.7)), 0, 0.5); return tidy(norm(drive(x, 1.3), 0.95), 0.3); },
  flak: (r) => { const n = N(1.3), x = new Float32Array(n); add(x, shape(filt(white(n, r), 'bp', (t) => 280 + 1500 * exp(-t / 0.03), 0.7), (t) => exp(-t / 0.055) + 0.12 * exp(-t / 0.35)), 0, 2); add(x, tone(0.3, (t) => 60 + 90 * exp(-t / 0.03), (t) => exp(-t / 0.06)), 0, 0.8); return tidy(norm(drive(x, 1.8), 0.95), 0.2); },
  /** The double crack of a shock wave passing by. */
  sonic: (r) => { const n = N(2.6), x = new Float32Array(n); for (const [at, g] of [[0, 1], [0.085, 0.85]]) { const m = N(0.05), w = new Float32Array(m); for (let i = 0; i < m; i++) w[i] = 1 - (2 * i) / m; add(x, filt(w, 'lp', 2600), at, g); } add(x, shape(filt(brown(n, r), 'lp', 170), (t) => clamp(t * 20) * exp(-t / 0.5)), 0.02, 2.2); return tidy(norm(drive(x, 1.6), 0.97), 0.3); },
  /** A missile leaving the rail and drawing its noise away with it. */
  launch: (r) => {
    const s = 3.2, n = N(s), x = new Float32Array(n); add(x, metal(0.25, [[190, 0.5, 0.04], [640, 0.3, 0.03], [1530, 0.16, 0.02]])); add(x, shape(filt(pink(n, r), 'bp', (t) => 260 + 2300 * exp(-(((t - 0.16) / 0.2) ** 2)) + 700 * exp(-t / 0.9), 0.65), (t) => (1 - exp(-t / 0.02)) * (exp(-t / 0.42) + 0.3 * exp(-t / 1.1))), 0.03, 4.4); add(x, shape(filt(white(n, r), 'hp', 2400), (t) => (1 - exp(-t / 0.015)) * exp(-t / 0.26)), 0.04, 0.55); add(x, shape(filt(brown(n, r), 'lp', 190), (t) => (1 - exp(-t / 0.03)) * exp(-t / 0.75)), 0.02, 1.7); return tidy(norm(drive(scale(x, 1 / peak(x)), 1.9), 0.95), 0.5);
  },
  rocket: (r) => { const n = N(1.1), x = new Float32Array(n); add(x, shape(filt(pink(n, r), 'bp', (t) => 500 + 2600 * exp(-(((t - 0.05) / 0.09) ** 2)), 0.8), (t) => (1 - exp(-t / 0.008)) * exp(-t / 0.17)), 0, 4); add(x, tone(0.2, (t) => 70 + 120 * exp(-t / 0.03), (t) => exp(-t / 0.05)), 0, 0.6); return tidy(norm(drive(x, 1.6), 0.95), 0.2); },
  /** Ejector rack letting go of something heavy. */
  clunk: (r) => { const x = metal(0.5, [[74, 1.1, 0.07], [213, 0.5, 0.05], [522, 0.28, 0.045], [1177, 0.16, 0.03], [2090, 0.07, 0.018]]); add(x, shape(filt(white(N(0.06), r), 'bp', 900, 0.8), (t) => exp(-t / 0.008)), 0, 1); add(x, metal(0.2, [[310, 0.2, 0.03], [840, 0.12, 0.02]]), 0.055); return tidy(norm(drive(x, 1.5), 0.9)); },
  /** Something hitting this aircraft. */
  hit: (r) => { const f = 0.85 + r() * 0.4, x = metal(0.7, [[96 * f, 1.1, 0.06], [287 * f, 0.6, 0.07], [811 * f, 0.4, 0.05], [1490 * f, 0.24, 0.035], [2630 * f, 0.12, 0.02]]); add(x, shape(filt(white(N(0.25), r), 'bp', 1700 * f, 0.6), (t) => exp(-t / 0.018)), 0, 1.5); for (let i = 0; i < 9; i++) add(x, shape(filt(white(N(0.02), r), 'bp', 1600 + r() * 2600, 4), (t) => exp(-t / 0.004)), 0.05 + r() * 0.4, 0.5 * r()); return tidy(norm(drive(x, 2), 0.95)); },
  /** Hydraulics swinging the undercarriage, then the locks. */
  gear: (r) => { const s = 3.1, n = N(s), x = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR, u = clamp(t * 6) * clamp((2.35 - t) * 7), f = 148 + 26 * clamp(t / 2.3) + 3 * Math.sin(t * 31); p += f / SR; const saw = 2 * (p - Math.floor(p + 0.5)); x[i] = saw * 0.34 * u * (1 + 0.25 * Math.sin(TAU * 23 * t)); } const y = filt(x, 'lp', 900); add(y, shape(filt(pink(n, r), 'bp', 420, 0.7), (t) => clamp(t * 5) * clamp((2.4 - t) * 6)), 0, 0.9); const lk = () => { const c = metal(0.4, [[82, 1.4, 0.06], [240, 0.7, 0.05], [610, 0.4, 0.035]]); add(c, shape(filt(white(N(0.05), r), 'bp', 700, 0.8), (t) => exp(-t / 0.009)), 0, 1); return c; }; add(y, lk(), 0.04, 0.6); add(y, lk(), 2.36, 0.85); add(y, lk(), 2.52, 0.6); return tidy(norm(y, 0.9)); },
  /** Canopy, seat rocket, then wind. */
  eject: (r) => { const s = 3.4, n = N(s), x = new Float32Array(n); add(x, shape(filt(white(N(0.3), r), 'lp', 3000), (t) => exp(-t / 0.03)), 0, 1.7); add(x, tone(0.4, (t) => 45 + 90 * exp(-t / 0.05), (t) => exp(-t / 0.11)), 0, 1.2); add(x, shape(filt(pink(n, r), 'bp', (t) => 500 + 1500 * exp(-t / 0.5), 0.6), (t) => clamp((t - 0.22) * 22) * exp(-t / 0.5)), 0, 3.4); add(x, shape(filt(pink(n, r), 'bp', (t) => 520 + 140 * Math.sin(t * 5), 0.8), (t) => clamp((t - 0.5) * 2) * exp(-t / 1.6)), 0, 1.6); return tidy(norm(drive(x, 1.6), 0.95), 0.6); },
  flare: (r) => { const n = N(0.9), x = new Float32Array(n); add(x, shape(filt(white(N(0.12), r), 'bp', 620 + r() * 260, 1.1), (t) => exp(-t / 0.019)), 0, 2.4); add(x, tone(0.12, (t) => 90 + 130 * exp(-t / 0.015), (t) => exp(-t / 0.028)), 0, 0.8); add(x, shape(filt(white(n, r), 'bp', 4200, 0.7), (t) => clamp((t - 0.02) * 30) * exp(-t / 0.2)), 0, 0.4); return tidy(norm(x, 0.9), 0.2); },
  chaff: (r) => { const n = N(0.35), x = shape(filt(white(n, r), 'hp', 2600), (t) => exp(-t / 0.05)); add(x, metal(0.15, [[420, 0.5, 0.02]])); return tidy(norm(x, 0.8)); },
  tyre: (r) => { const n = N(0.75), x = new Float32Array(n); add(x, shape(filt(white(n, r), 'bp', (t) => 1250 - 500 * t, 5), (t) => clamp(t * 60) * exp(-t / 0.13)), 0, 2.6); add(x, tone(0.4, (t) => 48 + 40 * exp(-t / 0.05), (t) => exp(-t / 0.1)), 0, 1); return tidy(norm(drive(x, 1.4), 0.9), 0.1); },
  /** Air over the mask, in and out. */
  inhale: (r) => tidy(norm(shape(filt(filt(white(N(0.62), r), 'bp', (t) => 1100 + 900 * t, 1.6), 'hp', 500), (t) => clamp(t * 5) * clamp((0.6 - t) * 9)), 0.8)),
  exhale: (r) => tidy(norm(shape(filt(filt(white(N(0.8), r), 'bp', (t) => 820 - 320 * t, 1.5), 'hp', 260), (t) => clamp(t * 14) * exp(-t / 0.3)), 0.8)),
  /** A long tail for open country: scattered returns that get darker with time. */
  hills: (r) => { const s = 2.8, n = N(s), one = () => { const x = shape(filt(white(n, r), 'lp', (t) => 300 + 5200 * exp(-t / 0.35)), (t) => exp(-t / 0.55) * clamp(t * 40)); for (let i = 0; i < 7; i++) add(x, shape(filt(white(N(0.2), r), 'lp', 900), (t) => exp(-t / 0.05)), 0.12 + r() * 1.3, 0.9 * r()); return scale(tidy(x, 0.6), 0.9 / rms(x) / Math.sqrt(n)); }; return [one(), one()]; },
  /** A smoother room for the music. */
  hall: (r) => { const s = 3.4, n = N(s), one = () => { const x = shape(filt(filt(white(n, r), 'lp', (t) => 900 + 6200 * exp(-t / 0.6)), 'hp', 180), (t) => clamp(t * 90) * exp(-t / 0.72)); return scale(tidy(x, 0.8), 0.9 / rms(x) / Math.sqrt(n)); }; return [one(), one()]; },
  // ships and the machinery of a flight deck
  /** Two seconds of steam and running steel, louder and higher all the way to the bow. */
  cat: (r) => { const s = 3, n = N(s), end = 2.15, x = new Float32Array(n), up = (t) => clamp(t / end); add(x, shape(filt(pink(n, r), 'bp', (t) => 320 + 1500 * up(t) ** 1.4, 0.6), (t) => clamp(t * 14) * (0.35 + 0.65 * up(t)) * (t > end ? exp(-(t - end) / 0.12) : 1)), 0, 2.6); add(x, shape(filt(white(n, r), 'hp', 2700), (t) => clamp(t * 20) * (0.7 - 0.3 * up(t)) * (t > end ? exp(-(t - end) / 0.4) : 1)), 0, 0.42); add(x, shape(filt(brown(n, r), 'lp', 140), (t) => clamp(t * 12) * (t > end ? exp(-(t - end) / 0.2) : 1)), 0, 2); for (let i = 0; i < 70; i++) { const u = r() ** 0.62, at = u * end; add(x, metal(0.06, [[260 + r() * 320, 0.5, 0.012], [980 + r() * 900, 0.25, 0.007]]), at, 0.3 + 0.35 * u); } add(x, shape(filt(white(N(0.1), r), 'bp', 420, 0.7), (t) => exp(-t / 0.014)), 0, 2); return tidy(norm(drive(x, 1.5), 0.93), 0.3); },
  /** The piston spearing into its water brake. */
  brake: (r) => { const n = N(1.8), x = metal(1.8, [[41, 1.5, 0.16], [96, 1, 0.12], [233, 0.5, 0.1], [517, 0.26, 0.12], [1130, 0.1, 0.09]]); add(x, shape(filt(pink(n, r), 'lp', (t) => 180 + 2200 * exp(-t / 0.05)), (t) => exp(-t / 0.09)), 0, 3); add(x, shape(filt(white(n, r), 'hp', 1900), (t) => clamp((t - 0.05) * 9) * exp(-t / 0.42)), 0, 0.5); return tidy(norm(drive(x, 2), 0.95), 0.3); },
  /** Hook on steel, then a hundred metres of cable running out through its sheaves. */
  wire: (r) => { const s = 3.4, n = N(s), x = new Float32Array(n), v = (t) => Math.max(0, 1 - t / 2.7) ** 0.7; add(x, metal(0.5, [[120, 1, 0.05], [410, 0.8, 0.06], [1260, 0.5, 0.05], [2890, 0.3, 0.03]]), 0, 0.9); add(x, shape(filt(white(N(0.5), r), 'bp', 2600, 0.8), (t) => exp(-t / 0.1)), 0, 1.3); let p = 0; const y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, f = 60 + 520 * v(t); p += f / SR; const saw = 2 * (p - Math.floor(p + 0.5)); y[i] = saw * v(t) * clamp(t * 30) * (0.75 + 0.25 * Math.sin(p * 0.7)); } add(x, filt(y, 'bp', 1050, 0.6), 0, 0.75); add(x, shape(filt(pink(n, r), 'bp', (t) => 300 + 1300 * v(t), 0.7), (t) => v(t) * clamp(t * 40)), 0, 1.7); add(x, shape(filt(brown(n, r), 'lp', 120), (t) => v(t)), 0, 1.3); add(x, metal(0.6, [[70, 1, 0.09], [190, 0.6, 0.08], [640, 0.2, 0.06]]), 2.55, 0.5); return tidy(norm(drive(x, 1.5), 0.93), 0.3); },
  /** A hook that finds only deck. */
  scrape: (r) => { const n = N(1.5), x = new Float32Array(n); add(x, shape(filt(white(n, r), 'bp', (t) => 3100 - 900 * t, 2.2), (t) => clamp(t * 60) * exp(-t / 0.4)), 0, 1.5); add(x, shape(filt(white(n, r), 'bp', 1320, 9), (t) => clamp(t * 40) * exp(-t / 0.35)), 0, 1.6); add(x, metal(0.3, [[150, 1, 0.05], [530, 0.6, 0.04]]), 0, 0.9); return tidy(norm(drive(x, 1.6), 0.9), 0.3); },
  /** A lift fan seen from its open door: a chord of blade tones over torn air. */
  fan: (r) => { const T = 3, n = N(T), x = new Float32Array(n), fs = [[214, 0.7], [321, 0.5], [428, 0.42], [642, 0.26], [856, 0.16], [1284, 0.09]]; for (const [f, g] of fs) { const w = TAU * Math.round(f * T) / T, a = r() * TAU, m = (TAU * (3 + Math.floor(r() * 7))) / T, b = r() * TAU; for (let i = 0; i < n; i++) { const t = i / SR; x[i] += g * (1 + 0.22 * Math.sin(m * t + b)) * Math.sin(w * t + a); } } const air = loop(filt(pink(N(T + 0.4), r), 'bp', 720, 0.5), n), low = loop(filt(brown(N(T + 0.4), r), 'lp', 170), n); for (let i = 0; i < n; i++) x[i] = x[i] * 0.5 + air[i] * 1.9 + low[i] * 1.1; return drive(scale(x, 0.3 / rms(x)), 1.4); },
  /** Eight blades turning one way and eight the other: a slow, heavy beat that never settles. */
  prop: (r) => { const T = 4, n = N(T), x = new Float32Array(n), base = 50; for (let h = 1; h <= 16; h++) { const g = (h % 2 ? 0.8 : 1.15) / h ** 0.72; for (const [d, q] of [[-0.75, 1], [0.75, 0.9]]) { const f = Math.round((base + d * 0.5) * h * T) / T, a = r() * TAU, w = TAU * f; for (let i = 0; i < n; i++) x[i] += g * q * Math.sin((w * i) / SR + a); } } const air = loop(filt(pink(N(T + 0.4), r), 'bp', 420, 0.5), n); for (let i = 0; i < n; i++) { const t = i / SR; x[i] = x[i] * 0.22 * (1 + 0.24 * Math.sin((TAU * 3 * t) / T * 2)) + air[i] * (1.1 + 0.5 * Math.sin(TAU * 50 * t)); } return drive(scale(filt(x, 'lp', 2100), 0.3 / rms(x)), 1.5); },
  /** Open sea along a steel hull. */
  sea: (r) => { const T = 6, n = N(T), m = N(T + 0.8), wash = filt(pink(m, r), 'bp', 620, 0.4), hiss = filt(white(m, r), 'hp', 2600), slow = filt(brown(m, r, 0.9998), 'lp', 0.7), w = 1 / peak(slow), x = new Float32Array(m); for (let i = 0; i < m; i++) { const k = 0.6 + slow[i] * w * 0.5; x[i] = wash[i] * 2 * k + hiss[i] * 0.16 * k * k; } const y = loop(x, n); return scale(y, 0.3 / rms(y)); },
  // small sounds of the interface
  click: (r) => { const x = metal(0.09, [[1850, 0.5, 0.008], [3120, 0.3, 0.005], [640, 0.4, 0.012]]); add(x, shape(white(N(0.01), r), (t) => exp(-t / 0.0012)), 0, 0.7); return tidy(norm(x, 0.8), 0.01); },
  tick: () => tidy(norm(tone(0.09, 1980, (t) => (1 - exp(-t / 0.0006)) * exp(-t / 0.014)), 0.8), 0.01),
};

const NEAR = ['white', 'pink', 'brown', 'click', 'tick'], REST = ['roar', 'crackle', 'boom', 'boom2', 'boom3', 'thud', 'thud2', 'splash', 'flak', 'sonic', 'launch', 'launch2', 'rocket', 'clunk', 'hit', 'hit2', 'hit3', 'gear', 'eject', 'flare', 'flare2', 'chaff', 'tyre', 'inhale', 'exhale', 'sea', 'fan', 'prop', 'cat', 'brake', 'wire', 'scrape'];

export class Kit {
  constructor(ctx, seed = 20) { this.c = ctx; this.seed = seed; this.b = {}; }
  buffer(x) { const ch = Array.isArray(x) ? x : [x], b = this.c.createBuffer(ch.length, ch[0].length, SR); ch.forEach((d, i) => b.copyToChannel(d, i)); return b; }
  get(name) { return (this.b[name] ??= this.buffer(this.raw(name))); }
  raw(name) { const k = name.replace(/\d+$/, ''); let h = this.seed; for (const c of name) h = (h * 33 + c.charCodeAt(0)) | 0; return make[make[name] ? name : k](rng(h >>> 0), name); }
  /** An echo at the sample rate of the sound card, which the browser insists on. */
  echo(name) {
    const R = this.c.sampleRate, k = SR / R, g = Math.sqrt(k), ch = this.raw(name).map((x) => { const n = Math.floor((x.length - 1) / k), y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), f = p - j; y[i] = (x[j] * (1 - f) + (x[j + 1] ?? 0) * f) * g; } return y; });
    const b = this.c.createBuffer(ch.length, ch[0].length, R); ch.forEach((d, i) => b.copyToChannel(d, i)); return b;
  }
  /** One of several takes of the same thing. */
  any(name, n) { const i = 1 + Math.floor(Math.random() * n); return this.get(i === 1 ? name : name + i); }
  /** Prepares everything in small slices so the page stays responsive. */
  async warm(pause) { for (const k of [...NEAR, ...REST]) { this.get(k); await pause(); } }

  /** A cannon as a loop holding a whole number of rounds. */
  gun(id, guns = 1) {
    const key = `gun:${id}:${guns}`; if (this.b[key]) return this.b[key]; const g = GUNS[id], r = rng(id.length * 977 + g.rpm), rate = g.rpm / 60, k = g.cal / 20, count = Math.max(8, Math.round(rate * 0.75)), n = Math.round((count / rate) * SR), x = new Float32Array(n);
    const wrap = (y, at, gain) => { const o = Math.round(at * SR); for (let i = 0; i < y.length; i++) x[(((o + i) % n) + n) % n] += y[i] * gain; }, shots = []; for (let i = 0; i < 6; i++) { const s = Math.min(0.16, 0.07 * k + 0.03), y = new Float32Array(N(s)); add(y, shape(filt(white(N(s), r), 'hp', 1700 / k), (t) => exp(-t / (0.0021 * k))), 0, 0.95); add(y, shape(filt(white(N(s), r), 'bp', 720 / k, 0.7), (t) => exp(-t / (0.0085 * k))), 0, 2.1); add(y, tone(s, (t) => (62 + 170 * exp(-t / 0.007)) / Math.sqrt(k), (t) => (1 - exp(-t / 0.0004)) * exp(-t / (0.017 * k))), 0, 1.15 * k); shots.push(tidy(y, 0.01)); }
    for (let q = 0; q < guns; q++) for (let i = 0; i < count; i++) wrap(shots[Math.floor(r() * 6)], (i + q / guns + (r() - 0.5) * 0.07) / rate, 0.86 + r() * 0.28); drive(scale(x, 0.55 / rms(x)), 1.5); return (this.b[key] = this.buffer(scale(x, 0.3 / rms(x))));
  }
}
