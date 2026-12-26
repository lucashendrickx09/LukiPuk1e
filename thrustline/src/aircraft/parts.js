// Fittings that many of the aircraft share.
import { MAT, tint } from './kit.js';
import { TAU, lerp } from '../lib/util.js';

/** Pylon hanging from a wing or belly: x station, y of the skin, z of its nose, length, depth. */
/** A pylon that is only there when its station carries something. st: the station's name, S: R or L. */
export const bolted = (k, st, S, ...a) => { if (k.lod) return; k.node(`ext_${st}${S}`, { pivot: [a[0], a[1], a[2]], ao: false }); k.in(`ext_${st}${S}`, () => pylon(k, ...a)); };
export const pylon = (k, x, y, z, l, h = 0.3, w = 0.055, o = {}) => k.loft([[z, 0.018, y, y - h * 0.5, y - h * 0.2, 3, 3, x], [z + Math.min(0.45, l * 0.28), w, y + 0.03, y - h, y - h * 0.4, 3, 4, x], [z + l - Math.min(0.4, l * 0.2), w, y + 0.03, y - h, y - h * 0.4, 3, 4, x], [z + l, 0.014, y, y - h * 0.55, y - h * 0.2, 3, 3, x]], { n: 7, lines: false, dz: 0.8, ...o });
/** Missile rail on a wing tip. */
export const rail = (k, x, y, z, l, w = 0.05, h = 0.075, o = {}) => k.loft([[z, 0.015, y + 0.02, y - 0.02, y, 3, 3, x], [z + 0.24, w, y + h, y - h, y, 3, 3, x], [z + l - 0.2, w, y + h, y - h, y, 3, 3, x], [z + l, w * 0.5, y + h * 0.5, y - h * 0.5, y, 3, 3, x]], { n: 8, lines: false, capB: true, dz: 0.8, ...o });
export const lamp = (k, p, s, r = 0.03, sc = [0.7, 0.7, 2]) => k.ball(p, r, s > 0 ? MAT.navGreen : s < 0 ? MAT.navRed : MAT.navWhite, 8, sc);
/** Air data boom with a thicker root. */
export const boom = (k, [x, y, z], len, r = 0.03, m = MAT.steel) => { k.rod([x, y, z], [x, y, z - len * 0.45], r, r * 0.75, m, 10); k.rod([x, y, z - len * 0.45], [x, y, z - len], r * 0.55, r * 0.4, m, 8); k.rod([x, y, z - len], [x, y, z - len - 0.08], r * 0.2, r * 0.16, m, 6); };
/** Discharge wicks along a trailing edge from a to b. */
export const wicks = (k, a, b, n) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0, p = [0, 1, 2].map((j) => lerp(a[j], b[j], t)); k.rod(p, [p[0], p[1], p[2] + 0.16], 0.006, 0.003, MAT.black, 4); } };
/** Row of dark louvres lying in a plane spanned by u (across) and v (along). */
export const louvre = (k, o, u, v, n, m = MAT.dark, th = 0.012) => { for (let i = 0; i < n; i++) { const a = (i + 0.2) / n, b = (i + 0.72) / n, at = (s, t) => [0, 1, 2].map((j) => o[j] + u[j] * s + v[j] * t); k.plate([at(0, a), at(1, a), at(1, b), at(0, b)], th, m); } };
/** Low-voltage formation strip. */
export const strip = (k, a, b, h, m = MAT.strip) => k.plate([a, b, [b[0] + h[0], b[1] + h[1], b[2] + h[2]], [a[0] + h[0], a[1] + h[1], a[2] + h[2]]], 0.012, m);
/** Long fairing or pod from [z, radius] pairs. */
export const pod = (k, x, y, pts, o = {}) => k.loft(pts.map(([z, r, ry = r]) => [z, r, y + ry, y - ry, y, 2, 2, x]), { n: 9, lines: false, dz: 0.5, capF: true, capB: true, ...o });
/** Flat two-dimensional nozzle whose upper and lower lips move together as one node. */
export const flatNozzle = (k, { x, y, z, w, h, len, node, m = tint(MAT.petal, '#5c6063', 0.5, 0.6), tip = 0.35 }) => {
  k.node(node, { pivot: [x, y, z] }); k.in(node, () => {
    for (const s of [1, -1]) {
      const lip = [[x - w, y + s * h, z - 0.05], [x + w, y + s * h, z - 0.05], [x + w * 0.97, y + s * (h * tip + 0.05), z + len * 0.82], [x, y + s * (h * tip + 0.02), z + len * 1.06], [x - w * 0.97, y + s * (h * tip + 0.05), z + len * 0.82]]; k.plate(s > 0 ? lip.slice().reverse() : lip, 0.045, m);
      const inn = [[x - w * 0.95, y + s * (h - 0.06), z - 0.3], [x + w * 0.95, y + s * (h - 0.06), z - 0.3], [x + w * 0.93, y + s * h * tip, z + len * 0.8], [x, y + s * h * tip, z + len * 1.02], [x - w * 0.93, y + s * h * tip, z + len * 0.8]]; k.plate(s > 0 ? inn : inn.slice().reverse(), 0.02, { ...MAT.hot, e: 7 });
      const q = [[x + s * w, y + h, z - 0.05], [x + s * w, y - h, z - 0.05], [x + s * w * 0.975, y - h * tip - 0.05, z + len * 0.82], [x + s * w * 0.975, y + h * tip + 0.05, z + len * 0.82]]; k.plate(q, 0.045, m);
      for (let i = 1; i < 6; i++) { const u = x - w + (i / 6) * w * 2, d = 1 - Math.abs(i / 3 - 1); k.rod([u, y + s * (h + 0.025), z], [u, y + s * (h * tip + 0.07), z + len * (0.8 + d * 0.2)], 0.008, 0.008, MAT.petalDark, 4, false); }
    }
    k.plate([[x - w, y + h, z - 0.28], [x - w, y - h, z - 0.28], [x + w, y - h, z - 0.28], [x + w, y + h, z - 0.28]], 0.02, MAT.hot);
  });
  (k.anchors.exhaust ||= []).push({ p: [x * k.side, y, z + len], r: Math.sqrt(w * h * 0.8), r0: w, open: 0.1, node, flat: w / h });
};
/** Mudguard behind a nose wheel, as on jets meant for rough strips. */
export const guard = (k, x, y, z, r, w) => { if (k.lod && !k.stand) return; const P = []; for (let i = 0; i <= 7; i++) { const a = 0.85 + i * 0.235; P.push([y + Math.cos(a) * (r + 0.05), z + Math.sin(a) * (r + 0.05)]); } for (let i = 0; i < 7; i++) k.plate([[x - w / 2, P[i][0], P[i][1]], [x + w / 2, P[i][0], P[i][1]], [x + w / 2, P[i + 1][0], P[i + 1][1]], [x - w / 2, P[i + 1][0], P[i + 1][1]]], 0.012, MAT.gearGrey); };
/** Two pilots side by side behind a wide windscreen, with engine dials, throttles and radios between them. */
export const crew = (k, L, { x, z, y, w, panelZ, engines = 4, teal = false, ...o }) => {
  const lim = (zz, yy) => Math.abs(L.skin(zz, L.atY(zz, yy))[0]) - 0.05; for (const s of [-1, 1]) k.aside(s * x, () => k.cockpit({ z, y, w, panelZ, teal, hud: false, ...o, lim, second: s > 0 }));
  k.detail(() => {
    const p = z + panelZ, gap = 2 * x - w * 1.75, c = Math.min(0.32, 2 * (x - w) - 0.02), face = tint(MAT.black, teal ? '#2f5452' : '#1a1c1e'); // from panel to panel, and between the seats
    if (gap > 0.04) { k.box([0, y - 0.2, p + 0.004], [gap + 0.02, 0.5, 0.05], face, { rx: -12 }); k.box([0, y + 0.02, p + 0.02], [gap + 0.05, 0.03, 0.2], tint(MAT.black, '#212427', 0.94)); }
    const d = Math.min(0.075, gap / (engines + 0.6)); for (let r = 0; r < 4; r++) for (let i = 0; i < engines; i++) k.box([(i - (engines - 1) / 2) * d * 1.08, y - 0.06 - r * 0.085, p + 0.034 + r * 0.018], [d * 0.86, 0.066, 0.012], MAT.screen, { rx: -12 });
    if (c < 0.1) return; k.box([0, y - 0.46, p + 0.46], [c, 0.3, 0.86], tint(MAT.black, '#17191b')); k.box([0, y - 0.33, p + 0.24], [c * 0.92, 0.06, 0.34], tint(MAT.black, '#24282a'), { rx: 10 });
    for (let i = 0; i < engines; i++) { const q = (i - (engines - 1) / 2) * Math.min(0.055, (c * 0.8) / engines); k.rod([q, y - 0.32, p + 0.34], [q, y - 0.17, p + 0.3], 0.008, 0.008, MAT.steel, 5); k.box([q, y - 0.16, p + 0.3], [Math.min(0.042, (c * 0.7) / engines), 0.035, 0.05], MAT.black); }
    for (let r = 0; r < 4; r++) k.box([0, y - 0.305, p + 0.5 + r * 0.095], [c * 0.8, 0.012, 0.07], tint(MAT.black, '#2b2e31'));
  });
};
/** Rounds off the hump behind a cockpit in dark anti-glare. */
export const deck = (k, st, o = {}) => k.loft(st, { n: 12, m: MAT.black, lines: false, capF: true, ...o });
export const ringOf = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
export { tint };
