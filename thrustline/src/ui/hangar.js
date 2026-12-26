// The live scene behind the menus: the chosen jet on the apron or on a flight
// deck, armed as selected, with a camera that drifts round it and can be dragged.
import * as THREE from 'three';
import { AIRCRAFT, fightersOf } from '../data/aircraft.js';
import { PLAN, fieldPoint } from '../world/scenery.js';
import { Plane } from '../sim/plane.js';
import { JetView } from '../view/jets.js';
import { toWorld } from '../sim/deck.js';
import { DEG, clamp, damp, nextFrame, smooth, wrapPi } from '../lib/util.js';
import { Armada } from './armada.js';
import { liveryKey } from '../aircraft/index.js';
import { shapeOf } from '../sim/plane.js';

/** Where the buildings of the company stand on the field: right of and ahead of its middle, height of the name above them, metres the camera takes in. */
export const SITES = { hangar: [690, 230, 21, 150], brief: [796, 60, 13, 74], shop: [690, -160, 21, 150], arms: [730, -760, 12, 150], rooms: [780, -30, 13, 74], tower: [668, 24, 33, 78] };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3(), SPOT = 5;

export class Hangar {
  constructor(game) { this.g = game; this.az = 0.7; this.el = 0.13; this.zoom = 1; this.vaz = 0; this.free = { x: 0.5, y: 0.5, w: 1, h: 1 }; this.touched = -1e9; this.on = false; this.t = 0; this.job = 0; this.sea = null; this.yard = null; this.look = null; this.home = new THREE.Vector3(); this.hd = new THREE.Quaternion(); this.aim = { L: 15, k: 1 }; }

  /** Loads the place and rolls out the jets. grow: how far a company has built its field; sea: {nation, fleet, look} puts everything on the water; yard: {list, look} shows the whole airfield of a company. */
  async open({ map, when, id, scheme, load, tally = 0, sea = null, yard = null, mates = null, grow = null }, onProgress = () => {}) {
    const g = this.g, job = ++this.job; this.on = false; g.end(); await g.load(map, when, (p) => onProgress(p * 0.8, 'Drawing the map')); if (job !== this.job) return false; g.world.scenery.grow(grow); onProgress(0.86, sea ? 'Putting to sea' : 'Rolling out the jets'); await nextFrame(); g.stage.b = null; g.stage.eyeOf = null; g.stage.park([]); g.world.scenery.setUnits([]);
    this.sea = sea ? new Armada(g, sea.nation) : null; this.stub = this.sea ? this.sea.b : { terrain: g.world.terrain, clouds: g.world.clouds, mode: 'free', planes: [], units: [], shots: { missiles: [], decoys: [], bullets: [] }, R: Math.random, ev() {}, track: [new Map(), new Map()] }; this.stage = true; this.view = null; this.key = ''; this.yard = null; this.look = sea?.look ?? null; if (this.sea) this.sea.set(sea.fleet); if (yard) this.field(yard.list, yard.look); else if (!this.look) this.set({ id, scheme, load, tally });
    this.mt = 1; this.target(); this.light(); g.world.fx.clear(); this.on = true; this.place(0, true); onProgress(1); if (!this.sea && !yard) this.friends(mates, job); return true;
  }
  close() { this.job++; this.on = false; this.drop(); this.g.stage.park([]); this.yard = null; if (this.sea) { this.sea = null; this.g.stage.clear(); this.g.world.fleet.clear(); } }
  drop() { this.sea?.empty(); if (this.view) { this.view.dispose(); this.view = null; } this.key = ''; }

