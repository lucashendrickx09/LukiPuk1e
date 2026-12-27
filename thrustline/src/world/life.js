// What moves in the yard of a company: people at work, a fuel truck, a tug with bombs, a jeep on its round,
// the radar on the tower and smoke from the chimneys.
import * as THREE from 'three';
import { Crew } from '../view/crew.js';
import { TAU, clamp, lerp, rng } from '../lib/util.js';

const CONV = '#5d6244', DUSK = '#2b2f2f';
const wheels = (b, x, zs, r = 0.4, w = 0.24) => { for (const s of [-1, 1]) for (const z of zs) b.cyl([s * x, r, z], [s * (x + w), r, z], r, r, '#1c1d1d', 11, { base: true }); };
/** Small vehicles, facing -z, standing on y = 0. P: the finishes of the yard. */
const CARS = {
  jeep: (b, P) => { wheels(b, 0.62, [-1.15, 1.15], 0.38); b.box([0, 0.42, 0], [1.5, 0.42, 3.5], CONV, { f: P.steel, under: true }); b.box([0, 0.84, -1.15], [1.36, 0.2, 1.15], CONV, { f: P.steel }); b.box([0, 0.84, 0.75], [1.5, 0.26, 1.9], CONV, { f: P.steel }); b.box([0, 0.86, 0.1], [1.2, 0.06, 1], DUSK); for (const s of [-0.36, 0.36]) { b.box([s, 0.86, 0.3], [0.5, 0.18, 0.5], '#4b4636'); b.box([s, 0.9, 0.56], [0.5, 0.55, 0.1], '#4b4636'); } b.box([0, 1.04, -0.62], [1.34, 0.5, 0.05], '#2a3338', { f: P.glass, rx: -0.12 }); for (const s of [-0.5, 0.5]) b.box([s, 0.66, -1.77], [0.2, 0.2, 0.04], '#ffe8bd', { f: P.lamp }); for (const [x, c] of [[-0.36, '#6a7050'], [0.36, '#a8946a']]) { b.box([x, 1, 0.34], [0.42, 0.56, 0.24], c, { taper: 0.9 }); b.dome([x, 1.66, 0.32], 0.13, x < 0 ? '#d4d6d2' : '#b98a68', 8, { from: -1.2 }); } },
  /** A low tractor with two trolleys of bombs behind it. */
  tug: (b, P) => {
    wheels(b, 0.62, [-0.7, 0.75], 0.36); b.box([0, 0.32, 0], [1.4, 0.6, 2.5], '#c99a22', { f: P.steel, under: true }); b.box([0, 0.92, -0.75], [1.2, 0.24, 0.9], '#c99a22', { f: P.steel }); b.box([0, 0.95, 0.5], [0.56, 0.5, 0.12], DUSK); b.box([0, 0.92, 0.25], [0.56, 0.12, 0.5], DUSK); b.box([0, 1, 0.24], [0.42, 0.56, 0.24], '#a8322a', { taper: 0.9 }); b.dome([0, 1.66, 0.22], 0.13, '#a8322a', 8, { from: -1.2 }); b.cyl([0, 1.2, 0.9], [0, 2.1, 0.9], 0.03, 0.03, DUSK, 5); b.dome([0, 2.1, 0.9], 0.11, '#ffa02c', 7, { f: P.lamp, from: -1.2 });
    for (const z0 of [3.4, 6.8]) { b.box([0, 0.42, z0], [1.5, 0.12, 2.5], '#55595a', { under: true }); wheels(b, 0.6, [z0 - 0.8, z0 + 0.8], 0.24, 0.18); b.cyl([0, 0.42, z0 - 1.2], [0, 0.42, z0 - 2.2], 0.04, 0.04, '#55595a', 4); for (const x of [-0.42, 0, 0.42]) { b.cyl([x, 0.76, z0 + 0.8], [x, 0.76, z0 - 0.7], 0.19, 0.19, CONV, 8, { cap: false }); b.cyl([x, 0.76, z0 - 0.7], [x, 0.76, z0 - 1.15], 0.19, 0.03, CONV, 8); b.cyl([x, 0.76, z0 + 1.3], [x, 0.76, z0 + 0.8], 0.07, 0.19, CONV, 8, { cap: false }); b.cyl([x, 0.76, z0 - 0.6], [x, 0.76, z0 - 0.7], 0.195, 0.195, '#c99a22', 8, { cap: false }); } }
  },
  fuel: (b, P) => { wheels(b, 0.95, [-2.9, 1.5, 2.75], 0.5, 0.3); b.box([0, 0.55, 0], [1.5, 0.35, 8.2], DUSK, { under: true }); b.box([0, 0.7, -3.1], [2.3, 1.1, 1.9], '#b9b7a2', { f: P.steel }); b.box([0, 1.8, -2.95], [2.2, 0.85, 1.5], '#2a3338', { f: P.glass, taper: 0.88 }); b.box([0, 2.62, -2.95], [2, 0.12, 1.4], '#b9b7a2'); b.cyl([0, 1.95, -1.6], [0, 1.95, 3.9], 1.1, 1.1, '#b9b7a2', 16, { f: P.steel, base: true }); b.cyl([0, 1.95, -0.3], [0, 1.95, 0.3], 1.115, 1.115, '#ffffff', 16, { f: P.own, cap: false }); b.box([0, 3, 1.1], [0.7, 0.2, 4], DUSK); for (const s of [-0.8, 0.8]) b.box([s, 1, -4.07], [0.34, 0.24, 0.05], '#ffe8bd', { f: P.lamp }); b.box([0, 0.9, 4], [1.8, 0.9, 0.5], '#a8322a'); },
  /** The turning part of a search radar. */
  scan: (b, P) => { b.cyl([0, -0.4, 0], [0, 0.3, 0], 0.2, 0.2, '#8d918c', 8); b.box([0, 0.3, 0.12], [0.5, 0.5, 0.5], '#8d918c'); for (let i = 0; i < 7; i++) b.box([0, 0.35 + i * 0.2, -0.1 - Math.sin((i / 6) * 3.14) * -0.2], [4.6, 0.05, 0.09], '#dcdad0', { under: true }); for (let i = 0; i < 9; i++) b.box([-2.2 + i * 0.55, 0.3, -0.04], [0.05, 1.4, 0.09], '#dcdad0'); void P; },
};

