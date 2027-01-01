// Help in a fight. It picks the enemy to go for, steadies the gun, flies after
// the enemy while a key is held, and looks after speed, decoys, the ground and the wheels.
// No pictures in here: the display and the camera show what this works out.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../lib/util.js';
import { edge, offSpeed, stallSpeed } from '../sim/flight.js';
import { Pilot } from '../sim/pilot.js';
import { tailCos } from '../sim/sensors.js';
import { aimGun } from '../sim/shots.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new Q(), _r = new Q(), ONE = new Q(), UP = new V3(0, 1, 0), X = new V3(1, 0, 0), FWD = new V3(0, 0, -1);
/** How far the nose goes up at take-off, as a share of straight up. */
const NOSE_UP = 0.155;

/**
 * How much help there is. pull: the nose is drawn onto the aiming mark within this many radians;
 * hold: how firmly, 0 to 1; bend: how far a round may be turned towards the mark; pad: metres that
 * count as a hit beside the aircraft; tol: extra g before the view goes grey; push, grip: more thrust and
 * lift with an enemy near; luck: how much better decoys work; chase: the jet may fly after its target and fire
 * its gun by itself.
 */
export const HELP = [
  { n: 'Manual', d: 'You do everything yourself: aiming, targets, flares, wheels and landing', pull: 0, hold: 0, bend: 0, pad: 0, tol: 0, push: 1, grip: 1, luck: 1 },
  { n: 'Hybrid', d: 'You fly and fight. The next target is picked for you, the gun is a little steadier, and wheels and flaps look after themselves', auto: 1, wheels: 1, pull: 0.1, hold: 0.55, bend: 0.007, pad: 1, tol: 0.8, push: 1.06, grip: 1.04, luck: 1.3 },
  { n: 'Assisted', d: 'The jet can chase its target by itself, steadies the gun, watches its speed and the ground, and drops flares in time', auto: 1, wheels: 1, pull: 0.2, hold: 0.92, bend: 0.02, pad: 1.7, tol: 2.4, push: 1.2, grip: 1.14, luck: 1.8, speed: 1, decoys: 1, ground: 1, chase: 1 },
];
/** Metres within which the gun is worth firing. */
export const GUN = 1050;

export class Assist {
  constructor(P) { this.P = P; this.level = 2; this.trig = 'touch'; this.L = new V3(); this.R = new V3(); this.acc = new V3(); this.dir = new V3(0, 0, -1); this.viewQ = new Q(); this.last = new V3(); this.I = new V3(); this.reset(); }
  reset() { Object.assign(this, { chasing: false, latch: false, byHand: false, dodge: false, pickT: 0, near: [], behind: null, handT: 9, cmT: 0, has: null, w: 0, thr: null, brk: 0, saved: 0, seenT: 0, rate: 0, offT: 0, k: 0, pep: 0, wT: 0, wAt: -9, byKey: 0, told: false, lifting: false }); this.co = null; if (this.P.sol) this.P.sol.fire = false; }
  get H() { return HELP[this.level]; }
  /** Does the gun fire by itself when it will hit? trig: never, touch (only on touch screens) or always. */
  get trigger() { return !!this.H.chase && (this.trig === 'always' || (this.trig === 'touch' && !!this.P.in?.touch?.on)); }

