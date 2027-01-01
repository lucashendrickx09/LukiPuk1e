// Everything in the air that is not an aircraft: rounds, missiles, bombs,
// rockets and decoys. Missiles are point masses with a real motor, drag that
// grows when they turn, a seeker that can be blinded, and a proximity fuse.
import * as THREE from 'three';
import { DEG, clamp, lerp, smooth, table } from '../lib/util.js';
import { G0, air } from './flight.js';
import { heatFrom, radarSees, rcsFrom, tailCos } from './sensors.js';
import { airburst } from '../data/weapons.js';
import { hullDist, solid } from './deck.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _f = new V3(), _p0 = new V3(), _p1 = new V3(), _air = {};
const CD = [[0, 0.62], [0.85, 0.66], [1.15, 1.12], [2, 0.82], [3, 0.6], [4.5, 0.46]]; // body and fins, on body cross-section
const rnd = () => Math.random() * 2 - 1;
/** A direction turned towards another one, by so many radians at most. */
function towards(a, b, max) { const w = a.angleTo(b); if (w < 1e-6) return _e.copy(a); return _e.copy(a).lerp(b, Math.min(1, max / w)).normalize(); }

/** Where to aim so a shot at constant speed v meets the target. */
export function lead(from, fv, t, v, out, drop = 0) {
  _a.subVectors(t.pos, from); _b.subVectors(t.vel ?? _z, fv); let s = _a.length() / v; const acc = t.f ? t.f.acc : _z; for (let i = 0; i < 4; i++) { _c.copy(_a).addScaledVector(_b, s).addScaledVector(acc, 0.5 * s * s * 0.85); s = _c.length() / v; } out.copy(_c); out.y += 0.5 * 9.8 * s * s * drop; return s;
}
const _z = new V3();

/**
 * The direction the gun has to point in so that its rounds meet the target, with the air slowing them down.
 * acc: a steadier guess of the target's turn than its present one. Returns the time of flight; out is a unit vector.
 */
export function aimGun(from, fv, t, g, out, acc = t.f?.acc ?? _z) {
  const k = dragOf(g) * (from.y > 0 ? Math.exp(-from.y / 9000) : 1), f2 = fv.lengthSq(); _a.subVectors(t.pos, from); const tv = t.vel ?? _z; let s = _a.length() / g.v, V = g.v; for (let i = 0; i < 6; i++) { _c.copy(_a).addScaledVector(tv, s).addScaledVector(acc, 0.5 * s * s * 0.85); _c.y += 0.5 * G0 * s * s; const d = _c.length(); _c.divideScalar(d || 1); const a = _c.dot(fv); V = a + Math.sqrt(Math.max(0, a * a - f2 + g.v * g.v)); s = Math.min(4, (Math.exp(Math.min(3, k * d)) - 1) / (k * V)); }
  out.copy(_c).multiplyScalar(V).sub(fv).normalize(); return s;
}
/** How quickly the air slows a round, by its calibre. */
const dragOf = (g) => (g.cal > 26 ? 0.00024 : g.cal > 22 ? 0.00042 : 0.00034);