/** A road round four corners, driven one way or the other, on the right-hand side of it. */
function ring(x0, z0, x1, z1, way = 1, side = 1.4, r = 6.5) {
  const o = side * way, X0 = Math.min(x0, x1) + o, X1 = Math.max(x0, x1) - o, Z0 = Math.min(z0, z1) + o, Z1 = Math.max(z0, z1) - o, C = [[X0, Z0], [X0, Z1], [X1, Z1], [X1, Z0]], P = []; if (way < 0) C.reverse(); for (let i = 0; i < 4; i++) { const a = C[(i + 3) % 4], b = C[i], c = C[(i + 1) % 4], u = Math.hypot(b[0] - a[0], b[1] - a[1]), v = Math.hypot(c[0] - b[0], c[1] - b[1]), p = [b[0] + ((a[0] - b[0]) / u) * r, b[1] + ((a[1] - b[1]) / u) * r], q = [b[0] + ((c[0] - b[0]) / v) * r, b[1] + ((c[1] - b[1]) / v) * r]; for (let k = 0; k <= 8; k++) { const t = k / 8, s = 1 - t; P.push([s * s * p[0] + 2 * s * t * b[0] + t * t * q[0], s * s * p[1] + 2 * s * t * b[1] + t * t * q[1]]); } }
  const L = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const at = (s) => { const T = L[P.length], d = ((s % T) + T) % T; let i = 0; while (L[i + 1] < d) i++; const k = (d - L[i]) / (L[i + 1] - L[i] || 1), a = P[i], b = P[(i + 1) % P.length]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; };
  return { len: L[P.length], at, near: (x, z) => { let m = 1e9, s = 0; for (let d = 0; d < L[P.length]; d += 1) { const [a, b] = at(d), q = (a - x) ** 2 + (b - z) ** 2; if (q < m) { m = q; s = d; } } return s; } };
}

