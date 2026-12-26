// Aircraft modelling kit.
//
// Airframes are described in metres: x to the right, y up, z aft of the nose.
// Every surface that moves lives in its own node with a hinge (pivot + axis),
// but all geometry stays in aircraft coordinates, so paint and panel lines
// can be projected straight from a vertex's position.
import * as THREE from 'three';
import { clamp, lerp, pchip, smooth, TAU, DEG } from '../lib/util.js';

const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
export const hex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));

// c colour, m metalness, r roughness, p paint id (0 own colour, 1 camouflage,
// 2 radome, 3 accent, 4 dielectric), e light id (see paint.js)
const mat = (c, r, m = 0, p = 0, e = 0) => ({ c: typeof c === 'string' ? hex(c) : c, r, m, p, e });
export const MAT = {
  paint: mat([1, 1, 1], 0.52, 0, 1),
  radome: mat([1, 1, 1], 0.42, 0, 2),
  accent: mat([1, 1, 1], 0.5, 0, 3),
  dielectric: mat([1, 1, 1], 0.6, 0, 4),
  steel: mat('#8d8f92', 0.34, 0.9),
  titan: mat('#7c7873', 0.42, 0.85),
  burnt: mat('#4d4743', 0.5, 0.85),
  petal: mat('#57534f', 0.44, 0.88),
  petalDark: mat('#35322f', 0.55, 0.8),
  hot: mat('#1a1614', 0.8, 0.3, 0, 2),
  dark: mat('#0b0c0d', 0.9),
  black: mat('#141516', 0.6),
  rubber: mat('#17181a', 0.92),
  duct: mat('#c9ccce', 0.6, 0, 0, 9),
  gear: mat('#d5d8d9', 0.42),
  gearGrey: mat('#9aa1a5', 0.45),
  chrome: mat('#dfe2e4', 0.14, 1),
  hub: mat('#b9bec1', 0.4, 0.4),
  tub: mat('#3d4347', 0.8),
  tubTeal: mat('#4f8a86', 0.75),
  seat: mat('#23262a', 0.85),
  cushion: mat('#4a4c39', 0.95),
  suit: mat('#5a6047', 0.95),
  helmet: mat('#c9ced1', 0.35),
  visor: mat('#0c0e12', 0.06, 0.4),
  screen: mat('#050607', 0.12, 0, 0, 6),
  navRed: mat('#ff2a1c', 0.3, 0, 0, 3),
  navGreen: mat('#19ff6a', 0.3, 0, 0, 4),
  navWhite: mat('#ffffff', 0.3, 0, 0, 5),
  strip: mat('#b9c48c', 0.6, 0, 0, 1),
  lens: mat('#1b2430', 0.05, 0.3),
  gold: mat('#8c6a2c', 0.2, 0.7),
};
export const tint = (m, c, r = m.r, me = m.m) => ({ ...m, c: typeof c === 'string' ? hex(c) : c, r, m: me });

const CHORD = [0, 0.004, 0.016, 0.04, 0.085, 0.15, 0.24, 0.35, 0.47, 0.6, 0.72, 0.83, 0.92, 1];
const CHORD_LO = [0, 0.02, 0.09, 0.25, 0.5, 0.78, 1];

/** Fighter-section half thickness (peak 1 near 38% chord). */
const foil = (x, a = 0.56, b = 0.94) => {
  const pk = a / (a + b);
  return (Math.pow(x, a) * Math.pow(1 - x, b)) / (Math.pow(pk, a) * Math.pow(1 - pk, b));
};

const sup = (v, e) => (v < 0 ? -Math.pow(-v, e) : Math.pow(v, e));

export class Kit {
  constructor({ lod = 0, stand = false } = {}) {
    this.lod = lod; this.stand = stand;
    this.q = lod ? 0.45 : 1;
    this.nodes = { hull: { name: 'hull', parent: null, pivot: [0, 0, 0], axis: [1, 0, 0], solid: [], glass: [] } };
    this.cur = this.nodes.hull;
    this.side = 1;
    this.art = [];
    this.anchors = {};
  }

  // ---- structure -----------------------------------------------------------
  /** Runs fn for the right side, then again mirrored for the left. */
  both(fn) { this.side = 1; fn(1, 'R'); this.side = -1; fn(-1, 'L'); this.side = 1; }

  node(name, { parent = 'hull', pivot = [0, 0, 0], axis = [1, 0, 0], ao = true } = {}) {
    const s = this.side, l = Math.hypot(...axis) || 1;
    const a = axis.map((v) => v / l);
    this.nodes[name] = {
      name, parent, ao, solid: [], glass: [],
      pivot: [(pivot[0] + (this.dx ?? 0)) * s, pivot[1], pivot[2]],
      axis: s > 0 ? a : [a[0], -a[1], -a[2]],
    };
    return name;
  }

  in(name, fn) { const keep = this.cur; this.cur = this.nodes[name]; fn(); this.cur = keep; }
  detail(fn) { if (!this.lod) fn(); }
  /** Runs fn with everything it makes moved dx to the right. */
  aside(dx, fn) { const was = this.dx ?? 0; this.dx = was + dx; fn(); this.dx = was; }

  anchor(kind, a) { (this.anchors[kind] ||= []).push({ ...a, p: [a.p[0] * this.side, a.p[1], a.p[2]], side: this.side }); }

  /** Adds an indexed surface to the current node. */
  add(pos, idx, m = MAT.paint, { crease = 40, col = null, glass = false, noz = null, nor = null, facet = false, grp = null } = {}) {
    if (!idx.length) return;
    const s = this.side;
    if (this.dx) { pos = pos.slice(); for (let i = 0; i < pos.length; i += 3) pos[i] += this.dx; }
    if (s < 0) {
      pos = pos.slice(); for (let i = 0; i < pos.length; i += 3) pos[i] = -pos[i];
      const k = idx.slice(); for (let i = 0; i < k.length; i += 3) { k[i + 1] = idx[i + 2]; k[i + 2] = idx[i + 1]; }
      idx = k;
      if (noz) noz = { ...noz, c: [-noz.c[0], noz.c[1]] };
      if (nor) { nor = nor.slice(); for (let i = 0; i < nor.length; i += 3) nor[i] = -nor[i]; }
    }
    this.cur[glass ? 'glass' : 'solid'].push({ pos, idx, m, crease, col, noz, nor, facet, grp });
  }

  line(v, pts, w = 0.018, a = 1) {
    if (this.side > 0 && !this.lod) this.art.push({ v, k: 'line', pts, w, a });
  }
  /** Gives one panel its own tone, 0..1 with 0.5 in the middle. */
  tintPanel(v, pts, a) {
    if (this.side > 0 && !this.lod) this.art.push({ v, k: 'panel', pts, a });
  }
  /** An edge that meets the air first and loses its paint, `w` metres deep. */
  edge(v, pts, w = 0.15, a = 1) { if (this.side > 0 && !this.lod) this.art.push({ v, k: 'edge', pts, w, a }); }
  mark(v, k, o) { this.art.push({ v, k, ...o }); }

