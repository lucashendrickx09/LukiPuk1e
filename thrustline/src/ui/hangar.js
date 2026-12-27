// The live scene behind the menus: the chosen jet on the apron or on a flight
// deck, armed as selected, with a camera that drifts round it and can be dragged.
import * as THREE from 'three';
import { AIRCRAFT, fightersOf } from '../data/aircraft.js';
import { PLAN, fieldPoint } from '../world/scenery.js';
import { SITES, YARD } from '../world/yard.js';
import { Plane } from '../sim/plane.js';
import { JetView } from '../view/jets.js';
import { toWorld } from '../sim/deck.js';
import { DEG, clamp, damp, nextFrame, smooth, wrapPi } from '../lib/util.js';
import { Armada } from './armada.js';
import { liveryKey } from '../aircraft/index.js';
import { shapeOf } from '../sim/plane.js';

/** Places for aircraft in front of the yard, in the order in which they fill. */
const STANDS = [18, 40, -4, 62, -26, -48, -70];

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3(), SPOT = 5;

export class Hangar {
  constructor(game) { this.g = game; this.az = 0.7; this.el = 0.13; this.zoom = 1; this.vaz = 0; this.free = { x: 0.5, y: 0.5, w: 1, h: 1 }; this.F = { ...this.free }; this.touched = -1e9; this.on = false; this.t = 0; this.job = 0; this.sea = null; this.yard = null; this.look = null; this.home = new THREE.Vector3(); this.hd = new THREE.Quaternion(); this.aim = { L: 15, k: 1 }; this.sky = 0; this.high = false; this.pts = []; }

  /** Loads the place and rolls out the jets. grow: how far a company has built its field; sea: {nation, fleet, look} puts everything on the water; yard: {list, look} shows the whole airfield of a company; over: places on the map, seen from high up. */
  async open({ map, when, id, scheme, load, tally = 0, sea = null, yard = null, over = null, mates = null, grow = null }, onProgress = () => {}) {
    this.close(); const g = this.g, job = ++this.job; g.end(); await g.load(map, when, (p) => onProgress(p * 0.8, 'Drawing the map')); if (job !== this.job) return false; g.world.scenery.grow(grow); onProgress(0.86, sea ? 'Putting to sea' : 'Rolling out the jets'); await nextFrame(); g.stage.b = null; g.stage.eyeOf = null; g.stage.park([]); g.world.scenery.setUnits([]);
    this.sea = sea ? new Armada(g, sea.nation) : null; this.stub = this.sea ? this.sea.b : { terrain: g.world.terrain, clouds: g.world.clouds, mode: 'free', planes: [], units: [], shots: { missiles: [], decoys: [], bullets: [] }, R: Math.random, ev() {}, track: [new Map(), new Map()] }; this.stage = true; this.view = null; this.key = ''; this.yard = null; this.look = sea?.look ?? null; if (this.sea) this.sea.set(sea.fleet); if (yard) this.field(yard.list, yard.look); else if (!this.look) this.set({ id, scheme, load, tally });
    this.mt = 1; this.target(); this.light(); g.world.fx.clear(); g.world.clouds.sunny(this.home, g.world.atmo.dir); this.on = true; this.expose(!!g.world.scenery.yard); this.over(over); this.sky = this.high ? 1 : 0; this.place(0, true); onProgress(1); if (!this.sea && !yard) this.friends(mates, job); return true;
  }
  /** The yard is shown a little brighter than the world is in flight. */
  expose(on) { const w = this.g.world, a = w.atmo, u = w.gfx.final?.u; if (u) u.exposure.value = a.exposure * (on ? (a.moon ? 1.2 : 1.3 + 0.5 * (1 - clamp(a.dir.y / 0.4))) : 1); }
  close() { this.job++; if (this.on) { this.expose(false); this.g.world.clouds.sunny(null); } this.on = false; this.drop(); this.g.stage.park([]); this.yard = null; if (this.sea) { this.sea = null; this.g.stage.clear(); this.g.world.fleet.clear(); } }
  drop() { this.sea?.empty(); if (this.view) { this.view.dispose(); this.view = null; } this.key = ''; }

