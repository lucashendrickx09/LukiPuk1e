// Going home for more: landings on an airfield that fly themselves, what the ground crew
// does once an aircraft stands still, and the way computer pilots fetch new weapons.
// Nobody gets anything back in the air.
import * as THREE from 'three';
import { clamp, wrapPi } from '../lib/util.js';
import { Hoverer, Lander, appSpeed, board, starts } from './deck.js';
import { offSpeed } from './flight.js';
import { steer } from './steer.js';

const V3 = THREE.Vector3, { hypot, max, min, sin, cos, tan, atan2 } = Math, RAD = Math.PI / 180;
/** Half the length of a runway, how far past its end the wheels should come down, and the angle of the way down. */
export const HALF = 1450, PAST = 320, GLIDE = 3.2;
/** Seconds the crew needs: for weapons and fuel, for a wreck of an aircraft on top of that, and with everything laid out beforehand. */
export const TURN = { base: 12, sea: 10, mend: 10, ready: 3 };
/** Full of weapons, rounds and fuel again, and patched up to at least this share of its strength. */
export function refit(p, k = 1) { const hp = p.hp, mk = p.burnMarks, fuel = p.f.fuel; p.arm(p.loadIndex, 0.65); p.f.fuel = max(p.f.fuel, fuel); if (k < 1) { p.hp = max(hp, p.maxHp * k); p.burnMarks = mk; } }
/** What makes this pilot want to go home, in a word or two, or null. M: the campaign mission, which knows what the goal asks for. */
export function need(p, M = null) {
  const arms = p.groups.filter((g) => g.max > 0); if (arms.length ? (M ? M.spent() : arms.every((g) => !g.n)) : p.gun.max > 0 && p.gun.ammo <= 0) return 'Out of weapons'; if (p.f.fuel < p.spec.fuel * 0.14) return 'Low fuel'; if (p.gun.max > 0 && p.gun.ammo <= 0) return 'Gun empty'; return p.hp < p.maxHp * 0.45 ? 'Badly damaged' : null;
}
/** How long this aircraft is going to be worked on. */
export const turnTime = (p, sea, ready) => (ready ? TURN.ready : (sea ? TURN.sea : TURN.base) + (1 - clamp(p.hp / p.maxHp)) * TURN.mend);

/** Which way a heavy aircraft leaves: with the lower hills ahead. */
function out(T, B) { const a = [0, Math.PI].map((q) => { const x = sin(B.heading + q), z = -cos(B.heading + q); let m = 0; for (let d = 600; d < 9000; d += 400) m = max(m, (T.surface(B.x + x * (HALF + d), B.z + z * (HALF + d)) - B.y) / (d + 900)); return m; }); return a[1] < a[0] - 0.01 ? B.heading + Math.PI : B.heading; }
/** Puts an aircraft at the end of the runway, ready to go. */
export function lineUp(p, B, along = -1330, side = 0) {
  const f = p.f, hd = (p.goH = f.big ? out(p.b.terrain, B) : B.heading), c = cos(hd), s = sin(hd), w = min(...p.shape.wheels.map((q) => q.y)); f.gear = f.gearT = 1; f.set(new V3(B.x + along * s + side * c, B.y - w + 0.03, B.z - along * c + side * s), hd, 0); f.gear = f.gearT = 1; f.w.set(0, 0, 0); f.spool = 0.05; f.ab = 0; f.ctl.thr = 0; f.ctl.brake = 0; f.ctl.flap = f.flap = 0.5; f.ctl.wheel = 1; f.sweep = 0; f.nozT = f.nozzle = 0; f.aid = null; f.exit = false; f.conv = 0; f.onGround = true; f.axes();
}

