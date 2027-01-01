// Computer pilots. They see only what their own sensors and wingmen see, fly
// through the same control laws as the player, and differ in skill.
import * as THREE from 'three';
import { DEG, clamp, lerp, smooth, wrapPi } from '../lib/util.js';
import { G0, edge, stallSpeed } from './flight.js';
import { fallPoint, lead } from './shots.js';
import { heatFrom, tailCos } from './sensors.js';
import { steer } from './steer.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _l = new V3(), _up = new V3(0, 1, 0), rnd = () => Math.random() * 2 - 1, NONE = {};

export class Pilot {
  constructor(p, b, k = 0.5) { this.p = p; this.b = b; this.k = k; this.mode = 'patrol'; this.t = Math.random() * 0.2; this.dir = new V3().copy(p.f.fwd); this.thr = 1.1; this.brk = 0; this.g = null; this.err = new V3(); this.errT = 0; this.shotT = 2 + Math.random() * 3; this.side = Math.random() < 0.5 ? 1 : -1; this.bold = Math.random(); this.way = null; this.aware = new Map(); this.jink = 0; this.support = null; this.run = null; }

  step(dt) {
    const p = this.p, c = p.f.ctl; if (!p.alive || p.out) return; if (p.lander) { p.trig.gun = p.trig.fire = false; p.lander.step(dt); return; } this.shotT -= dt; this.errT -= dt; this.jink -= dt; if (this.errT <= 0) { this.errT = 0.5 + Math.random() * 0.8; this.err.set(rnd(), rnd(), rnd()).multiplyScalar(lerp(0.0125, 0.0018, this.k)); }
    if ((this.t -= dt) <= 0) { this.t = lerp(0.16, 0.07, this.k); this.think(); }
    p.trig.gun = false; if (this.hose > 0) { this.hose -= dt; p.trig.gun = this.mode === 'strafe'; } if (p.f.onGround) return this.takeoff(c); if (this.mode === 'gun') this.gunAim(dt); if (this.mode !== 'attack' && this.mode !== 'strafe') this.diving = false; if (this.diving && this.mode === 'attack') this.toss(); else { this.alongP = undefined; this.salvo = 0; } if (this.mode !== 'land' && !(p.f.agl < 9 && p.f.gear > 0.5)) { p.f.gearT = 0; c.flap = 0; } if (p.f.fuel < p.spec.fuel * 0.12) p.f.fuel = p.spec.fuel * 0.12; if (this.b.time - (p.offT ?? -99) < 30) { // off the deck: flaps and a straight climb until the wing carries by itself
      const v0 = p.f.ias / stallSpeed(p.f, 0); if (v0 < 1.45) { c.flap = v0 < 1.3 ? 0.8 : 0.4; p.f.gearT = 0; this.dir.copy(p.f.vel).setY(0).normalize().setY(0.12 + p.f.alpha).normalize(); this.thr = 1.1; this.brk = 0; p.trig.fire = p.trig.gun = false; steer(p.f, this.dir, c, { level: true, soft: 0.8, g: 2.5 }); c.thr = 1.1; c.brake = 0; return; } } const o = { g: this.g ?? undefined, soft: this.mode === 'patrol' ? 0.6 : 1, level: this.mode === 'patrol' }; if (this.avoid()) { o.g = undefined; o.soft = 1; o.level = false; p.trig.gun = false; } c.over = !!this.over && p.f.speed < 230; steer(p.f, this.go ?? this.dir, c, o); c.thr = this.thr; c.brake = this.brk; c.wheel = 0;
  }
  takeoff(c) { const f = this.p.f, R = this.p.rail; if (R) { const go = R.t > R.wait; c.thr = go ? 1.1 : 0.08; c.pitch = c.roll = c.yaw = c.brake = 0; c.flap = this.p.spec.vtol ? 0.6 : 0.8; if (this.p.spec.vtol && go) f.nozT = 50; return; } c.thr = 1.1; c.brake = 0; c.wheel = 0; c.flap = 0.4; c.roll = 0; c.yaw = 0; c.pitch = f.ias > 70 ? 0.24 : 0; if (this.p.spec.vtol && !this.p.spec.stovl) { f.nozT = f.ias > 45 && f.onGround ? 50 : f.nozT; } if (this.head == null) this.head = Math.atan2(f.fwd.x, -f.fwd.z); const e = Math.atan2(f.fwd.x, -f.fwd.z) - this.head; c.yaw = clamp(-e * 4, -1, 1); }

  /** Flies the way out in the mind: a moment to roll, then a pull as hard as the wing allows, straight on or turning. Overrides everything once that only just clears the ground. */
  avoid() {
    const p = this.p, f = p.f, T = this.b.terrain, V = Math.max(f.speed, 60), v = f.vel, P = f.pos, agl = P.y - T.surface(P.x, P.z), dive = Math.max(0, -v.y / V); this.go = null; if (agl > 4500 && dive * V * 9 < P.y - 1500) return false;
    const n = clamp(0.8 * (f.ias / stallSpeed(f, 0)) ** 2, 1.3, (f.nMax ?? 7) * (this.pull ?? 0.52)), w = (G0 * (n - 0.9)) / V, lag = 0.55 + Math.abs(f.bank) * 0.3, hd = Math.atan2(v.x, v.z), g0 = Math.asin(clamp(v.y / V, -1, 1)), top = clamp(0.12 + (V - 100) / 300, 0.12, 0.47), low = (this.low ?? (this.mode === 'attack' ? 70 : 190)) * (this.b.time < (this.saveT ?? 0) ? 1.5 : 1), h = 0.55;
    const out = (turn) => { const k = turn ? 0.72 : 1; let x = P.x, y = P.y, z = P.z, g = g0, a = hd, m = 1e9; for (let i = 1; i < 14; i++) { if (i * h > lag) { if (g < top) g = Math.min(top, g + w * k * h); if (turn) a = hd + clamp((i * h - lag) * w * k / Math.max(0.5, Math.cos(g)), 0, Math.abs(turn)) * Math.sign(turn); } const c = Math.cos(g) * V * h; x += Math.sin(a) * c; z += Math.cos(a) * c; y += Math.sin(g) * V * h; m = Math.min(m, y - T.surface(x, z)); } return m; };
    let best = out(0), turn = 0; if (best > low) return false; if (best < low * 0.4) for (const t of [0.7, -0.7, 1.4, -1.4]) { const m = out(t); if (m > best + 40) { best = m; turn = t; } }
    this.saveT = this.b.time + 0.8; this.go = _l.set(Math.sin(hd + turn), 1.2 + clamp((low - best) / 260) * 0.7, Math.cos(hd + turn)).normalize(); this.thr = Math.max(this.thr, 1.1); this.brk = 0; return true;
  }

