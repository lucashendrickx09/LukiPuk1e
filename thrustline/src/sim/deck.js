// Flight decks. A carrier is moving ground: aircraft stand on it, are thrown
// off by a catapult or roll over a ski-jump, and come back to a wire or a spot.
import * as THREE from 'three';
import { DECKS, SHIPS, deckY, edgeAt, rampSlope } from '../data/ships.js';
import { DEG, clamp, lerp, smooth, wrapPi } from '../lib/util.js';
import { air, stallSpeed } from './flight.js';
import { steer } from './steer.js';

const V3 = THREE.Vector3, _v = new V3(), _h = new V3(), _q = new THREE.Quaternion(), Y = new V3(0, 1, 0), _s = { x: 0, z: 0 }, _w = { x: 0, z: 0 };

/** Slow movement of a big ship in a calm sea: x pitch, z roll, y heave. The same for the picture and for aircraft on deck. */
export function swell(u, c, out) { const K = SHIPS[u.type], q = clamp(150 / K.L, 0.4, 1.7), p = (u.seed ??= Math.abs(Math.sin(u.pos.x * 0.013 + u.pos.z * 0.007)) * 9), r = u.rough ?? 1; return out.set(Math.sin(c * 0.52 + p) * 0.0028 * q * r, Math.sin(c * 0.41 + p * 2) * 0.26 * q * r, Math.sin(c * 0.37 + p * 3) * 0.0036 * q * r); }

/** World to ship coordinates (x to starboard, z aft) and back. */
export function toShip(u, x, z, o = _s) { const dx = x - u.pos.x, dz = z - u.pos.z, c = Math.cos(u.ry), s = Math.sin(u.ry); o.x = dx * c - dz * s; o.z = dx * s + dz * c; return o; }
export function toWorld(u, x, z, o = _w) { const c = Math.cos(u.ry), s = Math.sin(u.ry); o.x = u.pos.x + x * c + z * s; o.z = u.pos.z - x * s + z * c; return o; }
/** World height of a point h metres above the waterline of a ship that pitches, rolls and heaves. */
export const lift = (u, x, z, h) => u.pos.y + u.S.y + h - z * (u.S.x + (u.trim ?? 0)) + x * (u.S.z + (u.list ?? 0));
/** How fast the deck itself rises at a point. */
const rise = (u, x, z) => (u.S.y - u.S0.y - z * (u.S.x - u.S0.x) + x * (u.S.z - u.S0.z)) * 60;

/** The ground as wheels feel it: land, sea and every flight deck afloat. */
export class Ground {
  constructor(b) { this.b = b; this.T = b.terrain; this.bases = b.terrain.bases; this.list = []; this.at = { x: 0, z: 0 }; this.u = null; }
  /** Height of the deck at a place, NaN where there is none. A point far below a deck does not feel it. */
  deck(x, z, y) { this.u = null; for (const u of this.list) { const dx = x - u.pos.x, dz = z - u.pos.z, r = u.k.L * 0.56; if (dx * dx + dz * dz > r * r) continue; toShip(u, x, z, this.at); const d = deckY(u.D, this.at.x, this.at.z); if (d !== d) continue; const h = lift(u, this.at.x, this.at.z, d); if (y === undefined || y > h - 3.5) { this.u = u; return h; } } return NaN; }
  surface(x, z, y) { const g = this.T.surface(x, z); if (!this.list.length) return g; const h = this.deck(x, z, y); return h > g ? h : g; }
  water(x, z, y) { return !(this.list.length && this.deck(x, z, y) > -90) && this.T.water(x, z); }
  normal(x, z, out, y) {
    if (this.list.length && this.deck(x, z, y) > -90) { const u = this.u, k = rampSlope(u.D, this.at.x, this.at.z) + u.S.x, l = -u.S.z, c = Math.cos(u.ry), s = Math.sin(u.ry); return out.set(l * c + k * s, 1, -l * s + k * c).normalize(); }
    return this.T.normal ? this.T.normal(x, z, out) : out.set(0, 1, 0);
  }
  blocked(a, b) { return this.T.blocked(a, b); }
  near(p, team, far = 1e9) { let n = null, d0 = far; for (const u of this.list) { if (team != null && u.team !== team) continue; const d = Math.hypot(u.pos.x - p.x, u.pos.z - p.z); if (d < d0) { d0 = d; n = u; } } this.d = d0; return n; }

