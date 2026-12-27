// One aircraft in a battle: flight, weapons on their stations, sensors, damage.
import * as THREE from 'three';
import { AIRCRAFT } from '../data/aircraft.js';
import { GUNS, WEAPONS } from '../data/weapons.js';
import { DEG, approach, clamp, lerp, smooth } from '../lib/util.js';
import { arrest, climbOut, ride } from './deck.js';
import { Flight, G0 } from './flight.js';
import { radarSees } from './sensors.js';
import { makeTail, tailGun } from './tail.js';

/** Dimensions taken from the finished models; tests without models use the generic shape. */
export const SHAPES = {};
/** How far above its middle each store is held, measured too. */
export const SEATS = {};
export function shapeOf(id) {
  if (SHAPES[id]) return SHAPES[id]; const s = AIRCRAFT[id], L = s.len, h = s.span / 2, st = { tip: [[h, 0, 0.5]], c1: [[0, -1, 0]], n1: [[1.1, -1.1, 0]], f1: [[0.9, -0.9, -2]], f2: [[0.9, -0.9, 2]] };
  for (let i = 1; i <= 5; i++) st['w' + i] = [[h * (0.85 - i * 0.13), -0.5, 0.5]]; for (let i = 1; i <= 4; i++) st['b' + i] = [[0.35 + 0.2 * i, -0.7, 0]];
  return { len: L, z0: -L * 0.55, z1: L * 0.45, span: s.span, r: s.n > 1 ? 1.25 : 0.9, top: 2.6, wing: [-L * 0.12, L * 0.24], wheels: [{ x: 0, y: -2, z: -L * 0.3 }, { x: 1.7, y: -2, z: 1 }, { x: -1.7, y: -2, z: 1 }], guns: [[0.8, 0.1, -L * 0.3]], st, noz: [[0, 0, L * 0.45]] };
}

const cdaOf = (w) => (w.kind === 'aam' ? 0.008 + 0.012 * (w.d / 0.127) ** 2 * (w.clean ? 0.75 : 1) : w.kind === 'tank' ? 0.05 + w.d * w.d * 0.16 : w.kind === 'rocket' ? 0.07 : 0.03 + w.d * w.d * 0.34);

/** Where each store of a rack hangs, relative to its station: [right, up, back]. */
export function rack(w, n, inside, room = 9) {
  const d = w.d, L = w.L ?? 3, row = (k, m, gap) => (k - (m - 1) / 2) * gap; if (n === 1) return [[0, 0, 0]];
  if (!inside) {
    const g = Math.max(1, d / 0.32); if (n === 2) return [-1, 1].map((s) => [s * Math.max(0.17, d * 0.6), -Math.max(0.18, d / 2 + 0.03), 0]); if (n === 4) return [[0, -0.3, 0], [-0.2, -0.12, 0], [0.2, -0.12, 0], [0, 0, 0]].map(([x, y]) => [x * g, y * g, 0]);
    const rows = Math.ceil(n / 3), o = []; for (let r = 0; r < rows; r++) for (const [x, y] of [[0, -0.3], [-0.2, -0.12], [0.2, -0.12]]) if (o.length < n) o.push([x * g, y * g, row(r, rows, L + 0.3)]); return o;
  }
  if (n === 2) return [-1, 1].map((s) => [s * (d / 2 + 0.05), 0, 0]);
  if (n <= 8) { const R = Math.max(d * 0.3 + 0.1, Math.min(Math.max(d * 0.5 + 0.12, (d * 0.5 + 0.03) / Math.sin(Math.PI / n)), room - d / 2)); return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return Object.assign([Math.sin(a) * R, -Math.cos(a) * R, 0], { a, R }); }); } // a drum that turns, lowest one first, as wide as the bay allows
  const cols = d > 0.38 ? 3 : 4, rows = Math.ceil(n / (cols * 3)), o = []; for (let y = 0; y < 3; y++) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (o.length < n) o.push([row(c, cols, d + 0.09), (y - 1) * (d + 0.06), row(r, rows, L + 0.12)]); return o;
}