  /** Nearest missile coming this way that the pilot could know about. */
  threat() {
    const p = this.p, now = this.b.time; let best = null, bt = 1e9; for (const m of this.b.shots.missiles) { if (m.team === p.team || (m.goal !== p && m.tgt !== p) || !m.lp) continue; const d = m.pos.distanceTo(p.pos), ww = m.w; let a = this.aware.get(m); if (a === undefined) { const rw = p.spec.rwr; const r = ww.k === 'ir' ? (rw >= 3 ? 6500 : 0) : m.act ? 1e6 : ww.k === 'sarh' && rw >= 1 ? 1e6 : 0, eye = lerp(1500, 4200, this.k) * (m.burning ? 1.25 : 0.55); if (d < r * lerp(0.6, 1, this.k) || d < eye) { this.aware.set(m, (a = now + lerp(1.1, 0.25, this.k) * (0.6 + Math.random() * 0.8))); } else continue; } if (now < a) continue; _a.subVectors(p.pos, m.pos).normalize(); const vc = _b.subVectors(m.vel, p.vel).dot(_a); if (vc < 40) continue; const t = d / vc; if (t < bt) { bt = t; best = m; } } this.inT = bt; if (this.aware.size > 30) this.aware.clear(); return best;
  }

  /** O: what the player has told this pilot to do, if anything. */
  pickTarget(O) {
    const p = this.p, b = this.b, tr = b.track[p.team], S = p.slot ?? NONE, me = O && b.me.plane; let best = null, bs = 1e9; for (const [t, s] of tr) { if (!t.alive || t.out || b.time - s.t > 6) continue; _a.subVectors(t.pos, p.pos); const d = _a.length(), off = _a.angleTo(p.f.fwd), mine = O?.k === 'attack' && t === O.t; if (t.slot?.loot && !mine) continue; if (O?.k === 'form' && !(t.tgtOf === p && d < 7000)) continue; let sc = d / 1000 + off * 2.2 + (mine ? -45 : b.hunters(t, p) * 3.2) + (t.player && b.hunters(t, p) >= b.care.most ? 16 : 0); if (O?.k === 'cover') sc += Math.max(0, t.pos.distanceTo(me.pos) / 1000 - 4) * 0.8 - (t.tgtOf === me ? 15 : 0); if (t.slot?.run?.home || (S.wing && b.mission && !b.mission.near(p, t, O)) || (S.jet && !b.captain.near(p, t))) continue; if (S.boss && !t.player && d > 4500) sc += 12; if (t.slot?.run?.flee && t.slot.craft) sc += 11; if (S.prey === 'vip' && t.slot?.vip) sc -= 16; if (S.wing && b.mission && O?.k !== 'attack') sc += b.mission.shy(t); if (S.jet && t.slot?.raid?.st) sc -= 7; if ((S.ace || (b.mode === 'waves' && p.team)) && t.player) sc -= 9; if (t.slot?.run) sc += b.mission && S.wing && b.me.plane?.alive && O?.k !== 'attack' && t.slot.op ? (S.i % 2 ? 14 : 2) : -2.5; if (S.guard && t.tgtOf?.slot?.op === S.guard) sc -= 10; if (t === this.tgt) sc -= 3.5; if (t.tgtOf === p) sc -= 3; if (t.f.onGround) sc += 25; if (b.net && t === b.net.p) sc += b.net.guard; if (d < 2500 && tailCos(t, p.pos) > 0.6) sc -= 4; if (sc < bs) { bs = sc; best = t; } } return best;
  }

  /** Now and then a pilot loses sight of the other jet and eases off. */
  lapse() { const now = this.b.time; if (this.lapT === undefined) this.lapT = now + 5 + Math.random() * 9; if (now > this.lapT) { this.lapEnd = now + lerp(4.2, 0.7, this.k) * (0.6 + Math.random() * 0.8); this.lapT = this.lapEnd + lerp(5, 17, this.k) * (0.6 + Math.random() * 0.8); this.lapDir = this.dir.clone().lerp(this.p.f.fwd, 0.75).normalize(); } return now < (this.lapEnd ?? 0); }