  // ---- once per picture ----------------------------------------------------------------------------
  /** Fast enough on the runway with the power up, the nose rises by itself and stays up until the ground is some way below. */
  lift(dt) {
    const P = this.P, p = P.p, f = p.f, on = this.H.wheels && !p.rail && P.thr > 0.8 && !(f.nozzle > 5) && !(f.nozT > 5) && !P.g.carrier.auto; this.lifting = !!on && (f.onGround ? !f.deck && f.ias > offSpeed(f, P.flap) * 1.05 : this.lifting && f.agl < 45);
    if (this.lifting && P.mode === 'mouse' && P.aim.y < NOSE_UP) { P.aimQ.multiply(_q.setFromAxisAngle(X, Math.min(dt * 0.3, NOSE_UP - P.aim.y))); P.aim.copy(FWD).applyQuaternion(P.aimQ); }
  }
  /** What the elevator does at least while the jet lifts off by itself. */
  floor(pitch) { return this.lifting ? Math.max(pitch, clamp((NOSE_UP - this.P.p.f.fwd.y) * 2.4, -0.1, 0.5)) : pitch; }
  /** Wheels and flaps: up once the jet climbs away, out again on the way in to land. Whoever moves them by hand has them until the next landing. Without help there is only a reminder. */
  wheels(dt) {
    const P = this.P, p = P.p, f = p.f, b = p.b, g = P.g; if (f.onGround || p.rail) { this.wT = this.byKey = 0; this.told = false; return; } if (g.carrier.auto || f.aid || f.nozT > 20 || f.nozzle > 20) return;
    const v0 = stallSpeed(f, 0), up = f.vel.y > 1 && f.agl > 14 && P.thr > 0.8 && f.ias > Math.max(v0 * 1.02, 62); if (!this.H.wheels) { if (P.gearDown && up && !this.told && (this.wT += dt) > 5) { this.told = true; g.hud.note(`Wheels still down: ${g.keyName('gear')}`); } return; }
    const h = b.homeOf(p.team), x = h.x - f.pos.x, z = h.z - f.pos.z, d = Math.hypot(x, z), home = d < 7000 && x * f.vel.x + z * f.vel.z > d * Math.hypot(f.vel.x, f.vel.z) * 0.86 && f.pos.y - h.y < 750 && f.vel.y < 2 && P.thr < 0.7 && f.ias < Math.max(v0 * 2, 125) && !this.chasing && !(this.near[0]?.d < 5000);
    if (this.byKey & 1 || !(P.gearDown ? up : home)) this.wT = 0; else if ((this.wT += dt) > 0.8) { this.wT = 0; this.wAt = b.time; P.wheels(!P.gearDown); }
    if (!(this.byKey & 2)) { if (P.flap && !P.gearDown && f.ias > v0 * 1.25) P.flap = 0; else if (P.gearDown && home && P.flap < 1 && f.ias < v0 * 1.7) P.flap = 1; }
  }
  update(dt) {
    const P = this.P, p = P.p, b = P.g.battle, now = b.time, tr = b.track[p.team]; if ((this.pickT -= dt) > 0) return; this.pickT = 0.2; const l = []; let back = null, bd = 1900;
    for (const [t, s] of tr) { if (!t.alive || t.out || now - s.t > 3) continue; const d = t.pos.distanceTo(p.pos); if (d < 7000) l.push({ t, d }); if (d < bd && tailCos(p, t.pos) > 0.25 && _a.subVectors(p.pos, t.pos).normalize().dot(t.f.fwd) > 0.92) { bd = d; back = t; } } l.sort((x, y) => x.d - y.d); this.near = l; this.behind = back;
    const cur = P.target; if (cur && (!cur.alive || cur.out)) { P.target = null; this.byHand = false; } if (this.H.auto) this.choose(p, b, tr, now);
  }
  /** The enemy that matters most now. One the player picked stays until it is down or long out of sight. */
  choose(p, b, tr, now) {
    const P = this.P; if (b.net || p.f.onGround || b.hold || b.over || (b.o.lesson && !this.free)) return; const cur = P.target, s0 = cur && tr.get(cur); if (cur && this.byHand && s0 && now - s0.t < 9) return; this.byHand = false; let best = null, bs = 1e9;
    for (const [t, s] of tr) { if (!t.alive || t.out || now - s.t > 3 || t.f.onGround) continue; _a.subVectors(t.pos, p.pos); const d = _a.length(); if (d > 24000) continue; const a = _a.angleTo(P.aim); let v = d / 1000 + a * 2.4; if (t === cur) v -= d < 4000 ? 3.2 : 2; if (t.tgtOf === p && d < 3500) v -= 1.2; if (t.slot?.run?.home) v += 30; if (t.slot?.vip || t.slot?.ace || (t.slot?.run && !t.slot.run.done)) v -= 2.5; if (v < bs) { bs = v; best = t; } }
    if (best !== cur) { P.target = best; this.k = 0; if (cur && p.lock === cur) p.unlock('off'); } this.wise(p, b, best);
    // something on the ground for bombs and rockets, if nothing has been picked
    const w = p.arms?.w; if (w && w.kind !== 'aam' && (!p.gtgt || p.gtgt.dead) && !P.g.sight?.on) { let g = null, gs = 1e9; for (const u of b.units) { if (u.dead || u.team === p.team || (u.base && !b.freeBase) || (w.sea && !u.ship)) continue; _a.subVectors(u.pos, p.pos); const d = _a.length(); if (d > 15000) continue; const v = d / 1000 + _a.angleTo(P.aim) * 9 - (u.goal ? 7 : 0) - u.pts * 0.01; if (v < gs) { gs = v; g = u; } } if (g) p.gtgt = g; }
  }
  /** The right missile for the distance, unless the player has just chosen one. */
  wise(p, b, t) {
    if (!t || b.time < (this.ownT ?? 0) || !p.arms || p.arms.w.kind !== 'aam') return; const d = t.pos.distanceTo(p.pos), fits = (g) => { if (g.n <= 0 || g.w.kind !== 'aam') return -1; const z = b.zone(g.w, p, t); return d < z.max && d > z.min ? 2 + (g.w.k === 'ir' && d < 5000 ? 1 : 0) : d >= z.max && g.w.k !== 'ir' ? 1 : 0; }, v0 = fits(p.arms); let best = p.arms, bv = v0; for (const g of p.groups) { const v = fits(g); if (v > bv) { bv = v; best = g; } } if (best !== p.arms) p.pick(p.groups.indexOf(best));
  }