/** Who is about, by what has been built: [x, z, height, turn, clothes, what they do, part, from level, places they walk to]. */
const FOLK = [
  [17.6, 7.6, 8.85, 0.2, 'khaki', 'look', 'tower', 1, null, 1], [15.4, 7.5, 8.85, -0.4, 'drab', 'hands', 'tower', 1, null, 1], [19.6, 8.6, 14.4, 0.1, 'khaki', 'look', 'tower', 2, null, 3],
  [-3.2, 4.4, 0, 2.7, 'drab', 'stand', '', 1], [-1.9, 4.6, 0, 3.4, 'khaki', 'hands', '', 1], [-14.8, 5.05, 0, 0, 'slate', 'sit', '', 1], [-11.7, 5.05, 0, 0, 'drab', 'sit', '', 1],
  [-50.4, 7.4, 0, -1.57, 'blue', 'work', '', 1], [-42.6, 13.2, 0, 3.14, 'slate', 'work', '', 1], [-48.6, 10.6, 0, 1.4, 'orange', 'hands', '', 1], [-53, 4, 0, 0.4, 'blue', 'crouch', '', 1],
  [52, 7, 0, 0.3, 'slate', 'hands', '', 1], [47.4, 12, 0, 1.5, 'orange', 'work', '', 1], [56, 20, 0, 0, 'blue', 'crouch', '', 1],
  [-105.4, 0.6, 0, 0.2, 'red', 'stand', '', 1], [-110.6, 8, 0, -0.6, 'red', 'work', '', 1], [0.6, 99.4, 0, 3.14, 'drab', 'stand', '', 1], [8.2, 58.4, 0, 1.2, 'khaki', 'sit', 'rooms', 1, null, 3], [11.6, 58.2, 0, -1.3, 'white', 'stand', 'rooms', 1, null, 3],
  // walking about
  [4, 6, 0, 0, 'khaki', 'walk', '', 1, [[4, 6], [-6.6, 3.6], [-9, 0], [-9, 6.6]]], [30, -10, 0, 0, 'orange', 'walk', '', 1, [[30, -10], [22, -34], [40, -42], [48, -4]]], [-40, -4, 0, 0, 'blue', 'walk', '', 1, [[-40, -4], [-28, -40], [-4, -38], [-34, -8]]], [14, 60, 0, 0, 'drab', 'walk', '', 1, [[14, 60], [22, 47], [31, 30], [31, 2]]], [-20, 30, 0, 0, 'slate', 'walk', '', 1, [[-20, 28], [-21, 6], [-26, -8], [-27, 24]]],
  // later on
  [77, 9, 0, 0.6, 'blue', 'work', 'hangar', 2], [84, 4, 0, -0.5, 'orange', 'hands', 'hangar', 2], [108, 8, 0, 0.4, 'slate', 'work', 'hangar', 3], [66, -4, 0, 0, 'orange', 'walk', 'hangar', 2, [[66, -4], [92, -6], [96, -20], [58, -18]]], [-70, 9, 0, 1, 'blue', 'work', 'shop', 2], [-76, 1, 0, -0.2, 'slate', 'hands', 'shop', 2], [-40, 36, 0, 0.6, 'orange', 'hands', 'shop', 4], [-46, 33, 0, -0.4, 'yellow', 'come', 'shop', 4],
  [-92, -10.4, 0, 0, 'drab', 'look', 'arms', 2], [-118, 12, 0, 0, 'red', 'walk', 'arms', 2, [[-118, 12], [-111, 3], [-101, -4], [-122, 9]]], [-131, 3, 0, 1.2, 'red', 'work', 'arms', 3], [131, -10.6, 0, 0, 'drab', 'look', 'arms', 4], [-30, 66, 0, 0, 'khaki', 'walk', 'rooms', 2, [[-30, 67], [-22, 55], [2, 54], [-42, 56]]], [-56, 66.6, 0, 0.3, 'white', 'hands', 'rooms', 3], [5.2, 67, 0.3, 0.6, 'khaki', 'sit', 'rooms', 4], [9.4, 68.6, 0.3, -0.5, 'slate', 'sit', 'rooms', 4], [-4.8, 67.6, 0.3, 0.1, 'white', 'stand', 'rooms', 4], [41.6, 74, 0.35, 0, 'orange', 'sit', 'rooms', 5], [-12, 28.4, 0, 0, 'white', 'walk', 'brief', 3, [[-12, 29], [-20, 26], [-22, 8], [-3, 28]]], [-10.6, 29.6, 0, 0.5, 'drab', 'stand', 'brief', 3],
];