  think() {
    const p = this.p, b = this.b, f = p.f, T = p.trig; this.brk = 0; this.g = null; this.over = false; T.fire = false; const agl = f.pos.y - b.terrain.surface(f.pos.x, f.pos.z); this.agl = agl; if (p.drone) { this.tgt = p.tgtOf = null; return this.drift(); }
    if (p.slot?.flareT > b.time) this.decoy('flare'); if (p.slot?.run) return this.haul(p.slot.run); const m = this.threat(), H = (this.hot = p.slot?.press ?? 0); if (m && this.inT < (m.w.k === 'ir' ? 7 : lerp(16, 8.5, H))) return this.defend(m); const C = p.slot?.jet ? b.captain : null; if (C?.back(p) && !p.f.onGround) return C.homeward(this);
    const O = b.flair.told(p.slot), old = this.tgt; this.tgt = this.pickTarget(O); p.tgtOf = this.tgt; if (this.tgt !== old && p.lock && p.lock !== this.tgt && !this.support?.alive) p.unlock('new'); const t = this.tgt, d = t ? t.pos.distanceTo(p.pos) : 1e9;
    if (b.hold) return this.pass(b.planes.find((q) => q.team !== p.team && q.alive));
    // someone on the tail with guns
    const foe = this.gunner(); if (foe && !(t && d < 700 && _a.subVectors(t.pos, p.pos).normalize().dot(f.fwd) > 0.985)) return this.breakFrom(foe);
    const ag = p.groups.find((g) => g.n > 0 && g.w.kind !== 'aam'), hunter = p.spec.ground, armed = p.has((w) => w.kind === 'aam') || p.gun.ammo > 20;
    if (O && !t && O.k === 'form') return this.formUp(0); if (O && (!t || d > 3500) && !this.support?.alive) { const u = O.k === 'attack' && O.t.kind === 'unit' ? O.t : O.k === 'ground' ? this.pickGround(b.me.plane?.gtgt, true) : null; if (u && ag) return this.attack(u, ag); if (u && p.gun.ammo > 60 && !u.k.hard && !u.armor && !u.vessel) return this.strafe(u); }
    if (ag && p.slot?.via?.length && (!t || d > 3400)) return this.swing(p.slot.via);
    if (ag && b.units.length && (!t || d > (hunter || this.striker ? 4200 : 9000)) && !(this.support?.alive)) { const u = this.pickGround(); if (u) return this.attack(u, ag); }
    if (hunter && !ag && p.gun.ammo > 60 && b.units.length && (!t || d > 4000)) { const u = this.pickGround(); if (u) return this.strafe(u); }
    // a strike jet that has let go of its missiles fetches new ones, unless someone is close
    if ((b.naval || (b.mission?.cur?.goal && !p.team)) && this.striker && !ag && !p.slot?.raid && (!t || d > 13000) && p.groups.some((g) => (b.naval ? g.w.sea : g.w.kind !== 'aam'))) return this.home();
    if (!armed && b.mode !== 'duel') return this.home();
    // nothing but the gun for a while, and it has not settled it: home for new missiles rather than round and round for ever
    if (b.mission && !p.team && !b.net && p.groups.some((g) => g.w.kind === 'aam' && g.max > 0) && !p.has((w) => w.kind === 'aam')) { this.dryAt ??= b.time; if (b.time - this.dryAt > 75 && (!t || d > 900)) return this.home(); } else this.dryAt = null; if (!t) { if (O?.k === 'cover' || (b.mission && p.slot?.wing)) return this.formUp(1); this.patrol(); return this.skirt(); } const off = _a.subVectors(t.pos, p.pos).normalize().angleTo(f.fwd);
    const rad = p.groups.find((g) => g.n > 0 && g.w.kind === 'aam' && g.w.k !== 'ir' && g.w.max > 25) ?? p.groups.find((g) => g.n > 0 && g.w.kind === 'aam' && g.w.k !== 'ir'); if (rad && d > lerp(6500, 3600, H) && f.pos.y > 800) { this.bvr(t, d, off, rad); return this.skirt(); } if (d > 9000) { this.close(t, d, off, rad); return this.skirt(); } return this.fight(t, d, off, rad);
  }

  sel(g) { const i = this.p.groups.indexOf(g); if (i >= 0 && this.p.sel !== i) this.p.pick(i); }

  /** Flies past the other jet before a duel begins. */
  pass(t) { const p = this.p, f = p.f; this.mode = 'pass'; if (!t) return this.patrol(); _a.subVectors(t.pos, f.pos); const d = _a.length(); _b.crossVectors(_a, _up).normalize(); this.dir.copy(_a).addScaledVector(_b, 190).normalize(); if (d < 1200 && this.dir.dot(f.fwd) < 0.6) this.dir.copy(f.fwd); this.thr = f.speed > 285 ? 0.85 : 1; p.tgtOf = t; }
  /** Bends the course around missile sites the pilot has no business with. */
  skirt() { const p = this.p.f.pos, M = this.b.mission && this.p.team ? 8000 : 1e9; if (this.p.slot?.boss) return; for (const u of this.b.units) { if (u.dead || u.team === this.p.team || !u.k.sam) continue; const dx = p.x - u.pos.x, dz = p.z - u.pos.z, d = Math.hypot(dx, dz) || 1, R = Math.min(u.k.sreach * 1.1, M); if (d > R * 1.5) continue; const k = smooth(R * 1.5, R * 0.85, d) * (u.k.radar ? 0.8 : 0.4); this.dir.x += (dx / d) * k; this.dir.z += (dz / d) * k; } this.dir.normalize(); }