  /** Tells an aircraft which deck it is over and how fast that deck moves, and lets jets in the hover keep pace with their carrier. */
  under(p, dt) {
    const f = p.f, V = f.deckV; f.deck = null; if (!this.list.length) return; const u = this.near(f.pos, null, 1100); if (!u) { if (V.lengthSq() > 0) V.set(0, 0, 0); return; }
    const y = this.deck(f.pos.x, f.pos.z, f.pos.y); if (y === y && f.pos.y - y < 60) { f.deck = this.u; V.set(this.u.vel.x, rise(this.u, this.at.x, this.at.z), this.u.vel.z); return; }
    const k = f.nozzle > 55 && u.team === p.team && f.pos.y - u.pos.y < 450 && this.d < 1000 ? 1 : 0, s = Math.min(1, dt * 0.9); V.x += (u.vel.x * k - V.x) * s; V.z += (u.vel.z * k - V.z) * s; V.y = 0; if (!k && V.lengthSq() < 0.05) V.set(0, 0, 0);
  }

  /** The part of a ship an aircraft has flown into, if any. */
  struck(p) {
    for (const u of this.b.units) { if (!u.vessel || u.pos.y < -20) continue; const K = u.k, f = p.f, dx = f.pos.x - u.pos.x, dz = f.pos.z - u.pos.z, r = K.L * 0.5 + p.shape.len; if (f.pos.y - u.pos.y > 62 || dx * dx + dz * dz > r * r) continue; const S = p.shape, h = S.span * 0.46;
      for (const q of [[0, 0, S.z0 + 0.6], [0, 0, 0], [h, 0, S.wing[1] - 1.5], [-h, 0, S.wing[1] - 1.5], [0, 0, S.z1 - 0.6]]) { p.at(q, _v); if (solid(u, _v)) return u; } }
    return null;
  }
}
/** Is a point inside the hull or the superstructure? */
export function solid(u, v) {
  const K = u.k, o = toShip(u, v.x, v.z), y = v.y - u.pos.y - u.S.y; if (Math.abs(o.z) > K.L / 2 || y < -4) return false; const D = u.D;
  if (D) { if (y < D.y - 0.9) return o.x < edgeAt(D.xr, o.z) - 1 && o.x > edgeAt(D.xl, o.z) + 1; for (const [x0, z0, x1, z1, top] of D.isl) if (o.x > x0 && o.x < x1 && o.z > z0 && o.z < z1 && y < top - 8) return true; return false; }
  const t = (o.z + K.L / 2) / K.L, w = K.W * 0.5 * Math.min(1, 0.12 + t * 3.2), H = K.sub ? K.H * 0.5 : t > 0.2 && t < 0.82 ? K.H * 1.15 : K.H * 0.55; return Math.abs(o.x) < w && y < H;
}
/** Distance from a point to the hull, 0 inside; leaves the place in ship coordinates in hullDist.at. */
export function hullDist(u, v) { const K = u.k, o = toShip(u, v.x, v.z, hullDist.at), y = v.y - u.pos.y, t = clamp((o.z + K.L / 2) / K.L), w = K.W * 0.5 * Math.min(1, 0.2 + t * 3), top = K.deck ? DECKS[K.deck].y : K.sub ? 3 : t > 0.2 && t < 0.82 ? K.H : K.H * 0.5; hullDist.y = y; return Math.hypot(Math.max(0, Math.abs(o.x) - w), Math.max(0, y - top, -4 - y), Math.max(0, Math.abs(o.z) - K.L / 2)); }
hullDist.at = { x: 0, z: 0 };

// ---- leaving --------------------------------------------------------------------------------
/** Speed over the deck the catapult gives: enough to fly, with some to spare. */
export const catSpeed = (p, u) => clamp(stallSpeed(p.f, 0.8) * 1.16 + 5 - (u.now ?? u.speed ?? 0), 42, 84);
/** The ways off this deck that suit an aircraft, best first. */
export function starts(p, u) { const D = u.D, vt = p.spec.vtol; return (!vt && D.cats ? D.cats.map((_, i) => ['cat', i]) : D.runs.map((_, i) => ['run', i])).filter(([k, i]) => !p.b.planes.some((q) => q !== p && !q.out && q.rail?.u === u && q.rail.kind === k && q.rail.i === i && q.rail.phase !== 'away')); }