export class Life {
  constructor(yard, kit) {
    this.y = yard; this.kit = kit; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.group.matrix.copy(yard.m); this.group.matrixWorldNeedsUpdate = true; this.crew = new Crew(64); this.group.add(this.crew.group); yard.group.add(this.group); this.cars = []; this.jets = []; this.last = 0; this.puff = 0;
  }
  car(kind, o) { const m = new THREE.InstancedMesh(this.kit.geo(kind, (b) => CARS[kind](b, this.kit.P)), this.y.mat, 1); m.frustumCulled = false; m.castShadow = true; m.matrixAutoUpdate = false; this.y.group.add(m); this.cars.push({ kind, m, s: 0, v: 0, wait: 0, ...o }); }
  /** Who and what is about at these levels. */
  set(l) {
    this.l = l; this.crew.p.length = 0; const r = rng(l.hangar * 7 + l.shop * 11 + l.rooms); FOLK.forEach(([x, z, y, ry, col, pose, part, lv, way, to]) => { if ((part && l[part] < lv) || (to && l[part] > to)) return; const p = this.crew.add({ x, z, y, ry, col, pose: way ? 'stand' : pose, hat: r() < 0.4 ? 'white' : undefined }); if (way) Object.assign(p, { way, i: (r() * way.length) | 0, rest: r() * 4, sp: 1.25 + r() * 0.35 }); }); this.mates();
    for (const c of this.cars) { this.y.group.remove(c.m); c.m.dispose(); } this.cars = []; const back = 51.5, front = -23, A = ring(-31.5, front, 37, back), B = ring(-95, front, -31.5, back, -1), C = l.hangar > 2 ? ring(37, front, 127.7, back, -1) : ring(-31.5, front, 37, back, -1), stop = (R, x, z, t) => [R.near(x, z), t];
    this.car('jeep', { R: A, s: A.len * 0.3, top: 8.5, stops: [stop(A, -8, back, 5), stop(A, 14, front, 9)] }); this.car('tug', { R: B, s: B.len * 0.55, top: 4.6, stops: [stop(B, -95, 8, 14), stop(B, -50, front, 12)] }); this.car('fuel', { R: C, s: C.len * 0.9, top: 6, stops: l.hangar > 2 ? [stop(C, 88, back, 13), stop(C, 62, front, 14)] : [stop(C, 18, front, 14), stop(C, 37, 14, 8)] }); if (l.tower > 2) this.car('scan', { x: 29, y: 9, z: 14, rpm: 14 });
  }
  /** People for the jets on their stands: [{x, z, len, span}], in the yard's measure. */
  stand(jets) { this.jets = jets; if (this.l) { this.crew.p = this.crew.p.filter((p) => !p.mate); this.mates(); } }
  mates() { this.jets.slice(0, 7).forEach((j, i) => { const n = this.crew.p.length; if (n > 60) return; const w = Math.min(3.4, j.span * 0.24); if (i % 3 !== 2) this.crew.add({ mate: 1, x: j.x - w, y: 0, z: j.z + j.len * 0.08, ry: -1.35, col: ['blue', 'red', 'slate'][i % 3], pose: ['crouch', 'hold', 'work'][i % 3] }); if (i % 2 === 0) this.crew.add({ mate: 1, x: j.x + 2.1, y: 0, z: j.z - j.len * 0.42, ry: 2.5, col: 'orange', pose: ['hands', 'stand', 'thumb'][(i / 2) % 3 | 0] }); if (i % 3 === 1) this.crew.add({ mate: 1, x: j.x + w + 1, y: 0, z: j.z + j.len * 0.2, ry: 1.7, col: 'khaki', pose: 'stand' }); }); this.crew.dirty = true; }
  update(d, time, still) {
    const dt = clamp(time - this.last, 0, 0.1); this.last = time; const Y = this.y, near = d < 650; this.crew.group.visible = near; for (const c of this.cars) c.m.visible = d < 3000; if (d > 3000) return;
    for (const c of this.cars) {
      if (c.kind === 'scan') { _p.set(c.x, c.y, c.z); _m.makeRotationY(-(time * c.rpm * TAU) / 60).setPosition(_p); c.m.setMatrixAt(0, _m.premultiply(Y.m)); c.m.instanceMatrix.needsUpdate = true; continue; }
      if (c.wait > 0) c.wait -= dt; else { let gap = 1e9, hit = null; for (const q of c.stops) { const g = (((q[0] - c.s) % c.R.len) + c.R.len) % c.R.len; if (g < gap && q !== c.had) { gap = g; hit = q; } } const want = Math.min(c.top, Math.sqrt(2 * 1.1 * Math.max(0, gap - 0.1)) + 0.15); c.v += clamp(want - c.v, -2.4 * dt, 1.2 * dt); c.s += c.v * dt; if (hit && gap < 0.4) { c.wait = hit[1]; c.had = hit; c.v = 0; } }
      const [x, z] = c.R.at(c.s), l = c.kind === 'fuel' ? 2.4 : 1.4, a = c.R.at(c.s + l), b = c.R.at(c.s - l), ry = Math.atan2(b[0] - a[0], b[1] - a[1]); _m.makeRotationY(ry).setPosition(x, 0.02, z); c.m.setMatrixAt(0, _m.premultiply(Y.m)); c.m.instanceMatrix.needsUpdate = true;
    }
    if (near) { for (const p of this.crew.p) { if (!p.way) continue; if (p.rest > 0) { p.rest -= dt; p.pose = p.i % 2 ? 'hands' : 'stand'; continue; } const [x, z] = p.way[p.i], dx = x - p.x, dz = z - p.z, g = Math.hypot(dx, dz); if (g < 0.2) { p.i = (p.i + 1) % p.way.length; p.rest = 2 + ((p.seed * 7.3) % 5); continue; } const h = Math.atan2(-dx, -dz); let e = h - p.ry; e = Math.atan2(Math.sin(e), Math.cos(e)); p.ry += e * Math.min(1, dt * 5); p.pose = 'walk'; const s = Math.min(g, p.sp * dt); p.x += (dx / g) * s; p.z += (dz / g) * s; } this.crew.update(dt, time, d < 420); }
    if (!still && (this.puff -= dt) < 0) { this.puff = 0.34; const fx = Y.w.fx, l = this.l, w = 0.7; const smoke = (x, y, z, k, g, a) => { Y.at(x, z, y, _p); fx.spawn(0, _p, w + Math.random() * 0.4, 0.9 + Math.random() * 0.4, w * 0.6, 9, 0.35 * k, 4.6 * k, g, g, g * 1.03, a, 0.4, 0.55, Math.random() - 0.5); }; if (l.shop > 1) smoke(-81.5, 15.2, 26, 1.1, 0.32, 0.34); smoke(-7.4, 5.3, 18.5, 0.45, 0.62, 0.2); if (l.rooms > 3) smoke(18, 7.8, 77.6, 0.6, 0.7, 0.24); else smoke(10, 0.5, 57, 0.42, 0.5, 0.2); }
  }
  dispose() { this.crew.dispose(); for (const c of this.cars) c.m.dispose(); }
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();