  // ---- long range --------------------------------------------------------------------
  bvr(t, d, off, g) {
    const p = this.p, f = p.f, b = this.b; this.sel(g); const w = g.w, Z = b.zone(w, p, t), H = this.hot, hi = lerp(p.spec.ground ? 3500 : lerp(5200, 8800, this.bold), t.pos.y + 300, H); if (!p.lock && off < 1) p.lockOn(t);
    if (this.support && (!this.support.alive || !this.support.lp)) this.support = null;
    if (this.support) { // keep the target at the edge of the radar while the missile flies
      const act = this.support.act && this.support.w.k === 'arh'; _a.subVectors(t.pos, f.pos).setY(0).normalize(); const an = act ? lerp(1.9, 0.5, H) : Math.min(lerp(0.85, 0.3, H), (p.spec.radar?.gim ?? 50) * DEG * 0.72); this.dir.copy(_a).applyAxisAngle(_up, an * this.side); this.dir.y = clamp((hi * 0.8 - f.pos.y) / 9000, -0.25, 0.15); this.dir.normalize(); this.thr = 0.95; this.mode = 'support'; if (act && b.time - (this.supT ?? 0) > lerp(9, 4, H)) this.support = null; return;
    }
    this.mode = 'bvr'; const s = lead(f.pos, f.vel, t, 900, _c); void s; this.dir.copy(_c.normalize()); this.dir.y += clamp((hi - f.pos.y) / 11000, -0.1, 0.24); this.dir.normalize(); this.thr = d > 30000 ? 0.98 : 1.1; const reach = lerp(Z.max * 0.82, lerp(Z.ne, Z.max, 0.32), this.k * 0.6 + (1 - this.bold) * 0.4);
    if (p.lock === t && d < reach && d > Z.min * 1.3 && off < 0.6 && this.shotT <= 0 && b.mayShoot(t, false, p)) { this.dir.copy(_a.subVectors(t.pos, f.pos).normalize()).setY(this.dir.y + 0.12).normalize(); if (p.release()) { this.shotT = lerp(12, 7, this.k); this.support = b.shots.missiles[b.shots.missiles.length - 1]; this.supT = b.time; this.side = Math.random() < 0.5 ? 1 : -1; } }
  }
  close(t, d, off, rad) { const f = this.p.f; this.mode = 'close'; if (d > 9000) _c.subVectors(t.pos, f.pos).addScaledVector(t.vel, 15); /* far off, where it will be in two minutes is anyone's guess: towards it */ else lead(f.pos, f.vel, t, Math.max(280, f.speed), _c); this.dir.copy(_c.normalize()); if (f.pos.y < t.pos.y + 600 && d > 14000) this.dir.y += 0.1; this.dir.normalize(); this.thr = 1.1; const ir = this.p.groups.find((g) => g.n > 0 && g.w.k === 'ir'); if (ir) { this.sel(ir); this.shootIR(t, d, off, ir); } void rad; }

  /** Load factor the wing could give now against the limit: 1 at the best turning speed, more when too fast. */
  edge() { return edge(this.p.f); }

  // ---- close in ------------------------------------------------------------------------
  fight(t, d, off, rad) {
    const p = this.p, f = p.f, b = this.b, k = this.k; this.mode = 'fight'; this.thr = p.fuelLow ? 1 : 1.1; _a.subVectors(t.pos, f.pos); const los = _b.copy(_a).normalize(), rel = _c.subVectors(t.vel, f.vel), closing = -rel.dot(los), tc = tailCos(t, f.pos);
    const ir = p.groups.find((g) => g.n > 0 && g.w.k === 'ir'); if (ir) this.sel(ir); else if (rad) this.sel(rad); if (p.spec.radar && !p.lock && off < 0.9) p.lockOn(t); p.aimAt = t;
    // where to point: lead when lined up, behind the target when the angle is large
    const lag = tc > -0.2 && d < 1500 ? clamp(off / 1.2 - 0.3, -0.25, 0.7) : 0; this.dir.copy(_a).addScaledVector(t.vel, d < 6000 ? -lag * 0.9 + clamp(d / 2600, 0, 1.3) * (off < 0.7 ? 0.5 : 0.15) : 1); this.dir.normalize();
    if (closing > 260 && d < 1500 && tc < -0.5) { _d.crossVectors(los, _up).normalize(); this.dir.addScaledVector(_d, this.side * 0.09).normalize(); } // pass, don't collide
    // hold the speed that turns best: trade excess for height, or drop the nose to win some back
    const e = this.edge(); if (off > 0.5) { if (e > 1.25) { this.thr = lerp(0.95, k > 0.35 ? 0 : 0.6, smooth(1.25, 1.8, e)); if (e > 1.6 && k > 0.3) this.brk = 1; this.dir.y += 0.42 * smooth(1.2, 2.2, e); this.dir.normalize(); } else if (e < 0.72) { this.dir.y -= lerp(0.26, 0.05, smooth(0.45, 0.72, e)); this.dir.normalize(); this.g = Math.max(3, p.spec.g[0] * lerp(0.4, 0.8, smooth(0.45, 0.72, e))); } } if (p.spec.tvc && k > 0.55 && off > 0.6 && d < 2200 && f.ias < 170 && f.ias > 90) this.over = true;
    if (d < 750 && off < 0.6 && closing > 35 && tc > 0.4) { this.thr = 0.45; if (closing > 70) this.brk = 1; }
    if (d < 1150 && off < 0.42 && p.gun.ammo > 0) { this.mode = 'gun'; this.gunT = t; }
    if (off > 0.5 && this.lapse()) { this.dir.copy(this.lapDir); this.dir.y += (0.05 - this.dir.y) * 0.3; this.dir.normalize(); this.g = 2.5; this.thr = 0.95; } else { const z = Math.min(1, this.k * 1.15), top = p.spec.g[0] * lerp(0.62, 1, z); this.g = Math.min(this.g ?? 99, top, Math.max(2, Math.min(1, e) * (f.nMax ?? 7) * lerp(0.66, 1, z))); } // the less skilled leave something of the wing unused
    if (ir) this.shootIR(t, d, off, ir); if (rad && !ir && d > 1500 && p.lock === t && off < 0.4 && this.shotT <= 0 && b.mayShoot(t, false, p) && d < b.zone(rad.w, p, t).max * 0.7) { if (p.release()) this.shotT = lerp(9, 5, k); }
    if (d < 1500 && tailCos(p, t.pos) > 0.4 && this.jink < 0) { p.trig.flare = Math.random() < k * 0.35; this.jink = 1; }
  }
  shootIR(t, d, off, g) { const p = this.p, b = this.b, w = g.w; p.aimAt = t; if (this.shotT > 0 || !p.seek.ok || p.seek.tgt !== t || !b.mayShoot(t, false, p)) return; const Z = b.zone(w, p, t), tc = tailCos(t, p.pos); if (d > lerp(Z.max * 0.85, Math.min(Z.max * 0.6, Z.ne * 1.35), this.k) || d < Z.min) return; if (!w.hms && off > lerp(0.45, 0.24, this.k)) return; if (this.k > 0.4 && w.asp < 2 && tc < 0.2) return; if (this.k > 0.55 && heatFrom(t, p.pos) < 0.12 && w.cc < 0.5) return; for (const q of b.planes) if (q !== p && q.team === p.team && q.alive) { _d.subVectors(q.pos, p.pos); const l = _d.length(); if (l < d + 500 && _d.dot(p.seek.dir) / l > 0.996) return; } if (p.release()) this.shotT = lerp(8, 3.4, this.k) * (0.7 + Math.random() * 0.6); }