/** Puts an aircraft on deck, held at a catapult or at a take-off line. */
export function board(p, u, kind, i = 0, wait = 0) {
  const D = u.D, f = p.f, c = kind === 'cat' ? D.cats[i] : D.runs[i] ?? D.runs[0], a = kind === 'cat' ? Math.atan2(c[0] - c[2], c[1] - c[3]) : -(c[2] ?? 0) * DEG, w = f.wheels, main = Math.max(...w.map((q) => q.z));
  const R = (p.rail = { u, kind, i, x: c[0], z: c[1], a, s: 0, v: 0, off: kind === 'cat' ? w[0].z : main, phase: 'ready', t: 0, pt: 0, wait, len: kind === 'cat' ? Math.hypot(c[2] - c[0], c[3] - c[1]) : 0, lat: 0 }); if (kind !== 'cat') R.lip = D.ramp ? D.ramp.z1 : -D.L / 2;
  const s = toWorld(u, c[0], c[1]), yaw = u.ry + a, y = lift(u, c[0], c[1], D.y) - Math.min(...w.map((q) => q.y)); f.set(_v.set(s.x - Math.sin(yaw) * R.off, y - 0.03, s.z - Math.cos(yaw) * R.off), -yaw, 0); f.vel.copy(u.vel); f.gear = f.gearT = 1; f.hook = f.hookT = 0; f.onGround = true; f.w.set(0, 0, 0); f.sweep = 0; f.deck = u; f.deckV.copy(u.vel); f.exit = false; f.aid = null; f.nozT = f.nozzle = 0; f.conv = 0; f.flap = f.ctl.flap = p.spec.vtol ? 0.6 : 0.8; f.ctl.wheel = 1; f.ctl.brake = 0; f.ctl.thr = 0; f.spool = 0.06; f.ab = 0; p.helpT = 0; p.trapped = null; p.ap = null; return R;
}

/** Stands a jump jet on a landing spot with its nozzle down, and with no more fuel than it can lift straight up. */
export function stand(p, u) {
  const D = u.D, f = p.f, free = D.spots.filter(([x, z]) => Math.abs(z) < D.L * 0.4 && !p.b.planes.some((o) => { if (o === p || o.out || o.f.deck !== u) return false; const w = toShip(u, o.f.pos.x, o.f.pos.z, { x: 0, z: 0 }); return Math.hypot(w.x - x, w.z - z) < 24; })), s = (free.length ? free : D.spots).reduce((a, q) => (Math.abs(q[1] - 14) < Math.abs(a[1] - 14) ? q : a)), keep = D.runs; D.runs = [[s[0], s[1], 0]]; board(p, u, 'run', 0); D.runs = keep; p.rail = null;
  const top = (f.P.thrust(0.03, air(u.pos.y + D.y, {}), 1) * (1 + (p.spec.stovl || 0)) * 0.93) / 9.81; f.fuel = clamp(top - (f.mass - f.fuel), p.spec.fuel * 0.12, f.fuel); if (f.mass > top) f.tankFuel = 0; f.nozT = 90; f.aid = { vy: 0, vf: 0, vs: 0, yaw: 0 }; f.ctl.flap = 0.6; p.fresh = true;
}

