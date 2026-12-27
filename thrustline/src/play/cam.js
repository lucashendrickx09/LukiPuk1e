// Cameras: chase, cockpit, nose, fly-by, target view and wreck views. The ones that follow a
// weapon (ride.js) and look down on a bombing run (sight.js) take over from here.
import * as THREE from 'three';
import { DEG, clamp, damp, lerp, smooth } from '../lib/util.js';
import { level } from './player.js';
import { view as weapon } from './ride.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, _a = new V3(), _b = new V3(), _c = new V3(), _q = new Q(), _r = new Q(), _m = new THREE.Matrix4(), FWD = new V3(0, 0, -1), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
export const VIEWS = ['Chase', 'Cockpit', 'Nose', 'Fly-by'];
const OPEN = 3;

export class Cam {
  constructor(game) { this.g = game; this.c = game.world.camera; this.view = 0; this.q = new Q(); this.pos = new V3(); this.padlock = false; this.fov = 64; this.dist = 1; this.t = 0; this.orbit = 0; this.fly = new V3(); this.flyT = 0; this.back = 0; this.opening = 0; }
  /** The first seconds of a mission that begins in the air: once around the jet, from its nose to behind it. */
  open() { const p = this.g.player.p; this.opening = this.g.still || this.view || !p || p.f.onGround ? 0 : OPEN; this.side = Math.random() < 0.5 ? -1 : 1; }
  orbitIn(dt, pos, L, d, h, fov) {
    const I = this.g.input, c = this.c; if (this.opening > 0.45 && (I.hit.size || I.pad || I.touch?.on && (I.touch.x || I.touch.y || Object.keys(I.touch.hit).length))) this.opening = 0.45; this.opening = Math.max(0, this.opening - dt); const t = 1 - this.opening / OPEN, e = t * t * (3 - 2 * t), a = (1 - e) * 2.55 * this.side, R = lerp(L * 1.25 + 5, d, e); this.pos.set(Math.sin(a) * R, lerp(L * 0.1, h, e), Math.cos(a) * R).applyQuaternion(_r).add(pos); _m.lookAt(this.pos, _a.copy(pos).addScaledVector(_b.copy(Y).applyQuaternion(_r), h * 0.35), Y); c.quaternion.setFromRotationMatrix(_m).slerp(_r, smooth(0.45, 1, e)); return lerp(46, fov, e);
  }
  /** The next view. With bombs chosen, the bombing camera comes right after the first one. */
  next() { const S = this.g.sight; if (S.on) { S.leave(); this.view = 1; } else if (this.view === 0 && S.can()) return S.toggle(true); else this.view = (this.view + 1) % VIEWS.length; this.flyT = 0; this.g.hud.note(`${VIEWS[this.view]} view`); this.snap = true; }
  get inside() { return this.view === 1 && this.live; }

