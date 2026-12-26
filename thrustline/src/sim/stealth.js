// Stealth strike: a net of radars, a target deep behind it, and the way out again.
import * as THREE from 'three';
import { AIRCRAFT } from '../data/aircraft.js';
import { WEAPONS } from '../data/weapons.js';
import { clamp, lerp, smooth } from '../lib/util.js';
import { Unit, flatSpot, placeSite } from './ground.js';
import { rcsFrom } from './sensors.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), hyp = Math.hypot;
/** Weapons that do something to a target on land. */
export const forLand = (w) => w.kind === 'bomb' || w.kind === 'gbu' || w.kind === 'rocket' || (w.kind === 'agm' && !w.sea);

/** The deepest weapon on board decides what the mission is about. */
export const JOBS = {
  deep: { name: 'Mountain complex', what: 'A headquarters fifteen metres inside a mountain. One clean hit on the portal with the heaviest penetrator does it.' },
  bunker: { name: 'Command bunker', what: 'A command bunker and a missile silo under metres of concrete. Each needs a direct hit from high up.' },
  silo: { name: 'Missile silos', what: 'Missile silos under three metres of concrete. Each needs a direct hit from high up.' },
  shelter: { name: 'Hardened shelters', what: 'Concrete shelters with aircraft inside. Each needs a direct hit from a weapon that breaks through.' },
  blind: { name: 'Early-warning radar', what: 'Your bombs cannot break concrete, so take out their eyes: the early-warning radar, its command post and its stores.' },
  atom: { name: 'Mountain base', what: 'A base spread along a mountain: the portal, an armoured company and its depots. One burst reaches all of it. Then outrun the wave.' },
};
export function jobFor(id, i) {
  const L = (AIRCRAFT[id].loads[i]?.it ?? []).map(([w]) => WEAPONS[w]).filter(forLand); if (!L.length) return null; const pen = Math.max(0, ...L.map((w) => w.pen ?? 0));
  return L.some((w) => w.kt) ? 'atom' : pen >= 15 ? 'deep' : pen >= 5 ? 'bunker' : pen >= 2.7 ? 'silo' : pen >= 1.2 ? 'shelter' : 'blind';
}
const ORDER = ['blind', 'shelter', 'silo', 'bunker', 'deep', 'atom'];
/** Can this loadout do the job that another one started? */
export const able = (id, i, job) => ORDER.indexOf(jobFor(id, i)) >= ORDER.indexOf(job);
/** The loadout to suggest: the deepest that is not nuclear or a single shot. */
export function advise(id) { const J = AIRCRAFT[id].loads.map((_, i) => jobFor(id, i)); for (const j of ['bunker', 'silo', 'shelter', 'deep', 'blind', 'atom']) if (J.includes(j)) return J.indexOf(j); return 0; }
/** Aircraft too large to hide come with an escort. */
export const loud = (id) => AIRCRAFT[id].rcs > 20 ? 4 : AIRCRAFT[id].rcs > 1 ? 3 : 0;

/** The foot of a steep slope, for a portal that looks downhill: [x, z, heading of the unit]. */
export function hillSpot(T, x, z, r, R) {
  let best = null, bs = 0; for (let i = 0; i < 700; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = T.base(px, pz); if (h < 14 || T.towns?.some((t) => hyp(t.x - px, t.z - pz) < t.r) || T.bases.some((b) => hyp(b.x - px, b.z - pz) < 3200)) continue;
    const gx = (T.base(px + 40, pz) - T.base(px - 40, pz)) / 80, gz = (T.base(px, pz + 40) - T.base(px, pz - 40)) / 80, g = hyp(gx, gz); if (g < 0.14 || g > 1) continue; const ux = gx / g, uz = gz / g, up = (m) => T.base(px + ux * m, pz + uz * m) - h, u60 = up(60), drop = -up(-46), side = Math.abs(T.base(px - uz * 30, pz + ux * 30) - T.base(px + uz * 30, pz - ux * 30));
    if (up(20) < 3.5 || u60 < 15 || drop > 10 || drop < -3 || side > 9) continue; const s = clamp(u60 / 38) + clamp(up(170) / 110) + 0.8 * (1 - Math.abs(drop) / 10) - side * 0.04; if (s > bs) { bs = s; best = [px, pz, Math.atan2(ux, uz)]; }
  } return best;
}