/** Flies to an airfield, lands and stops by itself. Returns the phase: out, in, roll, done. */
export class FieldLander {
  constructor(p, B, free = null) { this.p = p; this.B = B; this.field = true; this.phase = 'out'; this.i = 0; this.dir = new V3(); this.free = free; this.o = {}; this.upT = 0; this.lookT = 0; this.heavy = p.f.big; this.J = this.heavy ? 15000 : 6200; this.pick(); }
  /** Which end to come in from: the nearer one, unless there are hills in the way, and how steep it has to be. */
  pick() {
    const { p, B } = this, T = p.b.terrain, q = p.f.pos; let best = 1e9; for (const s of [1, -1]) {
      const x = sin(B.heading) * s, z = -cos(B.heading) * s; let g = GLIDE; for (let d = 900; d < 9000; d += 300) { const h = T.surface(B.x - x * (HALF + d), B.z - z * (HALF + d)) - B.y + 45; g = max(g, atan2(h, d + PAST) / RAD); } const jx = B.x - x * 6500, jz = B.z - z * 6500, turn = 1 - (p.f.vel.x * x + p.f.vel.z * z) / max(60, hypot(p.f.vel.x, p.f.vel.z)), c = hypot(jx - q.x, jz - q.z) + turn * 1200 + (g - GLIDE) * 5000 + max(0, T.surface(jx, jz) - B.y - 80) * 12; if (c < best) { best = c; this.x = x; this.z = z; this.g = min(g, 6.5); } }
  }
  /** Where the wheels are: d metres before the aiming point, lat to the right of the middle, h above the runway. */
  at() { const o = this.o, { B, p, x, z } = this, q = p.f.pos, X = q.x - B.x, Z = q.z - B.z, a = X * x + Z * z; o.a = a; o.d = -HALF + PAST - a; o.lat = -X * z + Z * x; o.h = q.y - B.y + min(...p.f.wheels.map((w) => w.y)); o.home = hypot(X, Z); return o; }
  /** The highest ground in the next stretch, above the runway. */
  ridge(far) { const f = this.p.f, T = this.p.b.terrain, v = hypot(f.vel.x, f.vel.z) || 1; let m = 0; for (let s = 0; s <= far; s += 500) for (const [i, j] of [[f.vel.x / v, f.vel.z / v], [this.x, this.z]]) m = max(m, T.surface(f.pos.x + i * s, f.pos.z + j * s) - this.B.y); return m; }
  step(dt) {
    const { p, B, x, z } = this, f = p.f, c = f.ctl, o = this.at(), T = p.b.terrain, W = this.dir, Va = max(appSpeed(f), p.spec.vtol ? 66 : 62), rx = -z, rz = x; let want, g = 4.5, gain = 2.8; c.over = false; if (f.nozT > 0 || f.aid) { f.nozT = 0; f.exit = true; f.aid = null; }
    if (f.onGround && this.phase !== 'out') { if (this.phase !== 'roll') { this.phase = 'roll'; this.down = { v: f.ias, h: o.a }; } const hd = atan2(f.fwd.x, -f.fwd.z), e = wrapPi(atan2(x, -z) - clamp(o.lat / 90, -0.25, 0.25) - hd); c.thr = 0; c.brake = 1; c.flap = 1; c.wheel = 1; c.roll = 0; c.pitch = 0; c.yaw = clamp(e * 2.4, -1, 1); f.hookT = 0; if (f.gspeed < 0.8) { c.brake = 0; c.yaw = 0; this.phase = 'done'; } return this.phase; }
    c.wheel = 0; if (this.phase === 'out') {
      const sd = (this.sd ??= o.lat < 0 ? -1 : 1), J = this.J, fx = B.x - x * J + rx * sd * J * (this.heavy ? 0.3 : 0.22), fz = B.z - z * J + rz * sd * J * (this.heavy ? 0.3 : 0.22), ex = fx - f.pos.x, ez = fz - f.pos.z, d = hypot(ex, ez) || 1, on = f.fwd.x * x + f.fwd.z * z; this.left = d + J;
      if ((this.lookT -= dt) <= 0) { this.lookT = 0.4; const v = hypot(f.vel.x, f.vel.z) || 1; let top = -1e9; for (const [i, j] of [[ex / d, ez / d], [f.vel.x / v, f.vel.z / v]]) for (let s = 0; s <= min(d + 1500, this.heavy ? 26000 : 9000); s += 450) top = max(top, T.surface(f.pos.x + i * s, f.pos.z + j * s) - max(0, s - 3500) * (this.heavy ? 0.015 : 0.1)); this.top = top; }
      const y = max(B.y + 430 + max(0, this.g - GLIDE) * 140 + max(0, d - 3000) * 0.11, this.top + 380), yy = min(y, max(f.pos.y, this.top + 380, B.y + 430)); W.set(ex / d, clamp((yy - f.pos.y) / 1400 - f.vel.y / 400, -0.3, this.heavy ? 0.15 : 0.45), ez / d); want = d > 7000 ? 285 : d > 3200 ? max(Va * 1.5, 170) : max(Va * 1.35, 115); g = d > 4000 ? 5 : 4; if (this.heavy) want = min(want, d > 12000 ? 230 : 165); c.flap = f.ias < 125 ? 0.5 : 0; f.gearT = 0; f.hookT = 0;
      if (this.upT > 0) { this.upT = o.h < (this.heavy ? 320 : 220) && this.upT < 1 ? 1 : this.upT - dt; W.set(x, this.heavy ? 0.09 : 0.26, z); want = max(130, Va * 1.25); } else if (this.heavy && o.h < this.ridge(max(0, o.d - 5000)) + 150) { if (d < 2500) this.sd = -sd; } else if (d < (this.heavy ? 3200 : 1100) || (o.d > (this.heavy ? 9500 : 3000) && o.d < (this.heavy ? 22000 : 12000) && on > 0.8 && Math.abs(o.lat) < o.d * 0.25)) { if (this.free && !this.free(this)) { this.sd = -sd; this.upT = 7; } else { this.phase = 'in'; this.sd = null; this.lat0 = null; } }
    } else {
      const tg = tan(this.g * RAD), far = o.d > 2600, L = this.heavy ? clamp(o.d * 0.45, 420, 3200) : clamp(o.d * 0.34, 130, 900), chi = clamp(-o.lat / L, -0.95, 0.95) * (far ? 1 : 0.6), rate = this.lat0 == null ? 0 : (o.lat - this.lat0) / dt; this.lat0 = o.lat; const V = max(f.speed, 40), vs = V * sin(chi), side = vs + clamp(vs - rate, -9, 9) * (this.heavy ? 0.9 : 0.35), al = V * cos(chi), top = max(tg * max(0, o.d), this.heavy && o.d > 6000 ? this.ridge(o.d - 5000) + 260 : 0), low = o.h > top - 25; let vy = o.h < 15 ? (this.heavy ? -max(1.5, o.h * 0.42) : -max(0.9, o.h * 0.24)) : (low ? -V * tg : 0) + clamp((top - o.h) * 0.3, o.d > 900 ? (this.heavy ? -24 : -36) : -7, 7); if (o.h >= 15 && o.d < 200) vy = min(vy, -5); if (o.d > 2200) { let s = -99; for (let t = 1; t < (this.heavy ? 26 : 10); t += 1.5) s = max(s, T.surface(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t) - t * 7); vy = max(vy, clamp((s + 130 - f.pos.y) * 0.3, -24, this.heavy ? V * 0.1 : 30)); } this.vy = vy; W.set(x * al + rx * side, vy, z * al + rz * side).normalize(); want = Math.abs(o.lat) > 200 && far ? Va * 1.3 : o.d > 5200 ? Va * (this.heavy ? 1.35 : 1.75) : o.d > 2600 ? Va * (this.heavy ? 1.2 : 1.35) : Va; g = far ? 3.6 : 2.4; gain = 3.2; f.gearT = o.d < 4600 ? 1 : 0; c.flap = o.d < 5200 ? 1 : 0;
      if ((o.d < 800 && o.d > 50 && (Math.abs(o.lat) > (this.heavy ? 20 : 14) + o.d * 0.05 || Math.abs(o.h - top) > 32 + o.d * 0.05)) || (o.a > (this.heavy ? 500 : 150) && o.h > 3)) { this.phase = 'out'; this.upT = 9; this.round = (this.round ?? 0) + 1; }
    }
    let bank = null; if (!this.heavy) { const hd = atan2(f.fwd.x, -f.fwd.z), e = wrapPi(atan2(W.x, -W.z) - hd); const lim = this.phase === 'out' && f.pos.y < this.top + 120 ? 0.45 : 1.3; if (Math.abs(e) > lim) { const sd = Math.abs(e) > 2.4 ? (this.tu ??= Math.sign(e)) : Math.sign(e), h1 = hd + sd * lim, l = hypot(W.x, W.z); W.x = sin(h1) * l; W.z = -cos(h1) * l; } else this.tu = null; } else { const hd = atan2(f.fwd.x, -f.fwd.z), e = wrapPi(atan2(W.x, -W.z) - hd), h1 = hd + clamp(e, -0.04, 0.04), l = hypot(W.x, W.z); W.x = sin(h1) * l; W.z = -cos(h1) * l; const m = this.phase === 'in' && o.d < 3200 ? 0.5 : 0.82; bank = clamp(e * 2, -m, m); if (o.h < 300 || this.upT > 0) bank = clamp(bank, -0.25, 0.25); }
    if (this.heavy && W.y > 0) W.y *= clamp((f.ias - Va * 1.05) / (Va * 0.3), 0.15, 1);
    let a = clamp(f.alpha, -0.12, 0.5); if (this.phase === 'in' && o.h < 4) a = min(a, 0.22); W.y += a * max(0.2, f.up.y); W.normalize(); steer(f, W, c, { level: true, g, gain, floor: 1e5 }); if (bank !== null) c.roll = clamp(((bank - f.bank) * 2) / max(0.3, f.rollMax ?? 1) + f.w.z * 0.3, -1, 1); const e = want - f.ias; this.i = clamp(this.i + e * dt * 0.02, -0.3, 0.6); c.thr = clamp(0.42 + this.i + e * 0.08, 0, this.upT > 0 || (this.heavy && e > 8) ? 1.1 : 1); c.brake = e < -12 ? clamp((-e - 6) / 12, 0, 1) : this.phase === 'in' && !(this.upT > 0) ? clamp((-e - 3) / 9, 0, 0.8) : 0; if (this.phase === 'in' && o.h < 5) c.thr = 0; return this.phase;
  }
}