/** Moves an aircraft that is held, thrown, guided along its line or caught by a wire. Runs after the flight model. */
export function ride(p, dt) {
  const R = p.rail, u = R.u, f = p.f, b = p.b; if (u.dead || p.out) { p.rail = null; return; } const yaw = u.ry + R.a, dx = -Math.sin(yaw), dz = -Math.cos(yaw); R.t += dt;
  f.gearT = 1; const go = (w) => { R.phase = w; R.pt = 0; b.ev('deck', { p, u, what: w, R }); }; R.pt += dt;
  if (R.kind === 'trap') {
    if (R.phase === 'run') { R.v = R.v0 * Math.sqrt(Math.max(0, 1 - R.s / R.len)); if (R.v < 1.1) { R.v = 0; go('stop'); } R.s += R.v * dt; R.lat *= Math.exp(-dt * 0.5); } else { f.ctl.wheel = 1; if (R.pt > 1.4) f.hookT = 0; if (R.pt > 2.2 && f.ctl.thr < 0.3 && !R.keep) R.keep = true; }
  } else if (R.phase === 'ready') {
    if (f.nozT > 70) { p.rail = null; b.ev('deck', { p, u, what: 'free', R }); return; }
    const full = f.ctl.thr >= 0.98 && f.spool > 0.93 && (p.pilot || !(p.spec.T[1] > p.spec.T[0] * 1.05 && R.kind === 'run' && !p.spec.vtol) || f.ab > 0.6) && R.t > (R.wait ?? 0) && (!p.spec.vtol || (f.nozzle > 40 && f.conv > (p.spec.stovl ? 0.97 : -1))); R.pw = full ? (R.pw ?? 0) + dt : 0; if (R.pw > 0.5) go(R.kind === 'cat' ? 'salute' : 'roll');
  } else if (R.phase === 'salute') { if (f.ctl.thr < 0.9) { go('ready'); R.pw = 0; } else if (R.pt > 1.25) { R.ve = catSpeed(p, u); R.acc = (R.ve * R.ve) / (2 * R.len); go('stroke'); } }
  else if (R.phase === 'stroke') { R.v = Math.min(R.ve, R.v + R.acc * dt); R.s += R.v * dt; if (R.s >= R.len) { away(p, R); return; } }
  else if (R.phase === 'roll') { R.v = Math.max(0, (f.vel.x - u.vel.x) * dx + (f.vel.z - u.vel.z) * dz); R.s += R.v * dt; f.ctl.wheel = 0; const D = u.D, x = R.x - Math.sin(R.a) * R.s, z = R.z - Math.cos(R.a) * R.s; R.up = f.onGround ? 0 : (R.up ?? 0) + dt; if ((R.up > 0.1 && !D.ramp) || z < R.lip + 1.5) { away(p, R); return; }
  }
  // hold place and heading on the moving deck; height, pitch and roll stay with the wheels
  const c = toWorld(u, R.x, R.z), l = R.lat; f.pos.x = c.x + dx * (R.s + R.off) - dz * l; f.pos.z = c.z + dz * (R.s + R.off) + dx * l; f.vel.x = u.vel.x + dx * R.v; f.vel.z = u.vel.z + dz * R.v; if (R.phase === 'roll' && u.D.ramp) press(p, u, R, dt); const hd = Math.atan2(f.fwd.x, -f.fwd.z), e = wrapPi(-yaw - hd), k = R.kind === 'trap' ? Math.min(1, dt * 2.5) : 1; f.quat.premultiply(_q.setFromAxisAngle(Y, -e * k)); f.w.y = 0; if (R.phase !== 'roll') { f.w.z *= 1 - dt * 5; } f.gspeed = R.v; if (R.phase === 'stroke' || R.phase === 'run') f.acc.set(dx, 0, dz).multiplyScalar(R.phase === 'stroke' ? R.acc : -(R.v0 * R.v0) / (2 * R.len));
}
/** On a ski-jump the wheels stay down to its end, however much lift there is, or the ramp would come up under the tail. */
function press(p, u, R, dt) {
  const f = p.f; let gap = 1e9; for (const w of f.wheels) { _v.set(w.x, w.y, w.z).applyQuaternion(f.quat); const q = toShip(u, f.pos.x + _v.x, f.pos.z + _v.z), d = deckY(u.D, q.x, q.z); if (d === d) gap = Math.min(gap, f.pos.y + _v.y - lift(u, q.x, q.z, d)); }
  if (gap > 0.03 && gap < 1e8) { const q = toShip(u, f.pos.x, f.pos.z); f.pos.y -= Math.min(gap - 0.03, dt * 5); f.vel.y = Math.min(f.vel.y, u.vel.y + R.v * rampSlope(u.D, q.x, q.z)); }
  f.onGround = true;
}
function away(p, R) { R.phase = 'away'; p.rail = null; p.helpT = 3.4; p.helpA = (R.u.D.ramp && R.kind === 'run' ? 11 : 9) * DEG; p.offT = p.b.time; p.b.ev('deck', { p, u: R.u, what: 'away', R }); }
/** Just after leaving the deck: wings level and the nose held up until the wing carries. */
export function climbOut(p, dt) { const f = p.f, c = f.ctl; if (f.onGround || p.down) return; p.helpT -= dt; if (p.spec.vtol && f.nozzle > 15) return; const pit = Math.asin(clamp(f.fwd.y, -1, 1)), k = smooth(0, 0.8, p.helpT); c.pitch = lerp(c.pitch, clamp((p.helpA - pit) * 5 - f.w.x * 1.2, -0.3, 1), k); c.roll = lerp(c.roll, clamp(f.right.y * 3, -1, 1), k); if (f.vel.y > 7) p.helpT = Math.min(p.helpT, 0.8); }