/** Sets up the mission in battle b. */
export function covert(b) {
  const o = b.o, R = b.R, T = b.terrain, k = b.skill, lv = o.mission?.watch ?? clamp(Math.round((k - 0.2) / 0.25), 0, 3), id = o.player.id, f = b.front[0], half = f.l * 0.5, m = b.mid, at = (d, w) => [m.x + f.x * d - f.z * w, m.z + f.z * d + f.x * w], M = o.mission, job = M?.job ?? jobFor(id, o.player.load ?? 0) ?? 'blind', side = R() < 0.5 ? 1 : -1, rank = AIRCRAFT[id].rank; b.job = job;
  const N = (b.net = new Net(b)), put = (type, x, z, r, ry) => { const s = ry === undefined ? flatSpot(T, x, z, r, R, 0.07) : [x, z]; if (!s) return null; T.cut?.(s[0], s[1], type === 'deep' ? 130 : 170); const u = new Unit(b, type, 1, s[0], s[1], ry ?? R() * 6.28); b.units.push(u); return u; };
  // the target, some way behind their airfield or beside it
  let [tx, tz] = at(half * lerp(0.62, 0.95, R()), side * lerp(9000, 15000, R())); const hill = job === 'deep' || job === 'atom' ? hillSpot(T, tx, tz, 7000, R) ?? hillSpot(T, tx, tz, 13000, R) : null, goals = []; if (hill) [tx, tz] = hill; else { const s = flatSpot(T, tx, tz, 4000, R, 0.07); if (s) [tx, tz] = s; } N.T0 = { x: tx, z: tz };
  const goal = (u) => { if (u) { u.goal = true; goals.push(u); } return u; };
  if (job === 'deep' || job === 'atom') goal(hill ? put('deep', tx, tz, 0, hill[2]) : put('citadel', tx, tz, 900)); if (job === 'deep') { put('mast', tx, tz, 1400); put('post', tx, tz, 1500); }
  if (job === 'atom') for (const [kind, a] of [['armor', 0.4], ['depot', 2.5], ['camp', 4.6]]) { const st = placeSite(b, kind, 1, tx + Math.cos(a) * 950, tz + Math.sin(a) * 950, 420, R); for (const u of st?.units ?? []) if (['tank', 'depot', 'post', 'fuel'].includes(u.type)) goal(u); }
  if (job === 'bunker') { goal(put('citadel', tx, tz, 700)); goal(put('silo', tx + 900, tz - 700, 900)); put('mast', tx, tz, 1500); }
  if (job === 'silo') for (let i = 0; i < 3; i++) goal(put('silo', tx + Math.cos(i * 2.1) * 900, tz + Math.sin(i * 2.1) * 900, 500));
  if (job === 'shelter') for (let i = 0; i < 4; i++) goal(put('strong', tx + (i % 2 ? 330 : -330), tz + (i > 1 ? 330 : -330), 240));
  if (job === 'blind') { goal(put('watch', tx, tz, 900)); goal(put('post', tx + 420, tz + 260, 380)); goal(put('depot', tx - 380, tz + 320, 380)); goal(put('depot', tx + 260, tz - 420, 380)); }
  b.goal = goals; b.done = 0; for (const [t, a, d] of [['flak', 0.9, 620], ['flak', 3.9, 760], ['gun', 2.4, 900], ['gun', 5.4, 700]].slice(0, 2 + lv)) put(t, tx + Math.cos(a) * d, tz + Math.sin(a) * d, 260);
  // where it starts, and the radars in between
  const [sx, sz] = at(-half - 5500, -side * lerp(2000, 8000, R())); N.S = { x: sx, z: sz }; const L = hyp(tx - sx, tz - sz), dx = (tx - sx) / L, dz = (tz - sz) / L, ears = [], far = (x, z, q) => ears.every((e) => hyp(e.x - x, e.z - z) > q);
  const ear = (kind, t0, t1, w0) => { let best = null, bs = -1e9; for (let i = 0; i < 40; i++) { const t = lerp(t0, t1, R()) * L, w = (R() * 2 - 1) * w0, x = sx + dx * t - dz * w, z = sz + dz * t + dx * w, h = T.base(x, z), s = h * 0.02 + (far(x, z, 9500) ? 40 : far(x, z, 6500) ? 15 : 0) - Math.abs(w) * 0.0006; if (h < 6 || hyp(x - tx, z - tz) < 2600 || hyp(x - sx, z - sz) < 15500) continue; if (s > bs) { bs = s; best = [x, z]; } } if (!best) return null; const st = placeSite(b, kind, 1, best[0], best[1], 1600, R); if (st) ears.push(st); return st; };
  ear('battery', 0.8, 0.97, 6500); const ns = (AIRCRAFT[id].rcs > 0.5 ? 2 : 4) + lv; for (let i = 0; i < ns; i++) { const t = 0.34 + (0.6 * (i + 0.5)) / ns, st = ear('ear', t - 0.07, t + 0.07, 13000); if (st && lv > 1 && i % 3 === 2) for (const u of st.units) u.hid = true; } ear('battery', 0.45, 0.62, 9000);
  // the aircraft
  const esc = loud(id), cap = M?.guards ?? [2, 2, 3, 4][lv], al = esc ? [1, 1, 2, 2][lv] : [1, 2, 2, 3][lv]; const foe = (i) => (M?.pool ? { id: M.pool[i % M.pool.length], scheme: 'cordon' } : { id: b.pickJet(1, i, rank, false) }); b.slot({ team: 0, player: true, name: 'You', skill: 1, i: 0, ...o.player, lives: M ? 1 : esc ? 3 : 2 }); if (M) (o.squad ?? []).forEach((q, i) => b.slot({ team: 0, ...q, lives: 1, i: i + 1, esc: true, wing: true })); else for (let i = 0; i < esc; i++) b.slot({ team: 0, id: b.pickJet(0, i, Math.max(1, rank), false), skill: 0.68, lives: 3, i: i + 1, esc: true }); for (let i = 0; i < cap + (esc > 3 ? 1 : 0); i++) b.slot({ team: 1, ...foe(i), skill: k, lives: 1, i, cap: true }); for (let i = 0; i < al * 2; i++) { const s = b.slot({ team: 1, ...foe(i + 1), skill: k, lives: 1, i, alert: 1 + Math.floor(i / al) }); s.out = true; s.wait = Infinity; }
  for (const s of b.slots) if (!s.out) b.spawn(s); const p = b.me.plane, n = p.groups.reduce((a, g) => a + (forLand(g.w) ? g.n : 0), 0); p.radarOn = false; b.need = job === 'atom' ? Math.max(1, Math.ceil(goals.length * 0.7)) : job === 'blind' ? Math.min(3, goals.length, Math.max(1, n)) : clamp(Math.floor(n * 0.6), 1, goals.length); N.begin(); b.begin();
}