  /** Swaps the jet, its paint or its weapons. */
  set({ id, scheme = 0, load = 0, tally = 0 }) {
    if (!this.stub || this.look) return; const from = this.yard; if (from) { this.leave(); this.yard = null; this.g.stage.park([]); this.zoom = 1; } const k = `${id}/${liveryKey(scheme)}/${tally}`, st = this.g.stage; if (this.key === k && this.view) { if (this.p.loadIndex !== load) { this.p.arm(load, 0.65); this.p.f.gear = this.p.f.gearT = 1; } return; }
    this.drop(); this.key = k; st.tally = tally; const p = (this.p = new Plane(this.stub, id, 0, { load, scheme, player: true })); if (!(this.sea && this.sea.seat(p))) { const b = this.g.world.terrain.bases[0], [u, v] = PLAN.park[SPOT]; fieldPoint(b, u, v, _a); const Y = this.g.world.scenery.yard; if (Y) Y.at(...(p.shape.span > 21 ? [60, -26 - p.shape.len * 0.45] : [50, -23]), 0, _a); _a.y = b.y - Math.min(...p.shape.wheels.map((w) => w.y)) + 0.02; p.f.gear = p.f.gearT = 1; p.f.set(_a, b.heading - Math.PI / 2, 0); p.f.flap = 0; } p.f.spool = 0; p.f.sweep = 0; p.f.onGround = true; p.f.axes(); this.view = new JetView(st, p); if (from) { this.hd.copy(p.f.quat); this.light(); }
  }
  /** Where the aircraft of a company stand: fighters on the numbered stands, everything big further along. */
  line(list) {
    const n = { low: 4, medium: 6 }[this.g.world.gfx.name] ?? 7, out = []; let i = 0, far = 84, big = 0; for (const q of list) { const S = shapeOf(q.id); if (S.span > 21) { if (big++ > (n > 6 ? 1 : 0)) continue; far += S.span / 2 + 5; out.push({ ...q, x: far, z: -34 - S.len * 0.45, S }); far += S.span / 2; } else if (i < n) out.push({ ...q, x: STANDS[i++], z: -52, S }); } return out.map((q) => ({ ...q, u: YARD.u + q.z, v: YARD.v + q.x }));
  }
  /** The whole yard: the company's aircraft in front of it, and a camera that looks over all of it, or goes to one building ('hangar', 'tower', …) or to the jets. list: [{id, scheme, tally}] */
  field(list, look = null) {
    if (!this.stub) return; const first = !this.yard; if (!first && this.yard.look !== look) { this.leave(); this.zoom = 1; this.aimAt = null; } if (first) { if (this.view) this.leave(); this.drop(); this.zoom = 1; }
    const out = this.line(list), y = this.yard, X = out.map((q) => q.x); this.yard = { list, look, x: y?.x ?? null, jets: X.length ? [Math.min(...X), Math.max(...X)] : [0, 40] }; if (first || y.look !== look) this.light(); const key = JSON.stringify(out.map((q) => [q.id, q.x, q.z, liveryKey(q.scheme), q.tally])); if (key === this.lined && !first) return; this.lined = key; const job = this.job, my = (this.rolls = (this.rolls ?? 0) + 1); this.g.world.scenery.yard?.life.stand(out.map((q) => ({ x: q.x, z: q.z, len: q.S.len, span: q.S.span })));
    (async () => { const st = this.g.stage; for (let n = first ? Math.min(3, out.length) : out.length; ; n++) { if (my !== this.rolls || job !== this.job || !this.yard) return; st.park(out.slice(0, n)); if (n >= out.length) return; await new Promise((r) => setTimeout(r, 90)); } })();
  }
  /** Something new has been built. */
  build(levels) { if (this.on && !this.sea) this.g.world.scenery.grow(levels, true); }
  /** Rises until the whole region lies below: list holds the places [x, z] that have to be in the picture. null comes back down. */
  over(list) { this.high = !!list; if (list) { this.pts = list; this.fitted = ''; } if (this.g.still) this.sky = this.high ? 1 : 0; }
  /** Finds the place for the camera from which all of them fit into the free part of the screen: home on the left, the other side on the right (or above it, where there is more height than width). */
  chart() {
    const g = this.g, T = g.world.terrain, c = g.world.camera, F = this.free, key = [c.aspect, F.x, F.y, F.w, F.h].map((v) => v.toFixed(3)).join() + this.pts.length + this.pts.map((q) => Math.round(q[0] + q[1] * 3)).join(); if (key === this.fitted) return this.cp; this.fitted = key; const [A, B] = T.bases, l = Math.hypot(B.x - A.x, B.z - A.z), ax = (B.x - A.x) / l, az = (B.z - A.z) / l, tall = F.w * c.aspect < F.h * 0.8, fov = 50, tan = Math.tan((fov * DEG) / 2), pitch = (tall ? 56 : 50) * DEG, P = (this.cp ??= { pos: new THREE.Vector3(), q: new THREE.Quaternion() }), fwd = tall ? [ax, az] : [az, -ax];
    const L = this.pts.map(([x, z]) => new THREE.Vector3(x, T.surface(x, z), z)), look = L.reduce((v, q) => v.add(q), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, L.length)), dir = new THREE.Vector3(fwd[0] * Math.cos(pitch), -Math.sin(pitch), fwd[1] * Math.cos(pitch)); _m.lookAt(ZERO, dir, UP); P.q.setFromRotationMatrix(_m); const inv = P.q.clone().invert(); let r = 30000, X0, X1, Y0, Y1; const box = () => { X0 = Y0 = 1e9; X1 = Y1 = -1e9; for (const q of L) { _a.copy(q).sub(P.pos).applyQuaternion(inv); const x = _a.x / (-_a.z * tan * c.aspect), y = _a.y / (-_a.z * tan); X0 = Math.min(X0, x); X1 = Math.max(X1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); } };
    for (let i = 0; i < 14; i++) { P.pos.copy(look).addScaledVector(dir, -r); box(); const cx = (F.x - 0.5) * 2, cy = (0.5 - F.y) * 2, k = Math.max((X1 - X0) / (F.w * 1.52), (Y1 - Y0) / (F.h * 1.3)); _a.set(((X0 + X1) / 2 - cx) * r * tan * c.aspect, ((Y0 + Y1) / 2 - cy) * r * tan, 0).applyQuaternion(P.q); look.x += _a.x; look.z += _a.z; if (Math.abs(_a.y) > 1) { const s = _a.y / Math.sin(pitch); look.x += fwd[0] * s * Math.cos(pitch); look.z += fwd[1] * s * Math.cos(pitch); } r = clamp(r * clamp(k, 0.7, 1.4), 19000, 62000); }
    P.pos.copy(look).addScaledVector(dir, -r); P.fov = fov; P.r = r; return P;
  }
  /** Remembers where the camera is, so that it can glide to the next thing. */
  leave() { if (this.g.still) return; this.was = { pos: this.home.clone().sub(this.sea ? this.sea.lead.pos : ZERO), q: this.hd.clone(), L: this.aim.L, k: this.aim.k, az: this.azN ?? this.az, el: this.elN ?? this.el }; this.mt = 0; }
  /** Where the names of the buildings belong on the screen, from 0 to 1: { k, x, y, d } */
  names() { const Y = this.g.world.scenery.yard; return Y ? Object.entries(SITES).map(([k, f]) => { const [x, z, h] = f(Y.levels[k]); return { k, ...this.spot(Y.at(x, z, h + 2.4, _a)) }; }) : []; }
  /** Where a place in the world is on the screen, from 0 to 1, and how far away. */
  spot(p) { const c = this.g.world.camera, tan = Math.tan((c.fov * DEG) / 2); _q.copy(c.quaternion).invert(); _a.copy(p).sub(c.position).applyQuaternion(_q); return { x: 0.5 + _a.x / (-_a.z * tan * c.aspect * 2), y: 0.5 - _a.y / (-_a.z * tan * 2), d: -_a.z }; }
  /** Shows another fleet, and what of it to look at: null for the jet on deck, 'fleet' for all of it, or one class of ship. */
  sail(fleet, look) { if (!this.sea) return; if (fleet) this.sea.set(fleet); if (look !== undefined && look !== this.look) { this.leave(); this.look = look; if (look) this.drop(); this.zoom = 1; if (look === 'fleet') this.el = Math.max(this.el, 0.24); } }
  /** What the camera goes round: its middle, the way it points and how big it is. */
  target() {
    const A = this.aim, S = this.sea, Y = this.yard; if (Y) { const W = this.g.world.scenery.yard, s = SITES[Y.look]?.(W.levels[Y.look]); if (Y.look === 'jets') { const [a, z] = Y.jets; W.at((a + z) / 2, -50, 1.8, this.home); A.L = Math.min(110, z - a + 24); A.k = 0.55; } else if (s) { W.at(s[0], s[1], s[2] * 0.42, this.home); A.L = s[3]; A.k = 0.8; } else if (this.tall) { const l = W.levels, x0 = SITES.arms(l.arms)[0], x1 = SITES.hangar(l.hangar)[0]; A.L = 66; A.k = 0.75; const see = A.L * 0.58, a = x0 - 24 + see, z = x1 + 40 - see, m = (x0 + x1) / 2; Y.lim = a < z ? [a, z] : [m - 10, m + 10]; Y.x = clamp(Y.x ?? 24, ...Y.lim); W.at(Y.x, -16, 9, this.home); } else { const w = this.whole(W); this.home.copy(w.home); A.L = w.L; A.k = 0.01; } this.hd.setFromAxisAngle(UP, W.ry); } else if (this.look && S) { const u = this.look === 'fleet' ? null : S.ships.find((q) => q.type === this.look); if (u) { this.home.copy(u.pos).setY(u.k.H * 0.55); A.L = u.k.L * 1.04; A.k = 0.8; } else { let r = 200, zm = 0; for (const q of S.ships) { r = Math.max(r, Math.hypot(q.sx, q.sz) + q.k.L * 0.4); zm += q.sz / S.ships.length; } const w = toWorld(S.lead, 0, zm); this.home.set(w.x, 12, w.z); A.L = r * 1.28; A.k = 0.62; } this.hd.setFromAxisAngle(UP, S.lead.ry); }
    else { const p = this.p; this.home.copy(p.pos); this.home.y += p.shape.top * 0.12; this.hd.copy(p.f.quat); A.L = Math.max(p.shape.len, p.shape.span * 0.95); A.k = 1; }
    if (this.mt < 1 && this.was) { const k = smooth(0, 1, this.mt), w = this.was; _c.copy(w.pos).add(S ? S.lead.pos : ZERO); this.home.lerpVectors(_c, this.home, k); this.hd.copy(_q.copy(w.q).slerp(this.hd, k)); A.L = Math.exp(Math.log(w.L) * (1 - k) + Math.log(A.L) * k); }
  }
  /** The place from which every building and every aircraft of the yard fits into the free part of the screen. */
  whole(W) {
    const Y = this.yard, F = this.F, c = this.g.world.camera, asp = c.aspect, key = [asp, F.x, F.y, F.w, F.h, this.az0, this.el0, ...Y.jets].map((v) => v.toFixed(2)).join() + Object.values(W.levels).join(); if (Y.fit?.key === key) return Y.fit; const tan = Math.tan(18 * DEG), el = this.el0, az = this.az0, ce = Math.cos(el), hd = new THREE.Quaternion().setFromAxisAngle(UP, W.ry), out = new THREE.Vector3(Math.sin(az) * ce, Math.sin(el), -Math.cos(az) * ce).applyQuaternion(hd), P = [], home = new THREE.Vector3(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), ox = (F.x - 0.5) * 2 * tan * asp, oy = (0.5 - F.y) * 2 * tan, off = new THREE.Quaternion().setFromUnitVectors(_f, new THREE.Vector3(-ox, -oy, -1).normalize());
    for (const [k, f] of Object.entries(SITES)) { const [x, z, h, w] = f(W.levels[k]); for (const s of [-0.4, 0.4]) P.push(W.at(x + s * w, z, k === 'tower' ? h * 0.8 : h + 5, new THREE.Vector3())); } P.push(W.at(Y.jets[0] - 10, -60, 0, new THREE.Vector3()), W.at(Y.jets[1] + 10, -60, 0, new THREE.Vector3())); for (const p of P) home.addScaledVector(p, 1 / P.length); let r = 240; const flat = new THREE.Vector3(out.x, 0, out.z).normalize();
    for (let i = 0; i < 16; i++) { pos.copy(home).addScaledVector(out, r); _m.lookAt(pos, home, UP); q.setFromRotationMatrix(_m).multiply(off); _q.copy(q).invert(); let X0 = 9, X1 = -9, Y0 = 9, Y1 = -9; for (const p of P) { _a.copy(p).sub(pos).applyQuaternion(_q); const x = _a.x / (-_a.z * tan * asp), y = _a.y / (-_a.z * tan); X0 = Math.min(X0, x); X1 = Math.max(X1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); } const cx = (F.x - 0.5) * 2, cy = (0.5 - F.y) * 2, k = Math.max((X1 - X0) / (F.w * 1.86), (Y1 - Y0) / (F.h * 1.5)); _b.set(1, 0, 0).applyQuaternion(q).setY(0).normalize(); home.addScaledVector(_b, ((X0 + X1) / 2 - cx) * r * tan * asp * 0.9).addScaledVector(flat, clamp(-((Y0 + Y1) / 2 - cy) * r * tan / Math.max(0.2, Math.sin(el)), -60, 60) * 0.5); r = clamp(r * clamp(k, 0.75, 1.35), 70, 700); }
    return (Y.fit = { key, home, L: (r / 1.04 / 0.56) * tan * asp * F.w });
  }
  /** Starts the camera on the sunlit side, in front of the wing. */
  light() { const d = this.g.world.atmo.dir, f = _a.set(0, 0, -1).applyQuaternion(this.hd), r = wrapPi(Math.atan2(d.x, -d.z) - Math.atan2(f.x, -f.z)), s = r < 0 ? -1 : 1; this.az = this.yard ? (this.yard.look ? s * 0.46 : this.tall ? s * 0.2 : 1.05) : s * clamp(Math.abs(r) + 0.35, 0.6, 1.2); this.az0 = this.az; this.el = this.yard ? (this.yard.look === 'rooms' ? 0.42 : this.yard.look ? 0.22 : this.tall ? 0.34 : 0.27) : this.look === 'fleet' ? 0.27 : this.look ? 0.13 : 0.11; this.el0 = this.el; this.zoom = 1; }
  /** Fills the rest of the line with other jets, one at a time so the page stays smooth. */
  async friends(mates, job) {
    const own = this.g.world.scenery.yard, id = this.p.id, few = this.g.world.gfx.name === 'low', big = this.p.shape.span > 22, all = mates ?? fightersOf(AIRCRAFT[id].nation).filter((q) => q !== id).map((q) => ({ id: q, scheme: 0 })), list = big ? [] : all.slice(0, few ? 1 : 4), spots = [4, 6, 3, 7], out = []; own?.life.stand([{ x: 50, z: -23, len: this.p.shape.len, span: this.p.shape.span }]); this.g.stage.park([]); for (const [i, q] of list.entries()) { await new Promise((r) => setTimeout(r, 140)); if (job !== this.job || !this.on || this.yard) return; out.push(own ? { ...q, u: YARD.u - 40, v: YARD.v + 14 - i * 22 } : { ...q, base: 0, spot: spots[i] }); this.g.stage.park(out); }
  }

  /** A narrow screen shows only a part of the yard and is swiped along it. */
  get tall() { return this.g.world.camera.aspect < 0.85; }
  drag(dx, dy) { const Y = this.yard; this.touched = performance.now(); if (Y && !Y.look && this.tall) { const c = this.g.world.camera; Y.x = clamp(Y.x + (dx * 2 * Math.tan((c.fov * DEG) / 2) * c.aspect * this.dist) / innerWidth, ...Y.lim); this.el = clamp(this.el + dy * 0.0024, 0.09, 0.7); return; } this.az = this.yard ? clamp(this.az - dx * 0.0055, -1.3, 1.3) : this.az - dx * 0.0055; this.vaz = -dx * 0.0055 * 20; this.el = clamp(this.el + dy * 0.004, this.yard ? 0.05 : 0.015, 0.95); }
  wheel(d) { this.zoom = clamp(this.zoom * Math.exp(d * 0.0011), this.look ? 0.35 : 0.55, 1.9); this.touched = performance.now(); }
  get busy() { return performance.now() - this.touched < 1500 || this.mt < 1 || this.sky !== (this.high ? 1 : 0); }

  frame(dt) {
    if (!this.on) return; const g = this.g; this.t += dt; g.world.scenery.yard?.rise(dt); if (performance.now() - this.touched > 1500) { if (!g.still) { if (this.yard) { const Y = this.yard; this.sway = (this.sway ?? 0) + dt; this.az += (this.az0 + (Y.look ? 0.16 : 0.09) * Math.sin(this.sway * 0.13) - this.az) * Math.min(1, dt * 0.6); if (this.tall && !Y.look && Y.lim) { Y.way ??= -1; Y.x += dt * 1.5 * Y.way; if (Y.x <= Y.lim[0] || Y.x >= Y.lim[1]) Y.way = Y.x <= Y.lim[0] ? 1 : -1; } } else this.az += dt * (this.look === 'fleet' ? 0.02 : 0.035); } this.vaz = 0; } this.mt = Math.min(1, this.mt + dt / 1.3); this.sky = clamp(this.sky + ((this.high ? 1 : -1) * dt) / 1.8); this.sea?.frame(dt); g.stage.camera = g.world.camera; this.target(); this.place(dt); this.view?.update(dt, 1); const fx = g.world.gfx.fx; fx.black = fx.red = fx.grey = fx.hurt = 0;
  }
  /** Puts the camera so the subject sits in the part of the screen the menus leave free. */
  place(dt, snap) {
    const g = this.g, c = g.world.camera, S = this.sea, F = this.F; for (const i in F) F[i] = snap || g.still ? this.free[i] : damp(F[i], this.free[i], 7, dt); if (snap && this.stub) this.target(); const { L, k } = this.aim, fov = this.yard && this.tall ? 50 : 36, tan = Math.tan((fov * DEG) / 2), asp = c.aspect, fit = Math.max((L * (k === 1 && !this.tall ? 0.62 : 0.56)) / (tan * asp * F.w), (L * 0.36 * k) / (tan * F.h)), want = fit * 1.04 * this.zoom; this.dist = snap || this.mt < 1 ? want : damp(this.dist, want, 6, dt); const w = this.mt < 1 ? this.was : null, mk = smooth(0, 1, this.mt), az = (this.azN = w ? w.az + wrapPi(this.az - w.az) * mk : this.az), el = (this.elN = w ? w.el + (this.el - w.el) * mk : this.el), ce = Math.cos(el), out = _d.set(Math.sin(az) * ce, Math.sin(el), -Math.cos(az) * ce).applyQuaternion(this.hd); let r = this.dist; c.position.copy(this.home).addScaledVector(out, r); for (let i = 0; S && i < 14 && S.inside(c.position); i++) { r *= 0.9; c.position.copy(this.home).addScaledVector(out, r); } const gy = (S ? S.b.ground.surface(c.position.x, c.position.z, c.position.y + 4) : g.world.terrain.surface(c.position.x, c.position.z)) + 0.55; if (c.position.y < gy) c.position.y = gy;
    _m.lookAt(c.position, this.home, UP); c.quaternion.setFromRotationMatrix(_m); const ox = (F.x - 0.5) * 2 * tan * asp, oy = (0.5 - F.y) * 2 * tan; _b.set(-ox, -oy, -1).normalize(); c.quaternion.multiply(_q.setFromUnitVectors(_f, _b)); if (c.fov !== fov || c.near !== 0.1) { c.fov = fov; c.near = 0.1; c.updateProjectionMatrix(); } c.userData.inside = false; if (this.sky > 0) { const P = this.chart(), e = smooth(0, 1, this.sky), y = g.world.terrain.bases[0].y, h0 = Math.max(4, c.position.y - y), h1 = P.pos.y - y, w = (Math.exp(Math.log(h0) * (1 - e) + Math.log(h1) * e) - h0) / (h1 - h0); c.position.lerp(P.pos, w); c.quaternion.slerp(P.q, smooth(0.1, 0.9, e)); c.fov = fov + (P.fov - fov) * e; c.updateProjectionMatrix(); if (this.sky === 1) return; } g.world.atmo.shadowAt(this.home, this.look ? clamp(L * 0.56, 60, 420) : this.yard ? clamp(L * 0.66, 40, 170) : g.world.scenery.yard ? Math.max(38, this.p.shape.span * 0.8) : Math.max(17, this.p.shape.span * 0.62, this.p.shape.len * 0.62));
  }
}
const _q = new THREE.Quaternion(), _f = new THREE.Vector3(0, 0, -1), _c = new THREE.Vector3(), _d = new THREE.Vector3();