// ---- coming back ------------------------------------------------------------------------------
const NOM = 3.5;
/** Where an aircraft is against the ideal approach: s along the strip, lat to the right of its middle, gs the angle seen from the aiming point. */
export function glide(p, u, o = {}) {
  const D = u.D, l = D.land, f = p.f, w = f.wheels; let my = 0, mz = -9; for (const q of w) if (q.z > mz) { mz = q.z; my = q.y; } p.at([0, my - 0.42, Math.min(mz + 5.2, p.shape.z1 - 0.6)], _h); const q = toShip(u, _h.x, _h.z); o.u = u; o.x = q.x; o.z = q.z;
  const a = l.a * DEG, X = q.x - l.x, Z = q.z - l.z; o.s = -X * Math.sin(a) - Z * Math.cos(a); o.lat = X * Math.cos(a) - Z * Math.sin(a); const wi = l.wires, aim = wi.length > 3 ? (wi[1] + wi[2]) / 2 : wi[1] - 5; o.aim = aim; o.d = aim - o.s; const cz = l.z - Math.cos(a) * aim, cx = l.x - Math.sin(a) * aim; o.h = _h.y - lift(u, cx, cz, D.y); o.hh = _h.y - lift(u, q.x, clamp(q.z, -D.L / 2, D.L / 2), D.y); o.gs = o.d > 1 ? Math.atan2(o.h, o.d) / DEG : NOM; o.ball = clamp((o.gs - NOM) / 0.75, -1.6, 1.6); o.line = Math.atan2(o.lat, Math.max(60, o.d + 40)) / DEG; return o;
}
/** Approach speed: comfortably above the stall. */
export const appSpeed = (f) => stallSpeed(f, 1) * 1.24;

