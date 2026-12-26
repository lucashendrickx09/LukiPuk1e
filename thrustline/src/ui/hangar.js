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

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), SPOT = 5;

export class Hangar {
  constructor(game) { this.g = game; this.az = 0.7; this.el = 0.13; this.zoom = 1; this.vaz = 0; this.free = { x: 0.5, y: 0.5, w: 1, h: 1 }; this.touched = -1e9; this.on = false; this.t = 0; this.job = 0; this.sea = null; this.look = null; this.home = new THREE.Vector3(); this.hd = new THREE.Quaternion(); this.aim = { L: 15, k: 1 }; }

  /** Loads the place and rolls out the jets. sea: {nation, fleet, look} puts everything on the water. */
  async open({ map, when, id, scheme, load, tally = 0, sea = null }, onProgress = () => {}) {
    const g = this.g, job = ++this.job; this.on = false; g.end(); await g.load(map, when, (p) => onProgress(p * 0.8, 'Drawing the map')); if (job !== this.job) return false; onProgress(0.86, sea ? 'Putting to sea' : 'Rolling out the jets'); await nextFrame(); g.stage.b = null; g.stage.eyeOf = null; g.stage.park([]); g.world.scenery.setUnits([]);
    this.sea = sea ? new Armada(g, sea.nation) : null; this.stub = this.sea ? this.sea.b : { terrain: g.world.terrain, clouds: g.world.clouds, mode: 'free', planes: [], units: [], shots: { missiles: [], decoys: [], bullets: [] }, R: Math.random, ev() {}, track: [new Map(), new Map()] }; this.stage = true; this.view = null; this.key = ''; this.look = sea?.look ?? null; if (this.sea) this.sea.set(sea.fleet); if (!this.look) this.set({ id, scheme, load, tally });
    this.mt = 1; this.target(); this.light(); g.world.fx.clear(); this.on = true; this.place(0, true); onProgress(1); if (!this.sea) this.friends(id, job); return true;
  }
  close() { this.job++; this.on = false; this.drop(); this.g.stage.park([]); if (this.sea) { this.sea = null; this.g.stage.clear(); this.g.world.fleet.clear(); } }
  drop() { this.sea?.empty(); if (this.view) { this.view.dispose(); this.view = null; } this.key = ''; }

  /** Swaps the jet, its paint or its weapons. */
  set({ id, scheme = 0, load = 0, tally = 0 }) {
    if (!this.stub || this.look) return; const k = `${id}/${scheme}/${tally}`, st = this.g.stage; if (this.key === k && this.view) { if (this.p.loadIndex !== load) { this.p.arm(load, 0.65); this.p.f.gear = this.p.f.gearT = 1; } return; }
    this.drop(); this.key = k; st.tally = tally; const p = (this.p = new Plane(this.stub, id, 0, { load, scheme, player: true })); if (!(this.sea && this.sea.seat(p))) { const b = this.g.world.terrain.bases[0], [u, v] = PLAN.park[SPOT]; fieldPoint(b, u, v, _a); _a.y = b.y - Math.min(...p.shape.wheels.map((w) => w.y)) + 0.02; p.f.gear = p.f.gearT = 1; p.f.set(_a, b.heading - Math.PI / 2, 0); p.f.flap = 0; } p.f.spool = 0; p.f.sweep = 0; p.f.onGround = true; p.f.axes(); this.view = new JetView(st, p);
  }
  /** Shows another fleet, and what of it to look at: null for the jet on deck, 'fleet' for all of it, or one class of ship. */
  sail(fleet, look) { if (!this.sea) return; if (fleet) this.sea.set(fleet); if (look !== undefined && look !== this.look) { this.blend(); this.look = look; if (look) this.drop(); this.zoom = 1; if (look === 'fleet') this.el = Math.max(this.el, 0.24); } }
  blend() { this.was = { pos: this.home.clone().sub(this.sea.lead.pos), q: this.hd.clone(), L: this.aim.L }; this.mt = 0; }
  /** What the camera goes round: its middle, the way it points and how big it is. */
  target() {
    const A = this.aim, S = this.sea; if (this.look && S) { const u = this.look === 'fleet' ? null : S.ships.find((q) => q.type === this.look); if (u) { this.home.copy(u.pos).setY(u.k.H * 0.55); A.L = u.k.L * 1.04; A.k = 0.8; } else { let r = 200, zm = 0; for (const q of S.ships) { r = Math.max(r, Math.hypot(q.sx, q.sz) + q.k.L * 0.4); zm += q.sz / S.ships.length; } const w = toWorld(S.lead, 0, zm); this.home.set(w.x, 12, w.z); A.L = r * 1.28; A.k = 0.62; } this.hd.setFromAxisAngle(UP, S.lead.ry); }
    else { const p = this.p; this.home.copy(p.pos); this.home.y += p.shape.top * 0.12; this.hd.copy(p.f.quat); A.L = Math.max(p.shape.len, p.shape.span * 0.95); A.k = 1; }
    if (this.mt < 1 && S) { const k = smooth(0, 1, this.mt), w = this.was; _c.copy(w.pos).add(S.lead.pos); this.home.lerpVectors(_c, this.home, k); this.hd.copy(_q.copy(w.q).slerp(this.hd, k)); A.L = Math.exp(Math.log(w.L) * (1 - k) + Math.log(A.L) * k); }
  }
  /** Starts the camera on the sunlit side, in front of the wing. */
  light() { const d = this.g.world.atmo.dir, f = _a.set(0, 0, -1).applyQuaternion(this.hd), r = wrapPi(Math.atan2(d.x, -d.z) - Math.atan2(f.x, -f.z)), s = r < 0 ? -1 : 1; this.az = s * clamp(Math.abs(r) + 0.35, 0.6, 1.2); this.el = this.look === 'fleet' ? 0.27 : this.look ? 0.13 : 0.11; this.zoom = 1; }
  /** Fills the rest of the line with other jets, one at a time so the page stays smooth. */
  async friends(id, job) {
    const n = AIRCRAFT[id].nation, few = this.g.world.gfx.name === 'low', big = this.p.shape.span > 22, list = big ? [] : fightersOf(n).filter((q) => q !== id).slice(0, few ? 1 : 4), spots = [4, 6, 3, 7], out = []; this.g.stage.park([]); for (const [i, q] of list.entries()) { await new Promise((r) => setTimeout(r, 140)); if (job !== this.job || !this.on) return; out.push({ id: q, base: 0, spot: spots[i], scheme: 0 }); this.g.stage.park(out); }
  }