/** The enemy's watch: radars that notice an aircraft by its size, crews who look up, and fighters sent after it. */
export class Net {
  constructor(b) { Object.assign(this, { b, posts: [], heat: 0, on: false, alarms: 0, quiet: 99, acc: 0, by: null, s: 0, phase: 'in', route: [], leg: 0, sight: 25000, last: new V3(), lostT: -99, eye: 0, eyeT: -9, eyeBy: null, guard: 0, eyes: { day: 0.55, dawn: 0.34, evening: 0.34, night: 0.16 }[b.o.when] ?? 0.34 }); }
  get p() { return this.b.me?.plane; }
  begin() {
    const b = this.b, S = this.S, T = this.T0; this.posts = b.units.filter((u) => u.team === 1 && (u.type === 'radar' || u.type === 'watch')); for (const u of this.posts) u.post = true; const l = hyp(T.x - S.x, T.z - S.z), d = Math.min(27000, l - 5000); this.E = { x: T.x + ((S.x - T.x) / l) * d, z: T.z + ((S.z - T.z) / l) * d, d }; this.chart(this.p.pos, T); this.look(this.p);
  }
  /** Points the aircraft down the first leg. */
  look(p) { this.born = this.b.time; this.eye = 0; this.eyeBy = null; const w = this.route[0]; if (w) p.f.set(p.pos, Math.atan2(w.x - p.pos.x, -(w.z - p.pos.z)), p.f.vel.length()); }