  gunAim(dt) {
    const p = this.p, f = p.f, t = this.gunT; if (!t?.alive || t.out) { this.mode = 'fight'; this.swept = 0; return; } const v = p.gun.g.v * 0.9, s = lead(f.pos, f.vel, t, v, _c, 1); const D = _c.length(); _d.copy(_c).divideScalar(D); // the nose trails a moving point, so aim where that point will be a moment later
    const R = (this.sweep ??= new V3()), old = (this.was ??= new V3()); if (this.swept && this.b.time - this.swept < 0.05) R.lerp(_b.subVectors(_d, old).divideScalar(dt), Math.min(1, dt * 7)); else R.set(0, 0, 0); old.copy(_d); this.swept = this.b.time; this.dir.copy(_d).addScaledVector(R.clampLength(0, 0.6), 0.34).add(this.err).normalize(); if (s > 1.9) return; const miss = _a.copy(_c).divideScalar(D).angleTo(f.fwd) * D; p.trig.gun = miss < (t.r * 0.6 + 3) * lerp(1.7, 1, this.k) && D < lerp(1100, 850, this.k) && f.stall < 0.9;
  }

  // ---- defending -------------------------------------------------------------------------
  defend(m) {
    const p = this.p, f = p.f, t = this.inT, w = m.w; this.mode = 'defend'; _a.subVectors(m.pos, f.pos).normalize(); this.thr = 1.1; const vel = _b.copy(f.vel).normalize(); _c.copy(vel).addScaledVector(_a, -vel.dot(_a)); if (_c.lengthSq() < 0.02) _c.crossVectors(_a, _up).multiplyScalar(this.side); _c.normalize(); // the beam, on whichever side is closer
    if (w.k === 'ir') { if (t < 5.5 && this.k > 0.2) { this.decoy('flare'); if (this.k > 0.4 && t > 1) this.thr = 0.72; } if (t < (this.late ?? lerp(2.4, 4.2, this.k))) { this.dir.copy(_a).addScaledVector(vel, 0.12).normalize(); if (t < 1.6) this.over = !!p.spec.tvc; } else this.dir.copy(_c); }
    else { if (t < 8) this.decoy('chaff'); if (t > 11 && this.bold < 0.55) this.dir.copy(_a).multiplyScalar(-1).setY(-0.12).normalize(); else { this.dir.copy(_c); if (this.agl > 1500) this.dir.y -= 0.4; this.dir.normalize(); } if (t < (this.late ?? 2.6)) this.dir.copy(_a).addScaledVector(vel, 0.1).normalize(); if (this.support?.alive && t > 5 && this.bold > 0.35) { this.dir.lerp(_a, 0.35).normalize(); } }
  }
  decoy(kind) { const now = this.b.time; if (now < (this.cmT ?? 0)) return; this.cmT = now + lerp(1.9, 0.65, this.k) * (0.7 + Math.random() * 0.6); this.p.trig[kind] = true; }
  /** Notices an attacker behind after a delay that shrinks with skill. */
  gunner() {
    const p = this.p, now = this.b.time; let f = null; for (const e of this.b.planes) { if (e.team === p.team || !e.alive || e.out) continue; const d = e.pos.distanceTo(p.pos); if (d > 1300 || tailCos(p, e.pos) < 0.3) continue; _a.subVectors(p.pos, e.pos).normalize(); if (_a.dot(e.f.fwd) > 0.965) { f = e; break; } }
    if (!f) { if (now - (this.tailT ?? 0) > 2) this.tail = null; return null; } this.tailT = now; if (this.tail !== f) { this.tail = f; this.tailAt = now + lerp(4.2, 0.5, this.k) * (0.5 + Math.random()); } return now > this.tailAt ? f : null;
  }
  breakFrom(e) { const p = this.p, f = p.f; this.mode = 'break'; if (this.jink <= 0) { this.jink = lerp(3.4, 1.5, this.k) * (0.7 + Math.random() * 0.7); this.side = -this.side; } _a.subVectors(e.pos, f.pos).normalize(); _b.copy(_a).addScaledVector(f.fwd, -_a.dot(f.fwd)); if (_b.lengthSq() < 0.05) _b.crossVectors(f.fwd, _up); _b.normalize(); _c.crossVectors(f.fwd, _b).multiplyScalar(this.side * 0.65); this.dir.copy(_b).add(_c).addScaledVector(f.fwd, 0.25); if (this.agl < 900) this.dir.y = Math.max(this.dir.y, 0.05); this.dir.normalize(); this.thr = 1.1; if (e.arms?.w.k === 'ir' && Math.random() < this.k * 0.15) p.trig.flare = true; }