  /** Swaps the jet, its paint or its weapons. */
  set({ id, scheme = 0, load = 0, tally = 0 }) {
    if (!this.stub || this.look) return; if (this.yard) { this.leave(); this.yard = null; this.g.stage.park([]); this.zoom = 1; } const k = `${id}/${liveryKey(scheme)}/${tally}`, st = this.g.stage; if (this.key === k && this.view) { if (this.p.loadIndex !== load) { this.p.arm(load, 0.65); this.p.f.gear = this.p.f.gearT = 1; } return; }
    this.drop(); this.key = k; st.tally = tally; const p = (this.p = new Plane(this.stub, id, 0, { load, scheme, player: true })); if (!(this.sea && this.sea.seat(p))) { const b = this.g.world.terrain.bases[0], [u, v] = PLAN.park[SPOT]; fieldPoint(b, u, v, _a); _a.y = b.y - Math.min(...p.shape.wheels.map((w) => w.y)) + 0.02; p.f.gear = p.f.gearT = 1; p.f.set(_a, b.heading - Math.PI / 2, 0); p.f.flap = 0; } p.f.spool = 0; p.f.sweep = 0; p.f.onGround = true; p.f.axes(); this.view = new JetView(st, p);
  }
  /** The whole airfield: the company's aircraft in one line in front of the hangars, and a camera that glides along it or goes and looks at a building. list: [{id, scheme, tally}] */
  field(list, look = null) {
    if (!this.stub) return; const first = !this.yard, b = this.g.world.terrain.bases[0], few = { low: 4, medium: 7 }[this.g.world.gfx.name] ?? 12, l = list.slice(0, few), W = l.map((q) => shapeOf(q.id).span + 5.5), all = W.reduce((a, w) => a + w, 0), out = []; let v = all / 2; if (!first && this.yard.look !== look) this.leave(); if (first) { if (this.view) this.leave(); this.drop(); this.zoom = 1; }
    l.forEach((q, i) => { v -= W[i] / 2; const S = shapeOf(q.id); out.push({ ...q, u: 574 - S.len * 0.1, v }); v -= W[i] / 2; }); const run = Math.max(0, all / 2 - 33), y = this.yard; this.yard = { list: l, look, sum: all, W: clamp(all * 1.1, 62, 74), run, at: clamp(y?.at ?? run, -run, run), way: y?.way ?? -1 }; const key = JSON.stringify(out.map((q) => [q.id, q.u, q.v, liveryKey(q.scheme), q.tally])); if (key === this.lined && !first) return; this.lined = key; const job = this.job; this.rolls = (this.rolls ?? 0) + 1; const my = this.rolls;
    (async () => { const st = this.g.stage; for (let n = first ? Math.min(3, out.length) : out.length; ; n++) { if (my !== this.rolls || job !== this.job || !this.yard) return; st.park(out.slice(0, n)); if (n >= out.length) return; await new Promise((r) => setTimeout(r, 90)); } })(); void b;
  }
  /** Something new has been built. */
  build(levels) { if (this.on && !this.sea) this.g.world.scenery.grow(levels, true); }
  /** Remembers where the camera is, so that it can glide to the next thing. */
  leave() { this.was = { pos: this.home.clone().sub(this.sea ? this.sea.lead.pos : ZERO), q: this.hd.clone(), L: this.aim.L, k: this.aim.k }; this.mt = 0; }
  /** Where the names of the buildings belong on the screen, from 0 to 1: { k, x, y, d } */
  names() {
    const g = this.g, c = g.world.camera, b = g.world.terrain.bases[0], tan = Math.tan((c.fov * DEG) / 2); _q.copy(c.quaternion).invert(); return Object.entries(SITES).map(([k, [u, v, h]]) => { fieldPoint(b, u, v, _a); _a.y = b.y + h; _a.sub(c.position).applyQuaternion(_q); return { k, x: 0.5 + _a.x / (-_a.z * tan * c.aspect * 2), y: 0.5 - _a.y / (-_a.z * tan * 2), d: -_a.z }; });
  }
  /** Shows another fleet, and what of it to look at: null for the jet on deck, 'fleet' for all of it, or one class of ship. */
  sail(fleet, look) { if (!this.sea) return; if (fleet) this.sea.set(fleet); if (look !== undefined && look !== this.look) { this.leave(); this.look = look; if (look) this.drop(); this.zoom = 1; if (look === 'fleet') this.el = Math.max(this.el, 0.24); } }
  /** What the camera goes round: its middle, the way it points and how big it is. */
  target() {
    const A = this.aim, S = this.sea, Y = this.yard; if (Y) { const b = this.g.world.terrain.bases[0], s = SITES[Y.look]; if (Y.look === 'jets') { fieldPoint(b, 574, 0, this.home); this.home.y += 1.6; A.L = Y.sum * 1.02; A.k = 0.62; } else if (s) { fieldPoint(b, s[0], s[1], this.home); this.home.y += s[2] * 0.42; A.L = s[3]; A.k = 0.8; } else { fieldPoint(b, 584, Y.at, this.home); this.home.y += 5; A.L = Y.W; A.k = 0.6; } this.hd.setFromAxisAngle(UP, Math.PI / 2 - b.heading); } else if (this.look && S) { const u = this.look === 'fleet' ? null : S.ships.find((q) => q.type === this.look); if (u) { this.home.copy(u.pos).setY(u.k.H * 0.55); A.L = u.k.L * 1.04; A.k = 0.8; } else { let r = 200, zm = 0; for (const q of S.ships) { r = Math.max(r, Math.hypot(q.sx, q.sz) + q.k.L * 0.4); zm += q.sz / S.ships.length; } const w = toWorld(S.lead, 0, zm); this.home.set(w.x, 12, w.z); A.L = r * 1.28; A.k = 0.62; } this.hd.setFromAxisAngle(UP, S.lead.ry); }
    else { const p = this.p; this.home.copy(p.pos); this.home.y += p.shape.top * 0.12; this.hd.copy(p.f.quat); A.L = Math.max(p.shape.len, p.shape.span * 0.95); A.k = 1; }
    if (this.mt < 1 && this.was) { const k = smooth(0, 1, this.mt), w = this.was; _c.copy(w.pos).add(S ? S.lead.pos : ZERO); this.home.lerpVectors(_c, this.home, k); this.hd.copy(_q.copy(w.q).slerp(this.hd, k)); A.L = Math.exp(Math.log(w.L) * (1 - k) + Math.log(A.L) * k); }
  }
  /** Starts the camera on the sunlit side, in front of the wing. */
  light() { const d = this.g.world.atmo.dir, f = _a.set(0, 0, -1).applyQuaternion(this.hd), r = wrapPi(Math.atan2(d.x, -d.z) - Math.atan2(f.x, -f.z)), s = r < 0 ? -1 : 1; this.az = this.yard ? s * clamp(Math.abs(r), 0.3, 0.6) : s * clamp(Math.abs(r) + 0.35, 0.6, 1.2); this.el = this.yard ? 0.13 : this.look === 'fleet' ? 0.27 : this.look ? 0.13 : 0.11; this.zoom = 1; }
  /** Fills the rest of the line with other jets, one at a time so the page stays smooth. */
  async friends(mates, job) {
    const id = this.p.id, few = this.g.world.gfx.name === 'low', big = this.p.shape.span > 22, all = mates ?? fightersOf(AIRCRAFT[id].nation).filter((q) => q !== id).map((q) => ({ id: q, scheme: 0 })), list = big ? [] : all.slice(0, few ? 1 : 4), spots = [4, 6, 3, 7], out = []; this.g.stage.park([]); for (const [i, q] of list.entries()) { await new Promise((r) => setTimeout(r, 140)); if (job !== this.job || !this.on || this.yard) return; out.push({ ...q, base: 0, spot: spots[i] }); this.g.stage.park(out); }
  }