  /** How much of a radar's range is left against something this low. */
  low(p) { return lerp(0.3, 1, smooth(60, 900, p.pos.y - this.b.terrain.surface(p.pos.x, p.pos.z))); }
  /** How far away this radar notices the aircraft at this moment: its size from there, its height, open doors, its own radar. */
  reach(u, p) { const k = u.type === 'watch' ? 1.2 : 1; return Math.min(27000 * k * Math.pow(rcsFrom(p, u.pos) / 5, 0.25) * this.low(p) * (p.radarOn ? 1.2 : 1) * (p.jam ?? 1), 23000 * k); }
  /** The same for the missile crews, who have smaller radars. */
  arm(u, p) { if (!u.k.radar) return Math.min(u.k.sreach ?? u.k.reach, (this.on ? 7000 : 6000) * Math.max(this.eyes, this.on ? 0.4 : 0)); const r = 30000 * Math.pow(rcsFrom(p, u.pos) / 5, 0.25); return Math.min(u.k.sreach, this.on ? Math.max(5000, r) : Math.max(2400, r * 0.85 * this.low(p))); }
  /** How much of a fighter's radar range counts here: at night, against the ground and without a hint from below they find little. */
  hunt(q, p) { const R = (q.spec.radar?.rng ?? 70) * Math.pow(p.spec.rcs / 5, 0.25), k = Math.min(1, 70 / (q.spec.radar?.rng ?? 70)) * (this.on ? 0.42 : 0.32) * lerp(0.36, 1, smooth(100, 1300, p.pos.y - this.b.terrain.surface(p.pos.x, p.pos.z))); return Math.min(k, (this.on ? 17 : 9) / R); }
  /** Distance and half angle within which a fighter would find the aircraft from where it is now. */
  cone(q, p) { const r = q.spec.radar; return { r: Math.max(r ? r.rng * 1000 * Math.pow(rcsFrom(p, q.pos) / 5, 0.25) * (q.cue ?? 1) : 0, 9000 * (Math.sqrt(p.spec.span * p.spec.len) / 14) * this.eyes * 0.8), a: ((r?.gim ?? 50) * Math.PI) / 180 }; }
  /** May this crew shoot? Until the alarm they only react to what they notice themselves. */
  awake(u, p, d) { if (p !== this.p) return true; if (d > this.arm(u, p)) return false; if (!this.on) this.raise(u); return true; }
  /** A fighter has something on its radar or in sight. True if it may act on it. */
  saw(q, t, how) { if (t !== this.p) return true; if (this.on) { this.quiet = 0; this.last.copy(t.pos); return true; } const s = how === 1 ? 0.75 : 0.4; if (s > this.eye || this.b.time - this.eyeT > 0.4) { this.eye = s; this.eyeBy = q; } this.eyeT = this.b.time; return false; }