  // ---- ground attack ------------------------------------------------------------------------
  /** by: something the player has picked; what stands near it comes first. */
  pickGround(by = null, any = false) { const p = this.p, b = this.b, M = any ? null : b.mission; if (this.gt && !this.gt.dead && b.time - (this.gtT ?? 0) < (by ? 12 : 60)) return this.gt; let best = null, bs = 1e9; for (const u of b.units) { if (u.dead || u.team === p.team || (u.base && !b.freeBase) || (M && !M.may(p, u)) || (p.slot?.jet && !b.captain.may(p, u))) continue; const s = u.pos.distanceTo(p.pos) / 1000 + b.hunters(u, p) * 2.5 - u.pts * 0.03 + Math.random() * 3 - (u.goal ? 9 : 0) - (by && u.pos.distanceToSquared(by.pos) < 9e6 ? 30 : 0); if (s < bs) { bs = s; best = u; } } this.gt = best; this.gtT = b.time; p.tgtOf = best; return best; }
  /** The first leg of an attack that comes in round a corner. */
  swing(V) { const p = this.p, f = p.f, q = V[0], dx = q.x - f.pos.x, dz = q.z - f.pos.z, d = Math.hypot(dx, dz) || 1; this.mode = 'swing'; p.tgtOf = null; if (d < q.r) V.shift(); let g = -1e9; for (let k = 0; k < 14; k += 2) g = Math.max(g, this.b.terrain.surface(f.pos.x + f.vel.x * k, f.pos.z + f.vel.z * k)); this.dir.set(dx / d, clamp((g + (q.h ?? 1700) - f.pos.y) / 4000 - f.vel.y / 500, -0.18, 0.25), dz / d).normalize(); this.thr = f.speed > 245 ? 0.75 : 1; this.g = 3; }
  attack(u, g) {
    const p = this.p, f = p.f, b = this.b, w = g.w; this.mode = 'attack'; this.sel(g); p.gtgt = u; p.tgtOf = u; _a.subVectors(u.pos, f.pos); const flat = Math.hypot(_a.x, _a.z), d = _a.length(), los = _b.copy(_a).normalize(), off = los.angleTo(f.fwd), up = f.pos.y - u.pos.y; this.thr = f.speed > 235 ? 0.8 : 1;
    if (this.out) { if (b.time < this.out) { this.dir.set(this.outD.x, 0.16, this.outD.z).normalize(); this.thr = 1.1; if (Math.random() < 0.08 && up < 2500) p.trig.flare = true; return; } this.out = 0; }
    const leave = (s) => { this.out = b.time + s; const a = Math.atan2(f.fwd.x, f.fwd.z) + this.side * (0.8 + Math.random() * 0.7); this.outD = { x: Math.sin(a), z: Math.cos(a) }; this.side = -this.side; };
    if (w.kind === 'agm' || w.kind === 'gbu') {
      const bomb = w.kind === 'gbu', h = bomb ? (w.glide ? 7000 : 4600) : w.sea ? 900 : 1700, rel = bomb ? Math.min(w.max * 900, f.speed * Math.sqrt(Math.max(1, up) / 4.9) * (w.glide ? 2 : w.mp ? 1.5 : 0.8)) : Math.min(w.max * 620, w.sea ? 30000 * (p.team || !b.captain ? b.relK ?? 1 : 1) : 9500); this.dir.copy(los); if (flat > rel || (bomb && up < 1500)) { this.dir.setY(clamp((h - up) / Math.max(3000, Math.min(flat, 14000)), -0.25, 0.3)).normalize(); if (bomb && up < 1500 && flat < 5000) leave(16); return; }
      if (bomb) this.dir.y = Math.max(this.dir.y, -0.16); this.dir.normalize(); if (_c.copy(los).setY(0).normalize().angleTo(_d.copy(f.fwd).setY(0).normalize()) < 0.25 && off < 0.6 && this.shotT <= 0 && b.time - (u.shotAt ?? -99) > (w.sea ? 2 : 9) && (!w.sea || !p.slot?.jet || flat < 6000 || b.captain.open(p, u))) { if (p.release()) { u.shotAt = b.time; this.shotT = 2.5; this.gt = null; if (g.n <= 0 || flat < rel * 0.5) leave(9); } } if (flat < (bomb ? 1200 : 2200)) leave(9); return;
    }
    // unguided: fly so the computed impact point slides onto the target, then release
    const rk = w.kind === 'rocket', slope = 0.26, start = rk ? 5400 : 9500, dx = _a.x / flat, dz = _a.z / flat, face = f.fwd.x * dx + f.fwd.z * dz; if (!rk) { this.thr = f.speed > 250 ? 0.6 : f.speed > 225 ? 0.85 : 1; if (f.speed > 285) this.brk = 0.6; }
    if (!this.diving) { if (flat < start * 0.5) { leave(rk ? 9 : 16); return; } const top = rk ? start * slope + 250 : p.spec.ground ? 1700 : 2300; if (flat > start || up < top * 0.62 || face < 0.95) { this.dir.copy(los).setY(clamp((top - up) / Math.max(2500, flat - start * 0.7), -0.3, 0.32)).normalize(); return; } this.diving = true; this.lift = 0; this.aimX = 0; }
    const t = fallPoint(p, w, b.terrain, _c, g.items.find((i) => i.rounds)?.pos), ex = t ? _c.x - u.pos.x - u.vel.x * t : 0, ez = t ? _c.z - u.pos.z - u.vel.z * t : 0, along = ex * dx + ez * dz, lat = ex * -dz + ez * dx, stop = () => { this.diving = false; leave(10); };
    if (rk) { this.lift = clamp(this.lift - along * 0.05, -200, 260); this.aimX = clamp(this.aimX - lat * 0.09, -160, 160); this.dir.set(_a.x - dz * this.aimX, _a.y + this.lift + d * 0.012, _a.z + dx * this.aimX).normalize(); if (d < 2400 && Math.abs(lat) < 16 && Math.abs(along) < 32) p.trig.fire = true; if (d < 900 || up < 160) stop(); return; }
    if (this.dropped) { this.dropped = false; this.gt = null; stop(); return; } if (Math.abs(lat) < 900) this.aimX = clamp(this.aimX - lat * 0.05, -400, 400); const sink = flat > 5200 ? -0.03 : -0.16; this.dir.set((dx * flat - dz * this.aimX) / flat, sink, (dz * flat + dx * this.aimX) / flat).normalize(); if (along > 260 || up < 330 || flat < 500) stop();
  }
  /** Checked every step while diving: lets go as the impact point crosses the target. */
  toss() {
    const p = this.p, u = p.gtgt, g = p.arms; if (!u || !g || g.w.kind !== 'bomb' || g.n <= 0) return; const t = fallPoint(p, g.w, this.b.terrain, _c, g.items.find((i) => i.rounds)?.pos); if (!t) return; const dx = u.pos.x - p.pos.x, dz = u.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1, ex = _c.x - u.pos.x, ez = _c.z - u.pos.z, along = (ex * dx + ez * dz) / l, lat = Math.abs((ex * -dz + ez * dx) / l), was = this.alongP; this.alongP = along;
    if (this.salvo > 0 || (was !== undefined && was < 2 && along >= -4 && lat < 26 + (1 - this.k) * 45)) { if (!this.salvo) this.salvo = g.w.m > 400 ? 1 : 2; if (p.fireT <= 0 && p.release()) { if (--this.salvo <= 0 || g.n <= 0) { this.salvo = 0; this.dropped = true; } } }
  }
  strafe(u) {
    const p = this.p, f = p.f, b = this.b; this.mode = 'strafe'; p.tgtOf = u; _a.subVectors(u.pos, f.pos); const d = _a.length(), flat = Math.hypot(_a.x, _a.z), up = f.pos.y - u.pos.y; if (this.out && b.time < this.out) { this.dir.set(this.outD.x, 0.18, this.outD.z).normalize(); this.thr = 1.1; if (Math.random() < 0.07) p.trig.flare = true; return; } this.out = 0; const leave = () => { this.out = b.time + 9; this.diving = false; const a = Math.atan2(f.fwd.x, f.fwd.z) + this.side * 0.9; this.outD = { x: Math.sin(a), z: Math.cos(a) }; this.side = -this.side; };
    if (!this.diving) { if (flat < 2200) return leave(); if (flat > 4200 || up < flat * 0.15) { this.dir.copy(_a).setY(clamp((900 - up) / Math.max(1500, flat - 3000), -0.3, 0.3) * flat).normalize(); this.thr = 1; return; } this.diving = true; } const v = p.gun.g.v * 0.86, tf = d / (v + f.speed); this.dir.copy(_a).setY(_a.y + 4.9 * tf * tf + 1).normalize(); if (d < 1500 && this.dir.angleTo(f.fwd) < 0.011) this.strafing = b.time + 0.5; if (b.time < (this.strafing ?? 0)) this.hose = 0.2; if (d < 520 || up < 90) leave();
  }

