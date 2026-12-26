// Buildings, vehicles and ships, built from simple solids in metres.
// Every model stands on y = 0 and faces -z.
import * as THREE from 'three';

const _c = new THREE.Color(), cache = new Map();
const rgb = (h) => { let v = cache.get(h); if (!v) { _c.set(h); v = [_c.r, _c.g, _c.b]; cache.set(h, v); } return v; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]) || 1, unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };

/** Wall finishes understood by the scenery shader. */
export const F = { plain: 0, house: 1, office: 2, ribbed: 3, lamp: 4, glass: 5, camo: 6, deck: 7, hull: 8, steel: 9, fdeck: 10 }; // the last three belong to ships

export class Blocks {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.stack = [[0, 0, 0, 0, 1]]; this.hulls = []; }
  /** Runs fn with everything moved to (x,y,z) and turned by ry. */
  at(x, y, z, ry, fn, s = 1) { this.stack.push([x, y, z, ry, s]); fn(this); this.stack.pop(); return this; }
  xf(v, dir) { let [x, y, z] = v; for (let i = this.stack.length - 1; i > 0; i--) { const [tx, ty, tz, r, s] = this.stack[i], c = Math.cos(r), n = Math.sin(r); if (!dir) { x *= s; y *= s; z *= s; } const X = x * c + z * n, Z = -x * n + z * c; x = X; z = Z; if (!dir) { x += tx; y += ty; z += tz; } } return [x, y, z]; }
  poly(pts, col, f = 0, uv, normals) {
    const q = pts.map((v) => this.xf(v)), C = rgb(col), N = unit(cross(sub(q[1], q[0]), sub(q[2], q[0]))), L = uv ?? pts.map((v) => { const e = sub(v, pts[0]), b = sub(pts[1], pts[0]), l = len(b), u = (e[0] * b[0] + e[1] * b[1] + e[2] * b[2]) / l; return [u, Math.sqrt(Math.max(0, len(e) ** 2 * (e[0] || e[1] || e[2] ? 1 : 0) - u * u))]; });
    for (let i = 1; i < q.length - 1; i++) for (const k of [0, i, i + 1]) { this.p.push(...q[k]); const nn = normals ? unit(this.xf(normals[k], true)) : N; this.n.push(...nn); this.c.push(...C); this.u.push(L[k][0], L[k][1], f); }
    return this;
  }
  /** Box standing on y. size [w,h,d]; t tapers the top; o.top colours the roof; o.nx narrows the end that faces forward. */
  box([x, y, z], [w, h, d], col, o = {}) {
    const a = w / 2, b = d / 2, t = o.taper ?? 1, tx = o.tx ?? t, tz = o.tz ?? t, sx = o.sx ?? 0, sz = o.sz ?? 0, f = o.f ?? 0, e = a * (o.nx ?? 1);
    const B = [[-a, 0, b], [a, 0, b], [e, 0, -b], [-e, 0, -b]], T = [[-a * tx + sx, h, b * tz + sz], [a * tx + sx, h, b * tz + sz], [e * tx + sx, h, -b * tz + sz], [-e * tx + sx, h, -b * tz + sz]];
    const go = () => { const L = [w, d, w, d]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.poly([B[i], B[j], T[j], T[i]], col, f, [[0, 0], [L[i], 0], [L[i], h], [0, h]]); } this.poly([T[0], T[1], T[2], T[3]], o.top ?? col, o.ft ?? 0); if (o.under) this.poly([B[3], B[2], B[1], B[0]], col); };
    if (o.rx || o.rz) return this.tilt(x, y, z, o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, go);
    return this.at(x, y, z, o.ry ?? 0, go);
  }
  /** Like at(), with pitch and roll as well (used for launch rails and guns). */
  tilt(x, y, z, ry, rx, rz, fn) { const s = this.p.length, sn = this.n.length; fn(); const m = _m.makeRotationFromEuler(_e.set(rx, 0, rz, 'XYZ')); const outer = this; for (let i = s; i < this.p.length; i += 3) { _v.fromArray(this.p, i); const l = outer.un(_v); _v.set(...l).applyMatrix4(m); const w = outer.xfAt(x, y, z, ry, _v); this.p[i] = w[0]; this.p[i + 1] = w[1]; this.p[i + 2] = w[2]; } for (let i = sn; i < this.n.length; i += 3) { _v.fromArray(this.n, i); const l = outer.un(_v, true); _v.set(...l).transformDirection(m); const w = outer.xfAt(x, y, z, ry, _v, true); this.n[i] = w[0]; this.n[i + 1] = w[1]; this.n[i + 2] = w[2]; } return this; }
  xfAt(x, y, z, ry, v, dir) { this.stack.push([x, y, z, ry, 1]); const r = this.xf([v.x, v.y, v.z], dir); this.stack.pop(); return r; }
  un(v, dir) { let x = v.x, y = v.y, z = v.z; for (let i = 1; i < this.stack.length; i++) { const [tx, ty, tz, r, s] = this.stack[i], c = Math.cos(r), n = Math.sin(r); if (!dir) { x -= tx; y -= ty; z -= tz; } const X = x * c - z * n, Z = x * n + z * c; x = X; z = Z; if (!dir) { x /= s; y /= s; z /= s; } } return [x, y, z]; }
  /** Cylinder or cone between two points. */
  cyl(a, b, r0, r1, col, seg = 10, o = {}) {
    const d = unit(sub(b, a)), s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s), P = [], h = len(sub(b, a));
    for (let i = 0; i <= seg; i++) { const g = (i / seg) * Math.PI * 2, c = Math.cos(g), n = Math.sin(g), v = [s[0] * c + t[0] * n, s[1] * c + t[1] * n, s[2] * c + t[2] * n]; P.push([[a[0] + v[0] * r0, a[1] + v[1] * r0, a[2] + v[2] * r0], [b[0] + v[0] * r1, b[1] + v[1] * r1, b[2] + v[2] * r1], v]); }
    for (let i = 0; i < seg; i++) { const A = P[i + 1], B = P[i], u0 = ((i + 1) / seg) * 6.283 * r0, u1 = (i / seg) * 6.283 * r0; this.poly([B[0], A[0], A[1], B[1]], col, o.f ?? 0, [[u1, 0], [u0, 0], [u0, h], [u1, h]], [B[2], A[2], A[2], B[2]]); }
    if (o.cap !== false) { if (r1 > 0.01) this.poly(P.slice(0, seg).map((q) => q[1]), o.capCol ?? col); if (o.base) this.poly(P.slice(0, seg).map((q) => q[0]).reverse(), col); }
    return this;
  }
  /** Gable or hip roof on walls. */
  /** A house with a pitched roof. The walls end a little under it, behind the eaves, so they can never show through. */
  house([x, y, z], [w, H, d], roof, col, roofCol, o = {}) {
    return this.at(x, y, z, o.ry ?? 0, () => {
      const a = w / 2, b = d / 2, e = o.eave ?? 0.45, hip = o.hip ?? 0, f = o.f ?? F.house, k = roof / a, h = H - Math.min(0.28, e * k * 0.85); this.poly([[-a, 0, b], [a, 0, b], [a, h, b], ...(hip ? [] : [[0, h + roof, b]]), [-a, h, b]], col, f, [[0, 0], [w, 0], [w, h], ...(hip ? [] : [[a, h + roof]]), [0, h]]); this.poly([[a, 0, -b], [-a, 0, -b], [-a, h, -b], ...(hip ? [] : [[0, h + roof, -b]]), [a, h, -b]], col, f, [[0, 0], [w, 0], [w, h], ...(hip ? [] : [[a, h + roof]]), [0, h]]);
      this.poly([[a, 0, b], [a, 0, -b], [a, h, -b], [a, h, b]], col, f, [[0, 0], [d, 0], [d, h], [0, h]]); this.poly([[-a, 0, -b], [-a, 0, b], [-a, h, b], [-a, h, -b]], col, f, [[0, 0], [d, 0], [d, h], [0, h]]);
      const y0 = H - e * k, B = b + e, A = a + e, R = b - hip * a + (hip ? 0 : e), t = H + roof; this.poly([[A, y0, B], [A, y0, -B], [0, t, -R], [0, t, R]], roofCol); this.poly([[-A, y0, -B], [-A, y0, B], [0, t, R], [0, t, -R]], roofCol);
      if (hip) { this.poly([[-A, y0, B], [A, y0, B], [0, t, R]], roofCol); this.poly([[A, y0, -B], [-A, y0, -B], [0, t, -R]], roofCol); }
    });
  }
  /** Half-barrel vault: hangars and aircraft shelters. */
  vault([x, y, z], [w, h, d], col, o = {}) {
    return this.at(x, y, z, o.ry ?? 0, () => { const n = o.seg ?? 10, P = [], b = d / 2, th = o.th ?? 0.8; for (let i = 0; i <= n; i++) { const g = Math.PI * (i / n), c = Math.cos(g), s = Math.sin(g), pw = o.p ?? 0.8; P.push([(Math.sign(c) * Math.abs(c) ** pw * w) / 2, s ** pw * h]); }
      for (let i = 0; i < n; i++) { const A = P[i], B = P[i + 1]; this.poly([[A[0], A[1], b], [A[0], A[1], -b], [B[0], B[1], -b], [B[0], B[1], b]], col, o.f ?? F.ribbed, [[0, i * 2], [d, i * 2], [d, i * 2 + 2], [0, i * 2 + 2]]); const s = 1 - (2 * th) / w, a2 = [A[0] * s, A[1] * s], b2 = [B[0] * s, B[1] * s]; for (const e of [b, -b]) { const q = [[A[0], A[1], e], [B[0], B[1], e], [b2[0], b2[1], e], [a2[0], a2[1], e]]; this.poly(e > 0 ? q : q.reverse(), o.rim ?? col); } if (o.inner) this.poly([[b2[0], b2[1], b], [b2[0], b2[1], -b], [a2[0], a2[1], -b], [a2[0], a2[1], b]], o.inner); }
      const cap = (e, c) => this.poly(P.map((q) => [q[0] * 0.98, q[1] * 0.98, e]), c); if (o.back !== false) { const q = P.map((v) => [v[0] * 0.98, v[1] * 0.98, b - 0.4]); this.poly(q, o.backCol ?? col); } if (o.door) cap2(this, P, -b + (o.set ?? 1.5), o.door); });
  }
  dome(c, r, col, seg = 10, o = {}) { const rows = Math.ceil(seg / 2), a0 = o.from ?? 0; const pt = (i, j) => { const e = a0 + (Math.PI / 2 - a0) * (j / rows), g = (i / seg) * Math.PI * 2, n = [Math.cos(g) * Math.cos(e), Math.sin(e), Math.sin(g) * Math.cos(e)]; return [[c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n]; }; for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = pt(i + 1, j), b = pt(i, j), d = pt(i, j + 1), e = pt(i + 1, j + 1); this.poly(j === rows - 1 ? [a[0], b[0], d[0]] : [a[0], b[0], d[0], e[0]], col, o.f ?? 0, null, j === rows - 1 ? [a[1], b[1], d[1]] : [a[1], b[1], d[1], e[1]]); } return this; }
  dish(c, r, col, ry, rx) { return this.tilt(c[0], c[1], c[2], ry, rx, 0, () => { const n = 12, P = [], Q = []; for (let i = 0; i < n; i++) { const g = (i / n) * Math.PI * 2; P.push([Math.cos(g) * r, Math.sin(g) * r, -r * 0.32]); Q.push([Math.cos(g) * r * 0.5, Math.sin(g) * r * 0.5, -r * 0.08]); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.poly([Q[i], P[i], P[j], Q[j]], col); this.poly([Q[j], P[j], P[i], Q[i]], col); this.poly([[0, 0, 0], Q[i], Q[j]], col); this.poly([[0, 0, 0], Q[j], Q[i]], col); } }); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _v = new THREE.Vector3();
const cap2 = (b, P, z, c) => b.poly(P.map((q) => [q[0] * 0.96, q[1] * 0.96, z]).reverse(), c, F.ribbed);

// ---- homes and streets ------------------------------------------------------
export const STYLES = {
  conifer: { walls: ['#a33b2c', '#d9d6cb', '#c9a24a', '#7d8a8c', '#8c3a30', '#e2dfd6'], roofs: ['#3b3a3a', '#5b3a31', '#4b4d50'], flat: '#a9a7a0' },
  broad: { walls: ['#d8cdb6', '#c9b99a', '#e2ddd0', '#b8a58a', '#cdbfae'], roofs: ['#8c4532', '#7a3f30', '#5c4038', '#94523a'], flat: '#b1a999' },
  scrub: { walls: ['#cbb38a', '#d8c6a2', '#bda27a', '#e0d2b4'], roofs: ['#b39a72', '#c4ad86', '#a48c66'], flat: '#c2ad88', desert: true },
  palm: { walls: ['#e9e4d6', '#8fb8b3', '#e3c58d', '#d9917c', '#c8d4c0'], roofs: ['#8d9698', '#9c4a3a', '#6f7f80', '#b7bcbc'], flat: '#cfc9ba' },
};

/** Small set of building shapes for one region's towns. */
export function townSet(tree) {
  const S = STYLES[tree], B = (fn) => { const b = new Blocks(); fn(b); return b.geo(); }, W = '#ffffff', R = S.roofs, D = S.desert, out = [];
  const add = (kind, geo, r) => out.push({ kind, geo, r });
  if (D) {
    add('home', B((b) => { b.box([0, 0, 0], [10, 3.6, 12], W, { f: F.house, top: '#b9a37c' }); b.box([-1.6, 3.6, 2], [6, 3, 7], W, { f: F.house, top: '#a8926c' }); b.box([3.8, 3.6, -4.6], [2, 1.2, 2.2], '#8f9698'); }), 8);
    add('home', B((b) => { b.box([0, 0, 0], [13, 6.4, 9.5], W, { f: F.house, top: '#a48e69' }); b.box([0, 6.4, 0], [13.2, 0.7, 0.4], W); b.cyl([4, 6.4, -2], [4, 8, -2], 0.9, 0.9, '#d9d9d2', 8); }), 9);
    add('row', B((b) => { b.box([0, 0, 0], [28, 7, 11], W, { f: F.house, top: '#a8926c' }); b.box([-7, 7, 1], [9, 3, 7], W, { f: F.house, top: '#a8926c' }); }), 15);
  } else {
    add('home', B((b) => { b.house([0, 0, 0], [8.4, 4.8, 11], 3.4, W, R[0]); b.box([2.1, 6.3, 2.6], [0.9, 2.4, 0.9], '#6d5348'); b.house([-5.6, 0, 1.6], [4, 2.9, 6], 1.5, W, R[0], { f: F.plain }); }), 8);
    add('home', B((b) => { b.house([0, 0, 0], [9.6, 5.6, 13], 3.2, W, R[1], { hip: 0.8 }); b.box([-2.4, 7, 1], [0.8, 2.2, 0.8], '#7a5a4c'); b.box([6.4, 0, -2], [4, 2.7, 6], W, { top: R[1] }); }), 9);
    add('row', B((b) => { b.house([0, 0, 0], [10, 7.4, 30], 3.6, W, R[2]); for (const z of [-10, -3, 4, 11]) b.box([1.6, 9.4, z], [0.9, 2.4, 0.9], '#6b5146'); }), 16);
  }
  add('block', B((b) => { b.box([0, 0, 0], [14, 17.5, 38], W, { f: F.house, top: '#6f6d68' }); b.box([0, 17.5, -10], [5, 2.6, 6], '#8f8d86'); b.box([0, 17.5, 9], [5, 2.6, 6], '#8f8d86'); }), 21);
  add('tower', B((b) => { b.box([0, 0, 0], [26, 6, 30], '#a5a49d', { f: F.office, top: '#77766f' }); b.box([0, 6, 0], [19, 34, 21], W, { f: F.office, top: '#5e5d59' }); b.box([0, 40, 0], [8, 3.4, 9], '#7d7c76'); b.cyl([2, 43.4, 0], [2, 52, 0], 0.25, 0.08, '#bbbbb5', 5); }), 22);
  add('shed', B((b) => { b.house([0, 0, 0], [26, 7, 46], 2.6, '#8f989b', '#a3a8a8', { f: F.ribbed }); b.box([-15, 0, 12], [5, 4, 12], '#9aa0a0'); b.box([0, 0, 23.1], [6, 5, 0.3], '#4d5558'); }), 27);
  add('tall', B((b) => { if (D) { b.cyl([0, 0, 0], [0, 17, 0], 1.5, 1.2, '#cfc3a4', 10); b.cyl([0, 17, 0], [0, 22, 0], 4.6, 4.6, '#d8cfb6', 14); b.dome([0, 22, 0], 4.6, '#d8cfb6', 14); } else { b.house([0, 0, 6], [11, 9, 26], 6, '#d9d3c4', R[0], { f: F.plain }); b.box([0, 0, -10], [6.4, 19, 6.4], '#d9d3c4', { f: F.plain }); b.box([0, 19, -10], [7, 13, 7], R[0], { taper: 0.02 }); } }), 20);
  add('works', B((b) => { b.box([0, 0, 0], [34, 11, 26], '#a39b8c', { f: F.ribbed, top: '#6e6b64' }); b.cyl([13, 0, -20], [13, 44, -20], 2.4, 1.5, '#b5aea2', 12); b.cyl([13, 40, -20], [13, 42, -20], 1.7, 1.7, '#a03a2e', 12); for (const x of [-12, -3]) { b.cyl([x, 0, -21], [x, 9, -21], 4, 4, '#c9c9c2', 14); b.dome([x, 9, -21], 4, '#c9c9c2', 14); } }), 32);
  return out;
}

// ---- airfield ---------------------------------------------------------------
export const AIRFIELD = {
  hangar: (b) => { b.vault([0, 0, 0], [40, 14, 52], '#8b938f', { seg: 12, door: '#6d7674', back: true, rim: '#5f6764', p: 0.62 }); for (const x of [-14, -5, 5, 14]) b.box([x, 0, -24.3], [0.5, 9, 0.4], '#525a58'); b.box([0, 9.6, -24.7], [30, 1.6, 0.4], '#c8b24a'); b.box([23.5, 0, 6], [7, 4, 26], '#9aa09b', { f: F.house, top: '#737873' }); },
  shelter: (b) => { b.vault([0, 0, 0], [23, 9.5, 34], '#7c8271', { seg: 10, f: F.plain, door: '#5c6358', set: 3, rim: '#686e5f', p: 0.7, th: 1.6 }); b.box([0, 0, 18], [9, 5.5, 6], '#777d6c', { taper: 0.8 }); b.box([0, 9.2, 4], [3, 1, 10], '#6d7363'); },
  tower: (b) => { b.box([0, 0, 0], [22, 6.5, 15], '#c7c5bb', { f: F.house, top: '#85847d' }); b.box([-4, 6.5, 0], [7.5, 15.5, 7.5], '#d3d1c7', { f: F.house }); b.box([-4, 22, 0], [9.6, 1, 9.6], '#b7b5ab', { under: true }); b.box([-4, 23, 0], [8.6, 3.6, 8.6], '#273039', { f: F.glass, taper: 1.12, under: true }); b.box([-4, 26.6, 0], [10.4, 0.7, 10.4], '#c9c7bd', { under: true }); b.cyl([-4, 27.3, 0], [-4, 35, 0], 0.18, 0.06, '#d43d2c', 5); b.box([-6, 27.3, 2], [1.6, 1.6, 1.6], '#cfcfc8'); b.dome([-4, 35, 0], 0.5, '#ff4a35', 6, { f: F.lamp }); },
  barracks: (b) => { b.house([0, 0, 0], [13, 6.5, 40], 2.6, '#bdb6a3', '#70594c'); for (const z of [-14, 0, 14]) b.box([0.9, 7.6, z], [1, 2, 1], '#8a7568'); },
  tanks: (b) => { for (const [x, z] of [[-13, -9], [2, -9], [-13, 8], [2, 8]]) { b.cyl([x, 0, z], [x, 8, z], 6, 6, '#d5d4cc', 18, { f: F.plain }); b.cyl([x, 8, z], [x, 9, z], 6, 0.6, '#bcbbb3', 18); b.cyl([x + 6.2, 0, z], [x + 6.2, 8.4, z], 0.12, 0.12, '#8b8b85', 4); } b.box([13, 0, 0], [6, 3.4, 9], '#b2ab9b', { f: F.house, top: '#77736a' }); b.box([-5, 0, 18], [32, 1.2, 0.5], '#8e8b80'); b.box([-5, 0, -18], [32, 1.2, 0.5], '#8e8b80'); },
  radome: (b) => { b.box([0, 0, 0], [16, 5, 16], '#a9a698', { f: F.house, top: '#7d7a70' }); b.cyl([0, 5, 0], [0, 7.5, 0], 6.2, 6.2, '#cdccc4', 16); b.dome([0, 7.5, 0], 7.2, '#e9e9e4', 16, { from: -0.35 }); },
  mast: (b) => { for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.cyl([x, 0, z], [x * 0.25, 30, z * 0.25], 0.14, 0.09, '#c4442f', 5); for (let y = 3; y < 29; y += 4) b.box([0, y, 0], [2.1 - y * 0.05, 0.12, 2.1 - y * 0.05], '#d8d6cd'); b.dome([0, 30, 0], 0.5, '#ff4a35', 6, { f: F.lamp }); },
  flood: (b) => { b.cyl([0, 0, 0], [0, 16, 0], 0.22, 0.14, '#9da19f', 6); b.box([0, 16, 0], [3.2, 0.5, 0.7], '#4b4f50'); b.box([0, 15.7, 0], [3, 0.3, 0.6], '#ffe0a8', { f: F.lamp, under: true }); },
  bunker: (b) => { b.box([0, 0, 0], [20, 5, 26], '#76795f', { tx: 0.45, tz: 0.6, top: '#71755b' }); b.box([0, 0, -11.5], [7, 4, 4], '#a19e92'); b.box([0, 0, -13.6], [4.6, 3.2, 0.3], '#51564e'); },
  crate: (b) => { b.box([0, 0, 0], [2.4, 2.4, 6], '#7a5b3a', { f: F.ribbed }); b.box([2.8, 0, 0.6], [2.4, 2.4, 6], '#47664f', { f: F.ribbed }); b.box([1.4, 2.4, 0], [2.4, 2.4, 6], '#3f5674', { f: F.ribbed }); },
};

// ---- ground forces ----------------------------------------------------------
const wheels = (b, xs, zs, r, y = r, w = 0.5, c = '#1b1c1c') => { for (const x of xs) for (const z of zs) { b.cyl([x - w / 2, y, z], [x + w / 2, y, z], r, r, c, 9, { base: true }); b.cyl([x + (x > 0 ? w / 2 : -w / 2), y, z], [x + (x > 0 ? w / 2 + 0.05 : -w / 2 - 0.05), y, z], r * 0.5, r * 0.45, '#5c6053', 7, { base: true }); } };
const tracks = (b, x, l, w, h, c) => { for (const s of [-1, 1]) { b.box([s * x, 0.12, 0], [w, h, l], '#26272a', { tz: 0.86 }); for (let i = 0; i < 6; i++) { const z = -l * 0.36 + (i * l * 0.72) / 5; b.cyl([s * (x + w / 2) - 0.03 * s, h * 0.45, z], [s * (x + w / 2) + 0.05 * s, h * 0.45, z], h * 0.4, h * 0.4, '#4b4f43', 9, { base: true }); } b.box([s * x, h, 0], [w * 1.15, 0.12, l * 1.02], c); } };
const lorry = (b, c, l = 8.4, cab = 2.6) => { b.box([0, 0.9, 0.2], [2.1, 0.35, l], '#34372f'); b.box([0, 1.1, -l / 2 + cab / 2 - 0.2], [2.5, 2.1, cab], c, { f: F.camo, tz: 0.82, sz: 0.2 }); b.box([0, 2, -l / 2 - 0.1], [2.2, 0.8, 0.12], '#141a1f', { f: F.glass }); wheels(b, [-1.1, 1.1], l > 9 ? [-l / 2 + 1.1, -l / 2 + 2.8, l / 2 - 2.5, l / 2 - 0.9] : [-l / 2 + 1.1, l / 2 - 2.3, l / 2 - 0.9], 0.62); };

/** camo colours are swapped per region by the shader tint. */
const G = '#6d7050', GD = '#5a5d42';
export const UNITS = {
  tank: (b) => { tracks(b, 1.45, 6.8, 0.58, 0.95, G); b.box([0, 0.55, 0.1], [2.5, 0.95, 6.6], G, { f: F.camo, tz: 0.9 }); b.box([0, 1.5, -2.6], [3, 0.12, 1.6], GD, { rx: -0.16 }); b.box([0, 1.5, 0.25], [2.7, 0.78, 3.4], G, { f: F.camo, tx: 0.7, tz: 0.78, sz: 0.1 }); b.cyl([0, 1.92, -1.2], [0, 2.05, -5.9], 0.11, 0.08, GD, 8); b.cyl([0, 1.93, -3.6], [0, 1.97, -4.3], 0.15, 0.15, GD, 8); b.cyl([0.55, 2.28, 0.4], [0.55, 2.5, 0.4], 0.4, 0.36, GD, 9); b.cyl([0.55, 2.62, 0.2], [0.55, 2.66, -0.9], 0.045, 0.035, '#222', 5); b.box([-0.7, 2.28, 0.9], [0.4, 0.3, 0.4], '#1b2024', { f: F.glass }); },
  apc: (b) => { b.box([0, 0.75, 0], [2.7, 1.05, 7], G, { f: F.camo, tx: 0.86, tz: 0.86, sz: 0.25, under: true }); b.box([0, 1.8, -0.4], [1.5, 0.6, 1.7], GD, { taper: 0.75 }); b.cyl([0, 2.1, -1], [0, 2.14, -3.4], 0.06, 0.045, '#25261f', 6); wheels(b, [-1.25, 1.25], [-2.5, -1, 0.8, 2.4], 0.58); },
  truck: (b) => { lorry(b, G); b.house([0, 1.25, 1.3], [2.5, 1.5, 5.3], 0.7, GD, GD, { f: F.camo, eave: 0.02 }); },
  fuel: (b) => { lorry(b, G); b.cyl([0, 2.15, -1.2], [0, 2.15, 4], 1.05, 1.05, '#8a8d74', 12, { base: true }); b.box([0, 3.1, 1.4], [0.7, 0.25, 3.6], GD); },
  /** Radar-laid twin guns with short-range missiles. */
  flak: (b) => { tracks(b, 1.4, 6.4, 0.5, 0.85, G); b.box([0, 0.6, 0], [2.4, 0.95, 6.3], G, { f: F.camo, tz: 0.92 }); b.box([0, 1.55, 0.1], [2.1, 1.25, 2.8], G, { f: F.camo, taper: 0.84 }); for (const s of [-1, 1]) { b.box([s * 1.35, 2, -0.2], [0.55, 0.55, 1.9], GD); b.cyl([s * 1.35, 2.3, -1], [s * 1.35, 2.95, -3.5], 0.06, 0.05, '#23241f', 6); b.cyl([s * 1.55, 2.3, -1], [s * 1.55, 2.95, -3.5], 0.06, 0.05, '#23241f', 6); b.cyl([s * 1.3, 2.75, 0.9], [s * 1.3, 3.35, -1.4], 0.12, 0.12, '#8c8f7c', 7, { base: true }); b.cyl([s * 1.6, 2.75, 0.9], [s * 1.6, 3.35, -1.4], 0.12, 0.12, '#8c8f7c', 7, { base: true }); } b.cyl([0, 2.8, 0.9], [0, 3.5, 0.9], 0.12, 0.1, GD, 6); b.box([0, 3.5, 0.9], [2.2, 0.75, 0.22], '#7c7f68', { rx: -0.12 }); b.dish([0, 2.6, -1.35], 0.55, '#8b8e78', 0, 0); },
  gun: (b) => { b.cyl([0, 0, 0], [0, 0.5, 0], 1.9, 1.7, '#6f6a52', 14); for (let i = 0; i < 10; i++) { const a = i * 0.628; b.box([Math.sin(a) * 2.5, 0, Math.cos(a) * 2.5], [1.6, 0.8, 0.7], '#8f8460', { ry: a, taper: 0.85 }); } b.box([0, 0.5, 0], [1.2, 1, 1.4], GD); b.cyl([-0.22, 1.5, -0.2], [-0.22, 3.2, -3], 0.07, 0.05, '#22231e', 6); b.cyl([0.22, 1.5, -0.2], [0.22, 3.2, -3], 0.07, 0.05, '#22231e', 6); b.box([0, 1, -0.9], [2.2, 1.3, 0.1], G, { rx: 0.2 }); },
  /** Medium-range launcher: three missiles on a turntable. */
  sam: (b) => { lorry(b, G, 9.6); b.cyl([0, 1.25, 2.2], [0, 1.7, 2.2], 1.1, 1, GD, 12); for (const x of [-0.75, 0, 0.75]) b.tilt(x, 1.9, 2.4, 0, 0.72, 0, () => { b.box([0, 0, 0], [0.24, 0.2, 5], GD, { under: true }); b.cyl([0, 0.5, 2.6], [0, 0.5, -2.4], 0.2, 0.2, '#d8d6cb', 9, { base: true }); b.cyl([0, 0.5, -2.4], [0, 0.5, -3.3], 0.2, 0.02, '#c9c7bb', 9); for (const a of [0.78, 2.36, 3.93, 5.5]) b.poly([[Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.2, 2.5], [Math.cos(a) * 0.62, 0.5 + Math.sin(a) * 0.62, 2.5], [Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.2, 1.5]], '#bdbbb0').poly([[Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.2, 1.5], [Math.cos(a) * 0.62, 0.5 + Math.sin(a) * 0.62, 2.5], [Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.2, 2.5]], '#bdbbb0'); }); },
  /** Long-range launcher: four sealed tubes raised upright. */
  tubes: (b) => { lorry(b, G, 11); for (const x of [-0.62, 0.62]) for (const z of [3.3, 4.6]) { b.cyl([x, 1.1, z], [x, 8.7, z], 0.5, 0.5, '#7b7f66', 12); b.cyl([x, 8.7, z], [x, 8.95, z], 0.54, 0.5, '#4e5141', 12); b.cyl([x, 3, z], [x, 3.25, z], 0.55, 0.55, '#5c5f4b', 12); b.cyl([x, 6.3, z], [x, 6.55, z], 0.55, 0.55, '#5c5f4b', 12); } b.box([0, 1.2, 0.3], [2.4, 1.6, 2.4], GD, { f: F.camo }); for (const s of [-1, 1]) b.cyl([s * 1.7, 0.05, 4.9], [s * 1.7, 1.2, 4.9], 0.28, 0.12, '#3c3f34', 7); },
  radar: (b) => { lorry(b, G, 9.6); b.box([0, 1.25, 0.3], [2.5, 2.3, 3], G, { f: F.camo }); b.cyl([0, 1.3, 3], [0, 5.4, 3], 0.35, 0.28, GD, 8); b.box([0, 5.2, 3], [4.6, 3.2, 0.5], '#7f826b', { rx: -0.2, f: F.ribbed }); b.box([0, 5, 3.4], [1.1, 0.8, 1], GD); },
  post: (b) => { b.box([0, 0, 0], [3, 2.8, 6.4], G, { f: F.camo }); b.box([4.4, 0, 1], [3, 2.8, 6.4], GD, { f: F.camo, ry: 0.12 }); b.house([-5, 0, 0.6], [5, 2.1, 6], 1.3, '#7e7a58', '#76724f', { f: F.plain, eave: 0.1 }); b.cyl([1.8, 0, 4.6], [1.8, 13, 4.6], 0.12, 0.06, '#9a9c8d', 5); b.box([1.8, 11, 4.6], [1.6, 0.1, 0.1], '#9a9c8d'); b.dish([1.8, 3.4, -2], 1, '#a7a995', 0.6, 0.6); },
  depot: (b) => { for (const [x, z] of [[-4, -4], [3.5, -4.5], [-4, 4], [4, 3.6]]) { b.box([x, 0, z], [5, 1.8, 3.4], '#59614a', { f: F.camo, taper: 0.94 }); b.box([x, 1.8, z], [3.6, 1.1, 2.6], '#6d6a4c', { taper: 0.92 }); } b.box([0, 0, 0], [1.6, 2, 1.6], '#8a5b36'); for (const s of [-1, 1]) b.box([s * 8.4, 0, 0], [1.6, 2.3, 17], '#75724f', { taper: 0.4 }); },
  // hardened targets: most of each one is under the ground
  /** Concrete arch under a coat of earth, with sliding steel doors. */
  strong: (b) => {
    b.vault([0, -0.6, 1], [27, 10.4, 34], '#8d8c80', { seg: 12, f: F.plain, door: '#5b6259', set: 3.4, rim: '#a3a195', p: 0.68, th: 2.1 }); for (const s of [-1, 1]) { b.box([s * 13.6, -1, 3], [9, 6.6, 30], '#6f7350', { tx: 0.24, tz: 0.92, sx: -s * 2.6 }); b.box([s * 13.4, -1, -16.6], [2, 6.4, 6], '#a19f93', { tz: 0.6, sz: 1.2 }); b.box([s * 5.6, 0, -13.1], [0.6, 7.2, 0.5], '#4a5049'); }
    b.box([0, 9.4, 4], [9, 0.9, 26], '#6f7350', { tx: 0.7, tz: 0.94 }); b.box([0, -0.4, -26], [22, 0.55, 20], '#98968b'); b.box([0, 7, -14.2], [16, 0.8, 1.4], '#c0a53f'); for (const z of [4, 10]) { b.cyl([4, 9, z], [4, 11.4, z], 0.5, 0.5, '#8f9187', 8); b.cyl([4, 11.4, z], [4, 11.9, z], 0.9, 0.9, '#6f7269', 8); }
  },
  /** Launch tube with a sliding lid, set in a fenced pad. */
  silo: (b) => {
    b.cyl([0, -1.6, 0], [0, 0.6, 0], 14.5, 13.4, '#a5a396', 22); b.cyl([0, 0.5, 0], [0, 1.5, 0], 6.6, 6.2, '#bab8ab', 16); b.box([0, 1.5, 0.6], [9.6, 1.5, 9.8], '#7e8178', { tx: 0.9, tz: 0.9, top: '#8b8e84' }); b.box([0, 2.9, 0.6], [1, 0.35, 8.4], '#c0a53f'); for (const s of [-1, 1]) b.box([s * 5.9, 0.4, -5], [0.7, 0.6, 21], '#6b6e66');
    for (const [x, z, h] of [[-9, 5, 2.4], [9, 6, 1.9], [8.5, -6, 2.8]]) { b.cyl([x, 0.4, z], [x, h, z], 0.8, 0.8, '#9b9d92', 9); b.cyl([x, h, z], [x, h + 0.5, z], 1.2, 0.7, '#6f7269', 9); } b.box([-9.5, 0.4, -5.5], [3.6, 2.6, 4.6], '#8f9184', { taper: 0.9 }); b.cyl([-11, 0.4, 9], [-11, 11, 9], 0.14, 0.07, '#c9c9c2', 5);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832, x = Math.cos(a) * 24, z = Math.sin(a) * 24; b.cyl([x, -0.8, z], [x, 2.6, z], 0.08, 0.08, '#8a8c82', 4, { cap: false }); const c = ((i + 1) / 26) * 6.2832; b.cyl([x, 2.4, z], [Math.cos(c) * 24, 2.4, Math.sin(c) * 24], 0.04, 0.04, '#8a8c82', 3, { cap: false }); }
  },
  /** Buried headquarters: grass mound, blast doors, air intakes and aerials. */
  citadel: (b) => {
    b.box([0, -1, 6], [46, 9, 40], '#6d7449', { tx: 0.5, tz: 0.52, sz: 2, top: '#737a4e' }); b.box([0, -0.5, -15.5], [22, 8, 7], '#a6a498', { tz: 0.72, sz: 1 }); b.box([0, 0, -19.4], [8.6, 5.4, 0.8], '#4c524b', { f: F.ribbed }); for (const s of [-1, 1]) { b.box([s * 10.6, -0.5, -23], [1.6, 6.8, 11], '#a19f93', { tz: 0.55, sz: 2.2 }); b.box([s * 11.5, 6.6, 8], [4.2, 4.6, 4.2], '#96958a', { taper: 0.86 }); b.box([s * 11.5, 10, 5.8], [3, 0.9, 0.3], '#20241f'); b.box([s * 11.5, 11.2, 8], [5, 0.7, 5], '#7d7f73', { under: true }); }
    b.box([0, 8, 4], [7, 2.6, 7], '#9b998d', { taper: 0.88 }); b.box([0, 9.2, 0.4], [4.6, 0.6, 0.3], '#161b1d', { f: F.glass }); b.cyl([5, 7.6, 14], [5, 27, 14], 0.3, 0.1, '#c4442f', 6); b.box([5, 20, 14], [3.6, 0.15, 0.15], '#d8d6cd'); b.box([5, 23, 14], [2.4, 0.15, 0.15], '#d8d6cd'); b.dome([5, 27, 14], 0.5, '#ff4a35', 6, { f: F.lamp }); b.dish([-5, 11, 13], 2.6, '#d5d5cc', 0.5, 0.6); b.cyl([-5, 7.8, 13.6], [-5, 11, 13.4], 0.45, 0.35, '#8d8f84', 8);
    b.box([0, -0.4, -34], [16, 0.5, 26], '#98968b'); b.box([16, 0, -27], [5.4, 3, 4.4], '#b0aea2', { f: F.house, top: '#77766c' });
  },
  /** Portal of a base cut into a mountain. Its back and flanks run into the hill. */
  deep: (b) => {
    b.box([0, -9, 9], [62, 26, 22], '#7c7a70', { tx: 0.62, tz: 0.55, sz: 5 }); b.box([0, -9, -2], [40, 23.5, 12], '#a9a79b', { tx: 0.9, tz: 0.72, sz: 2 }); for (const x of [-7.6, 7.6]) { b.box([x, 0, -8.7], [9.6, 9.6, 1.2], '#3f4540', { f: F.ribbed }); b.box([x, 9.4, -9.3], [11.4, 1.2, 1.8], '#c0a53f'); } b.box([0, -1, -9.4], [4.4, 12, 2.6], '#b5b3a7', { tz: 0.8 }); b.box([0, 12.4, -7.6], [9, 1.8, 0.5], '#d8d6ca');
    for (const s of [-1, 1]) { b.box([s * 19.5, -8, -13], [2.4, 18, 22], '#9d9b8f', { tz: 0.4, sz: 6 }); b.box([s * 26, 9, 6], [5, 8, 5], '#93928a', { taper: 0.8 }); b.box([s * 26, 13.6, 3.6], [3.2, 1.4, 0.4], '#1c201d'); b.cyl([s * 13.5, 14, -5.5], [s * 13.5, 18.5, -5.5], 0.18, 0.14, '#9da19f', 6); b.box([s * 13.5, 18.4, -6.2], [2.2, 0.5, 1], '#ffe0a8', { f: F.lamp, under: true }); }
    b.box([0, -8, -28], [38, 8.3, 40], '#93918a', { tx: 0.97, top: '#8f8d85' }); b.box([-15, 0.2, -36], [4.4, 3, 6], '#b0aea2', { f: F.house, top: '#77766c' }); b.cyl([12, 14.4, 4], [12, 34, 4], 0.3, 0.1, '#c4442f', 6); b.dome([12, 34, 4], 0.5, '#ff4a35', 6, { f: F.lamp });
  },
  /** Fixed array looking for aircraft far away: two sloped faces on a tall block. */
  watch: (b) => {
    b.box([0, 0, 0], [30, 27, 24], '#a7a89f', { f: F.ribbed, tx: 0.72, tz: 0.52, sz: 3.4, top: '#77796f' }); const T = 0.372; for (const [x, y, z, ry, w] of [[0, 3.4, -12.4, 0, 20]]) b.tilt(x, y, z, ry, T, 0, () => { b.box([0, 0, 0], [w, 20.5, 0.7], '#c9cabf'); b.box([0, 1.2, -0.25], [w - 3, 17.6, 0.7], '#5d655f', { f: F.ribbed }); b.cyl([0, 10, -0.3], [0, 10, -0.75], 8.4, 8.4, '#737c74', 28); b.cyl([0, 10, -0.7], [0, 10, -0.85], 7.7, 7.7, '#4a534d', 28); });
    b.box([-20, 0, 6], [12, 6, 18], '#b4b3a7', { f: F.house, top: '#7c7b71' }); b.box([19, 0, 8], [7, 5, 12], '#b4b3a7', { f: F.ribbed, top: '#7c7b71' }); b.cyl([0, 27, 3.4], [0, 41, 3.4], 0.25, 0.1, '#c4442f', 6); b.dome([0, 41, 3.4], 0.5, '#ff4a35', 6, { f: F.lamp }); b.dome([-20, 6, 11], 3.4, '#e4e4de', 14, { from: -0.2 }); for (const x of [-22, -18]) b.cyl([x, 5.6, 1], [x, 8, 1], 0.7, 0.7, '#8c8e84', 8);
  },
  mast: (b) => {
    for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) for (let i = 0; i < 6; i++) { const k = (y) => 1 - y / 76; b.cyl([x * k(i * 10), i * 10, z * k(i * 10)], [x * k(i * 10 + 10), i * 10 + 10, z * k(i * 10 + 10)], 0.17, 0.15, i % 2 ? '#dcdad1' : '#c4442f', 5, { cap: false }); } for (let y = 2; y < 60; y += 4) { const w = 3.2 * (1 - y / 76); b.box([0, y, 0], [w, 0.14, w], y % 20 < 10 ? '#c4442f' : '#dcdad1'); }
    b.dish([0, 44, -1.4], 1.9, '#d9d9d1', 0, 0); b.dish([1.2, 38, 0], 1.5, '#d9d9d1', -1.6, 0); b.cyl([0, 60, 0], [0, 68, 0], 0.1, 0.05, '#dcdad1', 5); b.dome([0, 60, 0], 0.6, '#ff4a35', 6, { f: F.lamp }); b.box([6, 0, 3], [6, 3.2, 4.4], '#b0aea2', { f: F.house, top: '#77766c' }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; b.cyl([Math.cos(a) * 26, 0, Math.sin(a) * 26], [0, 46, 0], 0.05, 0.05, '#7e807a', 3, { cap: false }); b.box([Math.cos(a) * 26, -0.4, Math.sin(a) * 26], [1.6, 1.2, 1.6], '#98968b'); }
  },
  frigate: (b) => { ship(b, 112, 13.5, 6.2, '#7d878c', '#5c6469'); b.box([0, 6.2, -12], [11.5, 5.6, 26], '#8b9599', { f: F.ribbed, tx: 0.84, tz: 0.9 }); b.box([0, 11.8, -17], [9, 3.4, 9], '#8b9599', { taper: 0.9 }); b.box([0, 13, -20.9], [8, 1.1, 1.6], '#11181d', { f: F.glass }); b.cyl([0, 15, -14], [0, 28, -13], 1.1, 0.4, '#87918f', 7); b.box([0, 21, -13.6], [5.4, 1.5, 0.6], '#727b80'); b.dome([0, 26.4, -13], 1.6, '#c9cdca', 9, { from: -0.6 }); b.box([0, 6.2, 8], [7.4, 6.5, 9], '#7f898d', { taper: 0.82 }); b.box([0, 12.6, 9], [4.6, 1.2, 5.6], '#2d3133'); b.box([0, 6.2, 27], [12, 6.2, 16], '#8b9599', { f: F.ribbed, taper: 0.96 }); b.box([0, 6.25, 45], [12, 0.1, 20], '#4d5558', { f: F.deck }); b.box([0, 6.2, -35], [3.4, 2.5, 4.6], '#7a8488', { taper: 0.74 }); b.cyl([0, 7.8, -37], [0, 8.7, -42.5], 0.2, 0.13, '#565e62', 7); b.box([0, 6.2, -27.5], [5, 1.2, 5], '#697276'); for (const s of [-1, 1]) { b.box([s * 3.4, 6.2, 17], [1.1, 1.1, 5], '#6e777b', { ry: s * 0.5, rx: 0.2 }); b.box([s * 4.8, 11.9, 24], [1.6, 2.2, 1.6], '#dfe2df'); } b.cyl([0, 12.4, 30], [0, 19, 30], 0.3, 0.15, '#87918f', 6); b.dish([0, 16, 30], 1.4, '#a8afb0', 0, 0); },
  cargo: (b) => { ship(b, 128, 19, 7, '#3c4a55', '#7c3a2f'); b.box([0, 7, 47], [17, 14, 13], '#d9d8cf', { f: F.house, top: '#b9b8af' }); b.box([0, 21, 45], [18.6, 3, 7], '#e2e1d8', { f: F.office }); b.cyl([0, 21, 54], [0, 30, 54], 2, 1.7, '#c26a2f', 10); const C = ['#8c3b2e', '#3f5b7a', '#4b6b4f', '#b07a2f', '#6b6f72', '#a5a39a']; let n = 3; for (let z = -48; z < 36; z += 12.6) for (let x = -7; x <= 7; x += 3.5) { n = (n * 7 + 5) % 31; const h = 2 + (n % 3); for (let y = 0; y < h; y++) b.box([x, 7 + y * 2.6, z], [3.2, 2.5, 12], C[(n + y * 2) % 6], { f: F.ribbed }); } b.cyl([0, 7, -56], [0, 17, -56], 0.4, 0.25, '#d9d8cf', 6); },
  /** A car ferry: white, two decks of windows, boats along the sides, twin funnels, a door at the back. */
  ferry: (b) => {
    ship(b, 104, 18, 7.6, '#e9ebe5', '#23566f'); for (const s of [-1, 1]) { b.box([s * 9.02, 4.7, 16], [0.16, 1.5, 70], '#23719c', { under: true }); for (let z = -14; z < 46; z += 5.2) b.box([s * 9.05, 2.6, z], [0.12, 0.8, 0.8], '#1b2b35', { f: F.glass, under: true }); } b.box([0, 1.4, 51.95], [10.4, 5.4, 0.4], '#3d4a51', { f: F.ribbed }); b.box([0, 0.9, 53.4], [9.6, 0.4, 2.8], '#59656b', { rx: -0.32, under: true });
    b.box([0, 7.6, 8], [16.6, 3.1, 72], '#eef0ea', { f: F.office, top: '#c9ccc4' }); b.box([0, 10.7, 9], [15.4, 2.9, 58], '#eef0ea', { f: F.office, top: '#4c8a6e', ft: F.deck }); b.box([0, 13.6, -13.5], [16.2, 2.9, 7.5], '#f3f4ef', { tz: 0.86, top: '#d5d8d0' }); b.box([0, 14.6, -17.1], [15.6, 1.25, 0.5], '#101a21', { f: F.glass, under: true }); for (const s of [-1, 1]) { b.box([s * 9.2, 13.6, -13.8], [3.4, 2.3, 2.6], '#e6e8e1', { under: true }); b.box([s * 9.2, 14.7, -15.2], [3, 0.8, 0.3], '#101a21', { f: F.glass, under: true }); }
    for (const s of [-1, 1]) for (let z = -2; z < 36; z += 9.4) { b.box([s * 8.6, 11.2, z], [2, 1.5, 7], '#e06a26', { taper: 0.82, sx: 0, under: true }); b.box([s * 8.6, 10.5, z], [1.4, 0.8, 6], '#d8d5c9', { under: true }); for (const d of [-2.6, 2.6]) b.cyl([s * 7.6, 13.4, z + d], [s * 8.9, 13.6, z + d], 0.16, 0.13, '#c4c9c4', 5); }
    for (const s of [-1, 1]) { b.box([s * 4.6, 13.6, 25], [3, 7.4, 5.6], '#23719c', { tz: 0.78, tx: 0.86, sz: 0.9, top: '#1b2226' }); b.box([s * 4.6, 17, 25.35], [3.02, 1.3, 5.15], '#eef0ea', { taper: 0.965, under: true }); } b.box([0, 13.6, 8], [6, 1.9, 10], '#dfe2db', { f: F.ribbed }); for (let z = 13; z < 22; z += 2.6) for (const x of [-4.4, 0, 4.4]) b.box([x, 13.6, z], [3.4, 0.7, 0.6], '#b8793a');
    b.cyl([0, 16.4, -12.5], [0, 26.5, -11.4], 0.5, 0.2, '#e4e6e0', 7); b.box([0, 21.6, -12.4], [5.6, 0.4, 0.5], '#e4e6e0', { under: true }); b.box([0, 23.4, -12.2], [3.2, 0.5, 0.4], '#c9cdc7', { under: true }); b.cyl([0, 7.4, -46], [0, 15, -46.4], 0.24, 0.12, '#e4e6e0', 5); b.box([0, 7.3, -39], [5, 1.3, 3], '#c4c9c4');
  },
  /** One of the Cordon's toll boats: a patrol boat with an orange band, a small gun and a cash box. */
  toll: (b) => {
    ship(b, 54, 9.8, 4, '#47525a', '#20262a'); b.box([0, 1.15, -8.4], [9.7, 2.95, 2.3], '#e2721f', { under: true }); b.box([0, 1.15, -4.6], [9.86, 2.92, 1], '#e2721f', { under: true });
    b.box([0, 4, 1.5], [7, 2.9, 15], '#58636a', { tx: 0.92, tz: 0.94, top: '#49545a' }); b.box([0, 6.9, -2.2], [6.2, 2.3, 6.6], '#606c73', { tz: 0.78, tx: 0.9, sz: 0.5, top: '#4f5a60' }); b.box([0, 7.7, -5], [5.4, 0.95, 0.5], '#0f171d', { f: F.glass, rx: -0.25, under: true }); for (const s of [-1, 1]) b.box([s * 2.95, 7.7, -2.4], [0.3, 0.85, 4], '#0f171d', { f: F.glass, under: true });
    b.cyl([0, 9.2, -0.6], [0, 16.5, 0.6], 0.32, 0.14, '#7a868c', 6); b.box([0, 12.6, 0], [3.2, 0.35, 0.4], '#8a969b', { under: true }); b.dome([0, 11, 0.4], 0.75, '#d8dbd6', 8, { from: -0.5 }); b.box([0, 14.5, 1.3], [0.08, 1.3, 2], '#e2721f', { under: true });
    b.cyl([0, 4, -13.5], [0, 5.1, -13.5], 1.5, 1.2, '#6a757b', 10); b.box([0, 5, -13.4], [1.7, 1.3, 2.4], '#6a757b', { taper: 0.8 }); b.cyl([0, 5.6, -14.4], [0, 6.1, -18.2], 0.13, 0.09, '#2a3034', 6);
    b.box([-2, 4, 15.5], [2, 1.1, 5.6], '#d9682a', { taper: 0.85 }); b.cyl([2.8, 4, 12], [2.8, 8.2, 12], 0.25, 0.2, '#8a969b', 6); b.cyl([2.8, 8.1, 12], [-1, 9, 15], 0.18, 0.12, '#8a969b', 6); b.box([1.8, 4, 19.4], [1.7, 1.3, 1.5], '#f1c232'); b.box([1.8, 4.7, 18.6], [0.5, 0.4, 0.15], '#23292c'); b.box([0, 9.2, 5], [2.4, 0.9, 3], '#4a5459', { taper: 0.8 });
  },
  tanker: (b) => { ship(b, 150, 24, 6.5, '#30363c', '#6d3830'); b.box([0, 6.6, -14], [22, 0.3, 92], '#7a4338', { f: F.deck }); b.box([0, 6.5, 58], [20, 15, 14], '#dddcd3', { f: F.house, top: '#bbbab2' }); b.box([0, 21.5, 55], [25, 2.8, 6], '#e2e1d8', { f: F.office }); b.cyl([0, 20, 67], [0, 29, 67], 2.4, 2, '#30363c', 10); b.box([0, 6.9, -14], [2, 1.2, 88], '#a9a79c'); for (let z = -50; z < 34; z += 21) { b.cyl([-7, 7, z], [-7, 9.4, z], 1.2, 1.2, '#a9a79c', 8); b.cyl([7, 7, z], [7, 9.4, z], 1.2, 1.2, '#a9a79c', 8); } b.cyl([0, 7, -8], [0, 17, -8], 0.6, 0.4, '#d3d2c8', 6); b.cyl([0, 16, -8], [8, 19, -8], 0.35, 0.2, '#d3d2c8', 6); },
  rig: (b) => { for (const [x, z] of [[-16, -16], [16, -16], [16, 16], [-16, 16]]) { b.cyl([x, -30, z], [x, 18, z], 2.4, 2.1, '#c99a35', 10); b.cyl([x, 4, z], [-x, 14, z], 0.5, 0.5, '#b88b2f', 6); b.cyl([x, 4, z], [x, 14, -z], 0.5, 0.5, '#b88b2f', 6); } b.box([0, 18, 0], [44, 4, 44], '#a9a598', { f: F.ribbed, top: '#6b6a63', under: true, ft: F.deck }); b.box([-12, 22, 11], [15, 11, 17], '#d4d2c6', { f: F.house, top: '#9a988f' }); b.box([-13, 33, 12], [15, 0.8, 15], '#4f7a55', { f: F.deck, under: true }); b.box([9, 22, 12], [13, 7, 14], '#8f8c80', { f: F.ribbed }); for (const [x, z] of [[3, -15], [13, -15], [13, -5], [3, -5]]) b.cyl([x, 22, z], [8 + (x - 8) * 0.24, 58, -10 + (z + 10) * 0.24], 0.4, 0.28, '#c9c6b8', 5); for (let y = 26; y < 57; y += 5) b.box([8, y, -10], [9.6 - (y - 22) * 0.2, 0.25, 9.6 - (y - 22) * 0.2], '#c9c6b8'); b.cyl([20, 22, -20], [40, 42, -40], 0.5, 0.35, '#b9a24a', 6); b.dome([40, 42, -40], 1.2, '#ffb04a', 7, { f: F.lamp }); b.cyl([-20, 22, -18], [-20, 36, -18], 1, 0.8, '#c99a35', 7); b.cyl([-20, 35, -18], [2, 41, -20], 0.5, 0.3, '#c99a35', 6); },
};
function ship(b, L, W, H, hull, boot) {
  const st = [[-0.5, 0.02, 1.32], [-0.44, 0.3, 1.22], [-0.34, 0.68, 1.1], [-0.2, 0.93, 1.02], [0, 1, 1], [0.3, 1, 1], [0.44, 0.93, 1], [0.5, 0.82, 1]], P = st.map(([z, w, h]) => ({ z: z * L, w: (w * W) / 2, h: h * H, k: w < 0.95 ? Math.max(0.05, w - 0.14 * (1 - w) * 3) : 0.97 }));
  for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1]; for (const s of [-1, 1]) { const q = (a, y, k) => [s * a.w * k, y, a.z]; const f = (a, c) => { if (s < 0) a.reverse(); b.poly(a, c); }; f([q(B, 1.1, B.k * 0.99), q(A, 1.1, A.k * 0.99), q(A, A.h, 1), q(B, B.h, 1)], hull); f([q(B, -5, B.k * 0.85), q(A, -5, A.k * 0.8), q(A, 1.1, A.k * 0.99), q(B, 1.1, B.k * 0.99)], boot); } b.poly([[-A.w, A.h - 0.5, A.z], [-B.w, B.h - 0.5, B.z], [B.w, B.h - 0.5, B.z], [A.w, A.h - 0.5, A.z]], '#59605f', F.deck); }
  const e = P[P.length - 1]; b.poly([[-e.w, -5, e.z], [e.w, -5, e.z], [e.w, e.h, e.z], [-e.w, e.h, e.z]], hull);
}
export const makeGeo = (fn) => { const b = new Blocks(); fn(b); return b.geo(); };