/** Seconds until a missile has understood a new turn of its target. */
const SEE = 1.1;
export class Missile {
  constructor(b, w, own, pos, tgt) {
    this.b = b; this.w = w; this.own = own; this.team = own.team; this.kind = 'missile'; this.pos = pos; const f = own.f, up = _a.copy(own.f?.up ?? _b.set(0, 1, 0)); this.vel = new V3(); if (f) this.vel.copy(f.vel).addScaledVector(up, w.kind === 'aam' && w.look !== 'sidewinder' ? -4 : -1.5); this.dir = new V3().copy(f ? f.fwd : own.aim ?? _b.set(0, 1, 0)); if (!f) this.vel.copy(this.dir).multiplyScalar(45);
    this.t = 0; this.m = w.m; this.tgt = tgt; this.goal = tgt; this.S = Math.PI * w.d * w.d * 0.25; this.alive = true; this.has = !!tgt; this.lost = 0; this.act = w.k === 'ir'; this.near = 1e9; this.sw = 0; this.roll = Math.random() * 6; this.lp = tgt ? tgt.pos.clone() : null; this.lv = tgt ? (tgt.vel ? tgt.vel.clone() : new V3()) : null; this.burning = false; this.delay = w.kind === 'aam' && w.look === 'sidewinder' ? 0 : f ? 0.35 : 0; this.d0 = tgt ? pos.distanceTo(tgt.pos) : 0; this.up = new V3();
    const I = (w.isp ?? 235) * G0 * (w.mp ?? 0); this.motor = !w.mp ? null : Array.isArray(w.tb) ? [[w.tb[0], (I * w.tb[2]) / w.tb[0], (w.mp * w.tb[2]) / w.tb[0]], [w.tb[0] + w.tb[1], (I * (1 - w.tb[2])) / w.tb[1], (w.mp * (1 - w.tb[2])) / w.tb[1]]] : [[w.tb, I / w.tb, w.mp / w.tb]]; if (!f && w.sea && this.motor) { this.motor = [[2.6, w.m * 78, 0], ...this.motor.map(([e, t, k]) => [e + 2.6, t, k])]; this.vel.copy(this.dir).multiplyScalar(60); } // ships throw theirs off with a booster
  }
  step(dt) {
    const w = this.w, b = this.b; this.t += dt; const t = this.t - this.delay; let T = 0, was = this.burning; this.burning = false; if (this.motor && t >= 0) for (const [e, th, mf] of this.motor) if (t < e) { T = th; this.m -= mf * dt; this.burning = true; break; } if (was && !this.burning) this.cut = true;
    const V = this.vel.length(), A = air(this.pos.y, _air), M = V / A.a, q = 0.5 * A.rho * V * V, dir = _d.copy(this.vel).divideScalar(V || 1);
    if (this.off && this.lp) this.lp.sub(this.off); this.off = null; this.track(dt, dir, V); if (w.kind === 'aam' && this.lp && this.tgt?.kind === 'plane') this.behind(dt); const acc = _e.set(0, 0, 0); let nLat = 0, full = 0;
    if (this.lp && t > (w.kind === 'gbu' ? 0.7 : 0.25)) {
      const R = _a.subVectors(this.lp, this.pos), d = R.length(), los = _b.copy(R).divideScalar(d || 1), vr = _c.subVectors(this.lv, this.vel), vc = Math.max(30, -vr.dot(los)), tgo = d / vc; this.tgo = tgo;
      if (w.kind === 'aam' && d < Math.max(3500, vc * 6.5) || (w.kind !== 'aam' && d < (w.kind === 'gbu' ? 3200 : 2500) && !w.sea)) { // proportional navigation: null the turn of the sight line
        const wl = _f.crossVectors(R, vr).divideScalar(d * d); acc.crossVectors(wl, los).multiplyScalar(4.2 * vc); // points towards the target's drift
        acc.y += G0;
      } else { // fly to the predicted meeting point, climbing over the top on long shots
        const P = _f.copy(this.lp).addScaledVector(this.lv, Math.min(tgo, 40)); const flat = Math.hypot(P.x - this.pos.x, P.z - this.pos.z);
        if (w.loft && flat > 9000 && this.tgt?.kind === 'plane') P.y += (flat - 9000) * 0.26 * w.loft * smooth(9000, 22000, flat);
        if ((w.low || w.sea) && flat > (w.sea ? 2600 : 1500)) { // hug the ground or the sea a little way ahead; land attack missiles climb once near the end, to dive on the target
          const hx = (P.x - this.pos.x) / flat, hz = (P.z - this.pos.z) / flat, L = clamp(V * 3.2, 450, 2800); let top = 0; for (const s of LOOK) top = Math.max(top, b.terrain.surface(this.pos.x + hx * L * s, this.pos.z + hz * L * s)); let y = top + (w.low ?? 11); if (!w.sea && flat < 6200) y = Math.max(y, this.lp.y + 620); P.set(this.pos.x + hx * L, clamp(y, this.pos.y - L * 0.5, this.pos.y + L * 0.62), this.pos.z + hz * L);
        }
        if (w.kind === 'gbu') { if (w.glide) P.y += Math.max(0, flat - 1500) * 0.16; else P.y += flat * (w.pen ? 0.16 : 0.05); }
        P.sub(this.pos).normalize(); acc.copy(P).addScaledVector(dir, -P.dot(dir)); const s = acc.length(), k = Math.min(1, s * 3.2) * Math.min(w.g, 24) * G0; if (s > 1e-4) acc.multiplyScalar(k / s); acc.y += G0;
      }
      acc.addScaledVector(dir, -acc.dot(dir)); nLat = acc.length(); const lim = Math.max(1, Math.min(w.g * G0 * (w.kind === 'aam' ? 1.1 : 1), (q * this.S * (w.kind === 'gbu' ? 9 : 15)) / this.m)); full = Math.min(1, nLat / lim); if (nLat > lim) { acc.multiplyScalar(lim / nLat); nLat = lim; }
    } else if (this.lp || w.kind === 'aam') acc.set(0, w.kind === 'gbu' ? 0 : G0 * 0.9, 0);
    const Cl = (nLat * this.m) / Math.max(1, q * this.S), cd = table(CD, M) * (w.cd ?? 1) * (w.kind === 'gbu' ? 1.3 : 1) * (T ? 0.82 : 1) + Cl * Cl * 0.022, D = q * this.S * cd; // the nose leads the flight path into the turn, and thrust follows the nose
    { const l = acc.length(), k = l > 0.1 && this.t > 0.15 ? (full * Math.tan((w.tv ? 34 : 19) * DEG)) / l : 0; _a.copy(dir).addScaledVector(acc, k).normalize(); this.dir.lerp(this.t < 0.15 ? _b.copy(this.dir) : _a, Math.min(1, dt * 7)).normalize(); }
    acc.addScaledVector(dir, -D / this.m); if (T) acc.addScaledVector(this.dir, T / this.m); acc.y -= G0; _p0.copy(this.pos); this.vel.addScaledVector(acc, dt); this.pos.addScaledVector(this.vel, dt); this.load = nLat / G0;
    this.fuse(dt); if (!this.alive) return;
    const g = b.terrain.surface(this.pos.x, this.pos.z); if (this.pos.y < g) return this.ground(g);
    if (this.t > (w.life ?? 60) || (w.kind === 'aam' && !this.burning && t > 4 && V < 210)) this.end(true);
  }

