// The view from the bridge in carrier command: what the camera looks at while the
// captain is not flying, and the news the crew brings.
import * as THREE from 'three';
import { DEG, clamp, damp } from '../lib/util.js';

const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);
export const LOOKS = ['Alongside', 'Flight deck', 'From above'];
/** How each view begins: turn from the ship's bow, height, distance in ship's lengths. */
const FROM = [[0.62, 0.17, 0.92], [2.72, 0.2, 0.4], [0.02, 1.12, 1.15]];

export class Bridge {
  constructor(g) { this.g = g; this.view = 0; this.pan = [0, 0]; this.now = [0, 0]; this.set(0); }
  get C() { return this.g.battle?.captain ?? null; }
  /** Is the captain on the bridge rather than in a cockpit? */
  get on() { const C = this.C; return !!C && !C.fly; }
  set(v) { this.view = v; [this.yaw, this.pitch, this.zoom] = FROM[v]; this.yawT = this.yaw; this.pitchT = this.pitch; this.zoomT = this.zoom; this.off = this.offY = 0; }
  next() { this.home(); this.set((this.view + 1) % LOOKS.length); return LOOKS[this.view]; }
  /** Stand-in the camera can follow while it looks at the ship. */
  home() { const u = this.C.ship, g = this.g; this.jet = null; g.focus = { ship: u, ghost: true, out: true, alive: false, id: g.player.p?.id, team: 0, pos: u.pos, vel: u.vel }; g.cam.fresh = true; }
  watch(j) { const p = j?.s.plane; if (!p || !p.alive || p.out) return false; this.jet = j; this.g.focus = p; this.g.cam.orbit = 0; this.off = this.offY = 0; this.g.cam.fresh = true; return true; }
  /** Begins, or comes back from flying. */
  enter() { const g = this.g; g.sight.reset(); g.carrier.reset(); g.player.take(this.C.seat.plane); g.watching = true; g.lastKill = null; this.home(); }
  drag(dx, dy) { if (this.jet) { this.off -= dx * 0.006; this.offY = clamp(this.offY + dy * 0.004, -0.5, 1.1); return; } this.yawT -= dx * 0.006; this.pitchT = clamp(this.pitchT + dy * 0.0045, 0.03, 1.45); }
  pull(k) { this.zoomT = clamp(this.zoomT * k, 0.16, 5); }
  follow() { if (this.jet) { const p = this.jet.s.plane; if (this.g.focus !== p || p.out || (!p.alive && p.pos.y < 40)) this.home(); } }

  /** The camera beside the ship. */
  place(cam, dt) {
    const g = this.g, u = this.C.ship, s = g.world.fleet.all.get(u), c = g.world.camera, k = 1 - Math.exp(-dt * 7), L = u.k.L; this.yaw += (this.yawT - this.yaw) * k; this.pitch += (this.pitchT - this.pitch) * k; this.zoom += (this.zoomT - this.zoom) * k;
    const a = this.yaw - (s ? u.ry : 0), d = L * this.zoom; _t.copy(s?.pos ?? u.pos); _t.y = Math.max(_t.y, 0) + (u.D?.y ?? 15) * 0.8; if (this.view === 1) { const q = Math.min(0.2, 0.1 / this.zoom); _t.x -= Math.sin(u.ry) * L * q; _t.z -= Math.cos(u.ry) * L * q; } cam.pos.set(Math.sin(a) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(a) * Math.cos(this.pitch)).multiplyScalar(d).add(_t); _m.lookAt(cam.pos, _t, Y); cam.q.setFromRotationMatrix(_m); void c; return d;
  }
  /** Slides the picture so that what matters is not behind a panel. d: how far away it is. */
  shift(cam, d, dt) { const c = this.g.world.camera, h = Math.tan((c.fov * DEG) / 2) * d; for (const i of [0, 1]) this.now[i] = damp(this.now[i], this.on ? this.pan[i] : 0, 8, dt); _r.set(1, 0, 0).applyQuaternion(cam.q); _u.set(0, 1, 0).applyQuaternion(cam.q); cam.pos.addScaledVector(_r, this.now[0] * h * c.aspect).addScaledVector(_u, this.now[1] * h); }

  // ---- news ---------------------------------------------------------------------------------------
  hear(e, d) {
    const g = this.g, C = this.C, H = g.hud, S = g.sound; if (!C) return; if (e === 'cloud') { H.note('Decoys away'); S?.ui('gate'); return; } if (e !== 'wing') return; const n = d.f?.name ?? '', who = d.j ? `${n} ${d.j.i + 1}` : n;
    if (d.k === 'launch') { H.note(`${n} is taking off`); S?.say?.(`${n}, cleared to launch`, 2, 2, 'deck'); } else if (d.k === 'lost') { H.note(d.more ? `${who} is lost. Another aircraft is coming up from below` : `${who} is lost`, 1); S?.say?.(`We lost ${who}`, 4, 3); } else if (d.k === 'fuel') H.note(`${who} is low on fuel and coming home`); else if (d.k === 'home') H.note(`${who} is back on board`); else if (d.k === 'done') { H.note(`${n}: ${d.u.k.short} is going down, coming home`); S?.say?.('Target destroyed. Coming home', 4, 3); } else if (d.k === 'ready') H.note(`${n} is ready for orders`); else if (d.k === 'shoal') { H.note('Shallow water ahead: the ship is turning away', 1); S?.ui('deny'); }
  }
}