  // ---- every step of the simulation ------------------------------------------------------------------
  /** Where the gun has to point, and how fast that place moves. */
  mark(p, dt) {
    const S = this.P.sol, t = S.lead; if (!t) { this.has = null; this.rate = 0; return; } if (this.has !== t) { this.has = t; this.acc.copy(t.f.acc); this.R.set(0, 0, 0); this.I.set(0, 0, 0); this.L.copy(S.dir); return; } this.acc.lerp(t.f.acc, 1 - Math.exp(-dt * 6)); S.t = aimGun(p.pos, p.f.vel, t, p.gun.g, _c, this.acc); S.dir.copy(_c); S.range = t.pos.distanceTo(p.pos); this.R.lerp(_b.subVectors(_c, this.L).divideScalar(dt), Math.min(1, dt * 7)); this.L.copy(_c);
    _b.subVectors(_c, p.f.fwd); if (_b.lengthSq() < 0.018 && S.range < 1600) this.I.addScaledVector(_b, dt * 1.7).clampLength(0, 0.075); else this.I.multiplyScalar(1 - Math.min(1, dt * 4)); // what is still missing after a moment is added
  }
  /** Where to point the nose so that it sits on the mark in spite of its own lag. */
  ahead(out, k) { return out.copy(this.L).addScaledVector(_b.copy(this.R).clampLength(0, 0.7), k).add(this.I).normalize(); }
  /** What the jet is told to point at: what the player asks for, drawn onto the mark when that is near. */
  point(p, dt) {
    const P = this.P, H = this.H, S = P.sol, f = p.f; this.mark(p, dt); this.thr = null; this.brk = 0; this.w = 0; this.cap = undefined; p.guide = null; S.fire = false; const d = (this.dir.copy(P.aim), this.dir); this.stir(p, dt);
    if (S.lead) { const off = this.L.angleTo(f.fwd), r = S.range; S.off = off; if (H.bend && r < GUN * 1.5) { const G = (this.bias ??= { dir: this.L, max: 0 }); G.max = H.bend; p.guide = G; } S.fire = r < GUN && off < H.bend + (S.lead.r * 0.7 + H.pad * 0.5) / r && !p.b.hold; }
    if (this.chasing) this.chase(p, dt, d); else if (H.pull && S.lead && S.range < 1900) { const a = P.aim.angleTo(this.L), w = (this.w = smooth(H.pull, H.pull * 0.5, a) * smooth(1900, 1500, S.range) * H.hold); if (w > 0) { this.ahead(_d, 0.3); d.multiplyScalar(1 - w).addScaledVector(_d, w).normalize(); } }
    this.handT += dt; const t = P.target; if (H.speed && !this.chasing && t && this.handT > 3 && !f.onGround && f.gear < 0.3 && !(p.spec.vtol && f.nozzle > 20)) { const r = t.pos.distanceTo(p.pos); if (r < 3000) this.pace(p, t, r); }
    if ((H.speed || this.chasing) && t) this.keep(p, d); if (H.ground || this.chasing) this.clear(p, d); return d;
  }
  /** Flies after the target: cuts the corner from afar, swings in behind it, then holds the gun on it. */
  chase(p, dt, d) {
    const P = this.P, S = P.sol, f = p.f, t = this.quarry(), m = this.inbound(p); this.dodge = !!m; if (m) { const C = this.copilot(p); C.inT = m.eta; C.agl = f.agl ?? 9e3; C.thr = 1.1; C.defend(m.m); d.copy(C.dir); this.thr = C.thr; return; } if (!t) return; _a.subVectors(t.pos, f.pos); const r = _a.length(), los = _b.copy(_a).divideScalar(r), off = los.angleTo(f.fwd), tc = tailCos(t, f.pos), closing = -_c.subVectors(t.vel, f.vel).dot(los);
    if (S.lead === t && r < 1900 && off < 0.95) this.ahead(d, 0.32); else { const lag = tc > -0.2 && r < 1500 ? clamp(off / 1.2 - 0.3, -0.25, 0.7) : 0; d.copy(_a).addScaledVector(t.vel, r < 6000 ? -lag * 0.9 + clamp(r / 2600, 0, 1.3) * (off < 0.7 ? 0.5 : 0.15) : clamp(r / 900, 0, 14)).normalize(); }
    if (closing > 240 && r < 1100 && tc < -0.3) { _d.crossVectors(los, UP).normalize(); if (this.side === undefined || r > 1000) this.side = f.right.dot(_d) > 0 ? 1 : -1; d.addScaledVector(_d, this.side * 0.12).normalize(); } this.pace(p, t, r);
  }
  /** The missile that has to be dodged now, if there is one. */
  inbound(p) { let best = null; for (const m of this.P.g.warn.missiles) { if (!m.alive || m.tgt !== p) continue; _a.subVectors(p.pos, m.pos); const d = _a.length(), vc = _b.subVectors(m.vel, p.vel).dot(_a) / d; if (vc < 40) continue; const eta = d / vc; if (eta < (m.w.k === 'ir' ? 4.4 : 7) && (!best || eta < best.eta)) best = { m, eta }; } return best; }
  /** A computer pilot that lends a hand now and then: it knows how to pull up in time and how to dodge. */
  copilot(p) { const C = (this.co ??= Object.assign(Object.create(Pilot.prototype), { k: 0.85, late: 1.5, bold: 0.9, side: 1, dir: new V3(), mode: 'fight', saveT: 0, thr: 0, brk: 0, decoy() {} })); C.p = p; C.b = p.b; return C; }
  /** Power that wins a turning fight: best turning speed in the turn, no overshoot behind the other jet. */
  pace(p, t, r) {
    const f = p.f, e = edge(f), los = _a.subVectors(t.pos, f.pos).normalize(), off = los.angleTo(f.fwd), tc = tailCos(t, f.pos); let thr = 1.1, brk = 0;
    if (tc > 0.1 && r < 1500 && off < 0.8) { const want = Math.max(t.f.speed * lerp(1, 0.93, smooth(0.2, 0.8, off)) + clamp((r - 380) * 0.17, -28, 120), 95), dv = want - f.speed; thr = clamp(0.85 + dv * 0.035, 0, 1.1); brk = dv < -22 ? clamp((-dv - 22) / 25) : 0; } else if (off > 0.45 && r < 3200 && e > 1.2) { thr = lerp(1, 0, smooth(1.2, 1.75, e)); brk = smooth(1.55, 1.9, e); }
    if (f.ias < stallSpeed(f, 0) * 1.45) { thr = 1.1; brk = 0; } this.thr = thr; this.brk = brk;
  }
  /** With an enemy near and the wheels up, the jet has a little more in hand. */
  stir(p, dt) { const f = p.f, H = this.H, t = this.P.target, on = t?.alive && !f.onGround && f.gear < 0.1 && !(f.nozzle > 5) && t.pos.distanceToSquared(p.pos) < 6.4e7; this.pep = damp(this.pep, on ? 1 : 0, 1.4, dt); f.boost = (p.ups?.thr ?? 1) * lerp(1, H.push, this.pep); f.grip = lerp(1, H.grip, this.pep); }
  /** A slow jet cannot turn: lowers the nose and eases the pull until the wing has its speed back. */
  keep(p, d) {
    const f = p.f; if (f.onGround || f.gear > 0.3 || (p.spec.vtol && f.nozzle > 20)) return; const e = edge(f); if (e > 0.66) return; const k = smooth(0.66, 0.36, e), agl = f.agl ?? 9e3, top = lerp(0.95, agl > 1600 ? -0.3 : agl > 700 ? -0.12 : 0.1, k); if (d.y > top) { let h = Math.hypot(d.x, d.z); if (h < 0.15) { d.x = f.fwd.x; d.z = f.fwd.z; h = Math.hypot(d.x, d.z) || 1; } const c = Math.sqrt(1 - top * top) / h; d.set(d.x * c, top, d.z * c); } this.cap = Math.max(2.5, (f.nMax ?? 7) * lerp(0.95, 0.42, k));
  }
  /** Pulls up by itself when the way ahead only just clears the ground. */
  clear(p, d) {
    const f = p.f, b = p.b; if (f.onGround || f.gear > 0.3 || f.gearT > 0.5 || p.slot?.net || this.P.g.carrier.auto || (p.spec.vtol && f.nozzle > 20) || f.ias < 70) return; const C = this.copilot(p); C.thr = 0; C.brk = 0; C.low = this.chasing ? 90 : 14; C.pull = this.chasing ? 0.7 : 0.8; const v = f.vel.y, h = f.pos.y - b.terrain.surface(f.pos.x, f.pos.z); if (h > 2600 && v > -200) { this.saved = 0; return; }
    if (Pilot.prototype.avoid.call(C)) { d.copy(C.go); this.saved = 0.5; if (this.thr !== null || C.thr > 0) { this.thr = Math.max(this.thr ?? 0, 1.1); this.brk = 0; } } else this.saved = 0;
  }
  /** Flares and chaff at the right moment. */
  decoys(p, T) {
    if (!this.H.decoys || p.f.onGround) return; const b = p.b, now = b.time; if (now < this.cmT) return; for (const m of this.P.g.warn.missiles) { if (!m.alive || m.tgt !== p) continue; _a.subVectors(p.pos, m.pos); const d = _a.length(), vc = _b.subVectors(m.vel, p.vel).dot(_a) / d; if (vc < 40) continue; const t = d / vc, ir = m.w.k === 'ir'; if (t < (ir ? 3.4 : 5.4) && t > 0.4) { T[ir ? 'flare' : 'chaff'] = true; this.cmT = now + (ir ? 0.95 : 1.2); return; } }
  }