  /** A missile needs a moment to see that its target has begun to turn. Until then it flies to where the jet would be without that turn: a steady turn does not
   * help, a hard pull in the last second and a half does, and more so with nine g than with five. Old missiles are slower to notice. */
  behind(dt) {
    const t = this.tgt, a = t.f?.acc; if (!a) return; const E = (this.est ??= a.clone()); E.lerp(a, 1 - Math.exp(-dt / SEE)); const k = 1.2 * this.w.slow * this.w.slow; this.lp.add((this.off = (this.gap ??= new V3()).subVectors(a, E).multiplyScalar(-k)));
  }

  /** Seeker logic. Leaves the aim point in lp/lv, or lets the missile coast. */
  track(dt, dir, V) {
    const w = this.w, b = this.b, t = this.tgt; if (!t) return; const gone = t.kind === 'plane' ? t.out : t.kind === 'decoy' ? t.t <= 0 : t.kind === 'missile' ? !t.alive : t.dead && w.kind !== 'gbu'; _a.subVectors(t.pos, this.pos); const d = _a.length(); _a.divideScalar(d || 1); const c = _a.dot(this.t < 2.5 ? this.dir : dir);
    if (gone) { if (t.kind === 'decoy' && this.goal?.alive) { this.reacquire(dir); return; } if (w.sea && t.vessel) { let n = null, dn = 9000; for (const u of b.units) if (!u.dead && u.ship && u.team === t.team) { const q = u.pos.distanceTo(this.pos); if (q < dn && q > 1500) { dn = q; n = u; } } if (n) { this.tgt = n; return; } } this.tgt = null; this.lp = w.kind === 'aam' ? null : this.lp; return; }
    if (w.kind !== 'aam') { if (this.lv && t.vel) this.lv.copy(t.vel); this.lp.copy(t.pos); if (t.aimY) this.lp.y += t.aimY; return; }
    if (this.t > 0.5 && c < Math.cos(((w.gimbal ?? 45) + 24 * smooth(3, 0.8, this.t)) * DEG)) { this.drop(); return; }
    if (w.k === 'ir') {
      if (t.kind === 'plane') { this.scan = (this.scan ?? 0.1) - dt; if (this.scan <= 0) { this.scan = 0.1; const max = b.irRange(w, t, this.pos) * 1.35; if (d > max && !w.dl) { this.lost += 0.1; if (this.lost > 0.9) { this.drop(); return; } } else this.lost = 0; this.flares(t, d); if (!this.tgt) return; } }
      const g = this.tgt; this.lp.copy(g.pos); this.lv.copy(g.vel); return;
    }
    // radar guidance
    if (w.k === 'arh' && !this.act && d < w.act * 1000 && c > 0.5) { this.act = true; b.ev('active', { m: this }); }
    this.scan = (this.scan ?? 0.1) - dt; let ok = this.see ?? true; if (this.scan <= 0) {
      this.scan = 0.1; ok = true; if (t.kind === 'plane') {
        if (w.k === 'sarh') { const o = this.own; ok = o.kind === 'plane' ? o.alive && !o.out && (o.lock === t || (w.tws && radarSees(o, t, b.terrain) > 0)) : o.alive !== false && !o.dead && o.lock === t; }
        else if (this.act) { const vr = Math.abs(_a.dot(t.f.vel)), agl = t.pos.y - b.terrain.surface(t.pos.x, t.pos.z), low = agl < 2500 && this.pos.y > t.pos.y + d * 0.03; ok = !b.terrain.blocked(this.pos, t.pos) && !(low && vr < 34 && Math.random() < 0.32 * (1 - w.cc)); if (d > w.act * 1000 * Math.pow(rcsFrom(t, this.pos) / 3, 0.25) * 1.5) ok = false; } // stealth shortens the seeker's reach too
        else { const o = this.own; ok = o.alive && !o.out && (o.lock === t || radarSees(o, t, b.terrain, 70) > 0 || b.tracked?.(this.team, t)); }
        if (ok && (w.k === 'sarh' || this.act)) this.chaff(t, d); } this.see = ok; }
    if (!this.tgt) return; if (ok) { this.lost = 0; this.lp.copy(this.tgt.pos); this.lv.copy(this.tgt.vel); } else { this.lost += dt; this.lp.addScaledVector(this.lv, dt); if (this.lost > (w.k === 'sarh' ? 3 : 4)) { if (w.k === 'arh' && this.act && this.goal?.alive && !this.goal.out) this.reacquire(dir); else this.drop(); } }
  }
  reacquire(dir) { const g = this.goal; if (!g || g.out) return this.drop(); _a.subVectors(g.pos, this.pos); const d = _a.length(); if (_a.dot(dir) / d > Math.cos((this.w.fov * 4 + 6) * DEG) && !this.b.terrain.blocked(this.pos, g.pos) && Math.random() < 0.35 + this.w.cc * 0.6) { this.tgt = g; this.lost = 0; this.lp.copy(g.pos); this.lv.copy(g.vel); } else this.drop(); }
  drop() { this.tgt = null; this.lp = null; this.has = false; this.b.ev('miss', { m: this }); }
  flares(t, d) { const seen = heatFrom(t, this.pos), w = this.w; for (const f of this.b.shots.decoys) { if (f.type !== 'flare' || f.team === this.team || f.tried?.has(this) || f.age < 0.12 || f.age > 3.2) continue; _b.subVectors(f.pos, this.pos); const l = _b.length(); if (_b.dot(_a) / l < Math.cos(w.fov * 1.6 * DEG)) continue; (f.tried ??= new Set()).add(this); const p = (1 - w.cc) * clamp(0.26 / (0.3 + seen), 0, 0.5) * (d < 900 ? 0.6 : 1) * (t.luck ?? 1); if (Math.random() < p) { this.tgt = f; return; } } }
  chaff(t, d) { const w = this.w, beam = 1 - Math.abs(tailCos(t, this.pos)); for (const f of this.b.shots.decoys) { if (f.type !== 'chaff' || f.team === this.team || f.tried?.has(this) || f.age < 0.15 || f.age > 4 || f.own !== t) continue; (f.tried ??= new Set()).add(this); const p = (1 - w.cc) * (0.03 + 0.2 * beam) * (rcsFrom(t, this.pos) > 8 ? 0.8 : 1.1) * (t.luck ?? 1); if (Math.random() < p) { this.tgt = f; return; } } }