/** Watches an aircraft coming in: wires, missed wires, and how well the approach was flown. */
export function arrest(p, dt) {
  const f = p.f, G = p.b.ground; if (!p.player && !p.lander) return; if (p.spec.vtol) { p.ap = null; setDown(p, dt); return; } const u = G.near(f.pos, p.team, 5200); if (!u?.D.land || p.spec.vtol) { p.ap = null; return; } const o = glide(p, u, p.ap ??= { n: 0, eg: 0, el: 0 }), l = u.D.land, b = p.b; if (o.s0 === undefined) o.s0 = o.s;
  if (o.d > 90 && o.d < 1300 && f.gear > 0.9 && !f.onGround) { o.n += dt; o.eg += Math.abs(o.gs - NOM) * dt; o.el += Math.abs(o.line) * dt; o.vs = f.vel.y; }
  if (o.d > 1500 || o.h > 130) { o.n = o.eg = o.el = 0; o.miss = false; o.down = false; }
  if (f.onGround && f.deck === u) o.down = true;
  if (f.hook > 0.85 && f.gear > 0.9 && !p.down) for (let i = 0; i < l.wires.length; i++) { const w = l.wires[i]; if (o.s0 >= w || o.s < w || Math.abs(o.lat) > l.w - 0.6 || o.hh > 0.6) continue; caught(p, u, i, o); return; }
  if (o.down && !o.miss && o.s > l.wires[l.wires.length - 1] + 14 && f.gspeed > 18) { o.miss = true; b.ev('deck', { p, u, what: 'bolter' }); } o.s0 = o.s;
}
/** A vertical landing: how near the middle of a spot, and how softly. */
function setDown(p, dt) {
  const f = p.f; if (!f.onGround) { p.airT = (p.airT ?? 0) + dt; p.sinkV = f.vel.y - f.deckV.y; return; } const t = p.airT ?? 0, u = f.deck; p.airT = 0; if (t < 5 || !u || u.team !== p.team || f.gspeed > 12) return; const q = toShip(u, f.pos.x, f.pos.z), off = Math.min(...u.D.spots.map(([x, z]) => Math.hypot(q.x - x, q.z - z))), v = Math.max(0, -(p.sinkV ?? 0)), pts = Math.round(clamp(102 - Math.max(0, off - 1) * 5.5 - Math.max(0, v - 2.2) * 14 - f.gspeed * 5, 12, 100));
  p.trapped = { spot: true, off, pts, grade: rate(pts), t: p.b.time }; p.stats.land = (p.stats.land ?? 0) + 1; p.b.ev('deck', { p, u, what: 'vland', trap: p.trapped }); p.b.award(p, Math.round(40 + pts * 1.2), 'Deck landing');
}
const rate = (pts) => (pts >= 86 ? 'Perfect' : pts >= 68 ? 'Good' : pts >= 45 ? 'Fair' : 'Rough');
function caught(p, u, i, o) {
  const f = p.f, l = u.D.land, b = p.b, a = l.a * DEG, v = Math.max(8, _v.subVectors(f.vel, u.vel).setY(0).length()), best = l.wires.length > 3 ? 2 : 1, eg = o.n > 1 ? o.eg / o.n : 1, el = o.n > 1 ? o.el / o.n : 1; const pts = Math.round(clamp(104 - Math.abs(i - best) * 11 - Math.max(0, eg - 0.18) * 34 - Math.max(0, el - 0.2) * 26 - Math.max(0, -(o.vs ?? -3) - 4.6) * 12 - Math.abs(o.lat) * 1.6, 12, 100));
  const o2 = toShip(u, f.pos.x, f.pos.z, { x: 0, z: 0 }), X = o2.x - l.x, Z = o2.z - l.z, s = -X * Math.sin(a) - Z * Math.cos(a), lat = X * Math.cos(a) - Z * Math.sin(a); p.rail = { u, kind: 'trap', i, x: l.x - Math.sin(a) * s, z: l.z - Math.cos(a) * s, a, s: 0, v, v0: v, off: 0, len: 92, lat, lat0: o.lat, phase: 'run', t: 0, pt: 0, hook: o.s };
  p.trapped = { wire: i + 1, of: l.wires.length, pts, grade: rate(pts), high: eg > 0.5 ? (o.gs > NOM ? 'high' : 'low') : '', line: Math.abs(o.lat) > 3.5 ? (o.lat > 0 ? 'right' : 'left') : '', t: b.time }; p.stats.land = (p.stats.land ?? 0) + 1; b.ev('deck', { p, u, what: 'trap', R: p.rail, trap: p.trapped }); b.award(p, Math.round(40 + pts * 1.2), 'Deck landing');
}

