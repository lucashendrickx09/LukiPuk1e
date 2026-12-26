// The live flight line behind the menus: the chosen jet on the apron, armed as
// selected, with a camera that drifts round it and can be dragged.
import * as THREE from 'three';
import { AIRCRAFT, fightersOf } from '../data/aircraft.js';
import { PLAN, fieldPoint } from '../world/scenery.js';
import { Plane } from '../sim/plane.js';
import { JetView } from '../view/jets.js';
import { DEG, clamp, damp, nextFrame, wrapPi } from '../lib/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), SPOT = 5;

export class Hangar {
  constructor(game) { this.g = game; this.az = 0.7; this.el = 0.13; this.zoom = 1; this.vaz = 0; this.free = { x: 0.5, y: 0.5, w: 1, h: 1 }; this.touched = -1e9; this.on = false; this.t = 0; this.job = 0; }

  /** Loads the place and rolls out the jets. */
  async open({ map, when, id, scheme, load, tally = 0 }, onProgress = () => {}) {
    const g = this.g, job = ++this.job; this.on = false; g.end(); await g.load(map, when, (p) => onProgress(p * 0.8, 'Drawing the map')); if (job !== this.job) return false; onProgress(0.86, 'Rolling out the jets'); await nextFrame(); this.stub = { terrain: g.world.terrain, clouds: g.world.clouds, mode: 'free', planes: [], units: [], shots: { missiles: [], decoys: [], bullets: [] }, R: Math.random, ev() {}, track: [new Map(), new Map()] };
    g.stage.b = null; g.stage.eyeOf = null; g.world.scenery.setUnits([]); this.stage = true; this.view = null; this.key = ''; this.set({ id, scheme, load, tally }); this.light(); g.world.fx.clear(); this.on = true; this.place(0, true); onProgress(1); this.friends(id, job); return true;
  }
  close() { this.job++; this.on = false; this.drop(); this.g.stage.park([]); }
  drop() { if (this.view) { this.view.dispose(); this.view = null; } }

  /** Swaps the jet, its paint or its weapons. */
  set({ id, scheme = 0, load = 0, tally = 0 }) {
    if (!this.stub) return; const k = `${id}/${scheme}/${tally}`, st = this.g.stage; if (this.key === k && this.view) { if (this.p.loadIndex !== load) { const f = this.p.f; this.p.arm(load, 0.65); this.p.f.gear = this.p.f.gearT = 1; void f; } return; }
    this.drop(); this.key = k; st.tally = tally; const p = (this.p = new Plane(this.stub, id, 0, { load, scheme, player: true })), b = this.g.world.terrain.bases[0], [u, v] = PLAN.park[SPOT]; fieldPoint(b, u, v, _a); _a.y = b.y - Math.min(...p.shape.wheels.map((w) => w.y)) + 0.02; p.f.gear = p.f.gearT = 1; p.f.set(_a, b.heading - Math.PI / 2, 0); p.f.spool = 0; p.f.sweep = 0; p.f.onGround = true; p.f.flap = 0; p.f.axes(); this.view = new JetView(st, p); this.home = p.pos.clone(); this.home.y += p.shape.top * 0.12;
  }
  /** Starts the camera on the sunlit side, in front of the wing. */
  light() { const d = this.g.world.atmo.dir, f = this.p.f.fwd, r = wrapPi(Math.atan2(d.x, -d.z) - Math.atan2(f.x, -f.z)), s = r < 0 ? -1 : 1; this.az = s * clamp(Math.abs(r) + 0.35, 0.6, 1.2); this.el = 0.11; this.zoom = 1; }
  /** Fills the rest of the line with other jets, one at a time so the page stays smooth. */
  async friends(id, job) {
    const n = AIRCRAFT[id].nation, few = this.g.world.gfx.name === 'low', big = this.p.shape.span > 22, list = big ? [] : fightersOf(n).filter((q) => q !== id).slice(0, few ? 1 : 4), spots = [4, 6, 3, 7], out = []; this.g.stage.park([]); for (const [i, q] of list.entries()) { await new Promise((r) => setTimeout(r, 140)); if (job !== this.job || !this.on) return; out.push({ id: q, base: 0, spot: spots[i], scheme: 0 }); this.g.stage.park(out); }
  }

  drag(dx, dy) { this.az -= dx * 0.0055; this.vaz = -dx * 0.0055 * 20; this.el = clamp(this.el + dy * 0.004, 0.015, 0.95); this.touched = performance.now(); }
  wheel(d) { this.zoom = clamp(this.zoom * Math.exp(d * 0.0011), 0.55, 1.9); this.touched = performance.now(); }
  get busy() { return performance.now() - this.touched < 1500; }

  frame(dt) {
    if (!this.on) return; const g = this.g; this.t += dt; if (!this.busy) { if (!g.still) this.az += dt * 0.035; this.vaz = 0; } g.stage.camera = g.world.camera; this.place(dt); this.view?.update(dt, 1); const fx = g.world.gfx.fx; fx.black = fx.red = fx.grey = fx.hurt = 0;
  }
  /** Puts the camera so the jet sits in the part of the screen the menus leave free. */
  place(dt, snap) {
    const g = this.g, c = g.world.camera, p = this.p, F = this.free, L = Math.max(p.shape.len, p.shape.span * 0.95), fov = 36, tan = Math.tan((fov * DEG) / 2), asp = c.aspect, fit = Math.max((L * 0.56) / (tan * asp * F.w), (L * 0.36) / (tan * F.h)); const want = fit * 1.04 * this.zoom; this.dist = snap ? want : damp(this.dist, want, 6, dt); const ce = Math.cos(this.el), hd = p.f.quat; _a.set(Math.sin(this.az) * ce, Math.sin(this.el), -Math.cos(this.az) * ce).applyQuaternion(hd); c.position.copy(this.home).addScaledVector(_a, this.dist); const gy = g.world.terrain.surface(c.position.x, c.position.z) + 0.55; if (c.position.y < gy) c.position.y = gy;
    _m.lookAt(c.position, this.home, UP); c.quaternion.setFromRotationMatrix(_m); const ox = (F.x - 0.5) * 2 * tan * asp, oy = (0.5 - F.y) * 2 * tan; _b.set(-ox, -oy, -1).normalize(); c.quaternion.multiply(_q.setFromUnitVectors(_f, _b)); if (c.fov !== fov || c.near !== 0.1) { c.fov = fov; c.near = 0.1; c.updateProjectionMatrix(); } c.userData.inside = false; g.world.atmo.shadowAt(p.pos, Math.max(17, p.shape.span * 0.62, p.shape.len * 0.62));
  }
}
const _q = new THREE.Quaternion(), _f = new THREE.Vector3(0, 0, -1);