  /** Closest approach during the last step decides whether the fuse fires. */
  fuse(dt) {
    if (this.t < 0.6) return; const w = this.w; if (this.tgt?.kind === 'missile') { const o = this.tgt, d = this.pos.distanceTo(o.pos); if (d < 10 + _a.subVectors(this.vel, o.vel).length() * dt * 0.6) { this.end(false); if (Math.random() < (o.own.player ? 0.2 : 0.36) * (this.team ? this.b.captain?.luck ?? 1 : 1)) { o.end(true); this.b.ev('intercept', { u: this.own, m: o, how: 'missile' }); } } return; } const R = w.kind === 'aam' ? 3.5 + Math.sqrt(w.wh) * 1.45 : 2.5; for (const p of w.kind === 'aam' ? this.b.planes : [])  {
      if (p.out || p === this.own || (p.team === this.team && p !== this.goal)) continue; _a.subVectors(p.pos, _p0); const reach = R + p.r; _b.copy(this.vel).sub(p.vel).multiplyScalar(dt); const L2 = _b.lengthSq(); _a.addScaledVector(p.vel, -dt); const k = clamp(_a.dot(_b) / (L2 || 1)), dd = _c.copy(_a).addScaledVector(_b, -k).length(); if (dd > reach) { continue; }
      // distance to the airframe itself, not just its centre
      _p1.copy(_p0).addScaledVector(p.vel, dt); _f.copy(_p1).add(_b); const hit = p.struck(_p1, _f, 0.4), near = hit ? 0 : Math.max(0, dd - p.shape.r * 1.4), closing = _a.dot(_b) > 0 && k >= 0.999; if (!hit && (near > R || closing)) continue;
      this.pos.copy(_p0).addScaledVector(this.vel, dt * k); const dm = (46 + w.wh * 9) * (hit ? 1.25 : 1 - 0.75 * (near / R) ** 1.4); this.end(false); const by = this.own.kind === 'plane' ? this.own : this.own.owner ?? null; if (by) by.stats.mslHit++; const z = hit?.zone ?? ['engine', 'body', 'wingL', 'wingR', 'tail', 'engine'][(Math.random() * 6) | 0]; this.b.ev('mhit', { m: this, p }); const loc = p.f.quat ? _a.subVectors(this.pos, p.pos).applyQuaternion(_q.copy(p.f.quat).conjugate()).clampLength(0, p.shape.len * 0.5).clone() : null; p.hurt(dm * 0.62, z, by ?? this.own, 'missile', loc); if (p.alive) p.hurt(dm * 0.38, ['engine', 'body', 'tail', 'wingR', 'wingL', 'nose'][(Math.random() * 6) | 0], by ?? this.own, 'missile'); return;
    }
    if (w.kt && this.tgt && this.t > 3 && this.pos.distanceTo(this.lp) < airburst(w.kt) * 1.15) return this.ground(0);
    if (w.kind !== 'aam' && this.tgt?.vessel) { if (hullDist(this.tgt, this.pos) < Math.max(1.5, this.vel.length() * dt)) { this.direct = true; this.ground(0); } return; } if (w.kind !== 'aam' && this.tgt) { const d = this.pos.distanceTo(this.lp); if (d < Math.max(3, this.vel.length() * dt * 1.1) + (this.tgt.size ?? 3) * 0.5) { if (d < 24) this.pos.copy(this.lp); this.direct = true; this.ground(this.b.terrain.surface(this.pos.x, this.pos.z)); } }
  }
  ground(g) { this.pos.y = Math.max(this.pos.y, g); this.alive = false; const w = this.w; if (w.kt) { this.b.nuke(this.pos, w.kt, this.own, w); this.b.ev('mend', { m: this }); return; } const wat = this.b.terrain.water(this.pos.x, this.pos.z) && !(this.tgt?.ship && (this.tgt.vessel ? hullDist(this.tgt, this.pos) < 12 : this.pos.distanceTo(this.tgt.pos) < 60)); this.b.blast(this.pos, w.wh, this.own, w.kind === 'aam' ? 'missile' : w.kind, w, w.kind === 'gbu' ? -this.vel.y : undefined); this.b.ev('impact', { pos: this.pos.clone(), size: 4 + Math.sqrt(w.wh) * 1.7, water: wat }); this.b.ev('mend', { m: this }); }
  end(self) { this.alive = false; this.b.ev('boom', { pos: this.pos.clone(), vel: this.vel.clone().multiplyScalar(0.2), size: 4 + Math.sqrt(this.w.wh) * 1.5, kind: 'missile', self }); this.b.ev('mend', { m: this }); }
}
const _q = new THREE.Quaternion();