  step(dt) {
    if ((this.acc += dt) < 0.1) return; const h = this.acc, b = this.b, p = this.p; this.acc = 0; for (const q of b.planes) if (q.team) { q.cue = p ? this.hunt(q, p) : 1; if (q.alive && !q.out) { const tr = b.track[0], s = tr.get(q); if (s) s.t = b.time; else tr.set(q, { t: b.time, how: 2, by: null, t0: b.time }); } }
    this.guard = b.slots.some((q) => q.esc && q.plane?.alive && !q.out) ? 9 : 0; // escorts keep them busy
    if (!p?.alive || p.out) { this.heat = Math.max(0, this.heat - h / 5); if (this.heat <= 0) this.on = false; this.s = 0; return; } let s = 0, by = null; for (const u of this.posts) { u.see = 0; if (u.dead || b.blind) { u.rr = 0; continue; } const d = u.pos.distanceTo(p.pos), r = (u.rr = this.reach(u, p)); if (u.hid && d < r * 1.5) { u.hid = false; b.ev('ear', { u, d }); } if (d > r || b.terrain.blocked(_a.copy(u.pos).setY(u.pos.y + 14), p.pos)) continue; u.see = 1 - d / r; if (u.see >= s) { s = u.see; by = u; } if (this.on) { const tr = b.track[1], q = tr.get(p); if (q) q.t = b.time; else tr.set(p, { t: b.time, how: 2, by: u, t0: b.time }); } }
    if (b.time - this.eyeT < 0.4 && this.eye > s) { s = this.eye; by = this.eyeBy; } else if (b.time - this.eyeT >= 0.4) this.eye = 0; if (b.time - this.born < 6) { s = 0; by = null; } this.s = s; // nobody has you in the first seconds
    if (by) { this.quiet = 0; this.by = by; this.last.copy(p.pos); const was = this.heat; this.heat = Math.min(1, this.heat + h * lerp(0.07, 0.52, s ** 0.8) * lerp(0.8, 1.25, b.skill) * (b.o.mission?.ease ?? 1)); if (was < 0.3 && this.heat >= 0.3 && !this.on) b.ev('sniffed', { by, d: by.pos.distanceTo(p.pos) }); if (this.heat >= 1 && !this.on) this.raise(by); }
    else { this.quiet += h; if (this.on) { if (this.quiet > 20) this.lose(); } else if (this.quiet > 0.7) this.heat = Math.max(0, this.heat - h / 11); }
    const W = this.route, w = W[this.leg]; if (w && this.leg < W.length - 1) { const n = W[this.leg + 1], x = p.pos.x - w.x, z = p.pos.z - w.z; if (hyp(x, z) < 1900 || (n.x - w.x) * x + (n.z - w.z) * z > 0) this.leg++; }
  }
  raise(by) { const b = this.b; this.on = true; this.heat = 1; this.quiet = 0; this.by = by; this.alarms++; if (this.p) this.last.copy(this.p.pos); b.ev('alarm', { by, n: this.alarms }); for (const q of b.planes) if (q.team && q.pilot) q.pilot.shotT = Math.max(q.pilot.shotT, lerp(9, 5, b.skill)); let i = 0; for (const s of b.slots) if (s.alert === this.alarms && s.out && s.wait === Infinity) s.wait = 7 + 3 * i++; }
  /** Nobody has seen anything for a while: the search is called off. */
  lose() { this.on = false; this.heat = 0.4; this.lostT = this.b.time; this.b.track[1].delete(this.p); this.b.ev('evade', {}); }