  // ---- the chase key -------------------------------------------------------------------------------------
  quarry() { const P = this.P, t = P.target; if (t?.alive && !t.out) return t; return this.near[0]?.t ?? null; }
  can() { const p = this.P.p, b = p?.b, t = this.quarry(); return !!this.H.chase && !!t && !p.f.onGround && !b.hold && !(p.spec.vtol && p.f.nozzle > 20) && !this.P.g.extras.riding && t.pos.distanceTo(p.pos) < 16000; }
  /** on: the key is held, or was tapped on a touch screen. */
  key(on, dt) {
    const P = this.P, was = this.chasing; this.chasing = !!on && this.can(); if (this.chasing && !was) { this.used = (this.used ?? 0) + 1; const q = this.quarry(); if (P.target !== q) { P.target = q; this.byHand = true; } this.viewQ.copy(P.g.cam ? P.g.cam.q : P.aimQ); this.side = undefined; } if (was && !this.chasing) P.regrip(); if (!this.chasing) { this.dodge = false; return; }
    const p = P.p, t = this.quarry(); _a.subVectors(t.pos, p.pos); const r = _a.length(); _a.divideScalar(r); if (this.dodge) _a.copy(this.dir); else if (P.sol.lead === t && r < 1900) _a.lerp(this.L, 0.45).normalize(); P.look1(_a, this.viewQ, 1 - Math.exp(-dt * 5.5)); P.aimQ.copy(this.viewQ); P.aim.set(0, 0, -1).applyQuaternion(P.aimQ);
  }
  /** The aim goes along with the mark, so that the hand only has to do the rest. */
  carry(dt) {
    const P = this.P, H = this.H, S = P.sol; if (!H.hold || !S.lead || S.range > 1900 || P.free) { this.offT = 0; return; } const a = P.aim.angleTo(this.L), w = smooth(H.pull * 1.4, H.pull * 0.6, a) * smooth(1900, 1500, S.range) * H.hold; if (this.offT > 0 && this.last.angleTo(this.L) < 0.2 && w > 0) { _r.setFromUnitVectors(this.last, this.L); _q.copy(ONE).slerp(_r, w); P.aimQ.premultiply(_q); _r.setFromUnitVectors(P.aim, this.L); _q.copy(ONE).slerp(_r, 1 - Math.exp(-dt * 1.5 * w)); P.aimQ.premultiply(_q); P.aim.set(0, 0, -1).applyQuaternion(P.aimQ); } this.last.copy(this.L); this.offT = 1;
  }
  /** How far the view leans towards the target when the nose, not the mouse, leads it. */
  lean(dt) { const P = this.P, t = P.target, p = P.p; let k = 0; if (this.level && t?.alive && !t.out && !P.free) { const r = t.pos.distanceTo(p.pos); k = smooth(4500, 2200, r) * 0.55; } this.k = damp(this.k, k, 2.5, dt); return this.k; }
}