export class Shots {
  constructor(b) { this.b = b; this.bullets = []; this.missiles = []; this.bombs = []; this.decoys = []; this.pool = []; }

  /** Takes everything out of the air at once, for a new round. */
  clear() { for (const m of [...this.missiles, ...this.bombs]) { m.alive = false; this.b.ev('mend', { m }); } for (const d of this.decoys) d.t = 0; this.missiles.length = this.bombs.length = this.bullets.length = this.decoys.length = 0; }
  bullet(own, p, g, k) { const f = own.f, B = this.pool.pop() ?? { pos: new V3(), vel: new V3() }, sp = (g.sp * (own.player ? 0.9 : 1)) / 1000; B.pos.copy(p); B.vel.copy(own.guide ? towards(f.fwd, own.guide.dir, own.guide.max) : f.fwd).addScaledVector(f.right, rnd() * sp).addScaledVector(f.up, rnd() * sp).normalize().multiplyScalar(g.v).add(f.vel); B.t = 0; B.own = own; B.team = own.team; B.g = g; B.k = k * (own.ups?.bite ?? 1); B.n = own.bn = (own.bn ?? 0) + 1; B.drag = dragOf(g); B.p0 ??= new V3(); B.p0.copy(p); B.ph = Math.random(); this.bullets.push(B); this.b.ev('round', { p: own, B }); }
  /** Rounds fired by guns on the ground. */
  shell(own, p, dir, g, k) { const B = this.pool.pop() ?? { pos: new V3(), vel: new V3() }; B.pos.copy(p); B.vel.copy(dir).multiplyScalar(g.v); B.t = 0; B.own = own; B.team = own.team; B.g = g; B.k = k; B.n = own.bn = (own.bn ?? 0) + 1; B.drag = 0.0003; B.p0 ??= new V3(); B.p0.copy(p); B.ph = Math.random(); this.bullets.push(B); return B; }
  launch(own, w, p, tgt, it) {
    if (w.kind === 'bomb') { const o = { w, own, team: own.team, pos: p, vel: own.f.vel.clone().addScaledVector(own.f.up, -3), t: 0, alive: true, kind: 'bomb', dir: own.f.fwd.clone(), open: 0 }; if (w.kt) { o.vt = chuteOf(w, p.y - this.b.terrain.surface(p.x, p.z)); o.eta = WAIT; this.b.ev('armed', { p: own, o }); } this.bombs.push(o); this.b.ev('bomb', { p: own, o, it }); return o; }
    if (w.kind === 'rocket') { const f = own.f, d = f.fwd.clone().addScaledVector(f.right, rnd() * 0.006).addScaledVector(f.up, rnd() * 0.006).normalize(), I = (235 * G0 * w.mp) / w.tb, o = { w, own, team: own.team, pos: p, vel: f.vel.clone().addScaledVector(d, 25), t: 0, alive: true, kind: 'rocket', dir: d, T: I, m: w.m }; this.bombs.push(o); this.b.ev('rocket', { p: own, o, it }); return; }
    const m = new Missile(this.b, w, own, p, tgt); this.missiles.push(m); if (tgt?.player) this.b.careT = Math.max(this.b.careT ?? 0, this.b.time + this.b.care.gap * (own.kind === 'plane' ? 1 : 0.6) * (0.8 + Math.random() * 0.4)); if (own.slot?.wing) this.b.mission?.fired(w); this.b.ev('launch', { p: own, m, it }); return m;
  }
  decoy(own, type) { for (const s of [-1, 1]) { const f = own.f, v = f.vel.clone().multiplyScalar(0.92).addScaledVector(f.right, s * (type === 'flare' ? 22 : 12)).addScaledVector(f.up, -16 - Math.random() * 8).addScaledVector(f.fwd, -18); this.decoys.push({ kind: 'decoy', type, own, team: own.team, pos: own.at([s * 0.7, -0.6, own.shape.len * 0.22], new V3()), vel: v, t: type === 'flare' ? 4.2 : 6, age: 0 }); } this.b.ev(type, { p: own }); }