  drag(dx, dy) { this.az -= dx * 0.0055; this.vaz = -dx * 0.0055 * 20; this.el = clamp(this.el + dy * 0.004, 0.015, 0.95); this.touched = performance.now(); }
  wheel(d) { this.zoom = clamp(this.zoom * Math.exp(d * 0.0011), this.look ? 0.35 : 0.55, 1.9); this.touched = performance.now(); }
  get busy() { return performance.now() - this.touched < 1500 || this.mt < 1; }

  frame(dt) {
    if (!this.on) return; const g = this.g; this.t += dt; if (performance.now() - this.touched > 1500) { if (!g.still) this.az += dt * (this.look === 'fleet' ? 0.02 : 0.035); this.vaz = 0; } this.mt = Math.min(1, this.mt + dt / 1.3); this.sea?.frame(dt); g.stage.camera = g.world.camera; this.target(); this.place(dt); this.view?.update(dt, 1); const fx = g.world.gfx.fx; fx.black = fx.red = fx.grey = fx.hurt = 0;
  }
  /** Puts the camera so the subject sits in the part of the screen the menus leave free. */
  place(dt, snap) {
    const g = this.g, c = g.world.camera, S = this.sea, F = this.free, { L, k } = this.aim, fov = 36, tan = Math.tan((fov * DEG) / 2), asp = c.aspect, fit = Math.max((L * 0.56) / (tan * asp * F.w), (L * 0.36 * k) / (tan * F.h)), want = fit * 1.04 * this.zoom; this.dist = snap || this.mt < 1 ? want : damp(this.dist, want, 6, dt); const ce = Math.cos(this.el), out = _d.set(Math.sin(this.az) * ce, Math.sin(this.el), -Math.cos(this.az) * ce).applyQuaternion(this.hd); let r = this.dist; c.position.copy(this.home).addScaledVector(out, r); for (let i = 0; S && i < 14 && S.inside(c.position); i++) { r *= 0.9; c.position.copy(this.home).addScaledVector(out, r); } const gy = (S ? S.b.ground.surface(c.position.x, c.position.z, c.position.y + 4) : g.world.terrain.surface(c.position.x, c.position.z)) + 0.55; if (c.position.y < gy) c.position.y = gy;
    _m.lookAt(c.position, this.home, UP); c.quaternion.setFromRotationMatrix(_m); const ox = (F.x - 0.5) * 2 * tan * asp, oy = (0.5 - F.y) * 2 * tan; _b.set(-ox, -oy, -1).normalize(); c.quaternion.multiply(_q.setFromUnitVectors(_f, _b)); if (c.fov !== fov || c.near !== 0.1) { c.fov = fov; c.near = 0.1; c.updateProjectionMatrix(); } c.userData.inside = false; g.world.atmo.shadowAt(this.home, this.look ? clamp(L * 0.56, 60, 420) : Math.max(17, this.p.shape.span * 0.62, this.p.shape.len * 0.62));
  }
}
const _q = new THREE.Quaternion(), _f = new THREE.Vector3(0, 0, -1), _c = new THREE.Vector3(), _d = new THREE.Vector3();