  /** What the rules have to say: targets, then the way out. */
  rules() {
    const b = this.b, p = this.p, me = b.me; if (this.phase === 'in' && b.done >= b.need) { this.phase = 'out'; if (p?.alive) this.chart(p.pos, this.E); b.ev('exit', { n: b.need }); } if (this.phase === 'out' && !p?.alive) return b.finish(0); if (me.lives <= 0 && me.out) return b.finish(1);
    if (this.phase === 'out' && p?.alive && !p.out && hyp(p.pos.x - this.T0.x, p.pos.z - this.T0.z) > this.E.d - 1200) { b.award(p, 600, 'Got away'); if (!this.alarms) b.award(p, 1500, 'Never seen'); else if (this.alarms === 1) b.award(p, 500, 'Seen only once'); this.ghost = !this.alarms; b.finish(0); }
  }

  /** Highest ground in the first four kilometres. */
  over(S, hd) { let m = 0; for (let d = 0; d < 4000; d += 200) m = Math.max(m, this.b.terrain.surface(S.x + Math.sin(hd) * d, S.z - Math.cos(hd) * d)); return m; }

  /** Where an aircraft begins. */
  place(p, s) {
    const b = this.b, T = b.terrain, R = b.R, S = this.S, up = (x, z, y, a) => _a.set(x, Math.max(T.surface(x, z) + a, y), z), hd = Math.atan2(this.T0.x - S.x, -(this.T0.z - S.z)), c = Math.cos(hd), n = Math.sin(hd);
    if (s.player) { const lo = p.spec.rcs > 0.5; p.f.set(up(S.x, S.z, lo ? this.over(S, hd) + 260 : 8500, 260), hd, Math.min(0.86, p.spec.vsl * 0.92) * (lo ? 330 : 305)); if (this.p && this.route.length) { this.chart(S, this.phase === 'out' ? this.E : this.T0); this.heat = 0; this.on = false; this.look(p); let i = 0; for (const e of b.slots) if (e.esc && e.out && e.lives > 0) e.wait = 0.4 + 0.3 * i++; } p.radarOn = false; }
    else if (s.esc) { const i = s.i - 1, w = (i % 2 ? 1 : -1) * (700 + Math.floor(i / 2) * 800); p.f.set(up(S.x + c * w + n * 300, S.z + n * w - c * 300, 3800 + i * 200, 1500), hd, 250); }
    else if (s.alert) { const B = b.terrain.bases[1], a = R() * 6.28; p.f.set(up(B.x + Math.cos(a) * 900, B.z + Math.sin(a) * 900, B.y + 800, 700), hd + Math.PI, 235); }
    else { const w = this.way(p, _b), h = R() * 6.28; p.f.set(up(w.x, w.z, w.y, 1200), h, 235); }
  }
  /** Where computer pilots go when they have nobody to chase. */
  way(p, out) {
    const b = this.b, R = b.R, q = this.p; if (p.team === 0) { if (!q) return out.set(this.T0.x, 4000, this.T0.z); const v = q.f.vel, l = v.length() || 1; return out.set(q.pos.x + (v.x / l) * 5000 + (R() - 0.5) * 5000, clamp(q.pos.y + 900, 2500, 8000), q.pos.z + (v.z / l) * 5000 + (R() - 0.5) * 5000); }
    if (this.on || b.time - this.lostT < 45) { const L = this.last, w = this.on ? 5000 : 14000; return out.set(L.x + (R() - 0.5) * w, clamp(L.y + (R() - 0.5) * 2500, 1500, 9500), L.z + (R() - 0.5) * w); } const a = R() * 6.28, r = lerp(4000, 13000, R()); return out.set(lerp(this.T0.x, this.S.x, 0.27) + Math.cos(a) * r, lerp(4500, 8200, R()), lerp(this.T0.z, this.S.z, 0.27) + Math.sin(a) * r);
  }