  // ---- heavy bombers ----------------------------------------------------------------------------
  /** Straight and level to the target, everything out, then home. R: the run, set by whoever sent them. */
  haul(R) {
    if (R.ferry) return this.ferry(R);
    const p = this.p, f = p.f, b = this.b, m = this.threat(); this.mode = 'haul'; p.tgtOf = null; if (m && this.inT < 9) this.decoy(m.w.k === 'ir' ? 'flare' : 'chaff'); R.v ??= f.speed; let V = R.done ? null : R.via?.[0]; if (V && Math.hypot(V.x - f.pos.x, V.z - f.pos.z) < V.r) { R.via.shift(); V = R.via[0]; } const back = R.done && b.time > R.turn, x = back ? R.hx : V ? V.x : R.x, z = back ? R.hz : V ? V.z : R.z, dx = x - f.pos.x, dz = z - f.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    if (back && d < 4000) { p.slot.lives = 0; R.gone = true; p.out = true; b.gone(p); return; } if (R.done && !back) this.dir.copy(f.vel).setY(0).normalize(); else this.dir.set(ux, 0, uz); this.dir.y = clamp((R.alt - f.pos.y) / 3000 - f.vel.y / 400, -0.1, 0.12) + Math.sin(f.alpha); this.dir.normalize(); this.thr = clamp(0.8 + (R.v - f.speed) * 0.04, 0.3, 1.1); this.g = 2; if (R.done || V) return;
    const g = p.arms?.n > 0 ? p.arms : p.groups.find((q) => q.n > 0); if (!g) { R.done = true; R.turn = b.time; return; } this.sel(g); if (!R.on) {
      if (g.w.kind === 'bomb') { const t = d < 15000 ? fallPoint(p, g.w, b.terrain, _c, g.items.find((i) => i.rounds)?.pos) : null, along = t ? (_c.x - R.x) * ux + (_c.z - R.z) * uz : -1e9; if (along > -Math.max(30, (R.left - 1) * 0.1 * f.speed)) R.on = true; if (d < 900) R.on = true; } else if (d < 15500) R.on = true; if (!R.on) return; }
    if (g.w.kind !== 'bomb') { const l = R.site.units.filter((u) => !u.dead); p.gtgt = l[R.left % Math.max(1, l.length)] ?? R.site.units[0]; } if (p.fireT <= 0 && p.release()) { if (!R.hot) { R.hot = true; b.ev('dropped', { p }); } if (--R.left <= 0) { R.done = true; R.turn = b.time + (R.kt ? 27 : 3); } } else if (b.time - (R.since ??= b.time) > 30) { R.done = true; R.turn = b.time; }
  }

  /** Along a row of points and out of the picture: people who want to get somewhere, or away. */
  ferry(R) {
    const p = this.p, f = p.f, b = this.b, m = this.threat(), W = R.ferry, q = W[0], dx = q.x - f.pos.x, dz = q.z - f.pos.z, d = Math.hypot(dx, dz) || 1; this.mode = 'haul'; p.tgtOf = null; if (m && this.inT < 7 && R.flee) return this.defend(m); if (m && this.inT < 9) this.decoy(m.w.k === 'ir' ? 'flare' : 'chaff');
    if (d < 2400 && !R.home) { if (W.length > 1) W.shift(); else { R.home = b.time; b.ev('escaped', { s: p.slot }); } } if (R.home) { const me = b.me?.plane; if (b.time - R.home > 100 || !me || me.pos.distanceTo(f.pos) > 9000) { p.slot.lives = 0; p.out = true; b.gone(p); return; } this.dir.copy(f.vel).setY(0).normalize(); } else this.dir.set(dx / d, 0, dz / d);
    this.dir.y = clamp((R.alt - f.pos.y) / 3000 - f.vel.y / 400, -0.12, 0.14) + Math.sin(f.alpha); this.dir.normalize(); this.thr = clamp(0.8 + (R.v - f.speed) * 0.04, 0.3, 1.1); this.g = R.flee ? 4 : 2.2;
  }