  // ---- lofted bodies ---------------------------------------------------------
  /**
   * Lofts super-ellipse sections along z.
   * Station: [z, halfWidth, top, bottom, yMid?, nTop?, nBottom?, xCentre?]
   */
  loft(st, o = {}) {
    const { n = 16, dz = 0.4, m: m0 = MAT.paint, crease = 40, capF = false, capB = false, cut = null, shearF = null, shearB = null, mouth = null, lines = true, col = null, zs = null, glass = false, nose = null, bell = null, bellB = null, lean = 0 } = o; // lean: the outer wall leans out towards the top
    const m = mouth && !m0.e ? { ...m0, e: 10 } : m0; // the shell round an air duct is never cut away by it
    const N = Math.max(5, Math.round(n * this.q));
    const f = pchip(st.map((s) => [s[0], s[1], s[2], s[3], s[4] ?? (s[2] + s[3]) / 2, s[5] ?? 2, s[6] ?? 2, s[7] ?? 0]));
    // sample positions along the body
    let z = [];
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i][0], b = st[i + 1][0], k = Math.max(1, Math.ceil(((b - a) / dz) * this.q));
      for (let j = 0; j < k; j++) z.push(lerp(a, b, j / k));
    }
    z.push(st[st.length - 1][0]);
    if (zs) z = z.concat(zs); if (nose) z.push(nose);
    if (cut) z = z.concat([cut.z0 - 0.002, cut.z0, cut.z1, cut.z1 + 0.002]);
    const tidy = () => { z = [...new Set(z.map((v) => +v.toFixed(5)))].sort((a, b) => a - b); }; tidy();

    const sill = cut && pchip(cut.sill.length > 1 ? cut.sill : [cut.sill[0], [cut.sill[0][0] + 1, cut.sill[0][1]]]);
    /** The right half of the section at z: th radians round from the top to a point of the skin. */
    const section = ([hw, top, bot, ym, nt, nb, xc]) => (th) => {
      const s = Math.sin(th), c = Math.cos(th), e = 2 / (c >= 0 ? nt : nb), be = c >= 0 ? bell : bellB;
      if (be) { const t = clamp((c >= 0 ? th : Math.PI - th) / (Math.PI / 2)), B = Math.pow(1 - Math.pow(t, be[0]), be[1]); return [xc + hw * t, ym + ((c >= 0 ? top : bot) - ym) * B]; }
      return [xc + hw * sup(s, e), c >= 0 ? ym + (top - ym) * sup(c, e) : ym + (ym - bot) * sup(c, e)];
    };
    /** The angle at which the skin comes down to a height, such as that of the sill. */
    const down = (at, y) => { let lo = 0, hi = Math.PI; for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (at(mid)[1] > y) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    if (cut && !this.lod) { // more sections where the edge of the opening climbs or falls fast, or the skin beside it shows facets
      const turn = (zz) => { const p = f(zz); return down(section(p), Math.min(sill(zz)[0], p[1] - 0.001)); }, more = [];
      for (let i = 0; i < z.length - 1; i++) { const a = z[i], b = z[i + 1]; if (a < cut.z0 || b > cut.z1) continue; const k = Math.min(8, Math.ceil(Math.abs(turn(b) - turn(a)) / 0.1)); for (let j = 1; j < k; j++) more.push(lerp(a, b, j / k)); }
      z = z.concat(more); tidy();
    }
    const rings = [], tub = [], z0 = z[0], z1 = z[z.length - 1];
    for (const zz of z) {
      const [hw, top, bot, ym, nt, nb, xc] = f(zz);
      const at = section([hw, top, bot, ym, nt, nb, xc]), find = (y) => down(at, y);
      let half = []; const J = Math.max(4, Math.round(N * 0.4));
      if (cut && zz >= cut.z0 && zz <= cut.z1) {
        const ys = Math.min(sill(zz)[0], top - 0.001);
        const ts = find(ys), xs = at(ts)[0], wl = cut.wall ?? 0.05, xi = xs - wl, wide = (y) => Math.max(xi, Math.min(at(find(y))[0] - wl, cut.half ?? 0.47)); // the walls bulge out inside the skin
        for (let j = 0; j < J; j++) {
          const t = j / (J - 1);
          const y = lerp(cut.floor, ys, (t - 0.6) / 0.4); half.push(t < 0.6 ? [wide(cut.floor) * (t / 0.6), cut.floor] : t < 0.99 ? [wide(y), y] : [xi, ys]);
        }
        const L = half.map(([x, y]) => [x - 0.006, y + (y === cut.floor ? 0.006 : 0), zz]); tub.push([...L.slice(1).reverse().map((q) => [2 * xc - q[0], q[1], zz]), [xc, L[0][1], zz], ...L.slice(1)]);
        for (let j = 0; j <= N - J; j++) half.push(at(lerp(ts, Math.PI, j / (N - J))));
      } else {
        // next to the opening the points gather the way they do inside it, so that the skin runs on without wedges
        const w = cut ? 1 - smooth(0.004, Math.max(0.6, dz * 2.5), Math.max(cut.z0 - zz, zz - cut.z1)) : 0, ts = w > 0 ? find(Math.min(sill(zz < cut.z0 ? cut.z0 : cut.z1)[0], top - 0.001)) : 0;
        for (let j = 0; j <= N; j++) { const u = (Math.PI * j) / N; half.push(at(w > 0 ? lerp(u, j <= J ? (ts * j) / J : lerp(ts, Math.PI, (j - J) / (N - J)), w) : u)); }
      }
      const ring = [];
      for (const [x, y] of half) ring.push([lean && x > xc ? xc + (x - xc) * (1 + (lean * (y - ym)) / (top - bot)) : x, y, zz]);
      for (let j = half.length - 2; j > 0; j--) ring.push([2 * xc - half[j][0], half[j][1], zz]);
      const sh = (s, k) => { if (!s || k <= 0) return; if (s.f) { for (const p of ring) p[2] += s.f(p[0] - xc, p[1]) * k; return; } for (const p of ring) p[2] += ((p[1] - (s.y ?? 0)) * (s.k ?? 0) + Math.abs(p[0] - (s.x ?? xc)) * (s.kx ?? 0)) * k; };
      if (shearF) sh(shearF, 1 - clamp((zz - z0) / (shearF.len ?? 1)));
      if (shearB) sh(shearB, 1 - clamp((z1 - zz) / (shearB.len ?? 1)));
      rings.push(ring);
    }
    // the rim and the walls of the opening are shaded apart from the skin, however flat the skin lies there
    const JJ = Math.max(4, Math.round(N * 0.4)), isCut = (q) => q >= cut.z0 && q <= cut.z1, inner = cut ? (o0) => (i, j) => { const u = Math.max(j <= N ? j : 2 * N - j, j + 1 <= N ? j + 1 : 2 * N - j - 1); return u <= JJ && (isCut(z[i + o0]) || isCut(z[i + o0 + 1])) ? 1 : 0; } : () => null;
    if (nose) { const i = z.indexOf(+nose.toFixed(5)); this.rings(rings.slice(0, i + 1), { m: MAT.radome, crease, capF }); this.rings(rings.slice(i), { m, crease, capB, col, group: inner(i) }); this.line('S', [[nose, f(nose)[2]], [nose, f(nose)[1]]], 0.03, 1.5); this.line('T', [[nose, -f(nose)[0]], [nose, f(nose)[0]]], 0.03, 1.5); this.line('B', [[nose, -f(nose)[0]], [nose, f(nose)[0]]], 0.03, 1.5); } else this.rings(rings, { m, crease, capF, capB, col, glass, group: inner(0) });
    if (tub.length && !this.lod) this.rings(tub, { m: cut.teal ? MAT.tubTeal : MAT.tub, crease: 30, open: true, capF: true, capB: true });
    if (mouth) this.mouth(rings[0], mouth);

    if (lines && !this.lod && !glass) {
      const step = o.lineStep ?? 0.95, off = o.lineOff ?? 0.5, cuts = [z0];
      for (let zz = z0 + off; zz < z1 - 0.15; zz += step * (0.75 + 0.5 * (((zz * 7.31) % 1 + 1) % 1))) {
        const [hw, top, bot, , , , xc] = f(zz);
        if (hw < 0.12) continue; cuts.push(zz);
        this.line('T', [[zz, xc - hw], [zz, xc + hw]]); this.line('B', [[zz, xc - hw], [zz, xc + hw]]);
        this.line('S', [[zz, bot], [zz, top]]);
      }
      const run = (g, v) => { const pts = []; for (const zz of z) { if (zz < z0 + off * 0.8) continue; const h = g(f(zz)); if (h != null) pts.push([zz, h]); } if (pts.length > 1) this.line(v, pts, 0.014, 0.8); };
      for (const k of o.longS ?? [0.28, 0.62]) run((p) => lerp(p[2], p[1], k), 'S');
      for (const k of o.longT ?? [-0.55, 0.55]) { run((p) => p[6] + p[0] * k, 'T'); run((p) => p[6] + p[0] * k, 'B'); }
      // every panel between those lines is a slightly different shade
      cuts.push(z1); const FS = [0, ...(o.longS ?? [0.28, 0.62]), 1], FT = [-1, ...(o.longT ?? [-0.55, 0.55]), 1];
      for (let i = 0; i < cuts.length - 1; i++) { const a = f(cuts[i]), b = f(cuts[i + 1]), za = cuts[i], zb = cuts[i + 1], q = (g, u, w) => [[za, g(a, u)], [zb, g(b, u)], [zb, g(b, w)], [za, g(a, w)]], sh = (k) => { const h = Math.sin(za * 12.9898 + k * 78.233 + zb * 3.1) * 43758.5453; return h - Math.floor(h); }, S = (p, k) => lerp(p[2], p[1], k), T = (p, k) => p[6] + p[0] * k; for (let k = 0; k < FS.length - 1; k++) this.tintPanel('S', q(S, FS[k], FS[k + 1]), sh(k)); for (let k = 0; k < FT.length - 1; k++) { this.tintPanel('T', q(T, FT[k], FT[k + 1]), sh(k + 9)); this.tintPanel('B', q(T, FT[k], FT[k + 1]), sh(k + 17)); } }
    }
    /** Point on the skin at z, th radians round from the top (right positive), `out` metres proud of it. */
    const half = (zz, th) => { const [hw, top, bot, ym, nt, nb, xc] = f(zz), g = Math.sign(th) || 1, a = Math.min(Math.abs(th), Math.PI), s = Math.sin(a), c = Math.cos(a), e = 2 / (c >= 0 ? nt : nb), be = c >= 0 ? bell : bellB; if (be) { const t = clamp((c >= 0 ? a : Math.PI - a) / (Math.PI / 2)), B = Math.pow(1 - Math.pow(t, be[0]), be[1]); return [xc + g * hw * t, ym + ((c >= 0 ? top : bot) - ym) * B]; } const y = c >= 0 ? ym + (top - ym) * sup(c, e) : ym + (ym - bot) * sup(c, e); return [xc + g * hw * sup(s, e) * (lean && g > 0 ? 1 + (lean * (y - ym)) / (top - bot) : 1), y]; };
    const skin = (zz, th, out = 0) => { const q = half(zz, th); if (!out) return [q[0], q[1], zz]; const a = half(zz, th - 0.02), b = half(zz, th + 0.02), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - ((b[1] - a[1]) / l) * out, q[1] + ((b[0] - a[0]) / l) * out, zz]; };
    const seek = (zz, lo, hi, ok) => { for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (ok(half(zz, m))) lo = m; else hi = m; } return (lo + hi) / 2; };
    return { f, rings, z, skin, atY: (zz, y) => seek(zz, 0, Math.PI, (q) => q[1] > y), under: (zz, x) => Math.sign(x || 1) * seek(zz, Math.PI / 2, Math.PI, (q) => q[0] > Math.abs(x)), over: (zz, x) => Math.sign(x || 1) * seek(zz, 0, Math.PI / 2, (q) => q[0] < Math.abs(x)) };
  }

  /**
   * Lofts straight-edged sections along z. Station: [z, [[x, y], …], soft?], the corners from the top middle down the right side to the
   * bottom middle; the left side mirrors them. closed: the corners go all the way round instead (top first, then outwards and down).
   * soft: radius of the corners in metres, one number or one per corner. cut: { z0, z1, at, floor, wall }, at = the corner that is the cockpit sill.
   */
  poly(st, { closed = false, soft = 0.03, dz = 0.4, m: m0 = MAT.paint, crease = 40, capF = false, capB = false, cut = null, shearF = null, shearB = null, mouth = null, lines = true, lineStep = 1.3, lineOff = 0.6, saw = 0, nose = null, fair = true } = {}) {
    const m = mouth && !m0.e ? { ...m0, e: 10 } : m0;
    const n = st[0][1].length, rad = (s) => { const r = s[2] ?? soft; return typeof r === 'number' ? Array(n).fill(r) : r; }, rows = st.map((s) => [s[0], ...s[1].flat(), ...rad(s)]);
    const f = fair ? pchip(rows) : (z) => { let i = 0; while (i < rows.length - 2 && z > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], t = clamp((z - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, j) => lerp(v, b[j + 1], t)); };
    const z0 = st[0][0], z1 = st[st.length - 1][0], lo = this.lod;
    let z = [z1]; for (let i = 0; i < st.length - 1; i++) { const a = st[i][0], b = st[i + 1][0], k = Math.max(1, Math.ceil(((b - a) / dz) * (fair ? this.q : 0))); for (let j = 0; j < k; j++) z.push(lerp(a, b, j / k)); }
    if (nose) z.push(nose); if (cut) z.push(cut.z0 - 0.002, cut.z0, cut.z1, cut.z1 + 0.002); z = [...new Set(z.map((v) => +v.toFixed(5)))].sort((a, b) => a - b);
    const all = (zz) => { const v = f(zz), C = []; for (let i = 0; i < n; i++) C.push([v[i * 2], v[i * 2 + 1], v[n * 2 + i]]); if (!closed) for (let i = n - 2; i > 0; i--) C.push([-C[i][0], C[i][1], C[i][2]]); return C; };
    // each corner becomes a short bend, each edge gets one more point in its middle
    const bend = (C) => { const N = C.length, r = []; for (let i = 0; i < N; i++) { const p = C[i], a = C[(i + N - 1) % N], b = C[(i + 1) % N], la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, ra = Math.min(p[2], la * 0.4) / la, rb = Math.min(p[2], lb * 0.4) / lb; if (lo) { r.push([p[0], p[1]]); continue; } const A = [lerp(p[0], a[0], ra), lerp(p[1], a[1], ra)], B = [lerp(p[0], b[0], rb), lerp(p[1], b[1], rb)]; r.push(A, [(A[0] + B[0]) / 4 + p[0] / 2, (A[1] + B[1]) / 4 + p[1] / 2], B, [(p[0] + b[0]) / 2, (p[1] + b[1]) / 2]); } return r; };
    const per = lo ? 1 : 4, rings = [], tub = [];
    for (const zz of z) {
      const C = all(zz), r = bend(C), M = r.length;
      if (cut && zz >= cut.z0 && zz <= cut.z1) {
        const at = cut.at, s = C[at], wl = cut.wall ?? 0.05, xi = Math.min(s[0] - wl, 0.6), J = at * per + (lo ? 0 : 1), K = lo ? at : J - 1, kc = Math.max(1, (K - 1) >> 1), T = [];
        for (let j = 0; j < K; j++) T.push(j <= kc ? [(xi * j) / kc, cut.floor] : [xi, lerp(cut.floor, s[1], (j - kc) / (K - 1 - kc))]);
        const top = lo ? 0 : 1; r[J] = [s[0], s[1]]; r[M - J + top * 2] = [-s[0], s[1]]; // the first point of a bend lies before the corner
        for (let j = 0; j < K; j++) { r[(top - j + M) % M] = [-T[j][0], T[j][1]]; r[top + j] = T[j]; }
        const Q = T.map(([x, y]) => [x - 0.006, y + (y === cut.floor ? 0.006 : 0), zz]); tub.push([...Q.slice(1).reverse().map((q) => [-q[0], q[1], zz]), [0, Q[0][1], zz], ...Q.slice(1)]);
      }
      const ring = r.map(([x, y]) => [x, y, zz]), sh = (s, k) => { if (s && k > 0) for (const p of ring) p[2] += ((p[1] - (s.y ?? 0)) * (s.k ?? 0) + (Math.abs(p[0]) - (s.x ?? 0)) * (s.kx ?? 0)) * k; };
      sh(shearF, 1 - clamp((zz - z0) / (shearF?.len ?? 1))); sh(shearB, 1 - clamp((z1 - zz) / (shearB?.len ?? 1))); rings.push(ring);
    }
    const lim = (zz) => { const C = all(zz); let hw = 0, xl = 1e9, top = -1e9, bot = 1e9; for (const p of C) { hw = Math.max(hw, p[0]); xl = Math.min(xl, p[0]); top = Math.max(top, p[1]); bot = Math.min(bot, p[1]); } return [hw, top, bot, xl]; };
    if (nose) { const i = z.indexOf(+nose.toFixed(5)), [w, t, b] = lim(nose); this.rings(rings.slice(0, i + 1), { m: MAT.radome, crease, capF, facet: true }); this.rings(rings.slice(i), { m, crease, capB, facet: true }); this.saw('S', nose, b, t, saw, 0.03); this.saw('T', nose, -w, w, saw, 0.03); this.saw('B', nose, -w, w, saw, 0.03); } else this.rings(rings, { m, crease, capF, capB, facet: true });
    if (tub.length && !lo) this.rings(tub, { m: cut.teal ? MAT.tubTeal : MAT.tub, crease: 30, open: true, capF: true, capB: true });
    if (mouth) this.mouth(rings[0], mouth);
    if (lines && !lo) {
      const cuts = [z0]; for (let zz = z0 + lineOff; zz < z1 - 0.2; zz += lineStep * (0.75 + 0.5 * (((zz * 7.31) % 1 + 1) % 1))) { const [hw, top, bot, xl] = lim(zz); if (hw < 0.12) continue; cuts.push(zz); this.saw('T', zz, xl, hw, saw); this.saw('B', zz, xl, hw, saw); this.saw('S', zz, bot, top, saw); }
      cuts.push(z1); for (let i = 0; i < cuts.length - 1; i++) { const za = cuts[i], zb = cuts[i + 1], a = lim(za), b = lim(zb), tone = (k) => { const h = Math.sin(za * 12.9898 + k * 78.233 + zb * 3.1) * 43758.5453; return h - Math.floor(h); }; this.tintPanel('S', [[za, a[2]], [zb, b[2]], [zb, b[1]], [za, a[1]]], tone(1)); this.tintPanel('T', [[za, a[3]], [zb, b[3]], [zb, b[0]], [za, a[0]]], tone(2)); this.tintPanel('B', [[za, a[3]], [zb, b[3]], [zb, b[0]], [za, a[0]]], tone(3)); }
    }
    // the right half as one line from top to bottom; angles run from 0 (top) to pi (bottom) along its length, as on a round hull
    const memo = new Map(), half = (zz) => { const key = Math.round(zz * 1000); let h = memo.get(key); if (h) return h; const C = all(zz), H = closed ? C : C.slice(0, n), s = [0]; for (let i = 1; i < H.length; i++) s.push(s[i - 1] + Math.hypot(H[i][0] - H[i - 1][0], H[i][1] - H[i - 1][1])); let w = 0; H.forEach((p, i) => { if (p[0] > H[w][0]) w = i; }); h = { H, s, w: (s[w] / s[s.length - 1]) * Math.PI }; memo.set(key, h); return h; };
    const pt = (zz, th) => { const { H, s } = half(zz), g = Math.sign(th) || 1, d = clamp(Math.abs(th) / Math.PI) * s[s.length - 1]; let i = 0; while (i < s.length - 2 && d > s[i + 1]) i++; const t = clamp((d - s[i]) / (s[i + 1] - s[i] || 1)); return [g * lerp(H[i][0], H[i + 1][0], t), lerp(H[i][1], H[i + 1][1], t), i]; };
    // a slanted front slides every point along the hull: find the station that ends up at zz
    const real = (zz, th) => { let u = zz, q = pt(u, th); if (shearF) for (let j = 0; j < 7; j++) { const A = (q[1] - (shearF.y ?? 0)) * (shearF.k ?? 0) + (Math.abs(q[0]) - (shearF.x ?? 0)) * (shearF.kx ?? 0), n = clamp(u + (zz - u - A * (1 - clamp((u - z0) / (shearF.len ?? 1)))) * 0.8, z0, z1); if (Math.abs(n - u) < 4e-4) break; u = n; q = pt(u, th); } return [q[0], q[1], q[2], u]; };
    const skin = (zz, th, out = 0) => { const q = real(zz, th); if (!out) return [q[0], q[1], zz]; const { H } = half(q[3]), a = H[q[2]], b = H[q[2] + 1], g = Math.sign(th) || 1, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (g * (b[1] - a[1]) * out) / l, q[1] + ((b[0] - a[0]) * out) / l, zz]; };
    const seek = (zz, a, b, ok) => { for (let k = 0; k < 30; k++) { const c = (a + b) / 2; if (ok(real(zz, c))) a = c; else b = c; } return (a + b) / 2; };
    return { f: (zz) => { const [hw, top, bot] = lim(zz); return [hw, top, bot, (top + bot) / 2, 2, 2, 0]; }, rings, z, skin, atY: (zz, y) => seek(zz, 0, Math.PI, (q) => q[1] > y), under: (zz, x) => Math.sign(x || 1) * seek(zz, half(zz).w, Math.PI, (q) => q[0] > Math.abs(x)), over: (zz, x) => Math.sign(x || 1) * seek(zz, 0, half(zz).w, (q) => q[0] < Math.abs(x)) };
  }
  /** A panel edge across the hull; with d > 0 it runs in teeth, as on aircraft that hide from radar. */
  saw(v, z, a, b, d = 0, w = 0.018) { const pts = [[z, a]]; if (d) { const k = Math.max(2, 2 * Math.round((b - a) / 0.7)); for (let i = 1; i < k; i++) pts.push([z + (i % 2 ? d : 0), lerp(a, b, i / k)]); } pts.push([z, b]); this.line(v, pts, w); }

  /** A piece of a hull's skin as a thin plate. L: what loft() gave back; range(z): the two angles from the top it runs between. */
  patch(L, z0, z1, range, { m = MAT.paint, th = 0.045, out = 0.003, n = 12, dz = 0.3, crease = 40, rake = 0 } = {}) {
    const K = Math.max(1, Math.ceil(((z1 - z0) / dz) * this.q)), N = Math.max(2, Math.round(n * this.q)), rs = [];
    for (let i = 0; i <= K; i++) { const z = lerp(z0, z1, i / K), [a, b] = range(z), o = [], q = []; for (let j = 0; j <= N; j++) { const t = lerp(a, b, j / N), zz = typeof rake === 'function' ? rake(t) + z : z + rake * (L.skin(z, t)[1] - L.skin(z, 0)[1]); o.push(L.skin(zz, t, out)); q.push(L.skin(zz, t, out - th)); } rs.push([...o, ...q.reverse()]); }
    this.rings(rs, { m, crease, capF: true, capB: true, band: true });
  }

  /**
   * Flight-deck windows. The hull above its `cut` becomes glass, except where solid patches cover it:
   * solid: [z0, z1, t0, t1], posts: [z, width, rake, t0, t1]; t runs from -1 at the left sill over the top to 1.
   * lean: [z, t, z, t, width] is a pair of posts, left and right, straight from one point of the skin to another.
   */
  glazing(L, { z0, z1, sill, solid = [], posts = [], lean = [], m = MAT.paint, n = 30, dz = 0.2, th = 0.05 }) {
    const y = pchip(sill.length > 1 ? sill : [sill[0], [sill[0][0] + 1, sill[0][1]]]), lim = (z) => L.atY(z, y(z)[0]), N = Math.max(8, Math.round(n * this.q)), K = Math.max(3, Math.ceil(((z1 - z0) / dz) * this.q)), rs = [];
    for (let i = 0; i <= K; i++) { const z = lerp(z0, z1, i / K), a = lim(z), r = []; for (let j = 0; j <= N; j++) r.push(L.skin(z, lerp(-a, a, j / N), -0.02)); rs.push(r); }
    this.rings(rs, { m: MAT.lens, crease: 80, open: true, glass: true });
    for (const [a, b, t0, t1, mm] of solid) this.patch(L, a, b, (z) => [lim(z) * t0, lim(z) * t1], { m: mm ?? m, th, n: Math.max(2, Math.round((t1 - t0) * 14)), dz: 0.25 });
    for (const [za, ta, zb, tb, w] of lean) for (const s of [-1, 1]) { const a = lim(za) * ta, b = lim(zb) * tb; this.patch(L, -w / 2, w / 2, () => (s > 0 ? [b, a] : [-a, -b]), { m, th, n: Math.max(3, Math.round(Math.abs(ta - tb) * 14)), dz: 1, rake: (t) => lerp(zb, za, (Math.abs(t) - b) / (a - b)) }); }
    for (const [z, w, rake = 0, t0 = -1, t1 = 1] of posts) this.patch(L, z - w / 2, z + w / 2, (q) => [lim(q) * t0, lim(q) * t1], { m, th, n: Math.max(3, Math.round((t1 - t0) * 14)), dz: 1, rake });
  }

  /**
   * Bomb bay: a box inside the hull. The paint shader cuts the skin away under it while the doors are open.
   * x0 = -x1 for one on the middle line, else it is mirrored. Doors follow the hull L and swing out by `open`.
   */
  bay(name, L, { z0, z1, x0, x1, roof, y, cham = 0, open = 88, kind = 'bay', leaves = true, th = 0.05, out = 0.012, m = tint(MAT.gear, '#aab5a6', 0.62) }) {
    const mid = x0 < 0; if (this.side > 0) this.hole([z0, z1, x0, x1], kind, false, roof - cham); if (this.lod) return;
    const e = 0.02, A = [x0 - e, z0 - e], B = [x1 + e, z1 + e], hy = (x, z) => L.skin(z, L.under(z, x))[1] + 0.02, q = (a, b, c, d, mm = m) => this.add([...a, ...b, ...c, ...d], [0, 1, 2, 0, 2, 3], mm, { crease: 10 });
    const edge = (x, z) => (typeof y === 'function' ? y(z) : y), top = (x) => roof - Math.max(0, (mid ? Math.abs(x) : x) - (x1 - cham)); // cham: the outer edge of the roof slopes down by this much, for thin shoulders
    // each wall ends on the skin, so nothing sticks out of a closed belly and no light shows past an open door
    const wall = (x, z, u, w) => { const N = Math.max(cham ? 8 : 4, Math.ceil(Math.hypot(u - x, w - z) / 0.45)), pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = lerp(x, u, i / N), b = lerp(z, w, i / N); pos.push(a, edge(a, b) ?? Math.min(top(a) - 0.02, hy(a, b)), b, a, top(a), b); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); } this.add(pos, idx, m, { crease: 10 }); };
    { const xs = cham ? [A[0], ...(mid ? [-(x1 - cham)] : []), x1 - cham, B[0]] : [A[0], B[0]]; for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], b = xs[i]; q([a, top(a), A[1]], [b, top(b), A[1]], [b, top(b), B[1]], [a, top(a), B[1]]); } } wall(A[0], A[1], A[0], B[1]); wall(B[0], B[1], B[0], A[1]); wall(B[0], A[1], A[0], A[1]); wall(A[0], B[1], B[0], B[1]);
    for (let z = z0 + 0.6; z < z1 - 0.3; z += 0.75) { const rib = tint(m, '#8d988a'), xe = x1 - cham, xi = mid ? -xe : x0; this.box([(xi + xe) / 2, roof - 0.05, z], [xe - xi, 0.09, 0.07], rib); if (cham) for (const g of mid ? [1, -1] : [1]) this.rod([g * xe, roof - 0.05, z], [g * x1, roof - cham - 0.05, z], 0.04, 0.04, rib, 4); for (const x of [x0 + 0.03, x1 - 0.03]) { const b = edge(x, z) ?? hy(x, z) + 0.06, t = top(x); if (t - b > 0.02) this.box([x, (t + b) / 2, z], [0.07, t - b, 0.06], rib); } } for (const x of [0.2, 0.42, 0.7]) this.tube([[lerp(x0, x1, x), roof - 0.1, z0 + 0.05], [lerp(x0, x1, x), roof - 0.1, z1 - 0.05]], 0.022, tint(MAT.steel, x > 0.5 ? '#c9c2a2' : '#8f979b'), 6);
    if (!leaves) return;
    const c = (x0 + x1) / 2, leaf = (nm, a, b, w) => {
      const g = L.skin(z0 + 0.02, L.under(z0 + 0.02, a), out), k = L.skin(z1 - 0.02, L.under(z1 - 0.02, a), out);
      this.node(nm, { pivot: g, axis: k.map((v, i) => (v - g[i]) * w), ao: false }); this.nodes[nm].bay = true; this.nodes[nm].open = open;
      this.in(nm, () => this.patch(L, z0 + 0.015, z1 - 0.015, (z) => { const p = L.under(z, a), r = L.under(z, b); return [Math.min(p, r), Math.max(p, r)]; }, { m: { ...MAT.paint, e: 8 }, th, out, n: 7, dz: 1.2 }));
    };
    if (mid) { leaf(`${name}R`, x1, 0.004, 1); leaf(`${name}L`, x0, -0.004, -1); } else { const S = this.side > 0 ? 'R' : 'L'; leaf(`${name}A${S}`, x1, c + 0.004, 1); leaf(`${name}B${S}`, x0, c - 0.004, -1); }
  }

  /** Skins a list of closed rings (front to back). */
  rings(rings, { m = MAT.paint, crease = 40, capF = false, capB = false, col = null, inside = false, glass = false, open = false, noz = null, band = false, facet = false, group = null } = {}) { // group(i, j): faces of different groups never share their shading
    const n = rings[0].length, pos = [], idx = [], c = col ? [] : null, w = noz ? [] : null, grp = group ? [] : null;
    rings.forEach((r, i) => { for (const p of r) { pos.push(p[0], p[1], p[2]); if (c) c.push(...col(p, i, rings.length)); if (w) w.push(noz.w(i, rings.length)); } });
    const lim = open ? n - 1 : n;
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < lim; j++) {
      const a = i * n + j, b = i * n + ((j + 1) % n), d = a + n, e = b + n;
      if (inside) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e); if (grp) { const g = group(i, j); grp.push(g, g); }
    }
    const cap = (i, flip) => {
      const r = rings[i], k = pos.length / 3; let x = 0, y = 0, z = 0;
      if (band) { // an arch: out along one edge, back along the other. Its end is the strip between them, not what it spans
        for (const p of r) { pos.push(p[0], p[1], p[2]); if (c) c.push(...col(p, i, rings.length)); if (w) w.push(noz.w(i, rings.length)); }
        for (let j = 0; j < n / 2 - 1; j++) { const a = k + j, b = a + 1, d = k + n - 1 - j, e = d - 1; if (flip) idx.push(e, b, a, d, e, a); else idx.push(a, b, e, a, e, d); } return;
      }
      for (const p of r) { x += p[0] / n; y += p[1] / n; z += p[2] / n; pos.push(p[0], p[1], p[2]); if (c) c.push(...col(p, i, rings.length)); if (w) w.push(noz.w(i, rings.length)); }
      pos.push(x, y, z); if (c) c.push(...col([x, y, z], i, rings.length)); if (w) w.push(noz.w(i, rings.length));
      for (let j = 0; j < n; j++) { const a = k + j, b = k + ((j + 1) % n); if (flip) idx.push(k + n, b, a); else idx.push(k + n, a, b); }
    };
    if (capF) cap(0, inside); if (capB) cap(rings.length - 1, !inside); if (grp) while (grp.length < idx.length / 3) grp.push(0);
    this.add(pos, idx, m, { crease, col: c, glass, noz: noz ? { c: noz.c, w } : null, facet, grp });
  }

  /** Intake: rolls the front ring inwards into a duct that ends in a fan face. */
  mouth(ring, { th = 0.035, depth = 2.6, r = 0.42, to = null, m = MAT.duct, fan = true, lead = 0.0, round = 0.02, cut = 0.3 } = {}) {
    const n = ring.length; let cx = 0, cy = 0;
    for (const p of ring) { cx += p[0] / n; cy += p[1] / n; }
    // the plane of the opening, z = A.t + kx (x - A.a) + k (y - A.b): the lip is rolled along it, however far it is raked
    const fit = (g, h) => { let a = 0, b = 0, c = 0, d = 0, e = 0, w = 0, q = 0, t = 0; ring.forEach((p, i) => { const o = ring[(i + 1) % n], l = Math.hypot(o[0] - p[0], o[1] - p[1]); const G = (g(p) + g(o)) / 2, H = (h(p) + h(o)) / 2, Z = (p[2] + o[2]) / 2; w += l; a += l * G; b += l * H; t += l * Z; c += l * G * G; d += l * G * H; e += l * H * H; q += l * G * Z; }); return { w, a: a / w, b: b / w, t: t / w, c: c / w - (a / w) ** 2, d: d / w - (a * b) / (w * w), e: e / w - (b / w) ** 2, q: q / w - (a * t) / (w * w) }; };
    const A = fit((p) => p[0], (p) => p[1]), B = fit((p) => p[1], (p) => p[0]), D = A.c * A.e - A.d * A.d || 1, kx = (A.q * A.e - B.q * A.d) / D, ky = (B.q * A.c - A.q * A.d) / D;
    const inset = (d, dz) => ring.map((p) => {
      const x = p[0] - cx, y = p[1] - cy, l = Math.hypot(x, y) || 1, k = Math.max(0.02, 1 - d / l);
      return [cx + x * k, cy + y * k, p[2] + dz + (k - 1) * (kx * x + ky * y)];
    });
    const lip = [ring, inset(th * 0.15, -round * 0.8), inset(th * 0.5, -round), inset(th, -round * 0.4), inset(th * 1.15, 0.05)];
    this.rings(lip, { m: MAT.paint, crease: 80, inside: true });
    const tc = to ?? [cx, cy], K = this.lod ? 3 : 8, duct = [];
    let zEnd = 0; for (const p of ring) zEnd = Math.max(zEnd, p[2]);
    zEnd += depth;
    const start = inset(th * 1.15, 0.05);
    if (this.side > 0 && !this.lod) { // the space inside, so that nothing else of the airframe shows in it
      const Y = ring.map((p) => p[1]), y0 = Math.min(...Y), y1 = Math.max(...Y);
      const my = (y0 + y1) / 2, hh = (y1 - y0) / 2, sk = Math.abs(A.d / A.e) < 0.03 ? 0 : A.d / A.e, ux = (p) => p[0] - sk * (p[1] - my), U = ring.map(ux), u0 = Math.min(...U), u1 = Math.max(...U), mx = (u0 + u1) / 2, hw = (u1 - u0) / 2;
      let u = 0, v = 0; for (const p of ring) { const a = Math.abs(ux(p) - mx) / hw, b = Math.abs(p[1] - my) / hh; if (Math.min(a, b) > Math.min(u, v)) { u = a; v = b; } }
      let n = 2; while (n < 12 && u ** n + v ** n > 1) n += 0.1;
      (this.anchors.ducts ||= []).push({ p: [mx, my, A.t + (mx - A.a) * kx + (my - A.b) * ky], k: ky, kx, sk, h: [hw - th * 1.65, hh - th * 1.65], n, to: [tc[0], tc[1], zEnd], r: r * 0.96, cut });
    }
    for (let i = 0; i <= K; i++) {
      const t = i / K, e = t * t * (3 - 2 * t);
      duct.push(start.map((p) => {
        const a = Math.atan2(p[0] - cx, p[1] - cy);
        const q = [tc[0] + Math.sin(a) * r, tc[1] + Math.cos(a) * r];
        return [lerp(p[0], q[0], e), lerp(p[1], q[1], e), lerp(p[2], zEnd, t) + lead * 0];
      }));
    }
    duct.push(duct[K].map((p) => [p[0], p[1], p[2] + 0.12])); // casing round the fan
    const base = m.c;
    this.rings(duct, { m, inside: true, crease: 60, col: (p, i) => { const t = Math.min(1, i / K), k = Math.pow(1 - t, 2.2) * 0.75 + 0.012; return [base[0] * k, base[1] * k, base[2] * k]; } });
    if (fan) this.fan([tc[0], tc[1], zEnd - 0.02], r); else this.disc([tc[0], tc[1], zEnd + 0.09], r * 1.05, { ...MAT.dark, e: 9 });
  }

  fan([x, y, z], r, blades = 26) {
    this.disc([x, y, z + 0.1], r * 1.05, { ...MAT.dark, e: 9 });
    if (this.lod) return;
    const pos = [], idx = [];
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * TAU, w = 0.11, k = pos.length / 3;
      for (const [rr, dd, zz] of [[0.28, -w, 0], [0.28, w, 0.06], [1, -w * 0.62, 0.01], [1, w * 0.62, 0.05]]) pos.push(x + Math.sin(a + dd) * r * rr, y + Math.cos(a + dd) * r * rr, z + zz);
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    this.add(pos, idx, { ...tint(MAT.steel, '#3c4043', 0.45, 0.7), e: 9 });
    this.rev([[-0.22, 0.001], [-0.17, 0.09], [-0.08, 0.2], [0.02, 0.29]].map(([a, b]) => [a * r * 1.6, b * r]), { at: [x, y, z], m: { ...tint(MAT.steel, '#2b2e30', 0.5, 0.5), e: 9 }, seg: 18 });
  }

  // ---- wings and fins --------------------------------------------------------
  /**
   * Lifting surface through stations {x,y,z,c,t} (leading-edge point, chord,
   * thickness ratio), root to tip. `dev` cuts out moving surfaces:
   * {n: node name, a, b: span range, h, h2: hinge as chord fraction, le: true for leading edge}
   */
  wing(st, o = {}) {
    const { dev = [], m = MAT.paint, foilA = 0.56, foilB = 0.94, parent = this.cur.name, span = null, sub = 1, ribs = true, rootCap = false, colTip = null, lineV = null } = o;
    const axis = span ?? (Math.abs(st[st.length - 1].x - st[0].x) >= Math.abs(st[st.length - 1].y - st[0].y) ? 'x' : 'y');
    const sg = st[st.length - 1][axis] >= st[0][axis] ? 1 : -1; // surfaces may run downwards or inwards
    const key = (s) => s[axis] * sg;
    const dir = [];
    for (let i = 0; i < st.length - 1; i++) { const dx = st[i + 1].x - st[i].x, dy = st[i + 1].y - st[i].y, l = Math.hypot(dx, dy) || 1; dir.push([dx / l, dy / l]); }
    const at = (s) => {
      let i = 0; while (i < st.length - 2 && s > key(st[i + 1]) + 1e-6) i++;
      const a = st[i], b = st[i + 1], t = clamp((s - key(a)) / ((key(b) - key(a)) || 1));
      let d = dir[i];
      if (t < 1e-4 && i > 0) d = [(d[0] + dir[i - 1][0]) / 2, (d[1] + dir[i - 1][1]) / 2];
      if (t > 1 - 1e-4 && i < dir.length - 1) d = [(d[0] + dir[i + 1][0]) / 2, (d[1] + dir[i + 1][1]) / 2];
      const l = Math.hypot(...d) || 1;
      const v = (k, q = 0) => lerp(a[k] ?? q, b[k] ?? q, t);
      return { x: v('x'), y: v('y'), z: v('z'), c: v('c'), t: v('t', 0.05), tw: v('tw'), cam: v('cam'), n: [-d[1] / l, d[0] / l] };
    };
    const P = (S, f, up) => {
      const th = 0.5 * S.t * S.c * foil(f, foilA, foilB) * up + S.cam * S.c * 4 * f * (1 - f);
      const tw = (0.4 - f) * S.c * Math.tan(S.tw * DEG);
      return [S.x + S.n[0] * (th + tw), S.y + S.n[1] * (th + tw), S.z + f * S.c];
    };
    const chord = this.lod ? CHORD_LO : CHORD;
    const list = (a, b) => [a, ...chord.filter((c) => c > a + 0.012 && c < b - 0.012), b];
    // closed outline of the slice between chord fractions a..b
    const outline = (S, a, b, nose) => {
      const xs = list(a, b), r = [];
      for (const f of xs) r.push(P(S, f, 1));
      const end = xs.length - 1;
      for (let i = b >= 1 ? end - 1 : end; i >= 0; i--) { if (i === 0 && a <= 0) break; r.push(P(S, xs[i], -1)); }
      if (nose) { const q = P(S, nose > 0 ? a : b, 1), w = P(S, nose > 0 ? a : b, -1), th = Math.hypot(q[0] - w[0], q[1] - w[1]); const e = [(q[0] + w[0]) / 2, (q[1] + w[1]) / 2, q[2] - nose * th * 0.42]; if (nose > 0) r.push(e); else r.splice(xs.length, 0, e); }
      return r;
    };
    const breaks = new Set(st.map((s) => +key(s).toFixed(4)));
    for (const d of dev) if (sg < 0) [d.a, d.b] = [Math.min(d.a * sg, d.b * sg), Math.max(d.a * sg, d.b * sg)];
    for (const d of dev) { breaks.add(+d.a.toFixed(4)); breaks.add(+d.b.toFixed(4)); }
    const bs = [...breaks].sort((a, b) => a - b);
    // hinges are straight lines seen from above: the chord fraction that gives one
    const hinge = (d) => { const Z = (s, h) => { const S = at(s); return S.z + h * S.c; }, za = Z(d.a, d.h), zb = Z(d.b, d.h2 ?? d.h); return (s) => { const S = at(s); return clamp((lerp(za, zb, (s - d.a) / (d.b - d.a)) - S.z) / S.c, 0.01, 0.99); }; };
    const strip = (s0, s1, A, B, nose = 0) => { // A,B: chord fractions where the slice starts and ends, along the span
      const K = Math.max(1, Math.round(sub * this.q)), rs = [];
      for (let k = 0; k <= K; k++) { const s = lerp(s0, s1, k / K); rs.push(outline(at(s), A(s), B(s), nose)); }
      const n = Math.min(...rs.map((r) => r.length));
      if (rs.some((r) => r.length !== n)) return this.stripLoose(rs, m);
      const pos = [], idx = [];
      for (const r of rs) for (const p of r) pos.push(...p);
      for (let k = 0; k < K; k++) for (let j = 0; j < n; j++) { const a = k * n + j, b = k * n + ((j + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); }
      for (const [k, fl] of [[0, 1], [K, 0]]) { const base = pos.length / 3; for (const p of rs[k]) pos.push(...p); for (let j = 1; j < n - 1; j++) fl ? idx.push(base, base + j + 1, base + j) : idx.push(base, base + j, base + j + 1); }
      this.add(pos, idx, m, { crease: 38 });
    };
    for (let i = 0; i < bs.length - 1; i++) {
      const s0 = bs[i], s1 = bs[i + 1], mid = (s0 + s1) / 2;
      if (s1 - s0 < 1e-3) continue;
      let A = () => 0, B = () => 1;
      for (const d of dev) if (mid > d.a && mid < d.b) { if (d.le) A = hinge(d); else B = hinge(d); }
      strip(s0, s1, A, B);
    }
    for (const d of dev) {
      const gap = 0.012, s0 = d.a + 0.004, s1 = d.b - 0.004, h0 = d.h, h1 = d.h2 ?? d.h, S0 = at(d.a), S1 = at(d.b);
      const hp = (S, h) => { const u = P(S, h, 1), l = P(S, h, -1); return [(u[0] + l[0]) / 2, (u[1] + l[1]) / 2, (u[2] + l[2]) / 2]; };
      const p0 = hp(S0, h0), p1 = hp(S1, h1);
      const name = this.node(d.n, { parent, pivot: p0, axis: [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]] });
      this.in(name, () => {
        const cuts = [s0, ...st.map(key).filter((s) => s > s0 + 0.01 && s < s1 - 0.01), s1];
        for (let i = 0; i < cuts.length - 1; i++) {
          const h = hinge(d), g = (s) => gap / at(s).c;
          if (d.le) strip(cuts[i], cuts[i + 1], () => 0, (s) => h(s) - g(s), -1); else strip(cuts[i], cuts[i + 1], (s) => h(s) + g(s), () => 1, 1);
        }
      });
      if (!this.lod) {
        const views = lineV ?? (axis === 'x' ? ['T', 'B'] : ['S']), hh = (p) => (axis === 'x' ? p[0] : p[1]);
        for (const v of views) { this.line(v, [[p0[2], hh(p0)], [p1[2], hh(p1)]], 0.03, 1.5); for (const S of [S0, S1]) { const h = S === S0 ? h0 : h1; const a = P(S, d.le ? 0 : h, 1), b = P(S, d.le ? h : 1, 1); this.line(v, [[a[2], hh(a)], [b[2], hh(b)]], 0.024, 1.3); } }
      }
    }
    if (ribs && !this.lod) this.ribs(key(st[0]), key(st[st.length - 1]), at, P, axis, lineV);
    const slats = dev.filter((d) => d.le).map((d) => d.a), bare = slats.length ? Math.max(key(st[0]), Math.min(...slats) - 0.12) : key(st[0]); // with slats: worn only from where they begin, for further in the body covers it
    if (!this.lod) for (const v of lineV ?? (axis === 'x' ? ['T', 'B'] : ['S'])) for (const [c, w, a] of [[0, 0.17, 1], [1, 0.07, 0.6]]) { const e = []; for (let i = 0; i <= 12; i++) { const p = P(at(lerp(c ? key(st[0]) : bare, key(st[st.length - 1]), i / 12)), c, 1); e.push([p[2], axis === 'x' ? p[0] : p[1]]); } this.edge(v, e, w, a); }
    return { at, P };
  }

  stripLoose(rs, m) { // outlines with different point counts: resample to match
    const n = Math.max(...rs.map((r) => r.length));
    const fit = rs.map((r) => { const o = []; for (let i = 0; i < n; i++) { const t = (i / n) * r.length, a = Math.floor(t), u = t - a, p = r[a], q = r[(a + 1) % r.length]; o.push([lerp(p[0], q[0], u), lerp(p[1], q[1], u), lerp(p[2], q[2], u)]); } return o; });
    const pos = [], idx = [];
    for (const r of fit) for (const p of r) pos.push(...p);
    for (let k = 0; k < fit.length - 1; k++) for (let j = 0; j < n; j++) { const a = k * n + j, b = k * n + ((j + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); }
    this.add(pos, idx, m, { crease: 38 });
  }

  ribs(a, b, at, P, axis, lineV) {
    const views = lineV ?? (axis === 'x' ? ['T', 'B'] : ['S']), hh = (p) => (axis === 'x' ? p[0] : p[1]);
    if (Math.abs(b - a) < 0.35) return;
    const step = Math.max(0.42, Math.abs(b - a) / 8), stations = [];
    for (let s = a + step * 0.6; s < b - 0.1; s += step * (0.8 + 0.4 * (((s * 5.17) % 1 + 1) % 1))) stations.push(s);
    for (const v of views) {
      for (const s of stations) { const S = at(s); if (S.c < 0.3) continue; const p = P(S, 0.07, 1), q = P(S, 0.93, 1); this.line(v, [[p[2], hh(p)], [q[2], hh(q)]], 0.012, 0.7); }
      for (const f of [0.14, 0.36, 0.58]) {
        const pts = []; for (let i = 0; i <= 12; i++) { const S = at(lerp(a, b, 0.02 + 0.95 * (i / 12))), p = P(S, f, 1); pts.push([p[2], hh(p)]); }
        this.line(v, pts, 0.012, 0.75);
      }
      const all = [a, ...stations, b], fr = [0.07, 0.14, 0.36, 0.58, 0.8];
      for (let i = 0; i < all.length - 1; i++) for (let k = 0; k < fr.length - 1; k++) {
        const S0 = at(all[i]), S1 = at(all[i + 1]);
        const q = [P(S0, fr[k], 1), P(S0, fr[k + 1], 1), P(S1, fr[k + 1], 1), P(S1, fr[k], 1)].map((p) => [p[2], hh(p)]);
        const h = Math.sin((i * 12.9898 + k * 78.233 + a * 3.1 + (v === 'B' ? 5 : 0)) * 1.37) * 43758.5453, r = h - Math.floor(h);
        this.tintPanel(v, q, r);
      }
    }
  }

  // ---- primitives --------------------------------------------------------------
  /** Surface of revolution. profile [[along, radius], ...] about axis through `at`. */
  rev(profile, { at = [0, 0, 0], ax = 'z', seg = 20, m = MAT.paint, crease = 35, col = null, sx = 1, sy = 1, inside = false, noz = null } = {}) {
    const N = Math.max(6, Math.round(seg * (this.lod ? 0.5 : 1)));
    const rings = profile.map(([d, r]) => {
      const ring = [];
      for (let j = 0; j < N; j++) {
        const a = (j / N) * TAU, u = Math.sin(a) * r * sx, v = Math.cos(a) * r * sy;
        ring.push(ax === 'z' ? [at[0] + u, at[1] + v, at[2] + d] : ax === 'x' ? [at[0] + d, at[1] + v, at[2] - u] : [at[0] + u, at[1] + d, at[2] - v]);
      }
      return ring;
    });
    this.rings(rings, { m, crease, col, inside, noz });
  }

  /** Tapered rod between two points, with end caps. */
  rod(a, b, r0, r1 = r0, m = MAT.steel, seg = 10, caps = true) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), w = d.map((v) => v / l);
    if (l < 1e-5) return;
    const ref = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = [w[1] * ref[2] - w[2] * ref[1], w[2] * ref[0] - w[0] * ref[2], w[0] * ref[1] - w[1] * ref[0]];
    const ul = Math.hypot(...u); u = u.map((v) => v / ul);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const N = this.lod ? Math.max(4, seg >> 1) : seg, pos = [], idx = [];
    for (const [p, r] of [[a, r0], [b, r1]]) for (let j = 0; j < N; j++) { const t = (j / N) * TAU, c = Math.cos(t) * r, s = Math.sin(t) * r; pos.push(p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s); }
    for (let j = 0; j < N; j++) { const k = (j + 1) % N; idx.push(j, k, j + N, k, k + N, j + N); }
    if (caps) { const c0 = pos.length / 3; pos.push(...a, ...b); for (let j = 0; j < N; j++) { const k = (j + 1) % N; idx.push(c0, k, j, c0 + 1, j + N, k + N); } }
    this.add(pos, idx, m, { crease: 50 });
  }

  tube(path, r, m = MAT.steel, seg = 6) { for (let i = 0; i < path.length - 1; i++) this.rod(path[i], path[i + 1], r, r, m, seg, i === 0 || i === path.length - 2); }

  disc([x, y, z], r, m = MAT.dark, seg = 20, back = false, noz = false) {
    const pos = [x, y, z], idx = [];
    for (let j = 0; j < seg; j++) { const a = (j / seg) * TAU; pos.push(x + Math.sin(a) * r, y + Math.cos(a) * r, z); }
    for (let j = 0; j < seg; j++) { const a = 1 + j, b = 1 + ((j + 1) % seg); back ? idx.push(0, b, a) : idx.push(0, a, b); }
    this.add(pos, idx, m, noz ? { noz: { c: [x, y], w: [0.0006, ...Array(seg).fill(1)] } } : {});
  }

  ball(c, r, m = MAT.paint, seg = 14, s = [1, 1, 1]) {
    const pr = []; const K = Math.max(4, seg >> 1);
    for (let i = 0; i <= K; i++) { const a = (i / K) * Math.PI; pr.push([-Math.cos(a) * r * s[2], Math.max(1e-4, Math.sin(a) * r)]); }
    this.rev(pr, { at: c, m, seg, sx: s[0], sy: s[1], crease: 60 });
  }

  box(c, s, m = MAT.black, { rx = 0, ry = 0, rz = 0, taper = 1 } = {}) {
    const [w, h, d] = s.map((v) => v / 2), pos = [], e = new THREE.Euler(rx * DEG, ry * DEG, rz * DEG), v = new THREE.Vector3();
    for (const [x, y, z] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) {
      const k = y > 0 ? taper : 1; v.set(x * w * k, y * h, z * d * k).applyEuler(e); pos.push(c[0] + v.x, c[1] + v.y, c[2] + v.z);
    }
    this.add(pos, [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3], m, { crease: 20 });
  }

  /** Flat plate from a 3D outline, extruded by `th` along its normal. */
  plate(pts, th = 0.02, m = MAT.paint) {
    const n = pts.length, a = pts[0], b = pts[1], c = pts[n - 1];
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    let k = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...k) || 1; k = k.map((v) => (v / l) * th * 0.5);
    const pos = [], idx = [];
    for (const s of [1, -1]) for (const p of pts) pos.push(p[0] + k[0] * s, p[1] + k[1] * s, p[2] + k[2] * s);
    for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, n, n + i + 1, n + i);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, i + n, j, j, i + n, j + n); }
    this.add(pos, idx, m, { crease: 20 });
  }

  // ---- canopy and cockpit --------------------------------------------------------
  /** Glass bubble. Stations [z, halfWidth, top, base, n?]. frames: [{z, w, rake}] */
  canopy(st, { frames = [], rail = 0.05, m = null, node = null, frameMat = MAT.paint, dz = 0.16, n = 22, edge = null } = {}) {
    const f = pchip(st.map((s) => [s[0], s[1], s[2], s[3], s[4] ?? 2.1]));
    const N = Math.max(8, Math.round(n * this.q));
    const arch = (z, out = 0, rake = 0, M = N) => {
      const r = [];
      for (let j = 0; j <= M; j++) {
        const t = lerp(-Math.PI / 2, Math.PI / 2, j / M), s = Math.sin(t), c = Math.cos(t);
        let zz = z, p = null;
        for (let it = 0; it < (rake ? 3 : 1); it++) { const [hw, top, base, e] = f(zz); p = [(hw + out) * sup(s, 2 / e), base + (top - base + out) * sup(Math.max(0, c), 2 / e)]; zz = z + rake * (p[1] - f(z)[2]); }
        r.push([p[0], p[1], zz]);
      }
      return r;
    };
    const z0 = st[0][0], z1 = st[st.length - 1][0], K = Math.max(4, Math.ceil(((z1 - z0) / dz) * this.q)), rings = [];
    for (let i = 0; i <= K; i++) rings.push(arch(lerp(z0, z1, i / K)));
    const go = () => {
      this.rings(rings, { m: m ?? MAT.lens, crease: 80, open: true, glass: true });
      const strap = (a, b, th = 0.022, M = N, m = frameMat, d = 0.002) => { // raised strip between two arches
        const lo = arch(a.z, d, a.rake, M), hi = arch(b.z, d, b.rake, M), lo2 = arch(a.z, th, a.rake, M), hi2 = arch(b.z, th, b.rake, M);
        this.rings([lo, lo2, hi2, hi, lo], { m, crease: 30, open: true });
      };
      const hoops = (k, th, M, m, d) => { for (const q of frames) strap({ z: q.z - (q.w / 2) * k, rake: q.rake ?? 0 }, { z: q.z + (q.w / 2) * k, rake: q.rake ?? 0 }, th ?? q.th, M, m, d); };
      const mirrors = () => { for (const q of frames) if ((q.rake ?? 0) > 0.25) { const A = arch(q.z + q.w * 0.4, -0.055, q.rake, 24); for (const j of [8, 16]) { const c = A[j], s = Math.sign(c[0]), o = { ry: -s * 12, rz: -s * 14 }; this.box([c[0], c[1], c[2] + 0.02], [0.082, 0.036, 0.016], tint(MAT.black, '#2a2d30'), o); this.box([c[0], c[1] + 0.0065, c[2] + 0.0295], [0.074, 0.0155, 0.003], tint(MAT.black, '#86a7c4', 0.25), o); this.box([c[0], c[1] - 0.0085, c[2] + 0.0295], [0.074, 0.0145, 0.003], tint(MAT.black, '#59645c', 0.25), o); } } };
      // seen from the seat the hoops are drawn slimmer, as two eyes would see past them
      if (this.lod || !frames.length || node) hoops(1); else { this.node('hoopOut'); this.in('hoopOut', () => hoops(1)); this.node('hoopIn'); this.in('hoopIn', () => { hoops(0.26, 0.003, 64, tint(MAT.black, '#34383b', 0.7), -0.011); mirrors(); }); }
      if (rail) for (const s of [-1, 1]) {
        const R = []; for (let i = 0; i <= K; i++) { const z = lerp(z0, z1, i / K), [hw, , base] = f(z); const w = 0.014; R.push([[s * (hw - w), base - 0.03, z], [s * (hw + w), base - 0.03, z], [s * (hw + w), base + rail, z], [s * (hw - w * 0.6), base + rail, z]]); }
        this.rings(s > 0 ? R.map((r) => r.slice().reverse()) : R, { m: frameMat, crease: 30, capF: true, capB: true });
      }
    };
    if (node) this.in(node, go); else go();
    return f;
  }

  /** Seat, pilot, panel and head-up display. y is the sill height at z (pilot's hips). */
  cockpit({ z, y, w = 0.36, floor = -0.75, pilot = true, hud = true, panelZ = -0.78, seat = 'aces', teal = false, screens = 3, head = 0.36, coaming = 0.1, hood = 0.42, second = false, lim = null }) {
    if (this.lod > 0 && !pilot) return;
    // beside another seat: how wide something may be, and where its middle is, so that it stays inside the hull
    const off = Math.abs(this.dx ?? 0), S = (this.dx ?? 0) < 0 ? -1 : 1, fit = (q, zz, yy) => { if (!lim) return [q, 0]; const a = off - q, h = Math.max(0.04, (Math.min(off + q, lim(zz, yy)) - a) / 2); return [h, S * (a + h - off)]; };
    const tub = teal ? MAT.tubTeal : MAT.tub, by = y + floor;
    if (!this.lod) {
      // side consoles
      for (const s of [-1, 1]) { const cx = s * (w + 0.02 + (lim && s === S ? Math.min(0, lim(z - 0.69, y - 0.2) - off - w - 0.1) : 0)); this.box([cx, y - 0.32, z - 0.12], [0.16, 0.24, 1.15], tub); this.box([cx, y - 0.195, z - 0.2], [0.13, 0.02, 0.85], MAT.black); for (let i = 0; i < 4; i++) this.box([cx, y - 0.18, z - 0.5 + i * 0.2], [0.09, 0.018, 0.1], tint(MAT.black, '#2b2e31')); }
      // instrument panel and coaming
      const pz = z + panelZ;
      const [ph, pc] = fit(w * 0.875, pz - 0.05, y + 0.05); this.box([pc, y - 0.2, pz], [ph * 2, 0.5, 0.05], tint(MAT.black, teal ? '#2f5452' : '#1a1c1e'), { rx: -12 });
      const sw = Math.min(0.3, (ph * 1.83) / Math.max(1, screens));
      for (let i = 0; i < screens; i++) this.box([pc + (i - (screens - 1) / 2) * sw, y - 0.12, pz + 0.035], [sw * 0.82, sw * 0.82, 0.02], MAT.screen, { rx: -12 });
      const lip = y + coaming * 0.93, cm = tint(MAT.black, '#212427', 0.94); this.loft([[pz - hood, w * 0.7, y + coaming * 0.55, y - 0.12, null, 2.4], [pz - 0.1 * (hood / 0.42), w * 0.92, y + coaming, y + coaming * 0.3, null, 2.6], [pz + 0.06, w * 1.02, y + coaming * 0.985, lip - 0.05, null, 2.8], [pz + 0.125, w * 1.04, lip, lip - 0.022, null, 2.8]].map((s) => { const [h, c] = fit(s[1], s[0], s[2]), o = [s[0], h, s[2], s[3], undefined, s[5]]; if (lim) { o[6] = undefined; o[7] = c; } return o; }), { m: cm, capB: true, lines: false, dz: 0.07, n: 22 });
      if (!second) this.anchors.panel = [{ p: [(this.dx ?? 0) + pc, y, pz], w: ph * 2.423, h: Math.max(0.005, coaming * 0.93 - 0.06) }];
      if (hud) {
        this.box([0, y + coaming + 0.02, pz - 0.06], [0.16, 0.07, 0.24], MAT.black);
        for (const s of [-1, 1]) this.plate([[s * 0.085, y + coaming + 0.03, pz - 0.02], [s * 0.085, y + coaming + 0.03, pz + 0.03], [s * 0.085, y + coaming + 0.24, pz - 0.05], [s * 0.085, y + coaming + 0.24, pz - 0.09]], 0.008, MAT.black);
        const g = [[-0.085, y + coaming + 0.05, pz + 0.02], [0.085, y + coaming + 0.05, pz + 0.02], [0.085, y + coaming + 0.26, pz - 0.08], [-0.085, y + coaming + 0.26, pz - 0.08]];
        this.add(g.flat(), [0, 1, 2, 0, 2, 3], tint(MAT.lens, '#2a4636'), { glass: true });
      }
      const grip = () => { this.rod([0, by + 0.1, z - 0.42], [0, y - 0.34, z - 0.38], 0.018, 0.016, MAT.black, 10); this.loft([[z - 0.415, 0.012, y - 0.2, y - 0.33], [z - 0.385, 0.026, y - 0.185, y - 0.35], [z - 0.35, 0.02, y - 0.2, y - 0.345]], { m: tint(MAT.black, '#26292b', 0.8), capF: true, capB: true, lines: false, n: 9, dz: 0.03 }); this.ball([0.012, y - 0.182, z - 0.375], 0.0085, tint(MAT.black, '#b9301c', 0.5), 8); this.ball([-0.012, y - 0.184, z - 0.365], 0.0075, tint(MAT.black, '#c9cdca', 0.5), 8); };
      if (second) grip(); else { this.node('stick', { pivot: [0, by + 0.1, z - 0.42] }); this.in('stick', grip); this.node('throt', { pivot: [-(w - 0.02), y - 0.3, z - 0.24] }); this.in('throt', () => { for (const q of [0, 0.035]) this.rod([-(w - 0.02) + q, y - 0.3, z - 0.24], [-(w - 0.02) + q, y - 0.13, z - 0.24], 0.008, 0.008, MAT.steel, 6); this.box([-(w - 0.0375), y - 0.12, z - 0.245], [0.085, 0.045, 0.06], tint(MAT.black, '#26292b', 0.8)); }); }
    }
    // ejection seat
    const rec = 0.32; // recline per metre
    this.box([0, y - 0.42, z - 0.05], [w * 1.2, 0.16, 0.5], MAT.seat);
    this.box([0, y - 0.32, z - 0.05], [w * 1.05, 0.06, 0.44], MAT.cushion);
    this.box([0, y - 0.05, z + 0.27], [w * 1.2, 0.8, 0.14], MAT.seat, { rx: 16 });
    this.box([0, y + head - 0.02, z + 0.4], [w * 0.95, 0.26, 0.15], MAT.seat, { rx: 12 });
    this.detail(() => {
      this.box([0, y + head, z + 0.31], [w * 0.62, 0.18, 0.05], tint(MAT.cushion, seat === 'k36' ? '#5c3a24' : '#3b3d33'), { rx: 12 });
      for (const s of [-1, 1]) this.rod([s * w * 0.4, by + 0.1, z + 0.28], [s * w * 0.4, y + head + 0.12, z + 0.47], 0.022, 0.022, MAT.steel, 6);
      const h = seat === 'mb' ? [[-0.08, y + head + 0.13, z + 0.36], [-0.05, y + head + 0.18, z + 0.33], [0.05, y + head + 0.18, z + 0.33], [0.08, y + head + 0.13, z + 0.36]] : [[-0.07, y - 0.3, z - 0.3], [0, y - 0.24, z - 0.33], [0.07, y - 0.3, z - 0.3]];
      this.tube(h, 0.012, tint(MAT.black, '#e0b400', 0.5), 6);
    });
    if (pilot) { const nm = second ? 'pilot2' : 'pilot'; this.node(nm); this.in(nm, () => this.pilot([0, y, z], w, head, rec)); }
    if (!second) this.anchors.eye = [this.dx ?? 0, y + head + 0.02, z + 0.1];
  }

  pilot([x, y, z], w, head) {
    // torso, shoulders, arms, legs
    this.loft([[z - 0.02, 0.1, y - 0.08, y - 0.26], [z + 0.08, 0.18, y + 0.12, y - 0.3], [z + 0.2, 0.2, y + 0.17, y - 0.28], [z + 0.3, 0.15, y + 0.12, y - 0.2]], { m: MAT.suit, capF: true, capB: true, lines: false, n: 9, dz: 0.1 });
    this.detail(() => {
      this.box([x, y - 0.02, z + 0.02], [0.24, 0.24, 0.1], tint(MAT.suit, '#3d4236'), { rx: 14 });
      for (const s of [-1, 1]) {
        this.rod([s * 0.2, y + 0.1, z + 0.18], [s * 0.26, y - 0.14, z - 0.02], 0.055, 0.045, MAT.suit, 8);
        this.rod([s * 0.26, y - 0.14, z - 0.02], [s * (s > 0 ? 0.06 : 0.24), y - 0.22, z - 0.34], 0.045, 0.036, MAT.suit, 8);
        this.ball([s * (s > 0 ? 0.05 : 0.24), y - 0.23, z - 0.38], 0.045, MAT.black, 8);
        this.rod([s * 0.1, y - 0.26, z - 0.02], [s * 0.15, y - 0.24, z - 0.44], 0.075, 0.06, MAT.suit, 8);
        this.rod([s * 0.09, y + 0.16, z + 0.2], [s * 0.07, y - 0.2, z + 0.02], 0.018, 0.018, tint(MAT.black, '#2b2d28'), 6);
      }
    });
    const hy = y + head, hz = z + 0.17;
    this.ball([x, hy, hz], 0.132, MAT.helmet, 18, [0.95, 1, 1.08]);
    { // the visor: a shell just off the helmet from temple to temple, its rim turned in
      const A = this.lod ? 6 : 18, E = this.lod ? 2 : 6, pos = [], idx = [], W = A + 3, at = (i, j) => { const u = clamp((i - 1) / A) * 2 - 1, v = clamp((j - 1) / E), k = i < 1 || i > A + 1 || j < 1 || j > E + 1 ? 0.97 : 1.035, a = u * 1.36, e = lerp(-0.42 + 0.3 * u * u, 0.5 - 0.14 * u * u, v), r = 0.132 * k; return [x + Math.sin(a) * Math.cos(e) * r * 0.95, hy + 0.004 + Math.sin(e) * r, hz - Math.cos(a) * Math.cos(e) * r * 1.08]; };
      for (let j = 0; j <= E + 2; j++) for (let i = 0; i <= A + 2; i++) { pos.push(...at(i, j)); if (i && j) { const q = j * W + i; idx.push(q - W - 1, q - 1, q - W, q - W, q - 1, q); } }
      this.add(pos, idx, MAT.visor, { crease: 40 });
    }
    this.detail(() => { this.ball([x, hy - 0.085, hz - 0.11], 0.055, tint(MAT.rubber, '#2f3331'), 10, [1, 1, 1.2]); this.tube([[x, hy - 0.12, hz - 0.15], [x + 0.03, hy - 0.24, hz - 0.12], [x + 0.1, hy - 0.36, hz - 0.02]], 0.02, MAT.rubber, 6); });
  }

  // ---- engine nozzles -----------------------------------------------------------
  /** Variable nozzle: r0 at the body, r1 at the exit when closed; opens by `open` in reheat. */
  nozzle({ x = 0, y = 0, z, r0, r1, len, petals = 16, m = MAT.petal, node = null, open = 0.28, inner = 1.4, ridge = 0.014, step = 0, tvc = null, under = false }) {
    const N = petals * (this.lod ? 1 : 3), c = [x, y];
    const go = () => {
      const ring = (d, r, rid, off = 0) => { const o = []; for (let j = 0; j < N; j++) { const a = ((j + off) / N) * TAU, k = this.lod ? 0 : j % 3 === 0 ? -rid : rid * 0.35; o.push([x + Math.sin(a) * (r + k), y + Math.cos(a) * (r + k), z + d]); } return o; };
      const prof = [[0, r0, 0], [len * 0.12, r0 * 1.004, ridge * 0.6], [len * 0.45, lerp(r0, r1, 0.36), ridge], [len * 0.8, lerp(r0, r1, 0.77), ridge], [len, r1, ridge * 0.7]];
      const w = (i) => [0, 0.05, 0.42, 0.78, 1][i];
      this.rings(prof.map(([d, r, k]) => ring(d, r, k)), {
        m, crease: 24, noz: { c, w },
        col: (p, i) => { void p; const v = i === 4 ? 0.8 : 1; return [m.c[0] * v, m.c[1] * v * 0.985, m.c[2] * v * 0.965]; },
      });
      const th = 0.02, inr = [[len, r1, 1], [len - 0.01, r1 - th, 1], [len * 0.55, lerp(r0, r1, 0.75) - th * 2, 0.6], [len * 0.18, r1 * 0.8, 0.18], [-len * 0.25, r0 * 0.84, 0], [-inner, r0 * 0.8, 0]];
      this.rings(inr.map(([d, r]) => ring(d, r, d > len * 0.4 ? ridge * 0.5 : 0)), { m: { ...MAT.hot, e: 7 }, inside: false, crease: 30, noz: { c, w: (i) => inr[i][2] }, col: (p, i) => { void p; const k = [0.09, 0.32, 0.27, 0.16, 0.06, 0.02][i]; return [k, k * 0.93, k * 0.84]; } });
      // flame holder and turbine face
      const fz = z - inner + 0.02, R = r0 * 0.8;
      this.disc([x, y, fz], R, MAT.hot, 24, true, true);
      this.detail(() => {
        for (const k of [0.38, 0.66]) this.rev([[0, R * k], [0.05, R * k + 0.02], [0.05, R * k - 0.02], [0, R * k]], { at: [x, y, fz + 0.22], m: tint(MAT.hot, '#3a302a'), seg: 24 });
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.rod([x + Math.sin(a) * R * 0.2, y + Math.cos(a) * R * 0.2, fz + 0.2], [x + Math.sin(a) * R * 0.98, y + Math.cos(a) * R * 0.98, fz + 0.2], 0.012, 0.012, tint(MAT.hot, '#3a302a'), 4, false); }
        this.rev([[0, R * 0.22], [0.2, R * 0.17], [0.34, 0.01]], { at: [x, y, fz], m: tint(MAT.hot, '#2c2521'), seg: 16 });
      });
    };
    const s = this.side;
    if (node) { this.node(node, { pivot: [x, y, z], axis: tvc ?? [1, 0, 0] }); this.in(node, go); } else go();
    (this.anchors.exhaust ||= []).push({ p: [x * s, y, z + len], r: r1, r0, len, petals, open, under, node: node ?? 'hull' });
  }

  /** Propeller with its slice of the spinner. hub: [[z, radius], ...] about the shaft; spin 1 or -1. */
  prop(name, { x, y, z, r, n = 4, c = 0.4, hub, bz = (hub[0][0] + hub[hub.length - 1][0]) / 2, root = 0.3, spin = 1, m = tint(MAT.gear, '#8f9496', 0.4, 0.3), tipc = '#c9a326' }) {
    this.node(name, { pivot: [x, y, z], axis: [0, 0, 1], ao: false }); this.nodes[name].hidden = false;
    this.in(name, () => {
      this.rev(hub, { at: [x, y, z], m: MAT.paint, seg: this.lod ? 12 : 22 });
      const R = [root, 0.2, 0.36, 0.55, 0.74, 0.9, 0.975, 1].map((v, i) => (i ? v * r : v)), C = [0.42, 0.72, 0.98, 1, 0.94, 0.8, 0.62, 0.3], T = [0.16, 0.09, 0.05, 0.035, 0.026, 0.02, 0.018, 0.016], B = [68, 60, 50, 42, 36, 32, 30, 30];
      for (let b = 0; b < n; b++) {
        const a = (b / n) * TAU, rs = [], sa = Math.sin(a), ca = Math.cos(a), far = !!this.lod;
        R.forEach((q, i) => { if (far && i % 2 && i < 7) return; const k = B[i] * DEG, cx = Math.cos(k) * c * C[i] * 0.5, cz = Math.sin(k) * c * C[i] * 0.5 * spin, tx = -Math.sin(k) * c * T[i] * spin, tz = Math.cos(k) * c * T[i], ring = []; for (const [u, v] of far ? [[-1, 0], [0, 1], [1, 0], [0, -1]] : [[-1, 0], [-0.55, 0.75], [0, 1], [0.6, 0.6], [1, 0], [0.6, -0.6], [0, -1], [-0.55, -0.75]]) { const t = u * cx + v * tx, w = u * cz + v * tz; ring.push([x + sa * q + ca * t, y + ca * q - sa * t, z + bz + w]); } rs.push(ring); });
        if (far) { this.rings(rs, { m, crease: 50, capB: true, inside: spin < 0 }); continue; }
        this.rings(rs.slice(0, 7), { m, crease: 50, inside: spin < 0 }); this.rings(rs.slice(6), { m: tint(m, tipc), crease: 50, capB: true, inside: spin < 0 });
      }
    });
    this.anchor('props', { p: [x, y, z + bz], r, root, n, spin: spin * this.side, name });
  }

  // ---- landing gear --------------------------------------------------------------
  wheel([x, y, z], r, w, { m = MAT.rubber, hub = MAT.hub } = {}) {
    const a = w / 2;
    this.rev([[-a, r * 0.52], [-a, r * 0.72], [-a * 0.96, r * 0.86], [-a * 0.7, r * 0.97], [-a * 0.3, r], [a * 0.3, r], [a * 0.7, r * 0.97], [a * 0.96, r * 0.86], [a, r * 0.72], [a, r * 0.52]], { at: [x, y, z], ax: 'x', m, seg: 26, crease: 30 });
    for (const s of [-1, 1]) this.rev(s > 0 ? [[a * 0.96, r * 0.54], [a * 0.7, r * 0.48], [a * 0.55, r * 0.3], [a * 0.9, r * 0.2], [a * 0.95, 0.001]] : [[-a * 0.95, 0.001], [-a * 0.9, r * 0.2], [-a * 0.55, r * 0.3], [-a * 0.7, r * 0.48], [-a * 0.96, r * 0.54]], { at: [x, y, z], ax: 'x', m: hub, seg: 18, crease: 25 });
    this.detail(() => { for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU; for (const s of [-1, 1]) this.rod([x + s * a * 0.55, y + Math.cos(t) * r * 0.38, z + Math.sin(t) * r * 0.38], [x + s * a * 0.8, y + Math.cos(t) * r * 0.38, z + Math.sin(t) * r * 0.38], r * 0.045, r * 0.045, MAT.steel, 5); } });
  }

  /**
   * One undercarriage leg. top: pivot in the bay, foot: axle centre.
   * swing: axis and degrees turned from down to stowed.
   */
  leg(name, { top, foot, r, w, twin = 0, tandem = 0, m = MAT.gear, strut = 0.06, axles: count = tandem ? 2 : 1, dual = 0, axis = [1, 0, 0], up = 90, brace = null, fork = false, light = false, doors = [], well = null, offset = 0, parent = 'hull' }) {
    if (this.lod) {
      this.node(name, { pivot: top, axis }); if (!this.stand) return;
      // a plain leg for aircraft that only ever stand about
      const [fx, fy, fz] = foot, end = [fx - offset, fy, fz]; this.rod(top, end, strut, strut * 0.7, m, 6); if (brace) this.rod(brace, [lerp(top[0], fx, 0.42), lerp(top[1], fy, 0.42), lerp(top[2], fz, 0.42)], strut * 0.42, strut * 0.42, m, 5);
      const wide = (x, z) => this.rev([[-w / 2, 0.002], [-w / 2, r * 0.6], [-w / 2, r * 0.86], [-w * 0.3, r], [w * 0.3, r], [w / 2, r * 0.86], [w / 2, r * 0.6], [w / 2, 0.002]], { at: [x, fy, z], ax: 'x', m: MAT.rubber, seg: 22, crease: 40 }), xs = twin ? [fx - twin / 2, fx + twin / 2] : [fx]; for (let i = 0; i < (tandem ? count : 1); i++) for (const x of xs) for (const q of dual ? [-dual / 2, dual / 2] : [0]) wide(x + q, fz + (tandem ? -tandem / 2 + (tandem * i) / (count - 1) : 0)); if (offset || twin) this.rod(end, [xs[xs.length - 1], fy, fz], strut * 0.5, strut * 0.5, m, 5);
      return;
    }
    this.node(name, { parent, pivot: top, axis, ao: false });
    this.nodes[name].up = up; this.nodes[name].gear = true;
    this.in(name, () => {
      const [tx, ty, tz] = top, [fx, fy, fz] = foot, mid = [lerp(tx, fx, 0.55), lerp(ty, fy, 0.55), lerp(tz, fz, 0.55)];
      const end = [lerp(tx, fx, 1) - offset, fy + (fork ? r * 1.12 : 0), fz - (fork ? 0.05 : 0)];
      this.rod(top, mid, strut, strut * 0.95, m, 14); this.rod([mid[0], mid[1] + 0.02, mid[2]], end, strut * 0.62, strut * 0.62, MAT.chrome, 12);
      this.rev([[-0.03, strut * 1.25], [0.03, strut * 1.25]], { at: mid, ax: 'y', m, seg: 14 });
      // torque links
      const kz = 0.16, a = [mid[0], mid[1] - 0.02, mid[2] + strut], b = [lerp(mid[0], end[0], 0.5), lerp(mid[1], end[1], 0.5), lerp(mid[2], end[2], 0.5) + kz], c = [end[0], end[1] + 0.05, end[2] + strut * 0.7];
      for (const s of [-1, 1]) { this.rod([a[0] + s * 0.03, a[1], a[2]], [b[0] + s * 0.012, b[1], b[2]], 0.013, 0.011, m, 6); this.rod([b[0] + s * 0.012, b[1], b[2]], [c[0] + s * 0.03, c[1], c[2]], 0.011, 0.013, m, 6); }
      if (brace) { this.rod(brace, [lerp(tx, fx, 0.42), lerp(ty, fy, 0.42), lerp(tz, fz, 0.42)], strut * 0.42, strut * 0.42, m, 8); }
      this.tube([[tx + strut, ty - 0.1, tz + 0.02], [mid[0] + strut * 1.1, mid[1], mid[2] + 0.03], [end[0] + strut * 0.8, end[1] + 0.02, end[2] + 0.05]], 0.009, MAT.black, 5);
      const axles = tandem ? Array.from({ length: count }, (_, i) => -tandem / 2 + (tandem * i) / (count - 1)) : [0], put = (p) => { if (!dual) this.wheel(p, r, w); else for (const q of [-1, 1]) this.wheel([p[0] + (q * dual) / 2, p[1], p[2]], r, w); };
      if (tandem) this.rod([end[0], end[1], end[2] - tandem / 2], [end[0], end[1], end[2] + tandem / 2], strut * 0.8, strut * 0.8, m, 8);
      for (const dz of axles) {
        if (fork) for (const s of [-1, 1]) this.rod([end[0] + s * (w * 0.62 + (twin ? twin / 2 : 0)), end[1], end[2]], [fx + s * (w * 0.62 + (twin ? twin / 2 : 0)), fy, fz + dz], strut * 0.45, strut * 0.4, m, 8);
        if (fork) this.rod([end[0] - w * 0.7, end[1], end[2]], [end[0] + w * 0.7, end[1], end[2]], strut * 0.6, strut * 0.6, m, 8);
        if (twin) { this.rod([fx - twin / 2, fy, fz + dz], [fx + twin / 2, fy, fz + dz], strut * 0.5, strut * 0.5, m, 8); put([fx - twin / 2, fy, fz + dz]); put([fx + twin / 2, fy, fz + dz]); } else { if (fork) this.rod([fx - w * 0.65, fy, fz + dz], [fx + w * 0.65, fy, fz + dz], strut * 0.5, strut * 0.5, m, 8); else this.rod([end[0], end[1], fz + dz], [fx, fy, fz + dz], strut * 0.55, strut * 0.55, m, 8); put([fx, fy, fz + dz]); }
      }
      if (light) { this.rod([tx, lerp(ty, fy, 0.4), tz - strut - 0.02], [tx, lerp(ty, fy, 0.4), tz - strut - 0.08], 0.03, 0.055, m, 12); this.disc([tx, lerp(ty, fy, 0.4), tz - strut - 0.082], 0.05, MAT.navWhite, 12); }
    });
    if (well) this.well(well);
    doors.forEach((d, i) => this.door(`${name}d${i}`, { parent, ...d }));
    (this.anchors.wheels ||= []).push({ p: [foot[0] * this.side, foot[1], foot[2]], r, node: name });
  }

  /** A stretch of skin, [z0, z1, x0, x1], that vanishes while its doors are open; kind 'bay' or 'stv', up: seen from above. */
  /** roof: how high the space behind it reaches; whatever skin runs through that space is cut as well. */
  hole(r, kind = 'bay', up = false, roof = null) { (this.anchors.bombs ||= []).push(Object.assign([...r], { kind, up, roof })); }

  /** Gear bay seen from below: [z0, z1, x0, x1]; the paint shader opens it while the gear is out. */
  well(r) { if (this.side > 0) (this.anchors.bays ||= []).push(r); }

  /** Hinged door: outline when open... drawn closed, swung by `open` degrees about its hinge edge. */
  door(name, { pts, open = 90, th = 0.025, m = { ...MAT.paint, e: 8 }, parent = 'hull' }) {
    const a = pts[0], b = pts[1];
    this.node(name, { parent, pivot: a, axis: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ao: false });
    this.nodes[name].open = open; this.nodes[name].door = true;
    this.in(name, () => this.plate(pts, th, m));
  }

  // ---- small fittings ------------------------------------------------------------
  blade([x, y, z], h, c, { sweep = 0.4, t = 0.018, down = false, m = MAT.paint } = {}) { const s = down ? -1 : 1; this.plate([[x, y, z], [x, y, z + c], [x, y + s * h, z + c * 0.95 + h * sweep * 0.3], [x, y + s * h, z + h * sweep + c * 0.3]], t, m); }
  probe([x, y, z], len, r = 0.018, m = MAT.steel) { this.rod([x, y, z], [x, y, z - len], r, r * 0.55, m, 8); this.rod([x, y, z - len], [x, y, z - len - 0.12], r * 0.35, r * 0.3, m, 6); }
  gunPort([x, y, z], r = 0.06, len = 0.5, { side = null, vis = true } = {}) {
    if (vis) { this.ball([x, y, z + r * 2.2], r, MAT.dark, 12, [0.75, 0.9, 4.2]); this.rod([x, y, z + r * 2], [x, y, z - r * 1.6], r * 0.38, r * 0.38, MAT.burnt, 8); }
    this.anchor('gun', { p: [x, y, z] });
    const v = side ?? (Math.abs(x) < 0.05 ? 'S' : x * this.side < 0 ? 'L' : 'R');
    this.art.push({ v, k: 'soot', side: v, z: z + len * 0.45, h: y, l: len, r: r * 2.2 });
  }

  // ---- assembly --------------------------------------------------------------------
  /** merge: one mesh for everything, apart from nodes whose name fits `keep`, which stay hinged. */
  finish(cg, { material, glass, ao = true, merge = false, keep = null }) {
    const group = new THREE.Group(), out = {}, list = Object.values(this.nodes);
    const built = new Map();
    for (const nd of list) built.set(nd, weldParts(nd.solid));
    if (ao) bakeAO([...built.entries()].filter(([nd]) => nd.ao !== false).map(([, g]) => g), [...built.values()]);
    const geo = (g) => {
      const b = new THREE.BufferGeometry(), p = new Float32Array(g.pos.length);
      for (let i = 0; i < p.length; i += 3) { p[i] = g.pos[i] - cg[0]; p[i + 1] = g.pos[i + 1] - cg[1]; p[i + 2] = g.pos[i + 2] - cg[2]; }
      b.setAttribute('position', new THREE.BufferAttribute(p, 3));
      b.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.nor), 3));
      b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.col), 3));
      const u8 = new Uint8Array(g.mat.length); for (let i = 0; i < u8.length; i += 4) { u8[i] = g.mat[i] * 255; u8[i + 1] = g.mat[i + 1] * 255; u8[i + 2] = g.mat[i + 2]; u8[i + 3] = g.mat[i + 3]; }
      b.setAttribute('aMat', new THREE.BufferAttribute(u8, 4));
      b.setAttribute('aAO', new THREE.BufferAttribute(g.ao ?? new Float32Array(p.length / 3).fill(1), 1));
      if (g.noz) { const nz = new Float32Array(g.noz); for (let i = 0; i < nz.length; i += 3) { nz[i] -= cg[0]; nz[i + 1] -= cg[1]; } b.setAttribute('aNoz', new THREE.BufferAttribute(nz, 3)); }
      b.setIndex(p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(g.idx), 1) : new THREE.BufferAttribute(new Uint16Array(g.idx), 1));
      b.computeBoundingSphere();
      return b;
    };
    let tris = 0;
    if (merge) {
      const root = (nd) => { let q = nd; while (q) { if (keep?.test(q.name)) return q; q = q.parent && this.nodes[q.parent]; } return null; }, solid = [...built.entries()].filter(([nd]) => !nd.gear && !nd.door && !nd.bay && !nd.hidden);
      const all = joinGeo(solid.filter(([nd]) => !root(nd)).map(([, g]) => g));
      const mesh = new THREE.Mesh(geo(all), material); mesh.name = 'body'; tris = all.idx.length / 3; group.add(mesh);
      const gl = list.flatMap((nd) => nd.glass); if (gl.length) { const g = weldParts(gl); const me = new THREE.Mesh(geo(g), glass); me.renderOrder = 5; me.layers.set(1); group.add(me); }
      for (const nd of keep ? list.filter((q) => root(q) === q) : []) { const g = joinGeo(solid.filter(([q]) => root(q) === nd).map(([, x]) => x)), o = new THREE.Group(); if (!g.idx.length) continue; o.name = nd.name; o.matrixAutoUpdate = false; o.add(new THREE.Mesh(geo(g), material)); tris += g.idx.length / 3; group.add(o); out[nd.name] = { ...nd, obj: o, solid: undefined, glass: undefined, pivot: nd.pivot.map((v, i) => v - cg[i]), angle: 0 }; }
      return { group, nodes: out, tris, art: this.art, anchors: this.shift(cg) };
    }
    const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), ax = new THREE.Vector3();
    for (const nd of list) {
      const o = new THREE.Group(); o.name = nd.name; o.matrixAutoUpdate = false;
      const g = built.get(nd);
      if (g.idx.length) { const mesh = new THREE.Mesh(geo(g), material); mesh.castShadow = !nd.bay; mesh.receiveShadow = true; o.add(mesh); tris += g.idx.length / 3; }
      if (nd.glass.length) { const gg = weldParts(nd.glass); const mesh = new THREE.Mesh(geo(gg), glass); mesh.renderOrder = 5; mesh.layers.set(1); o.add(mesh); tris += gg.idx.length / 3; }
      const pv = nd.pivot.map((v, i) => v - cg[i]);
      out[nd.name] = {
        ...nd, obj: o, solid: undefined, glass: undefined, pivot: pv, angle: 0,
        set(rad, shift = null) {
          if (rad === this.angle && !shift) return; this.angle = rad;
          m1.makeTranslation(pv[0] + (shift ? shift[0] : 0), pv[1] + (shift ? shift[1] : 0), pv[2] + (shift ? shift[2] : 0)); m2.makeRotationAxis(ax.set(...nd.axis), rad); m3.makeTranslation(-pv[0], -pv[1], -pv[2]);
          o.matrix.multiplyMatrices(m1, m2).multiply(m3); o.matrixWorldNeedsUpdate = true;
        },
      };
    }
    for (const nd of list) (nd.parent ? out[nd.parent].obj : group).add(out[nd.name].obj);
    return { group, nodes: out, tris, art: this.art, anchors: this.shift(cg) };
  }

  shift(cg) {
    const s = (p) => p.map((v, i) => v - cg[i]), o = {};
    for (const [k, v] of Object.entries(this.anchors)) if (k === 'bays' || k === 'bombs') o[k] = v.map((r) => Object.assign([r[0] - cg[2], r[1] - cg[2], r[2], r[3]], { kind: r.kind, up: r.up, roof: r.roof == null ? null : r.roof - cg[1] })); else if (k === 'ducts') o[k] = v.map((d) => ({ ...d, p: s(d.p), to: s(d.to) })); else o[k] = typeof v[0] === 'number' ? s(v) : v.map((a) => ({ ...a, p: s(a.p) }));
    return o;
  }
}

