// Small maths helpers shared by the whole game.
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const approach = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
export const wrapPi = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const sign0 = (v) => (v < 0 ? -1 : 1);

/** Piecewise linear table lookup: table is [[x, y], ...] sorted by x. */
export function table(t, x) {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]));
  }
  return t[t.length - 1][1];
}

/** Shape-preserving cubic (PCHIP) through rows of [x, ...values]; returns f(x) -> values[]. */
export function pchip(rows) {
  const n = rows.length, m = rows[0].length - 1;
  const x = rows.map((r) => r[0]);
  const d = [];
  for (let k = 0; k < m; k++) {
    const y = rows.map((r) => r[k + 1]);
    const h = [], s = [], t = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) { h[i] = Math.max(1e-9, x[i + 1] - x[i]); s[i] = (y[i + 1] - y[i]) / h[i]; }
    if (n === 2) { t[0] = t[1] = s[0]; } else {
      for (let i = 1; i < n - 1; i++) {
        if (s[i - 1] * s[i] <= 0) t[i] = 0;
        else {
          const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
          t[i] = (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]);
        }
      }
      const end = (h0, h1, s0, s1) => {
        let v = ((2 * h0 + h1) * s0 - h0 * s1) / (h0 + h1);
        if (v * s0 <= 0) v = 0; else if (s0 * s1 <= 0 && Math.abs(v) > 3 * Math.abs(s0)) v = 3 * s0;
        return v;
      };
      t[0] = end(h[0], h[1], s[0], s[1]);
      t[n - 1] = end(h[n - 2], h[n - 3], s[n - 2], s[n - 3]);
    }
    d.push({ y, t, h });
  }
  return (q) => {
    const out = new Array(m);
    if (q <= x[0]) { for (let k = 0; k < m; k++) out[k] = d[k].y[0]; return out; }
    if (q >= x[n - 1]) { for (let k = 0; k < m; k++) out[k] = d[k].y[n - 1]; return out; }
    let i = 0; while (i < n - 2 && q > x[i + 1]) i++;
    for (let k = 0; k < m; k++) {
      const { y, t, h } = d[k];
      const u = (q - x[i]) / h[i], u2 = u * u, u3 = u2 * u;
      out[k] = y[i] * (2 * u3 - 3 * u2 + 1) + h[i] * t[i] * (u3 - 2 * u2 + u) + y[i + 1] * (3 * u2 - 2 * u3) + h[i] * t[i + 1] * (u3 - u2);
    }
    return out;
  };
}

/** Deterministic random generator. */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Nodes yield to the browser so loading screens can repaint. */
export const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(r, 0)) : setTimeout(r, 0)));