  update(dt) {
    const g = this.g, c = this.c, P = g.player, p = g.focus, st = g.stage; if (!p) return; if (g.extras.ride) { st.eyeOf = p; weapon(g.extras, this, dt); return; } if (g.sight.on && p === P.p) { st.eyeOf = p; g.sight.view(this, dt); return; } const j = st.jets.get(p), pos = j ? j.pos : p.pos, quat = j ? j.quat : p.f.quat, f = p.f, L = p.shape.len, mine = p === P.p && p.alive && !p.out; this.live = mine; this.t += dt; const view = mine ? this.view : 0; let fov = this.fov, near = 0.1; st.eyeOf = p; st.camHides = false; c.userData.inside = false;
    const zoom = mine ? P.zoom : 0; if (this.snap) { this.snap = false; this.fresh = true; }
    if (!mine) { // watching the wreck or another jet
      this.orbit += dt * 0.16; _a.copy(FWD).applyQuaternion(this.q); _q.setFromAxisAngle(Y, this.orbit + P.look.x).multiply(_r.setFromAxisAngle(X, -0.2 + P.look.y * 0.6)); this.q.slerp(_q, 1 - Math.exp(-dt * 2.2)); const d = L * 1.9 + 12; this.pos.copy(Z).applyQuaternion(this.q).multiplyScalar(d).add(pos);
    } else if (view === 0) {
      const target = P.target ?? null, A = P.as, own = P.mode === 'mouse' || A.chasing; _q.copy(own ? P.aimQ : P.baseQ); if (!own) { _q.slerp(P.aimQ, 0.35); const k = A.lean(dt); if (k > 0.01 && target) { _a.subVectors(target.pos, pos).normalize(); _b.copy(FWD).applyQuaternion(_q); P.look1(_a, _q, Math.min(k, 0.6 / Math.max(0.05, _a.angleTo(_b)))); } } if (this.padlock && target && target.alive) { _a.subVectors(target.pos, pos).normalize(); _m.lookAt(_c.set(0, 0, 0), _a, Math.abs(_a.y) > 0.98 ? _b.copy(Y).applyQuaternion(this.q) : Y); _q.setFromRotationMatrix(_m); } this.q.slerp(_q, this.fresh ? 1 : 1 - Math.exp(-dt * (own ? 13 : 6))); _r.copy(this.q); if (P.look.x || P.look.y) { _r.multiply(_q.setFromAxisAngle(Y, P.look.x)).multiply(_q.setFromAxisAngle(X, P.look.y)); } this.back = damp(this.back, clamp(f.ab * 0.09 + f.acc.dot(f.fwd) * 0.004, -0.08, 0.16), 3, dt); const d = (L * 1.02 + 6.2) * (1 + this.back) * lerp(1, 1.15, zoom), h = (L * 0.15 + 1.5) * lerp(1, 0.75, zoom); this.pos.copy(Z).applyQuaternion(_r).multiplyScalar(d).addScaledVector(_a.copy(Y).applyQuaternion(_r), h).add(pos); c.quaternion.copy(_r); fov += clamp((f.speed - 150) * 0.022, 0, 9); if (this.opening > 0) fov = this.orbitIn(dt, pos, L, d, h, fov);
    } else if (view === 1 || view === 2) {
      const e = view === 1 ? p.shape.eye ?? [0, 1, -4] : [0, 0.12, p.shape.z0 - 0.4]; st.camHides = view === 2; c.userData.inside = view === 1; near = 0.04; // the head turns towards the aim point, but stays with the airframe
      _a.copy(P.aim).applyQuaternion(_q.copy(quat).conjugate()); let yaw = Math.atan2(-_a.x, -_a.z), pit = Math.asin(clamp(_a.y, -1, 1)); const far = Math.hypot(yaw, pit), k = far > 1e-4 ? Math.min(1, 0.9 / far) * (view === 1 ? 0.8 : 0.72) : 0; yaw *= k; pit *= k; if (this.padlock && P.target?.alive) { _a.subVectors(P.target.pos, pos).normalize().applyQuaternion(_q); yaw = clamp(Math.atan2(-_a.x, -_a.z), -2.4, 2.4); pit = clamp(Math.asin(clamp(_a.y, -1, 1)), -0.5, 1.4); } this.hy = damp(this.hy ?? 0, yaw + P.look.x, this.fresh ? 1e3 : 12, dt); this.hp = damp(this.hp ?? 0, clamp(pit + P.look.y, -1, 1.45), this.fresh ? 1e3 : 12, dt); this.gs = damp(this.gs ?? 0, clamp(f.n - 1, -3, 8), 5, dt); _b.set(e[0] - Math.sin(this.hy) * 0.09 * (view === 1 ? 1 : 0), e[1] - this.gs * 0.004, e[2] - 0.02).applyQuaternion(quat); this.pos.copy(pos).add(_b); this.q.copy(quat).multiply(_q.setFromAxisAngle(Y, this.hy)).multiply(_q.setFromAxisAngle(X, this.hp - (view === 1 ? 0.03 : 0))); fov = view === 1 ? 72 : 66; c.quaternion.copy(this.q);
    } else { // the jet passes a fixed point
      if ((this.flyT -= dt) <= 0 || pos.distanceTo(this.fly) > 1700) { const s = Math.random() < 0.5 ? -1 : 1, lead = Math.max(120, f.speed * 2.6); this.flyT = 7; this.fly.copy(pos).addScaledVector(f.vel, lead / Math.max(30, f.speed)).addScaledVector(f.right, s * (14 + Math.random() * 22)); this.fly.y += -6 + Math.random() * 16; const gy = g.battle.ground.surface(this.fly.x, this.fly.z, 1e4); this.fly.y = Math.max(this.fly.y, gy + 3); if (f.deck && f.gspeed < 90) { const v = f.deck.vel; this.ride = v; } else this.ride = null; } if (this.ride) this.fly.addScaledVector(this.ride, dt); this.pos.copy(this.fly); _m.lookAt(this.fly, pos, Y); this.q.setFromRotationMatrix(_m); c.quaternion.copy(this.q); const d = pos.distanceTo(this.fly); fov = clamp((Math.atan((L * 0.82) / d) * 2) / DEG, 4, 62);
    }
    if (!mine) c.quaternion.copy(this.q); this.fresh = false; const gy = g.battle.ground.surface(this.pos.x, this.pos.z, this.pos.y + 3) + (view === 1 ? 0.6 : 1.8); if (this.pos.y < gy) this.pos.y = gy;
    // shake from blasts, buffet and ground roll
    const sh = g.settings.shake ?? 1, buf = mine ? f.stall * 0.5 + smooth(5, 8.5, f.n) * 0.12 + (f.onGround ? smooth(5, 70, f.gspeed ?? f.speed) * 0.12 : 0) + (p.rail?.phase === 'stroke' ? 0.75 : p.rail?.phase === 'run' ? 0.55 * smooth(0, 25, p.rail.v) : p.rail && f.spool > 0.8 ? 0.07 : 0) + f.brake * smooth(150, 300, f.speed) * 0.14 + (p.gun.on ? 0.16 * (p.gun.g.cal / 25) : 0) + f.ab * 0.03 : 0, a = (g.world.fx.shake * 0.02 + buf * 0.008) * sh * lerp(1, 0.4, zoom) * (g.still ? 0 : 1); if (a > 1e-5) { const t = this.t; c.quaternion.multiply(_q.setFromAxisAngle(X, a * (Math.sin(t * 71) + Math.sin(t * 113 + 1) * 0.6))).multiply(_q.setFromAxisAngle(Y, a * (Math.sin(t * 83 + 2) + Math.sin(t * 131) * 0.6))).multiply(_q.setFromAxisAngle(Z, a * Math.sin(t * 59))); }
    c.position.copy(this.pos); const want = view === 3 ? fov : lerp(fov, fov * 0.33, zoom), asp = c.aspect < 1 ? 1.18 : 1; const nf = view === 3 ? want : damp(c.fov, want * asp, 16, dt); if (Math.abs(nf - c.fov) > 0.01 || c.near !== near) { c.fov = clamp(nf, 5, 100); c.near = near; c.updateProjectionMatrix(); }
  }
}