// ---- geometry post-processing --------------------------------------------------

/** Welds parts, computes creased normals and merges them into one buffer set. */
function weldParts(parts) {
  const out = { pos: [], nor: [], col: [], mat: [], idx: [], noz: parts.some((p) => p.noz) ? [] : null };
  for (const part of parts) {
    const { pos, idx, m, crease, col, noz, nor, facet, grp } = part, cosT = Math.cos(crease * DEG), nv = pos.length / 3;
    const key = new Int32Array(nv), map = new Map();
    for (let i = 0; i < nv; i++) {
      const k = `${Math.round(pos[i * 3] * 5000)},${Math.round(pos[i * 3 + 1] * 5000)},${Math.round(pos[i * 3 + 2] * 5000)}`;
      let w = map.get(k); if (w === undefined) { w = map.size; map.set(k, w); } key[i] = w;
    }
    const nf = idx.length / 3, fn = new Float32Array(nf * 3), ang = new Float32Array(nf * 3), adj = Array.from({ length: map.size }, () => []), ok = new Uint8Array(nf);
    for (let f = 0; f < nf; f++) {
      const a = idx[f * 3] * 3, b = idx[f * 3 + 1] * 3, c = idx[f * 3 + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z);
      if (l < 1e-9) continue; ok[f] = 1; fn[f * 3] = x / l; fn[f * 3 + 1] = y / l; fn[f * 3 + 2] = z / l;
      const P = [a, b, c];
      for (let k = 0; k < 3; k++) {
        const p = P[k], q = P[(k + 1) % 3], r = P[(k + 2) % 3];
        const ax = pos[q] - pos[p], ay = pos[q + 1] - pos[p + 1], az = pos[q + 2] - pos[p + 2], bx = pos[r] - pos[p], by = pos[r + 1] - pos[p + 1], bz = pos[r + 2] - pos[p + 2];
        ang[f * 3 + k] = Math.acos(clamp((ax * bx + ay * by + az * bz) / ((Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) || 1), -1, 1)) * (facet ? l * l : 1); // on faceted hulls the large flats rule, so only the narrow strip along a corner is shaded round
        adj[key[idx[f * 3 + k]]].push(f * 3 + k);
      }
    }
    const seen = new Map();
    for (let f = 0; f < nf; f++) {
      if (!ok[f]) continue;
      const tri = [];
      for (let k = 0; k < 3; k++) {
        const v = idx[f * 3 + k]; let x = 0, y = 0, z = 0;
        if (nor) { x = nor[v * 3]; y = nor[v * 3 + 1]; z = nor[v * 3 + 2]; } else {
          for (const c of adj[key[v]]) { const g = (c / 3) | 0; if (grp && grp[g] !== grp[f]) continue; if (fn[f * 3] * fn[g * 3] + fn[f * 3 + 1] * fn[g * 3 + 1] + fn[f * 3 + 2] * fn[g * 3 + 2] >= cosT) { x += fn[g * 3] * ang[c]; y += fn[g * 3 + 1] * ang[c]; z += fn[g * 3 + 2] * ang[c]; } }
          const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
        }
        const sk = `${col || noz ? v : key[v]},${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`;
        let o = seen.get(sk);
        if (o === undefined) {
          o = out.pos.length / 3; seen.set(sk, o);
          out.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); out.nor.push(x, y, z);
          if (col) out.col.push(col[v * 3], col[v * 3 + 1], col[v * 3 + 2]); else out.col.push(m.c[0], m.c[1], m.c[2]);
          out.mat.push(m.m, m.r, m.p, m.e);
          if (out.noz) out.noz.push(...(noz ? [noz.c[0], noz.c[1], noz.w[v]] : [0, 0, 0]));
        }
        tri.push(o);
      }
      if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) out.idx.push(...tri);
    }
  }
  return out;
}