  // ---- flying with the player ----------------------------------------------------------------------
  /** Keeps a place beside the player; wide: loosely, for cover, instead of close in. */
  formUp(wide) {
    const p = this.p, f = p.f, q = this.b.me.plane, F = q.f, i = p.slot.fi ?? 1, s = i % 2 ? 1 : -1, row = Math.ceil(i / 2); this.mode = 'form'; p.tgtOf = null; if (F.onGround || this.b.ground.surface(F.pos.x, F.pos.z, F.pos.y) > F.pos.y - 120) { this.patrol(); return; }
    const V = Math.max(F.speed, 90), vx = F.vel.x / V, vz = F.vel.z / V, h = Math.hypot(vx, vz) || 1, w = wide ? 620 * row : 14 + (q.spec.span + p.spec.span) * 0.75 * row, back = wide ? 500 : q.spec.len * 0.9 * row; _a.set(F.pos.x - (vx / h) * back - (vz / h) * w * s, F.pos.y + (wide ? 260 : 3 * row), F.pos.z - (vz / h) * back + (vx / h) * w * s).sub(f.pos); if (wide) { let g = -1e9; for (let k = 0; k < 10; k += 2) g = Math.max(g, this.b.terrain.surface(f.pos.x + f.vel.x * k, f.pos.z + f.vel.z * k)); _a.y = Math.max(_a.y, g + 480 - f.pos.y); } const d = _a.length(), top = clamp((f.ias / stallSpeed(f, 0) - 1.55) * 0.5, 0.01, 0.7), cap = () => { this.dir.y = Math.min(this.dir.y, top); this.dir.normalize(); };
    if (d > 2600) { this.dir.copy(_a).addScaledVector(F.vel, Math.min(12, d / Math.max(120, f.speed * 1.1))).normalize(); cap(); this.thr = 1.1; return; } const along = (_a.x * F.vel.x + _a.y * F.vel.y + _a.z * F.vel.z) / V, look = clamp(d / 90, 2.2, 5); this.dir.copy(F.vel).multiplyScalar(look).add(_a).normalize(); this.dir.y += Math.sin(f.alpha) * 0.85; cap(); const v = V + clamp(along * 0.16, -45, 90), e = v - f.speed; this.thr = clamp(0.72 + e * 0.05, 0, 1.1); this.brk = e < -14 ? 1 : 0; if (f.ias < stallSpeed(f, 0) * 1.65) { this.brk = 0; this.thr = Math.max(this.thr, 1); }
  }

  // ---- between fights --------------------------------------------------------------------------
  patrol() { const p = this.p, f = p.f, b = this.b; this.mode = 'patrol'; p.tgtOf = null; if (!this.way || Math.hypot(this.way.x - f.pos.x, this.way.z - f.pos.z) < 2500 || b.time > this.wayT) { this.way = b.waypoint(p, new V3()); this.wayT = b.time + (b.flair.way(p, this.way) ? 5 : b.mission && !b.net ? 6 : 90); } _a.subVectors(this.way, f.pos); const flat = Math.hypot(_a.x, _a.z); this.dir.set(_a.x, clamp((this.way.y - f.pos.y) / 6000, -0.22, 0.22) * flat, _a.z).normalize(); this.thr = f.mach > 0.92 ? 0.8 : f.mach < 0.75 ? 1.05 : 0.96; }
  /** Practice jets wander about in gentle, level turns. */
  drift() { this.patrol(); const f = this.p.f, h = Math.atan2(f.fwd.x, -f.fwd.z), d = clamp(wrapPi(Math.atan2(this.dir.x, -this.dir.z) - h), -0.6, 0.6); this.dir.set(Math.sin(h + d), clamp((this.way.y - f.pos.y) / 3000, -0.2, 0.2), -Math.cos(h + d)).normalize(); this.g = 3.5; this.thr = f.speed < 205 ? 1 : f.speed > 240 ? 0.5 : 0.75; }
  home() { if (this.p.slot?.jet) { this.b.captain.recall(this.p.slot.jet); return this.b.captain.homeward(this); } const p = this.p, f = p.f, b = this.b, h = b.homeOf(p.team); this.mode = 'home'; p.tgtOf = null; _a.set(h.x - f.pos.x, 0, h.z - f.pos.z); const d = _a.length(); this.dir.set(_a.x / d, clamp((h.y + 1500 - f.pos.y) / 6000, -0.25, 0.25), _a.z / d).normalize(); this.thr = 1.0; const deck = b.naval && b.tower.takes(p, b.fleets?.[p.team]?.flag); if (!b.naval || deck) { if (d < 11000 && b.tower.ask(p)) return; if (d < 7000) { this.dir.set(-_a.z / d + (_a.x / d) * clamp((d - 5000) / 2000, -1, 1), this.dir.y, _a.x / d + (_a.z / d) * clamp((d - 5000) / 2000, -1, 1)).normalize(); this.thr = 0.75; } return; } /* no deck for this one: it lands somewhere beyond the horizon, which takes its time */ if (d < 6000) { this.turnT = (this.turnT ?? 140 + Math.random() * 60) - lerp(0.16, 0.07, this.k); this.dir.set(-_a.z / d + _a.x / d * 0.35, this.dir.y, _a.x / d + _a.z / d * 0.35).normalize(); this.thr = 0.7; } if (d < 6000 && !(this.turnT > 0)) { this.turnT = undefined; const hp = p.hp, mk = p.burnMarks; p.arm(p.loadIndex, 0.65); p.hp = Math.max(hp, p.maxHp * 0.6); p.burnMarks = mk; b.ev('rearm', { p }); } }
}