/** Turns a loadout into weapon groups with one item per store. */
export function rig(id, li, shape = shapeOf(id)) {
  const spec = AIRCRAFT[id], L = spec.loads[Math.min(li, spec.loads.length - 1)], groups = [], fixed = [];
  for (const [wid, sts, per = 1, side] of L.it) {
    const w = WEAPONS[wid], items = [];
    for (const s of sts) for (const p of shape.st[s] ?? [[0, -1, 0]]) { const both = Math.abs(p[0]) > 0.05, sg = !both ? [1] : side === 'one' ? [-1] : side === 'other' ? [1] : [1, -1];
      const inside = s[0] === 'b', R = rack(w, per, inside, p[3]), y = p[3] == null || inside ? p[1] : p[3] - (per > 1 ? 0.01 : 0.015 + (SEATS[wid] ?? w.d / 2)); for (let k = 0; k < per; k++) for (const q of sg) { const off = R[k]; items.push({ w, st: s, k, per, ...(off.R && { drum: { a: off.a, R: off.R, n: per, x: p[0] * q, y }, out: new THREE.Vector3(p[0] * q, y - off.R, p[2]) }), up: -off[1], pos: new THREE.Vector3(p[0] * q + off[0], y + off[1], p[2] + off[2]), side: q, inside, rounds: w.kind === 'rocket' ? w.pod : 1, m: w.kind === 'rocket' ? w.podm : w.m, cda: inside ? 0 : cdaOf(w) }); } }
    if (w.kind === 'tank' || w.kind === 'pod') fixed.push(...items); else groups.push({ w, items, n: items.reduce((a, i) => a + i.rounds, 0), max: items.reduce((a, i) => a + i.rounds, 0) });
  }
  return { groups, fixed, name: L.n };
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
let uid = 1;

export class Plane {
  constructor(b, id, team, { load = 0, name = '', player = false, skill = 0.5, fuel = 0.65, scheme = 0, ups = null } = {}) {
    this.b = b; this.uid = uid++; this.id = id; this.spec = AIRCRAFT[id]; this.team = team; this.name = name; this.player = player; this.skill = skill; this.scheme = scheme; this.shape = shapeOf(id); this.loadIndex = load; this.kind = 'plane'; this.ups = ups ?? {}; this.r = Math.max(this.shape.len, this.shape.span) * 0.55; this.kills = 0; this.score = 0; this.stats = { shots: 0, hits: 0, msl: 0, mslHit: 0, air: 0, ground: 0, assist: 0, dmg: 0, dead: 0, land: 0 };
    this.ground = false; this.arm(load, fuel);
  }
  get pos() { return this.f.pos; }
  get vel() { return this.f.vel; }

  /** Fits a loadout, fills the tanks and repairs everything. */
  arm(load = this.loadIndex, fuel = 0.65) {
    const old = this.f, R = rig(this.id, load, this.shape); this.loadIndex = load; this.groups = R.groups; this.fixed = R.fixed; const stores = [...R.groups.flatMap((g) => g.items), ...R.fixed];
    const f = (this.f = new Flight(this.id, { fuel, stores, wheels: this.shape.wheels, len: this.shape.len, hull: this.shape.hull })); if (old) { f.pos.copy(old.pos); f.quat.copy(old.quat); f.vel.copy(old.vel); f.gear = old.gear; f.gearT = old.gearT; f.spool = old.spool; f.ctl = old.ctl; }
    f.tankFuel = R.fixed.reduce((a, i) => a + (i.w.fuel ?? 0), 0); f.boost = this.ups.thr ?? 1; const g = this.spec.gun, rounds = Math.round(g.ammo * (this.ups.gun ?? 1)); this.gun = { g: GUNS[g.id], n: g.n, ammo: rounds, max: rounds, t: 0, spin: 0, side: 0, heat: 0 }; this.tail = this.spec.tail ? makeTail(this.spec.tail) : null; this.cm = { flare: this.decoys(0), chaff: this.decoys(1), t: 0 };
    this.maxHp = 100 * (this.spec.tough ?? 1) * (this.ups.hp ?? 1); this.hp = this.maxHp; this.alive = true; this.down = false; this.out = false; this.fire = 0; this.gunOut = false; this.belly = false; this.lostWing = null; this.zones = {}; this.radarOut = false; this.radarOn = !!this.spec.radar; this.pilotHurt = 0; this.burnMarks = []; this.lastHit = null; this.hurtBy = new Map(); this.sel = 0; this.lock = null; this.lockT = 0; this.seek = { on: false, t: 0, tgt: null, dir: new THREE.Vector3(0, 0, -1) }; this.trig = { gun: false, fire: false, flare: false, chaff: false }; this.fireT = 0; this.bayOpen = 0; this.bayT = 0; this.gl = 0; this.warn = []; this.lastSpot = 0; this.extRcs = 0; this.weigh(); this.dir = f.fwd;
  }
  weigh() { const l = []; for (const g of this.groups) for (const i of g.items) if (i.rounds > 0 || i.w.kind === 'rocket') l.push(i); for (const i of this.fixed) l.push(i); this.f.stores = l; this.f.tally(); let e = 0; for (const i of l) if (!i.inside) e += i.w.kind === 'aam' ? 0.12 : 0.35; this.extRcs = e; }
  get arms() { return this.groups[this.sel]; }
  pick(i) { const n = this.groups.length; if (!n) return; this.sel = ((i % n) + n) % n; this.seek.on = false; this.seek.tgt = null; this.seek.t = 0; }
  next(d = 1) { const n = this.groups.length; for (let k = 1; k <= n; k++) { const i = (((this.sel + d * k) % n) + n) % n; if (this.groups[i].n > 0) return this.pick(i); } }
  has(fn) { return this.groups.some((g) => g.n > 0 && fn(g.w)); }

  /** Body point to world. */
  at(p, out = new THREE.Vector3()) { return out.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]).applyQuaternion(this.f.quat).add(this.f.pos); }

  /** Wing pylons that ride on a swinging wing: they move with it and keep pointing forward. */
  swivel() {
    const [px, pz, deg] = this.shape.piv, a = this.f.sweep * deg * DEG, c = Math.cos(a), s = Math.sin(a);
    for (const L of [...this.groups.map((g) => g.items), this.fixed]) for (const it of L) { if (it.st[0] !== 'w') continue; const h = (it.home ??= it.pos.clone()), x = h.x * it.side - px, z = h.z - pz; it.pos.x = it.side * (px + x * c - z * s); it.pos.z = pz + x * s + z * c; }
  }

  step(dt) {
    const f = this.f, b = this.b, T = this.trig; if (this.out) return;
    if (this.down) this.falling(dt);
    const D = b.ground; D.under(this, dt); if (this.helpT > 0) climbOut(this, dt);
    f.step(dt, D); if (this.shape.piv) this.swivel();
    if (D.list.length) { if (this.rail) ride(this, dt); else arrest(this, dt); if ((this.shipT = (this.shipT ?? 0) - dt) < 0) { this.shipT = 0.04; if (!f.onGround && D.struck(this)) return this.crash('ship'); } }
    // hitting things
    if (f.hit) { const h = f.hit; f.hit = null; if (h.scrape && f.speed < 45 && !this.down) { f.vel.multiplyScalar(1 - dt * 2); if (!this.belly) { this.belly = true; this.hurt(30, 'body', null, 'crash'); } f.vel.y = Math.max(0, f.vel.y); f.pos.y += 0.02; } else if (h.kind === 'ship') return this.crash('ship'); else if (h.kind === 'gear' && h.v < 14 && !this.down) { this.hurt(45, 'body', null, 'crash'); f.vel.y *= -0.1; } else return this.crash(h.kind); }
    if (f.hard) { b.ev('thump', { p: this, v: f.hard }); if (f.hard > 7.5) this.hurt(12, 'body', null, 'crash'); f.hard = 0; }
    if (f.onGround !== this.ground) { this.ground = f.onGround; if (this.ground) b.ev('touch', { p: this }); }
    // fire spreads unless it blows out in a dive
    if (this.fire > 0) { this.fire += dt * (f.ias > 230 ? -0.24 : 0.05); if (this.fire <= 0) { this.fire = 0; b.ev('fireout', { p: this }); } else { this.hp -= dt * 2.1 * Math.min(2, this.fire); if (this.hp <= 0 && !this.down) this.kill('fire'); } }
    if (f.leak > 0) f.leak = Math.max(0, f.leak - dt * 0.015);
    // pilot: long hard turns drain the blood from the head
    const n = f.n, tol = 6.2 + (this.ups.g ?? 0) + (this.tol ?? 0); this.gl = clamp(this.gl + dt * (n > tol ? (n - tol) * 0.085 : n < -1.5 ? -(n + 1.5) * 0.2 : -0.32), 0, 1.25);
    // guns
    const G = this.gun, g = G.g, want = T.gun && G.ammo > 0 && !this.down && !this.gunOut && !b.hold; G.spin = approach(G.spin, want ? 1 : 0, dt / Math.max(0.05, g.spin ?? 0.05)); G.on = want && G.spin >= 1; G.heat = Math.max(0, G.heat - dt * 0.25);
    if (G.on) { const rate = (g.rpm / 60) * G.n, group = Math.max(1, Math.round(rate / 34)); G.t += dt * (rate / group); while (G.t >= 1 && G.ammo > 0) { G.t -= 1; const k = Math.min(group, G.ammo); G.ammo -= k; if (b.endless && this.player) G.ammo = G.max; const m = this.shape.guns, s = m[G.side++ % m.length]; b.shots.bullet(this, this.at(s, _v), g, k); this.stats.shots += k; } } else G.t = Math.min(G.t, 0.99);
    if (want !== G.was) { G.was = want; b.ev(want ? 'gunon' : 'gunoff', { p: this }); if (T.gun && G.ammo <= 0) b.ev('empty', { p: this }); }
    if (this.tail) tailGun(this, dt);
    // countermeasures
    this.cm.t -= dt; if ((T.flare || T.chaff) && this.cm.t <= 0 && !this.down) { if (T.flare && this.cm.flare > 0) { this.cm.flare -= b.endless && this.player ? 0 : 2; b.shots.decoy(this, 'flare'); this.cm.t = 0.28; } if (T.chaff && this.cm.chaff > 0) { this.cm.chaff -= b.endless && this.player ? 0 : 2; b.shots.decoy(this, 'chaff'); this.cm.t = 0.28; } T.flare = T.chaff = false; }
    this.fireT = Math.max(0, this.fireT - dt); this.bayT = Math.max(0, this.bayT - dt); this.bayOpen = approach(this.bayOpen, this.bayT > 0 ? 1 : 0, dt * 3.5);
    if (T.fire && this.fireT <= 0 && !this.down) { this.release(); }
    this.radar(dt); if (this.arms?.w.k === 'ir') this.seeker(dt); else this.seek.on = false;
  }

  // ---- sensors ------------------------------------------------------------------
  /** Keeps a radar lock honest: it breaks on terrain, notching, gimbal limits. */
  radar(dt) {
    if (!this.lock) return; const t = this.lock; if (!t.alive || t.out) { this.unlock('gone'); return; } this.radT = (this.radT ?? 0) - dt; if (this.radT > 0) return; this.radT = 0.1;
    if (t.kind !== 'plane') return; const ok = !this.b.blind && radarSees(this, t, this.b.terrain); if (ok) this.lockT = 0; else if ((this.lockT += 0.1) > (this.spec.radar?.aesa ? 1.8 : 1.1)) this.unlock('lost');
  }
  unlock(why) { if (!this.lock) return; const t = this.lock; this.lock = null; this.lockT = 0; this.b.ev('unlock', { p: this, t, why }); }
  lockOn(t) { if (!t || this.lock === t) return !!t; if (this.b.blind || !radarSees(this, t, this.b.terrain)) return false; this.lock = t; this.lockT = 0; this.b.ev('lock', { p: this, t }); return true; }

  /** Heat seeker on the rail: looks along the nose, at the radar target, or where the pilot looks. */
  seeker(dt) {
    const s = this.seek, w = this.arms.w, f = this.f, b = this.b; if (this.arms.n <= 0) { s.on = false; s.tgt = null; return; } s.on = true; const slave = this.lock ?? (this.aimAt?.alive ? this.aimAt : null), wide = w.hms && (this.spec.hmd || this.spec.radar) ? w.gimbal * 0.92 : Math.min(w.gimbal, 28);
    s.look = slave ? _v.subVectors(slave.pos, f.pos).normalize() : this.look && w.hms && this.spec.hmd ? _v.copy(this.look) : _v.copy(f.fwd); if (_v.dot(f.fwd) < Math.cos(wide * DEG)) _v.copy(f.fwd);
    s.dir.lerp(_v, Math.min(1, dt * 9)).normalize(); s.scan = (s.scan ?? 0) - dt; if (s.scan > 0) return; s.scan = 0.08;
    let best = null, bs = 1e9; const cone = Math.cos((s.tgt ? 5.5 : 3.6) * DEG); for (const t of b.planes) { if (t.team === this.team || !t.alive || t.out) continue; _a.subVectors(t.pos, f.pos); const d = _a.length(); if (d > 30000) continue; _a.divideScalar(d); const c = _a.dot(s.dir); if (c < cone || _a.dot(f.fwd) < Math.cos(wide * DEG + 0.05)) continue; if (d > b.irRange(w, t, f.pos) || b.terrain?.blocked(f.pos, t.pos)) continue; const sc = (1 - c) * 9e4 + d * 0.02 - (t === s.tgt ? 60 : 0); if (sc < bs) { bs = sc; best = t; } }
    if (best !== s.tgt) { s.tgt = best; s.t = 0; } else if (best) s.t += 0.08; s.ok = s.tgt && s.t > (this.player ? 0.3 : 0.45);
  }

  /** Anything worth going home for? */
  wants(park) { return this.groups.some((g) => g.n < g.max) || this.gun.ammo < this.gun.max * 0.7 || (this.tail && this.tail.ammo < this.tail.max * 0.5) || this.cm.flare < this.decoys(0) * 0.6 || this.cm.chaff < this.decoys(1) * 0.6 || this.f.fuel < this.spec.fuel * 0.35 || (park && (this.hp < this.maxHp * 0.97 || this.radarOut || this.gunOut)); }
  /** How many flares (0) or chaff bundles (1) fit in. */
  decoys(i) { return 2 * Math.round((this.spec.cm[i] * (this.ups.cm ?? 1)) / 2); }
  /** New weapons, rounds and fuel without repairs. */
  restock() { for (const g of this.groups) { for (const i of g.items) { i.rounds = i.w.kind === 'rocket' ? i.w.pod : 1; i.gone = false; } g.n = g.max; } this.gun.ammo = this.gun.max; if (this.tail) this.tail.ammo = this.tail.max; this.cm.flare = this.decoys(0); this.cm.chaff = this.decoys(1); this.f.fuel = Math.max(this.f.fuel, this.spec.fuel * 0.6); this.weigh(); }

  // ---- weapons release -------------------------------------------------------------
  release() {
    const A = this.arms, b = this.b; if (b.hold) { this.refuse('Weapons safe until you pass'); return null; } if (!A || A.n <= 0) { if (this.player) b.ev('empty', { p: this }); this.fireT = 0.4; return null; }
    const w = A.w, it = A.items.find((i) => i.rounds > 0); if (!it) return null; if (this.f.onGround && w.kind !== 'gun') return null;
    if (it.inside && this.bayOpen < 0.75) { this.bayT = 1.6; return null; } if (it.inside) this.bayT = 1.3;
    let tgt = null; if (w.kind === 'aam') { if (w.k === 'ir') { tgt = this.seek.ok ? this.seek.tgt : null; if (!tgt && w.dl && this.lock) tgt = this.lock; if (!tgt && !this.maddog) { this.refuse('No lock'); return null; } } else { tgt = this.lock ?? (w.k === 'arh' ? this.soft : null); if (!tgt?.alive) { this.refuse('No radar lock'); return null; } } } else if (w.kind === 'agm' || w.kind === 'gbu') { tgt = this.gtgt; if (!tgt) { this.refuse('No ground target'); return null; } if (this.b.net && w.kind === 'agm' && this.pos.distanceTo(tgt.pos) > this.b.net.sight) { this.refuse('Too far: come within 25 km of the target'); return null; } if (_a.subVectors(tgt.pos, this.pos).normalize().dot(this.f.fwd) < Math.cos((w.fov + 12) * DEG)) { this.refuse('Target outside seeker view'); return null; } }
    it.rounds--; if (w.kind !== 'rocket') it.gone = true; A.n--; const p = this.at(it.out ?? it.pos, new THREE.Vector3()); b.shots.launch(this, w, p, tgt, it); this.stats.msl++; this.fireT = w.kind === 'rocket' ? 0.07 : w.kind === 'bomb' ? 0.16 : 0.55; if (w.kind !== 'rocket') this.weigh();
    if (b.endless && this.player && A.n <= 0) { for (const i of A.items) { i.rounds = w.kind === 'rocket' ? w.pod : 1; i.gone = false; } A.n = A.max; this.weigh(); }
    if (w.kind !== 'rocket' && w.kind !== 'bomb') this.trig.fire = false; if (A.n <= 0 && !this.player) this.next(); return w;
  }
  refuse(why) { this.fireT = 0.35; this.trig.fire = false; if (this.player) this.b.ev('refuse', { p: this, why }); }
  dropTanks() { if (!this.fixed.length) return; for (const i of this.fixed) if (i.w.kind === 'tank') this.b.ev('drop', { p: this, it: i }); this.fixed = this.fixed.filter((i) => i.w.kind !== 'tank'); this.f.tankFuel = 0; this.weigh(); }

  // ---- damage ----------------------------------------------------------------------
  /** Segment a->b (world, relative to this jet) against simple body shapes. Returns the part struck. */
  struck(a, bb, pad = 0.3) {
    const S = this.shape; _q.copy(this.f.quat).conjugate(); _a.subVectors(a, this.pos).applyQuaternion(_q); _b.subVectors(bb, this.pos).applyQuaternion(_q); _c.subVectors(_b, _a); const len2 = _c.lengthSq() || 1e-6;
    let best = null; for (let i = 0; i <= 8; i++) { const z = lerp(S.z0, S.z1, i / 8), k = clamp((-_a.x * _c.x + -_a.y * _c.y + (z - _a.z) * _c.z) / len2), x = _a.x + _c.x * k, y = _a.y + _c.y * k, dz = _a.z + _c.z * k - z, r = S.r * (i === 0 ? 0.3 : i === 1 ? 0.65 : 1) + pad; if (x * x + y * y + dz * dz * 0.25 < r * r) { const zz = i / 8; best = { zone: zz < 0.16 ? 'nose' : zz < 0.33 ? 'pilot' : zz < 0.66 ? 'body' : 'engine', k, x, y, z: _a.z + _c.z * k }; break; } }
    if (_a.y * _b.y <= 0 || Math.abs(_a.y + _c.y * 0.5) < pad) { const k = Math.abs(_c.y) > 1e-4 ? clamp(-_a.y / _c.y) : 0.5, x = _a.x + _c.x * k, z = _a.z + _c.z * k, u = Math.abs(x) / (S.span / 2); if (u < 1.02 && z > lerp(S.wing[0], S.wing[1] - 1.4, u) - pad && z < S.wing[1] + pad && (!best || k < best.k)) best = { zone: x > 0 ? 'wingR' : 'wingL', k, x, y: 0, z }; }
    if (!best) { const k = Math.abs(_c.x) > 1e-4 ? clamp(-_a.x / _c.x) : 0.5, y = _a.y + _c.y * k, z = _a.z + _c.z * k; if (y > 0 && y < S.top + pad && z > S.z1 - S.len * 0.27 - pad && z < S.z1 + pad && Math.abs(_a.x + _c.x * k) < (this.spec.n > 1 ? 2.2 : 0.6)) best = { zone: 'tail', k, x: _a.x + _c.x * k, y, z }; }
    return best;
  }

  hurt(d, zone, by, how, at = null) {
    if (!this.alive || this.b.over) return; if (this.player && this.b.invincible) return; const z = this.zones, f = this.f, h = f.hurt, k = 1 / ((this.spec.tough ?? 1) * (this.ups.hp ?? 1)); d *= this.b.dmgScale?.(this, by, d) ?? 1; z[zone] = (z[zone] ?? 0) + d; this.hp -= d; const D = z[zone] * k, b = this.b;
    if (by && by !== this) { this.lastHit = by; this.lastHow = how; this.lastHitT = b.time; const o = this.hurtBy.get(by) ?? 0; this.hurtBy.set(by, o + d); if (by.stats) by.stats.dmg += d; } if (at && this.burnMarks.length < 8) this.burnMarks.push({ x: at.x, y: at.y, z: at.z, r: how === 'gun' ? 0.28 + d * 0.008 : 0.9 + d * 0.006 });
    const r = Math.random(); if (zone === 'engine') { const e = this.spec.n > 1 ? (at ? (at.x > 0 ? 1 : 0) : r > 0.5 ? 1 : 0) : 0; if (D > 14) h.eng[e] = clamp(h.eng[e] + d * k * 0.02 * (0.5 + r)); if (D > 34 && r < 0.4) this.burn(); }
    if (zone === 'body') { if (r < 0.35) f.leak = Math.min(9, f.leak + d * 0.05); if (D > 38 && Math.random() < 0.3) this.burn(); if (Math.random() < 0.2) h.ctl = clamp(h.ctl + d * k * 0.008); }
    if (zone === 'nose' && D > 16 && r < 0.45 && !this.radarOut) { this.radarOut = true; this.unlock('damaged'); b.ev('part', { p: this, part: 'Radar out' }); } if (zone === 'nose' && D > 26 && r > 0.6) this.gunOut = true;
    if (zone === 'pilot') { this.pilotHurt += d * k * 0.012; if (this.pilotHurt >= 1) return this.kill('pilot'); }
    if (zone === 'wingL' || zone === 'wingR') { h[zone] = clamp(D / 95); if (D > 95) { this.lostWing = zone; b.ev('wingoff', { p: this, side: zone === 'wingR' ? 1 : -1 }); return this.kill('wing'); } if (r < 0.2) f.leak = Math.min(9, f.leak + d * 0.03); }
    if (zone === 'tail') { h.tail = clamp(D / 80); h.ctl = clamp(h.ctl + d * k * 0.006); if (D > 95) return this.kill('tail'); }
    f.leakOn = f.leak > 0.05; b.ev('hurt', { p: this, d, zone, by, how }); if (this.hp <= 0) this.kill(how);
  }
  burn() { if (this.fire > 0) return; this.fire = 1; this.b.ev('burn', { p: this }); }

  /** Shot down: credit goes to whoever did the damage. */
  kill(how) {
    if (!this.alive) return; const b = this.b; if (b.time < (this.keepT ?? 0) && !['ground', 'sea', 'ship', 'ejected'].includes(how)) { this.hp = Math.max(this.hp, this.maxHp * 0.1); return; } this.alive = false; this.down = true; this.unlock('dead'); let by = this.lastHit; if (by && b.time - this.lastHitT > 45) by = null; this.killer = by; this.killHow = this.lastHow ?? how; this.trig.gun = false; this.f.ctl.thr = 0.2; this.downT = 0; this.spinR = (Math.random() - 0.5) * 5 + (this.lostWing ? (this.lostWing === 'wingR' ? 5 : -5) : 0); this.hp = Math.min(this.hp, 0); this.blow = Math.random() < (how === 'missile' ? 0.55 : 0.25) ? 0.15 + Math.random() * 0.8 : 2.5 + Math.random() * 9; if (this.fire <= 0 && Math.random() < 0.8) this.fire = 1; this.bail = how === 'pilot' ? 1e9 : this.blow < 1.2 ? 1e9 : 0.8 + Math.random() * 2.2; b.died(this, by, how);
  }
  falling(dt) { const f = this.f; this.downT += dt; f.ctl.pitch = approach(f.ctl.pitch, this.lostWing ? 0.7 : -0.25, dt); f.ctl.roll = 0; f.w.z += this.spinR * dt * (this.lostWing ? 1.4 : 0.35); f.hurt.eng[0] = f.hurt.eng[1] = Math.min(1, f.hurt.eng[0] + dt); if (this.downT > this.bail && !this.bailed) { this.bailed = true; this.b.ev('eject', { p: this }); } if (this.downT > this.blow) this.explode(); }
  eject() { if (this.bailed || this.out) return; this.bailed = true; if (this.alive) { this.kill('ejected'); this.bail = 1e9; this.blow = 12; } this.b.ev('eject', { p: this }); }
  explode() { if (this.out) return; this.out = true; this.b.ev('boom', { pos: this.pos.clone(), vel: this.f.vel.clone(), size: 15 + this.shape.len * 0.6, kind: 'plane', p: this }); this.b.gone(this); }
  crash(kind) { if (this.out) return; if (this.alive) this.kill(kind === 'water' ? 'sea' : kind === 'ship' ? 'ship' : 'ground'); this.out = true; const G = this.b.ground, g = G.surface(this.pos.x, this.pos.z, this.pos.y), u = kind === 'ship' ? G.near(this.pos) : this.f.deck; this.pos.y = Math.max(this.pos.y, g); this.b.ev('crash', { p: this, pos: this.pos.clone(), vel: this.f.vel.clone(), water: kind === 'water', u }); this.b.gone(this); }
}
export { G0 };