function joinGeo(list) {
  const o = { pos: [], nor: [], col: [], mat: [], idx: [], noz: list.some((g) => g.noz) ? [] : null, ao: null }, ao = [];
  for (const g of list) {
    const b = o.pos.length / 3, n = g.pos.length / 3;
    for (const k of ['pos', 'nor', 'col', 'mat']) for (let i = 0; i < g[k].length; i++) o[k].push(g[k][i]);
    if (o.noz) for (let i = 0; i < n * 3; i++) o.noz.push(g.noz ? g.noz[i] : 0);
    for (let i = 0; i < g.idx.length; i++) o.idx.push(g.idx[i] + b);
    for (let i = 0; i < n; i++) ao.push(g.ao ? g.ao[i] : 1);
  }
  o.ao = new Float32Array(ao);
  return o;
}

/** Soft ambient occlusion: voxelise the airframe, then cone-march from each vertex. */
function bakeAO(occ, all) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const g of occ) for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.pos[i + k]); hi[k] = Math.max(hi[k], g.pos[i + k]); }
  if (lo[0] > hi[0]) return;
  const cell = Math.max(0.1, Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 190);
  const dim = lo.map((v, k) => Math.ceil((hi[k] - v) / cell) + 6), org = lo.map((v) => v - 3 * cell);
  let vox = new Float32Array(dim[0] * dim[1] * dim[2]);
  for (const g of occ) for (let f = 0; f < g.idx.length; f += 3) {
    const [a, b, c] = [g.idx[f] * 3, g.idx[f + 1] * 3, g.idx[f + 2] * 3];
    const e1 = Math.hypot(g.pos[b] - g.pos[a], g.pos[b + 1] - g.pos[a + 1], g.pos[b + 2] - g.pos[a + 2]), e2 = Math.hypot(g.pos[c] - g.pos[a], g.pos[c + 1] - g.pos[a + 1], g.pos[c + 2] - g.pos[a + 2]);
    const nu = Math.min(200, Math.ceil(e1 / (cell * 0.6))), nv = Math.min(200, Math.ceil(e2 / (cell * 0.6)));
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv; if (u + v > 1.001) continue; const w = 1 - u - v;
      const x = ((g.pos[a] * w + g.pos[b] * u + g.pos[c] * v - org[0]) / cell) | 0, y = ((g.pos[a + 1] * w + g.pos[b + 1] * u + g.pos[c + 1] * v - org[1]) / cell) | 0, z = ((g.pos[a + 2] * w + g.pos[b + 2] * u + g.pos[c + 2] * v - org[2]) / cell) | 0;
      vox[x + dim[0] * (y + dim[1] * z)] = 1;
    }
  }
  const mips = [{ v: vox, d: dim, c: cell }];
  for (let l = 0; l < 3; l++) {
    const p = mips[l], d = p.d.map((v) => Math.ceil(v / 2) + 1), v = new Float32Array(d[0] * d[1] * d[2]);
    for (let z = 0; z < p.d[2]; z++) for (let y = 0; y < p.d[1]; y++) for (let x = 0; x < p.d[0]; x++) { const o = p.v[x + p.d[0] * (y + p.d[1] * z)]; if (o) v[(x >> 1) + d[0] * ((y >> 1) + d[1] * (z >> 1))] += o / 4; }
    for (let i = 0; i < v.length; i++) if (v[i] > 1) v[i] = 1;
    mips.push({ v, d, c: p.c * 2 });
  }
  const samp = (l, x, y, z) => {
    const { v, d, c } = mips[l]; const fx = (x - org[0]) / c - 0.5, fy = (y - org[1]) / c - 0.5, fz = (z - org[2]) / c - 0.5;
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz); if (ix < 0 || iy < 0 || iz < 0 || ix >= d[0] - 1 || iy >= d[1] - 1 || iz >= d[2] - 1) return 0;
    const ux = fx - ix, uy = fy - iy, uz = fz - iz, s = d[0], t = d[0] * d[1], i = ix + s * iy + t * iz;
    const a = v[i] * (1 - ux) + v[i + 1] * ux, b = v[i + s] * (1 - ux) + v[i + s + 1] * ux, e = v[i + t] * (1 - ux) + v[i + t + 1] * ux, f = v[i + s + t] * (1 - ux) + v[i + s + t + 1] * ux;
    return (a * (1 - uy) + b * uy) * (1 - uz) + (e * (1 - uy) + f * uy) * uz;
  };
  const T = [[2.2, 0], [3.8, 1], [6.5, 1], [11, 2], [18, 3]];
  for (const g of all) {
    const n = g.pos.length / 3; g.ao = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const nx = g.nor[i * 3], ny = g.nor[i * 3 + 1], nz = g.nor[i * 3 + 2], px = g.pos[i * 3], py = g.pos[i * 3 + 1], pz = g.pos[i * 3 + 2];
      const rx = Math.abs(ny) < 0.9 ? 0 : 1, ry = 1 - rx; let ux = ny * 0 - nz * ry, uy = nz * rx - nx * 0, uz = nx * ry - ny * rx; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux; let sum = 0, wt = 0;
      for (let k = 0; k < 7; k++) {
        const a = (k / 6) * TAU, s = k === 6 ? 0 : 0.82, c = k === 6 ? 1 : 0.57, w = k === 6 ? 1 : 0.75, cu = Math.cos(a) * s, cv = Math.sin(a) * s;
        const dx = nx * c + ux * cu + vx * cv, dy = ny * c + uy * cu + vy * cv, dz = nz * c + uz * cu + vz * cv; let vis = 1;
        for (const [t, l] of T) { const r = t * cell; vis *= 1 - Math.min(1, samp(l, px + nx * cell * 1.1 + dx * r, py + ny * cell * 1.1 + dy * r, pz + nz * cell * 1.1 + dz * r) * (l === 0 ? 0.55 : 0.8)); }
        sum += vis * w; wt += w;
      }
      g.ao[i] = clamp(Math.pow(sum / wt, 0.9) * 1.12, 0.06, 1);
    }
  }
}