/** Off the runway and up to a safe height. Returns true once the pilot can take over. */
export function goUp(p, B, dt) {
  const f = p.f, c = f.ctl, hd = p.goH ?? B.heading, x = sin(hd), z = -cos(hd), h = f.pos.y - B.y; c.thr = 1.1; c.brake = 0; c.wheel = 0; c.flap = h > 90 ? 0 : f.big ? 1 : 0.6; f.gearT = h > 25 ? 0 : 1; if (f.onGround) { const e = wrapPi(hd - atan2(f.fwd.x, -f.fwd.z)); c.yaw = clamp(e * 2.4, -1, 1); c.roll = 0; c.pitch = f.ias > offSpeed(f, 0.6) * 1.04 ? clamp((0.17 - f.fwd.y) * (f.big ? 7 : 2.6), -0.1, f.big ? 1 : 0.6) : 0; } else steer(f, _w.set(x, f.ias < 90 ? 0.12 : 0.2, z).normalize(), c, { level: true, g: 2.5 }); return h > 260;
}
const _w = new V3();

/** Brings in the computer pilots who have nothing left, one after the other, and sends them out again. */
export class Tower {
  constructor(b) { this.b = b; this.l = []; this.next = [0, 0]; }
  /** Somebody near home wants to land. Is there room? */
  ask(p) {
    const b = this.b, t = p.team, sea = b.naval, u = sea ? b.fleets?.[t]?.flag : null; if (p.lander || b.time < this.next[t] || this.l.filter((e) => e.p.team === t && e.st === 'land').length > 2) return false; let L; if (sea) { if (!this.takes(p, u)) return false; L = p.spec.vtol ? new Hoverer(p, u) : new Lander(p, u); } else L = new FieldLander(p, b.homeOf(t), (me) => !this.l.some((e) => e.L !== me && e.p.team === t && !sea && (e.st === 'go' || (e.st === 'land' && e.L.phase !== 'out'))));
    this.next[t] = b.time + (sea ? 34 : 12); p.unlock?.('off'); p.f.nozT = 0; p.lander = L; this.l.push({ p, L, u, st: 'land', t: 0 }); b.ev('homing', { p }); return true;
  }
  /** Can this ship have it on deck? */
  takes(p, u) { return !!u && !u.dead && !!p.spec.cv && (p.spec.vtol ? u.D.spots.length > 0 : !!u.D.land); }
  step(dt) {
    if (!this.l.length) return; const b = this.b; this.l = this.l.filter((e) => { const p = e.p, f = p.f; if (!p.alive || p.out || (p.player && !p.pilot) || !p.lander || (e.u && e.u.dead)) { if (p.lander === e.L) p.lander = null; return false; } e.t += dt;
      if (e.st === 'land') { const still = e.u ? (p.rail ? p.rail.kind === 'trap' && p.rail.phase === 'stop' : e.L.phase === 'done') : e.L.phase === 'done'; if (!still) { if (e.t > 420) { p.lander = null; return false; } return true; } e.st = 'crew'; e.t = -turnTime(p, !!e.u, false); if (!e.u) { const n = this.l.filter((q) => q !== e && q.st === 'crew' && q.p.team === p.team).length; lineUp(p, b.homeOf(p.team), -500 + n * 45, 170); } p.lander = { phase: 'crew', step() { const c = p.f.ctl; c.thr = 0; c.wheel = 1; c.pitch = c.roll = c.yaw = c.brake = 0; } }; e.L = p.lander; return true; }
      if (e.st === 'crew') { if (e.t < 0) return true; if (e.u) { const s = starts(p, e.u)[0]; if (!s) return true; refit(p, 0.6); p.lander = null; board(p, e.u, s[0], s[1], 3); b.ev('rearm', { p }); return false; } const B = b.homeOf(p.team); if (e.t < 40 && this.l.some((q) => q.p.team === p.team && (q.st === 'go' || (q.st === 'land' && q.L.phase !== 'out' && q.L.o.d < 4500)))) return true; refit(p, 0.6); lineUp(p, B); e.st = 'go'; e.t = 0; p.lander = { phase: 'go', step: (h) => { e.up = goUp(p, B, h); } }; e.L = p.lander; b.ev('rearm', { p }); return true; }
      if (e.up || e.t > 130) { p.lander = null; if (p.pilot) p.pilot.dir.copy(p.f.fwd); return false; } return true; });
  }
}