  /** Draws the quietest way from here to there on the chart: short, but far more afraid of radar than of a detour. */
  chart(A, B) {
    const b = this.b, n = 66, span = 80000, c = span / n, x0 = b.mid.x - span / 2, z0 = b.mid.z - span / 2, p = this.p, rcs = p.spec.rcs, big = rcs > 0.5, q = Math.pow((rcs * (big ? 4 : 3.2)) / 5, 0.25), lo = big ? 0.42 : 1, posts = this.posts.filter((u) => !u.dead && !u.hid).map((u) => [u.pos.x, u.pos.z, Math.min(27000 * q * lo, 23000) * 1.12, big ? 1.5 : 4]), sams = b.units.filter((u) => u.team === 1 && !u.dead && u.k.radar && u.k.sam && !u.hid).map((u) => [u.pos.x, u.pos.z, Math.min(u.k.sreach, Math.max(2600, 26000 * q * lo)) * 1.1, big ? 3.5 : 7]), Z = [...posts, ...sams];
    // someone who flies low is safe behind a hill
    const T = b.terrain, risk = (x, z) => { let s = 0; for (const [a, e, r, w] of Z) { const d = hyp(a - x, e - z); if (d < r && !(big && d > 1500 && T.blocked(_a.set(a, T.surface(a, e) + 14, e), _b.set(x, T.surface(x, z) + 170, z)))) s += w * (0.5 + 1.5 * (1 - d / r)); } return 1 + s; }, cost = new Float32Array(n * n), known = (x, z) => cost[clamp(Math.floor((z - z0) / c), 0, n - 1) * n + clamp(Math.floor((x - x0) / c), 0, n - 1)], G = new Float64Array(n * n).fill(1e9), from = new Int32Array(n * n).fill(-1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cost[j * n + i] = risk(x0 + (i + 0.5) * c, z0 + (j + 0.5) * c);
    const cell = (P) => clamp(Math.floor((P.z - z0) / c), 0, n - 1) * n + clamp(Math.floor((P.x - x0) / c), 0, n - 1), s = cell(A), t = cell(B), H = [[0, s]]; G[s] = 0;
    const push = (e) => { let i = H.length; H.push(e); while (i) { const u = (i - 1) >> 1; if (H[u][0] <= H[i][0]) break; [H[u], H[i]] = [H[i], H[u]]; i = u; } }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { let m = i; for (const v of [i * 2 + 1, i * 2 + 2]) if (v < H.length && H[v][0] < H[m][0]) m = v; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return r; };
    while (H.length) { const [g, i] = pop(); if (i === t) break; if (g > G[i]) continue; const x = i % n, z = (i / n) | 0; for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = z + dz; if ((!dx && !dz) || X < 0 || Y < 0 || X >= n || Y >= n) continue; const j = Y * n + X, v = g + hyp(dx, dz) * (cost[i] + cost[j]) * 0.5; if (v < G[j]) { G[j] = v; from[j] = i; push([v, j]); } } }
    const P = []; for (let i = t; i >= 0 && P.length < 400; i = from[i]) P.push({ x: x0 + ((i % n) + 0.5) * c, z: z0 + (((i / n) | 0) + 0.5) * c }); P.reverse(); P[0] = { x: A.x, z: A.z }; if (P.length < 2) P.push({}); P[P.length - 1] = { x: B.x, z: B.z };
    // straighten it: keep only the points where the line would cost more
    const line = (u, v) => { const l = hyp(v.x - u.x, v.z - u.z), k = Math.max(1, Math.ceil(l / 700)); let s2 = 0; for (let i = 0; i <= k; i++) s2 += known(lerp(u.x, v.x, i / k), lerp(u.z, v.z, i / k)); return (s2 / (k + 1)) * l; }, W = []; let i = 0; while (i < P.length - 1) { let j = i + 1, sum = line(P[i], P[j]), best = j; for (let q2 = j; q2 < P.length - 1; q2++) { sum += line(P[q2], P[q2 + 1]); if (line(P[i], P[q2 + 1]) <= sum * 1.03 + 300) best = q2 + 1; } W.push(P[best]); i = best; } this.route = W; this.leg = 0; return W;
  }
}