  drag(dx, dy) { this.az -= dx * 0.0055; this.vaz = -dx * 0.0055 * 20; this.el = clamp(this.el + dy * 0.004, 0.015, 0.95); this.touched = performance.now(); }
  wheel(d) { this.zoom = clamp(this.zoom * Math.exp(d * 0.0011), this.look ? 0.35 : 0.55, 1.9); this.touched = performance.now(); }
  get busy() { return performance.now() - this.touched < 1500 || this.mt < 1; }

  frame(dt) {
    if (!this.on) return; const g = this.g; this.t += dt; if (g.world.scenery.rising.length) g.world.scenery.rise(dt); if (performance.now() - this.touched > 1500) { if (!g.still) { if (this.yard) { this.way = (this.az > 0.8 ? -1 : this.az < -0.8 ? 1 : (this.way ?? 1)); this.az += dt * 0.014 * this.way; const Y = this.yard; if (Y.run && !Y.look) { Y.at += dt * 1.9 * Y.way; if (Math.abs(Y.at) > Y.run) { Y.at = clamp(Y.at, -Y.run, Y.run); Y.way = -Y.way; } } } else this.az += dt * (this.look === 'fleet' ? 0.02 : 0.035); } this.vaz = 0; } this.mt = Math.min(1, this.mt + dt / 1.3); this.sea?.frame(dt); g.stage.camera = g.world.camera; this.target(); this.place(dt); this.view?.update(dt, 1); const fx = g.world.gfx.fx; fx.black = fx.red = fx.grey = fx.hurt = 0;
  }
  /** Puts the camera so the subject sits in the part of the screen the menus leave free. */
  place(dt, snap) {
    const g = this.g, c = g.world.camera, S = this.sea, F = this.free, { L, k } = this.aim, fov = 36, tan = Math.tan((fov * DEG) / 2), asp = c.aspect, fit = Math.max((L * 0.56) / (tan * asp * F.w), (L * 0.36 * k) / (tan * F.h)), want = fit * 1.04 * this.zoom; this.dist = snap || this.mt < 1 ? want : damp(this.dist, want, 6, dt); const ce = Math.cos(this.el), out = _d.set(Math.sin(this.az) * ce, Math.sin(this.el), -Math.cos(this.az) * ce).applyQuaternion(this.hd); let r = this.dist; c.position.copy(this.home).addScaledVector(out, r); for (let i = 0; S && i < 14 && S.inside(c.position); i++) { r *= 0.9; c.position.copy(this.home).addScaledVector(out, r); } const gy = (S ? S.b.ground.surface(c.position.x, c.position.z, c.position.y + 4) : g.world.terrain.surface(c.position.x, c.position.z)) + 0.55; if (c.position.y < gy) c.position.y = gy;
    _m.lookAt(c.position, this.home, UP); c.quaternion.setFromRotationMatrix(_m); const ox = (F.x - 0.5) * 2 * tan * asp, oy = (0.5 - F.y) * 2 * tan; _b.set(-ox, -oy, -1).normalize(); c.quaternion.multiply(_q.setFromUnitVectors(_f, _b)); if (c.fov !== fov || c.near !== 0.1) { c.fov = fov; c.near = 0.1; c.updateProjectionMatrix(); } c.userData.inside = false; g.world.atmo.shadowAt(this.home, this.look ? clamp(L * 0.56, 60, 420) : this.yard ? clamp(L * 0.62, 46, 130) : Math.max(17, this.p.shape.span * 0.62, this.p.shape.len * 0.62));
  }
}
const _q = new THREE.Quaternion(), _f = new THREE.Vector3(0, 0, -1), _c = new THREE.Vector3(), _d = new THREE.Vector3();