/** Flies an approach by itself: out to a point astern, onto the glide path, down to the wires. Returns the phase. */
export class Lander {
  constructor(p, u) { this.p = p; this.u = u; this.phase = 'out'; this.i = 0; this.ih = 0; this.dir = new V3(); this.o = {}; }
  step(dt) {
    const p = this.p, u = this.u, f = p.f, c = f.ctl, l = u.D.land, a = l.a * DEG, yaw = u.ry + a, dx = -Math.sin(yaw), dz = -Math.cos(yaw), rx = -dz, rz = dx, o = glide(p, u, this.o), Va = appSpeed(f), rel = Va - (u.now ?? u.speed ?? 0) * Math.cos(a), W = this.dir; let want = Va, g = 4, gain = 2.6, al = clamp(f.alpha, -0.12, 0.5);
    if (this.phase === 'out') { // downwind on whichever side it is already, then round onto the centre line
      const side = (this.sd ??= o.lat < 0 ? -1 : 1), ga = l.x + Math.sin(a) * 6200 + Math.cos(a) * side * 1900, gz = l.z + Math.cos(a) * 6200 - Math.sin(a) * side * 1900, q = toWorld(u, ga, gz), ex = q.x - f.pos.x, ez = q.z - f.pos.z, d = Math.hypot(ex, ez), on = f.fwd.x * dx + f.fwd.z * dz; W.set(ex / d, clamp((u.pos.y + 330 - f.pos.y) / 900, -0.22, 0.24), ez / d); want = Math.max(Va * 1.35, d < 5000 ? 115 : 160); c.flap = f.ias < 125 ? 0.5 : 0; f.gearT = 0; f.hookT = 0; if (d < 1000 || (o.d > 3000 && on > 0.8 && Math.abs(o.lat) < o.d * 0.3)) { this.phase = 'in'; this.sd = null; this.lat0 = null; this.ih = 0; } if (this.up > 0) { this.up -= dt; W.set(dx, 0.22, dz); want = 130; }
    } else {
      const far = o.d > 2400, L = clamp(o.d * 0.36, 110, 900), chi = clamp(-o.lat / L, -0.95, 0.95) * (far ? 1 : 0.6), rate = this.lat0 == null ? 0 : (o.lat - this.lat0) / dt; this.lat0 = o.lat; const vs = rel * Math.sin(chi), sd = vs + clamp(vs - rate, -9, 9) * 0.35, al2 = rel * Math.cos(chi), tan = Math.tan(NOM * DEG), top = tan * Math.max(0, o.d), low = top < 290, eh = clamp(((low ? top : 290) - o.h) * 0.3, -6, 6); if (low) this.ih = clamp(this.ih + (top - o.h) * dt * 0.06, -1.8, 1.8); W.set(u.vel.x + dx * al2 + rx * sd, (low ? -rel * tan : 0) + eh + this.ih, u.vel.z + dz * al2 + rz * sd).normalize(); const turn = Math.abs(o.lat) > 160 && far; want = turn ? Va * 1.3 : o.d > 2200 ? Va * 1.1 : Va; f.gearT = 1; f.hookT = 1; c.flap = 1; g = turn ? 3.4 : 2.2; gain = 3.2;
      if (o.miss || (o.d < 750 && o.d > 60 && (Math.abs(o.lat) > 10 + o.d * 0.06 || Math.abs(o.gs - NOM) > 1.6))) { this.phase = 'out'; this.up = 9; this.ih = 0; }
    }
    if (o.d < 90 && this.phase === 'in') al = Math.min(al, 0.24); W.y += al * Math.max(0.2, f.up.y); W.normalize(); steer(f, W, c, { level: true, g, gain }); const e = want - f.ias; this.i = clamp(this.i + e * dt * 0.02, -0.3, 0.6); c.thr = clamp(0.42 + this.i + e * 0.09, 0, 1.1); c.brake = this.phase === 'in' && o.d < 4500 ? clamp((-e - 2.5) / 9, 0, 0.8) : e < -14 ? 0.7 : 0; if (this.up > 0 || (f.deck && f.onGround && !p.rail)) c.thr = 1.1; return this.phase;
  }
}
/** The same for jets that land straight down: up from astern beside the ship, across over a spot, then down. */
export class Hoverer {
  constructor(p, u) { this.p = p; this.u = u; this.phase = 'out'; this.i = 0; this.dir = new V3(); this.spot = spotFor(p, u); }
  step(dt) {
    const p = this.p, u = this.u, f = p.f, c = f.ctl, D = u.D, [sx, sz] = this.spot, q = toShip(u, f.pos.x, f.pos.z), W = this.dir, h = f.pos.y + Math.min(...f.wheels.map((w) => w.y)) - lift(u, sx, sz, D.y), hd = Math.atan2(f.fwd.x, -f.fwd.z), port = -Math.abs(edgeAt(D.xl, clamp(sz, -D.L / 2, D.L / 2))) - 22, astern = q.z - sz, lat = q.x - sx; this.h = h; this.astern = astern; this.lat = lat;
    if (this.phase === 'out' || this.phase === 'line') { // round to a line beside the ship, five kilometres astern, then up along it
      if (f.nozzle > 5) { f.exit = true; f.aid = null; } const on = Math.cos(wrapPi(hd + u.ry)), off = q.x - port, up = clamp((u.pos.y + D.y + 130 - f.pos.y) / 700, -0.2, 0.24); let want = 125; if (this.phase === 'out') { const sd = (this.sd ??= off < 0 ? -1 : 1), g = toWorld(u, port + sd * 1500, sz + 5200), ex = g.x - f.pos.x, ez = g.z - f.pos.z, d = Math.hypot(ex, ez); W.set(ex / d, up, ez / d); want = d > 3500 ? 165 : 130; if (d < 900 || (astern > 2600 && on > 0.8 && Math.abs(off) < astern * 0.3)) this.phase = 'line'; }
      else { const chi = clamp(-off / clamp(astern * 0.3, 160, 900), -0.95, 0.95); W.set(-Math.sin(u.ry) * Math.cos(chi) + Math.cos(u.ry) * Math.sin(chi), up, -Math.cos(u.ry) * Math.cos(chi) - Math.sin(u.ry) * Math.sin(chi)); if (astern < 3000 && Math.abs(off) < 160 && on > 0.95) { this.phase = 'in'; f.exit = false; f.nozT = 90; f.aid = { vy: 0, vf: 60, vs: 0, yaw: 0 }; f.gearT = 1; } else if (astern < 1700) { this.phase = 'out'; this.sd = null; } }
      W.y += Math.max(0, f.alpha); W.normalize(); steer(f, W, c, { level: true, g: 4 }); this.i = clamp(this.i + (want - f.ias) * dt * 0.02, -0.3, 0.6); c.thr = clamp(0.4 + this.i + (want - f.ias) * 0.08, 0, 1); c.flap = f.ias < 130 ? 0.6 : 0; c.brake = want - f.ias < -14 ? 0.8 : 0; return this.phase;
    }
    const A = (f.aid ??= { vy: 0, vf: 0, vs: 0, yaw: 0 }); f.gearT = 1; c.flap = 1; c.pitch = c.roll = c.yaw = 0; c.thr = 0.7; c.brake = 0; A.yaw = clamp(wrapPi(-u.ry - hd) * 1.6, -1, 1); const over = this.phase === 'over' || this.phase === 'down', tx = over ? 0 : port - sx, dx = tx - lat; A.vf = clamp(astern * 0.16, -7, Math.min(60, 3 + Math.sqrt(Math.max(0, astern)) * 1.5)); A.vs = clamp(dx * 0.26, -7, 7); const top = this.phase === 'in' ? clamp(26 + astern * 0.055, 24, 130) : 16; A.vy = this.phase === 'down' ? (h < 0.35 ? -1.4 : -clamp(h * 0.24, 1.5, 3.4)) : clamp((top - h) * 0.35, -6, 5);
    if (this.phase === 'in' && Math.abs(astern) < 9 && Math.hypot(f.relF ?? 9, f.relS ?? 9) < 3) this.phase = 'over'; if (this.phase === 'over' && Math.hypot(lat, astern) < 2.2 && Math.hypot(f.relF, f.relS) < 1.2) this.phase = 'down'; if (this.phase === 'down' && f.onGround) { c.wheel = 1; c.thr = 0; A.vf = A.vs = A.yaw = 0; if (f.spool < 0.2) { this.phase = 'done'; f.nozT = 0; f.aid = null; } } return this.phase;
  }
}
/** The free landing spot nearest to an aircraft. */
export function spotFor(p, u) { const q = toShip(u, p.f.pos.x, p.f.pos.z), l = u.D.spots.filter(([x, z]) => !p.b.planes.some((o) => { if (o === p || o.out || o.f.deck !== u) return false; const w = toShip(u, o.f.pos.x, o.f.pos.z, { x: 0, z: 0 }); return Math.hypot(w.x - x, w.z - z) < 20; })), n = l.length ? l : u.D.spots, mid = n.filter(([, z]) => Math.abs(z) < u.D.L * 0.36); return (mid.length ? mid : n).reduce((a, s) => (Math.abs(s[1] - q.z) < Math.abs(a[1] - q.z) ? s : a)); }
export { NOM, DECKS };