  step(dt) {
    const b = this.b, T = b.terrain;
    for (let i = this.decoys.length - 1; i >= 0; i--) { const d = this.decoys[i]; d.t -= dt; d.age += dt; if (d.t <= 0 || d.pos.y < 0) { this.decoys.splice(i, 1); d.t = 0; continue; } const k = d.type === 'flare' ? 0.9 : 3.2; d.vel.multiplyScalar(Math.exp(-k * dt)); d.vel.y -= (d.type === 'flare' ? 9.8 : 1.4) * dt; d.pos.addScaledVector(d.vel, dt); }
    for (let i = this.missiles.length - 1; i >= 0; i--) { const m = this.missiles[i]; m.step(dt); if (!m.alive) this.missiles.splice(i, 1); }
    // bombs and rockets fall ballistically
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const o = this.bombs[i], w = o.w; o.t += dt; if (o.rest) { if ((o.eta = WAIT - o.t) <= 0) { this.bombs.splice(i, 1); o.alive = false; b.nuke(o.pos, w.kt, o.own, w); b.ev('mend', { m: o }); } continue; } const V = o.vel.length(), A = air(o.pos.y, _air); if (o.kind === 'rocket' && o.t < w.tb) { o.vel.addScaledVector(_a.copy(o.vel).divideScalar(V), (o.T / o.m) * dt); o.m -= (w.mp / w.tb) * dt; o.burning = true; } else o.burning = false;
      const S = Math.PI * w.d * w.d * 0.25; o.vel.multiplyScalar(Math.max(0, 1 - (0.5 * A.rho * V * S * w.cd * (V > A.a * 0.95 ? 2.1 : 1) * dt) / (o.m ?? w.m))); if (o.vt) { o.open = smooth(0.8, 2.3, o.t); o.vel.multiplyScalar(1 / (1 + (G0 * V * o.open * dt) / (o.vt * o.vt))); } o.vel.y -= G0 * dt; o.pos.addScaledVector(o.vel, dt); o.dir.copy(o.vel).normalize(); const g = T.surface(o.pos.x, o.pos.z);
      if (w.kt) { // goes off well above the ground, or waits there until the aircraft has had time to leave
        const H = airburst(w.kt), h = o.pos.y - g - H, down = Math.max(1, -o.vel.y); o.eta = Math.max(WAIT - o.t, h <= 0 ? 0 : o.vt ? h / Math.max(down, o.vt * 0.9) : (Math.sqrt(down * down + 2 * G0 * h) - down) / G0); if (h <= 0 && o.t >= WAIT) { this.bombs.splice(i, 1); o.alive = false; b.nuke(o.pos, w.kt, o.own, w); b.ev('mend', { m: o }); } else if (o.pos.y <= g + 0.2) { o.pos.y = g + 0.2; o.rest = true; o.vel.set(0, 0, 0); b.ev('landed', { o }); } continue;
      }
      let hit = o.pos.y <= g; if (!hit && o.pos.y - g < 40) for (const u of b.units) if (!u.dead && u.team !== o.team && (u.vessel ? u.pos.distanceToSquared(o.pos) < 4e4 && hullDist(u, o.pos) < 1 : u.pos.distanceToSquared(o.pos) < (u.size * 0.55 + 1.5) ** 2)) { hit = u; break; } if (!hit && o.kind === 'rocket') for (const p of b.planes) if (p.alive && p.team !== o.team && p.pos.distanceToSquared(o.pos) < 36) { p.hurt(60, 'body', o.own, 'rocket'); hit = true; break; }
      if (hit) { this.bombs.splice(i, 1); o.alive = false; o.pos.y = Math.max(o.pos.y, g); b.blast(o.pos, w.wh, o.own, w.kind, w, -o.vel.y); b.ev('impact', { pos: o.pos.clone(), size: 3.5 + Math.sqrt(w.wh) * 1.9, water: hit?.vessel ? false : T.water(o.pos.x, o.pos.z), big: w.wh > 60, u: hit?.vessel ? hit : null }); b.ev('mend', { m: o }); } else if (o.t > 90) { this.bombs.splice(i, 1); b.ev('mend', { m: o }); }
    }
    // rounds
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const B = this.bullets[i]; B.t += dt; const V = B.vel.length(), A = B.pos.y > 0 ? Math.exp(-B.pos.y / 9000) : 1; _p0.copy(B.pos); B.vel.multiplyScalar(1 - Math.min(0.5, B.drag * A * V * dt)); B.vel.y -= G0 * dt; B.pos.addScaledVector(B.vel, dt); let dead = B.t > (B.life ?? 3.2);
      if (!dead) for (const p of b.planes) { if (p.out || p.team === B.team || p === B.own) continue; _a.subVectors(p.pos, B.pos); const rr = p.r + V * dt; if (_a.lengthSq() > rr * rr) continue; _p1.copy(B.pos).addScaledVector(p.vel, -dt); const h = p.struck(_p0.clone(), _p1, B.own.pad ?? (B.own.player ? 0.45 : 0.25)); if (!h) continue; dead = true; const n = Math.max(1, Math.round(B.k * 0.8)); if (B.own.stats) B.own.stats.hits += n; p.hurt(B.g.dmg * n * lerp(1, 0.55, clamp(B.t / 2.4)), h.zone, B.own.kind === 'plane' ? B.own : null, 'gun', h); b.ev('bhit', { pos: _p0.copy(p.pos).add(_a.set(h.x, h.y, h.z).applyQuaternion(p.f.quat)).clone(), p, own: B.own, vel: p.vel }); break; }
      if (!dead && B.pos.y < 48 && B.own.kind === 'plane') for (const u of b.units) if (u.vessel && !u.dead && u.team !== B.team && u.pos.distanceToSquared(B.pos) < 4e4 && solid(u, B.pos)) { dead = true; u.hurt(B.g.dmg * B.k * 0.55, B.own, 'gun'); if (B.own.stats) B.own.stats.hits += B.k; b.ev('ghit', { pos: B.pos.clone(), own: B.own }); break; }
      if (!dead) { const g = B.pos.y < 3000 ? T.surface(B.pos.x, B.pos.z) : -1; if (B.pos.y <= g) { dead = true; const w = T.water(B.pos.x, B.pos.z); for (const u of b.units) if (!u.dead && !u.vessel && u.team !== B.team && Math.hypot(u.pos.x - B.pos.x, u.pos.z - B.pos.z) < u.size * 0.62 + 2.2) { u.hurt(B.g.dmg * B.k * (u.armor ? (B.g.ap ? 0.75 : 0.06) : 1) * 0.55, B.own.kind === 'plane' ? B.own : null, 'gun'); if (B.own.stats) B.own.stats.hits += B.k; b.ev('ghit', { pos: B.pos.clone(), own: B.own }); break; } b.ev('dirt', { pos: B.pos.clone().setY(g), water: w, cal: B.g.cal }); } }
      if (dead) { if (B.g.flak && B.t > 0.4 && B.pos.y > 0) b.ev('flak', { pos: B.pos.clone() }); this.bullets.splice(i, 1); B.life = undefined; this.pool.push(B); }
    }
  }
}

