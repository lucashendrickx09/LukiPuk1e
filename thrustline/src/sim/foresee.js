// Flies a missile in the mind before it is fired: the same motor, seeker and
// steering as the real one, at a target that goes on turning as it does now, or
// that breaks hard as soon as it notices. The display says "Shoot" when both hit.
import * as THREE from 'three';
import { DEG } from '../lib/util.js';
import { G0 } from './flight.js';
import { Missile } from './shots.js';

const V3 = THREE.Vector3, _w = new V3(), _a = new V3(), _b = new V3(), DT = 1 / 30;
const F = { vel: new V3(), fwd: new V3(), up: new V3(0, 1, 0), acc: new V3(), ab: 0, spool: 1, mach: 0.8 }, T = { kind: 'plane', pos: new V3(), vel: F.vel, f: F }, OWN = { kind: 'plane', alive: true, out: false, stats: { mslHit: 0 } };
const B = { ev() {}, planes: [], units: [], shots: { decoys: [], missiles: [] }, tracked: () => true };

class Try extends Missile {
  fuse(dt) { if (this.t < 0.5) return; _a.subVectors(T.pos, this.pos); const d = _a.length(); if (d < this.close) this.close = d; const v = _b.subVectors(this.vel, T.vel), s = v.lengthSq(), k = Math.max(-dt, Math.min(dt, _a.dot(v) / (s || 1))); if (_a.addScaledVector(v, -k).length() < 3.5 + Math.sqrt(this.w.wh) * 1.45 + T.r * 0.5) { this.hit = true; this.alive = false; } }
  ground() { this.alive = false; } end() { this.alive = false; } drop() { this.alive = false; } flares() {} chaff() {} reacquire() { this.alive = false; }
}

/** One flight. hard: how many g the target pulls once the missile has been under way for a moment, 0 to let it carry on. Returns seconds to the hit, or 0. */
export function tryShot(b, p, w, t, hard = 0, most = 14) {
  T.pos.copy(t.pos); F.vel.copy(t.f.vel); F.fwd.copy(t.f.fwd); F.up.copy(t.f.up); F.acc.copy(t.f.acc); F.ab = t.f.ab; F.spool = t.f.spool; F.mach = t.f.mach; T.spec = t.spec; T.fire = t.fire; T.extRcs = t.extRcs; T.bayOpen = t.bayOpen; T.jam = t.jam; T.shape = t.shape; T.r = t.r ?? 9; OWN.f = p.f; OWN.team = p.team; OWN.lock = T; OWN.spec = p.spec; B.terrain = b.terrain; B.irRange = (q, o, from) => b.irRange(q, o, from); const V = Math.max(60, F.vel.length());
  const m = new Try(B, w, OWN, p.pos.clone().addScaledVector(p.f.up, -1.5), T); m.close = 1e9; let turn = false; while (m.alive && m.t < most) {
    if (hard && !turn && m.t > 1.1) { turn = true; _a.subVectors(m.pos, T.pos).normalize(); _a.addScaledVector(F.vel, -_a.dot(F.vel) / (V * V)); if (_a.lengthSq() < 0.03) _a.crossVectors(F.vel, F.up); F.acc.copy(_a).normalize().multiplyScalar(hard * G0); }
    F.acc.addScaledVector(F.vel, -F.acc.dot(F.vel) / (V * V)); _w.crossVectors(F.vel, F.acc).divideScalar(V * V); const a = _w.length() * DT; if (a > 1e-5) { _w.normalize(); F.vel.applyAxisAngle(_w, a); F.fwd.applyAxisAngle(_w, a); F.acc.applyAxisAngle(_w, a); } T.pos.addScaledVector(F.vel, DT); m.step(DT);
  } return m.hit ? m.t : 0;
}

/** 0 no use, 1 it would hit if the target carries on, 2 good even if the target breaks. */
export function outlook(b, p, w, t) {
  const d = t.pos.distanceTo(p.pos), z = b.zone(w, p, t); if (d > z.max * 1.05 || d < z.min) return 0; if (w.k !== 'ir' && d > 9000) { const off = _a.subVectors(t.pos, p.pos).angleTo(p.f.fwd); return off > (w.gimbal ?? 45) * DEG * 0.8 ? 0 : d < z.ne ? 2 : 1; }
  if (!tryShot(b, p, w, t)) return 0; return tryShot(b, p, w, t, 5.5) ? 2 : 1;
}