/** Seconds between letting go of a nuclear bomb and its burst. */
export const WAIT = 40;
const LOOK = [0, 0.35, 0.7, 1, 1.5];
/** Falling speed of a nuclear bomb on its parachute: released low it needs one, so the aircraft can get away. 0 without. */
export const chuteOf = (w, agl) => (w.kt && agl < 7200 ? Math.max(17, (agl - airburst(w.kt)) / WAIT) : 0);

/** Predicts where a bomb or rocket released now would land. */
export function fallPoint(p, w, terrain, out, it = null) {
  const f = p.f, pos = out.copy(it ? _b.copy(it).applyQuaternion(f.quat).add(f.pos) : f.pos), v = _c.copy(f.vel); const rk = w.kind === 'rocket', S = Math.PI * w.d * w.d * 0.25, I = rk ? (235 * G0 * w.mp) / w.tb : 0; let m = w.m; if (rk) v.addScaledVector(f.fwd, 25); else v.addScaledVector(f.up, -3); let t = 0; const high = pos.y - (w.kt || pos.y > 4000 ? terrain.surface(pos.x, pos.z) : 0), vt = chuteOf(w, high), up = w.kt ? airburst(w.kt) : 0, step = rk ? 0.04 : w.kt ? 0.12 : clamp(high / 60000, 0.08, 0.15);
  for (let i = 0; i < 620; i++) { const dt = step, V = v.length(), A = air(pos.y, _air); if (rk && t < w.tb) { v.addScaledVector(_d.copy(v).divideScalar(V), (I / m) * dt); m -= (w.mp / w.tb) * dt; } v.multiplyScalar(Math.max(0, 1 - (0.5 * A.rho * V * S * w.cd * (V > A.a * 0.95 ? 2.1 : 1) * dt) / m)); if (vt) v.multiplyScalar(1 / (1 + (G0 * V * smooth(0.8, 2.3, t) * dt) / (vt * vt))); v.y -= G0 * dt; pos.addScaledVector(v, dt); pos.y += (G0 * dt * (dt - 1 / 60)) / 2; t += dt; if (pos.y < 3400) { const g = terrain.surface(pos.x, pos.z), h = g + (t >= WAIT ? up : 0); if (pos.y <= h) { const s = Math.min(dt, (pos.y - h) / Math.min(-1, v.y)); pos.x -= v.x * s; pos.z -= v.z * s; pos.y = g; return t - s; } } } return null; // the wide steps are corrected to fall as far as the battle's fine ones, and the last one ends on the ground
}
