// Carrier command: the player is the captain. The ship steers, launches, takes
// back, refuels and rearms her aircraft; each flight of two gets an order and
// keeps to it, coming home for fuel and weapons by itself. The captain can also
// climb into any aircraft that is up and fly it.
import { AIRCRAFT } from '../data/aircraft.js';
import { WEAPONS } from '../data/weapons.js';
import { carrierFor, FLEETS } from '../data/ships.js';
import { clamp, wrapPi } from '../lib/util.js';
import { ridge } from './navy.js';
import { Hoverer, Lander, starts, toShip } from './deck.js';
import { Pilot } from './pilot.js';

/** What sails with each carrier, flight by flight. */
export const WINGS = { cvn: ['f14d', 'fa18e', 'fa18e', 'fa18e', 'f14d'], lha: ['f35b', 'f35b', 'f35b', 'f35b'], kuz: ['su33', 'su33', 'su33', 'su33', 'su33'], cdg: ['rafale', 'rafale', 'superetendard', 'rafale'], qe: ['seaharrier', 'seaharrier', 'seaharrier', 'seaharrier', 'seaharrier'], inv: ['seaharrier', 'seaharrier', 'seaharrier', 'seaharrier'] };
/** Loadouts against aircraft and against ships, by number. An aircraft without one of the two does not get that kind of order. */
export const FITS = { f14d: { air: 0 }, fa18e: { air: 0, sea: 1 }, f35b: { air: 0, sea: 4 }, su33: { air: 0, sea: 3 }, rafale: { air: 0, sea: 3 }, superetendard: { sea: 3 }, seaharrier: { air: 0, sea: 5 } };
/** Seconds: weapons changed, refuelled and rearmed after a landing, most a repair can add, another aircraft brought up, time in the air on one load of fuel. */
export const WORK = { fit: 22, turn: 26, mend: 60, spare: 80, fuel: 600 };
/** While somebody is landing, only the take-off places clear of the angled deck are used. */
const CLEAR = { cvn: 2, cdg: 1, kuz: 2 };
/** How strong a carrier's wing is. Smaller ones meet smaller raids, fewer targets and gunners who miss more. */
export const SIZE = { cvn: 0.8, kuz: 0.75, cdg: 0.65, lha: 0.6, qe: 0.5, inv: 0.45 };
const TURN = 0.026, hyp = Math.hypot;

export class Captain {
  constructor(b, F) {
    Object.assign(this, { b, ship: b.fleets[0].flag, k: F.carrier, flights: [], fly: null, wait: 0, gap: 0, landT: -99, lands: [], want: b.fleets[0].flag.ry, pace: 1, decoys: 3, spare: WINGS[F.carrier].length + 1, chaffT: -99, raidT: 70, seen: 0, sail: null, log: { up: 0, home: 0, lost: 0, down: 0, sunk: 0 }, foes: 0 });
    this.seat = b.slot({ team: 0, player: true, name: 'You', lives: 9999, skill: 1, i: 0, id: WINGS[F.carrier][0], load: 0 }); const p = b.spawn(this.seat, true); b.planes.splice(b.planes.indexOf(p), 1); p.out = true; this.seat.out = true; this.seat.wait = 0;
    WINGS[F.carrier].forEach((id, n) => { const f = { n, id, fit: FITS[id].air === undefined || (FITS[id].sea !== undefined && n > 1 && n < 4) ? 'sea' : 'air', order: null, jets: [] }; for (let i = 0; i < 2; i++) { const j = { f, i, st: 'ready', t: 0, all: 0, air: 0, hp: 1, back: false, s: null }; j.s = b.slot({ team: 0, id, load: 0, skill: clamp(0.76 + (b.R() - 0.5) * 0.16), scheme: n % 3, lives: 0, i: n * 2 + i + 1, deck: true, out: true, jet: j }); j.fit = f.fit; f.jets.push(j); } f.name = f.jets[0].s.name.replace(/ \d$/, ''); this.flights.push(f); });
    b.on((e, d) => this.hear(e, d));
  }
  /** How large a raid is, compared with those on a whole fleet with fighters all around it: the smaller the ship, the smaller. */
  get size() { return (SIZE[this.k] ?? 0.6) * (0.8 + this.b.skill * 0.45); }
  get luck() { return Math.max(0.42, 1.5 * (SIZE[this.k] ?? 0.6) - 0.3); }
  get turning() { return Math.abs(wrapPi(this.want - this.ship.ry)) > 0.03; }
  get busy() { return this.lands.length > 0; }
  news(k, o = {}) { this.b.ev('wing', { k, ...o }); }
  jetOf(p) { return p?.slot?.jet ?? null; }

  // ---- what the captain can do ----------------------------------------------------------------
  /** Can this flight do that at all? */
  can(f, k) { return FITS[f.id][k === 'hit' ? 'sea' : 'air'] !== undefined; }
  alive(f) { return f.jets.filter((j) => j.st !== 'lost'); }
  /** o: {k: 'cap', x, z} patrol there, {k: 'hit', u} sink a ship, {k: 'go', t} after an aircraft, {k: 'home'}. Returns what happens next, in words, or null if it cannot be done. */
  order(f, o) {
    const l = this.alive(f); if (!l.length) return null; const up = l.filter((j) => j.st === 'up' || j.st === 'cat'); if (o.k === 'home') { f.order = null; for (const j of up) this.recall(j); return up.length ? 'coming home' : 'staying on board'; } if (!this.can(f, o.k)) return null; const need = o.k === 'hit' ? 'sea' : 'air', armed = (j) => { const p = j.s.plane; return need === 'sea' ? p.groups.some((g) => g.n > 0 && g.w.sea) : p.groups.some((g) => g.n > 0 && g.w.kind === 'aam') || p.gun.ammo > 60; };
    f.order = o; f.need = need; let bare = 0; for (const j of up) { if (j.st === 'up' && !armed(j)) { this.recall(j); bare++; } else if (j.st === 'up' && !(j.air > WORK.fuel * 0.85)) { j.back = false; if (!j.s.plane.lander) this.brief(j); } } let change = 0; for (const j of l) if (j.st === 'ready' || j.st === 'work') change += this.fit(j, need); return bare === up.length && bare ? 'coming back for other weapons first' : up.length ? (bare ? 'on the way, one comes back for weapons' : 'on the way') : change ? 'changing weapons, then off' : 'getting ready to launch';
  }
  /** Hangs on what the next order needs. */
  fit(j, need) { if (j.fit === need) return 0; j.fit = need; j.f.fit = need; j.st = 'work'; j.t = Math.max(j.t, 0) + WORK.fit; j.all = j.t; j.what = 'Changing weapons'; return 1; }
  /** The marked ship that is easiest to get at: near, and on this side of their fleet. */
  prey() { const h = this.ship.pos; return this.b.goal.filter((u) => !u.dead).sort((x, y) => x.pos.distanceTo(h) - y.pos.distanceTo(h))[0] ?? null; }
  /** The attacker nearest to the ship that anybody can see. */
  threat() { const h = this.ship.pos, b = this.b, tr = b.track[0], l = b.planes.filter((p) => p.team === 1 && p.alive && !p.out && tr.has(p) && b.time - tr.get(p).t < 6), key = (p) => p.pos.distanceTo(h) * (p.slot?.raid ? (p.slot.raid.st ? 0.5 : 0.7) : 1); return l.sort((x, y) => key(x) - key(y))[0] ?? null; }
  /** Somewhere sensible to wait for them: between the fleets, each flight in its own corner. */
  post(f) { const b = this.b, h = this.ship.pos, a = Math.atan2(b.front[0].x, b.front[0].z) + ((f.n % 3) - 1) * 0.55; return { k: 'cap', x: h.x + Math.sin(a) * 13000, z: h.z + Math.cos(a) * 13000 }; }
  recall(j) { j.back = true; const P = j.s.plane?.pilot; if (P) { P.gt = null; P.way = null; } }
  brief(j) { const P = j.s.plane?.pilot; if (P) { P.gt = null; P.way = null; P.out = 0; P.diving = false; } }
  /** Steers the whole fleet towards a place. False where the water is too shallow. */
  course(x, z) { const p = this.ship.pos, ry = Math.atan2(-(x - p.x), -(z - p.z)); if (!this.deep(ry, Math.min(2600, hyp(x - p.x, z - p.z)))) return false; this.want = ry; this.sail = { x, z }; return true; }
  speed(k) { this.pace = clamp(k, 0.25, 1); }
  deep(ry, far) { const p = this.ship.pos, T = this.b.terrain; for (let d = 300; d <= far; d += 230) if (T.base(p.x - Math.sin(ry) * d, p.z - Math.cos(ry) * d) > -9) return false; return true; }
  /** Anti-ship missiles left in the fleet, and a salvo from the two ships best placed. */
  get tubes() { return this.b.fleets[0].ships.reduce((a, u) => a + (u.dead ? 0 : u.asm), 0); }
  fire(t) { const l = this.b.fleets[0].ships.filter((u) => !u.dead && u.asm > 0 && !u.volley && this.reaches(u, t)).sort((a, b) => b.asm - a.asm || a.pos.distanceTo(t.pos) - b.pos.distanceTo(t.pos)).slice(0, 2); let n = 0; for (const u of l) { const c = Math.min(3, u.asm); if (u.salvo(t, c)) n += c; } if (n) this.b.ev('salvo', { u: l[0], t, team: 0 }); return n; }
  reaches(u, t) { return u.pos.distanceTo(t.pos) < Math.min(50, WEAPONS[u.k.asm?.[0]]?.max ?? 50) * 820 && this.open(u, t); }
  /** Is there only water, or low land, between two ships or aircraft and ship? */
  open(a, t) { return ridge(this.b.terrain, a.pos.x, a.pos.z, t.pos.x, t.pos.z) < 4; }
  /** A cloud of decoys round the ship: most missiles that are close follow it instead. */
  chaff() { const b = this.b; if (this.decoys <= 0 || b.time - this.chaffT < 6) return -1; this.decoys--; this.chaffT = b.time; let n = 0; b.ev('cloud', { u: this.ship }); for (const m of [...b.shots.missiles]) { if (m.team !== 1 || !m.w.sea || m.pos.distanceTo(this.ship.pos) > 7500 || b.R() > 0.7) continue; m.end(true); n++; b.ev('intercept', { u: this.ship, m, how: 'decoy' }); } return n; }

  // ---- in the aircraft and back -------------------------------------------------------------------
  /** Can the captain take this aircraft over? */
  mine(j) { const p = j?.s.plane; return !this.fly && !this.b.over && !!p && p.alive && !p.out && ((j.st === 'up' && !(p.lander && p.f.agl < 60) && !p.rail) || (j.st === 'cat' && p.rail?.phase === 'ready')); }
  take(j) {
    if (!this.mine(j)) return null; const b = this.b, c = this.seat, s = j.s, p = s.plane; c.player = false; s.player = true; s.lives = 99; s.score = c.score; s.stats = p.stats = c.stats; p.score = s.score; p.player = true; p.pilot = null; p.lander = null; p.tgtOf = p.aimAt = null; Object.assign(p.trig, { gun: false, fire: false, flare: false, chaff: false }); if (p.f.aid && !p.spec.vtol) p.f.aid = null; this.fly = j; j.back = false; b.ev('takeover', { s, p, from: s.name, old: c }); return p;
  }
  /** Standing on the deck after a flight? */
  down(j) { const p = j.s.plane; return p.f.onGround && !!p.f.deck && j.air > 15 && (!p.rail || p.rail.kind === 'trap'); }
  /** Back to the bridge; the pilot flies on. */
  leave() {
    const j = this.fly; if (!j) return; const b = this.b, c = this.seat, s = j.s, p = s.plane; this.fly = null; s.player = false; c.player = true; c.score = s.score; s.score = 0; s.ready = false; s.wait = 0; s.lives = 1; s.stats = p.stats = { ...Object.fromEntries(Object.keys(c.stats).map((k) => [k, typeof c.stats[k] === 'number' ? 0 : c.stats[k]])) }; p.player = false; if (p.alive && !p.out) { p.pilot = new Pilot(p, b, s.skill); p.pilot.striker = j.fit === 'sea'; p.ap = null; p.f.gearT = p.f.onGround ? 1 : 0; if (this.down(j)) this.stow(j); } b.ev('bridge', { p });
  }

  // ---- every step ------------------------------------------------------------------------------------
  step(dt) {
    const b = this.b, u = this.ship; if (u.dead) { if (this.fly) this.leave(); return; } const f = this.fly, s = f?.s; this.fell = f && !s.plane.alive ? (this.fell ?? 0) + dt : 0; if (this.fell > 4.5 || (f && s.out)) this.leave(); this.steer(dt); this.gap -= dt; if ((this.seen -= dt) <= 0) { this.seen = 0.5; this.radar(); }
    for (const q of this.flights) { this.check(q); for (const j of q.jets) this.jet(j, dt); } this.lands = this.lands.filter((j) => j.st === 'up' && j.s.plane?.lander); this.launch(); this.approach(); if (!b.over && (this.raidT -= dt) <= 0) this.raid();
  }
  /** Is there still something to do for an order? */
  check(f) {
    const o = f.order, b = this.b; if (!o) return; if (o.k === 'hit' && o.u.dead) { f.order = null; for (const j of f.jets) if (j.st === 'up') this.recall(j); this.news('done', { f, u: o.u }); return; } if (o.k !== 'go' || (o.t.alive && !o.t.out)) { if (o.t) { o.x = o.t.pos.x; o.z = o.t.pos.z; } return; }
    const w = o.t.slot?.raid?.w, l = b.planes.filter((p) => p.team === 1 && p.alive && !p.out && (w !== undefined ? p.slot?.raid?.w === w : hyp(p.pos.x - o.x, p.pos.z - o.z) < 9000)); if (l.length) { o.t = l.reduce((a, p) => (hyp(p.pos.x - o.x, p.pos.z - o.z) < hyp(a.pos.x - o.x, a.pos.z - o.z) ? p : a)); return; } const h = this.ship.pos, d = hyp(o.x - h.x, o.z - h.z) || 1, k = Math.min(1, 14000 / d); f.order = { k: 'cap', x: h.x + (o.x - h.x) * k, z: h.z + (o.z - h.z) * k };
  }
  jet(j, dt) {
    if (j.st === 'work') { if ((j.t -= dt) <= 0) { j.st = 'ready'; j.t = 0; j.hp = 1; j.what = ''; if (!j.f.order && j.f.jets.every((q) => q.st !== 'work')) this.news('ready', { f: j.f }); } return; } if (j.st !== 'cat' && j.st !== 'up') return; const p = j.s.plane, b = this.b;
    if (!p.alive || p.out) { if (this.fly === j) return; this.log.lost++; j.landing = j.air = 0; j.back = false; if (this.spare > 0) { this.spare--; j.st = 'work'; j.t = j.all = WORK.spare; j.what = 'Another aircraft from below'; j.hp = 1; j.fit = j.f.order ? j.f.need : j.fit; } else j.st = 'lost'; this.news('lost', { f: j.f, j, more: j.st !== 'lost' }); return; } if (j.st === 'cat') { if (p.rail) return; j.st = 'up'; this.log.up++; } j.air += dt; const L = p.lander; if (this.fly === j) { this.still = this.down(j) && (p.rail ? p.rail.phase === 'stop' : (p.f.gspeed ?? 0) < 1.5) ? (this.still ?? 0) + dt : 0; if (this.still > 2.2) this.leave(); return; }
    if (!j.back && j.air > WORK.fuel * 0.88) { this.recall(j); this.news('fuel', { f: j.f, j }); } if (!L) return; j.landing = (j.landing ?? 0) + dt; if ((p.rail?.kind === 'trap' && p.rail.phase === 'stop' && p.rail.pt > 2.6) || L.phase === 'done' || (j.landing > 300 && p.pos.distanceTo(this.ship.pos) < 2500)) this.stow(j); void b;
  }
  /** Down the lift: fuel, weapons, and mending what is broken. */
  stow(j) { const p = j.s.plane, hurt = 1 - clamp(p.hp / p.maxHp); p.lander = null; p.out = true; this.b.gone(p); j.s.wait = 0; j.s.lives = 0; j.st = 'work'; j.hp = 1 - hurt; j.what = hurt > 0.25 ? 'Under repair' : 'Fuel and weapons'; j.t = j.all = WORK.turn + hurt * WORK.mend; j.air = 0; j.landing = 0; j.back = false; j.fit = j.f.order ? j.f.need : j.fit; j.f.fit = j.fit ?? j.f.fit; this.log.home++; this.earn(30, 'Aircraft brought home'); this.news('home', { f: j.f, j }); }

  /** One after another onto the catapults, never while the ship turns. */
  launch() {
    const b = this.b, u = this.ship; this.held = null; const q = this.flights.filter((f) => f.order).flatMap((f) => f.jets.filter((j) => j.st === 'ready')); if (!q.length) return; if (this.turning) { this.held = 'turn'; return; } if (this.gap > 0) return; const j = q[0], id = j.f.id, near = this.lands.some((l) => l.s.plane.lander.phase !== 'out' && l.s.plane.pos.distanceTo(u.pos) < 2600), vt = AIRCRAFT[id].vtol; if (vt && (near || b.planes.some((p) => p.rail?.u === u || (p.f.deck === u && p.f.onGround)))) { this.held = 'deck'; return; }
    const at = starts({ spec: AIRCRAFT[id], b }, u).filter(([, i]) => !near || i < (CLEAR[this.k] ?? 9)); if (!at.length) { this.held = 'deck'; return; } const s = j.s; j.fit = j.f.need; s.load = FITS[id][j.fit] ?? 0; s.striker = j.fit === 'sea'; s.lives = 1; s.stats = null; s.score = 0; s.kills = 0; const p = b.spawn(s); if (p.rail) p.rail.wait = 2.2; j.st = p.rail ? 'cat' : 'up'; j.air = 0; j.back = false; j.landing = 0; this.gap = vt ? 7 : 3.4; if (!j.i || !this.alive(j.f).some((o) => o !== j && o.st !== 'ready' && o.st !== 'work')) this.news('launch', { f: j.f });
  }
  /** Calls the next one in to land, some way behind the last. */
  approach() {
    const b = this.b, u = this.ship; if (b.time - this.landT < (u.D.land ? 24 : 34) || this.lands.length > 3) return; let n = null, d0 = 12000; for (const f of this.flights) for (const j of f.jets) { const p = j.s.plane; if (j.st !== 'up' || !j.back || p.lander || this.fly === j) continue; const d = p.pos.distanceTo(u.pos); if (d < d0) { d0 = d; n = j; } } if (!n) return; const p = n.s.plane; p.unlock?.('off'); p.lander = p.spec.vtol ? new Hoverer(p, u) : new Lander(p, u); if (p.spec.vtol) { const used = this.lands.map((l) => l.s.plane.lander.spot), l = u.D.spots.filter((s) => Math.abs(s[1]) < u.D.L * 0.36 && !used.includes(s)); if (used.includes(p.lander.spot) && l.length) p.lander.spot = l[0]; } p.f.nozT = 0; this.lands.push(n); this.landT = b.time;
  }
  steer(dt) {
    const u = this.ship, F = this.b.fleets[0], e = wrapPi(this.want - u.ry), d = clamp(e, -TURN * dt, TURN * dt); if ((this.look = (this.look ?? 0) - dt) < 0) { this.look = 2; if (!this.deep(Math.abs(e) < 0.4 ? u.ry : this.want, 1500)) { let best = null; for (let a = 0.35; a < 3.2 && best === null; a += 0.35) for (const s of [1, -1]) if (this.deep(u.ry + a * s, 5200)) { best = u.ry + a * s; break; } if (best !== null && Math.abs(wrapPi(best - this.want)) > 0.05) { this.want = best; this.sail = null; this.news('shoal'); } } }
    const hp = u.hp / u.k.hp; if (hp < (this.hp0 ?? 1) - 0.002) this.hitT = this.b.time; this.hp0 = hp; if (hp > 0 && hp < 0.96 && this.b.time - (this.hitT ?? -99) > 20) this.hp0 = (u.hp += u.k.hp * 0.0006 * dt) / u.k.hp; // damage control
    if (this.sail && hyp(this.sail.x - u.pos.x, this.sail.z - u.pos.z) < 900) this.sail = null; for (const q of F.ships) if (!q.dead) { q.ry += d; q.speed = 13.5 * this.pace; }
  }
  /** What the ships' radars see joins what the pilots see: far away up high, close by down low. */
  radar() { const b = this.b, tr = b.track[0]; if (b.blind) return; for (const t of b.planes) { if (t.team !== 1 || !t.alive || t.out) continue; const r = Math.min(60000, 4120 * (Math.sqrt(Math.max(t.pos.y, 4)) + 5.6)) * Math.min(1, (t.spec.rcs / 3) ** 0.25); const u = b.fleets[0].ships.find((q) => !q.dead && q.k.radar && q.pos.distanceTo(t.pos) < r); if (!u) continue; const s = tr.get(t); if (s) s.t = b.time; else tr.set(t, { t: b.time, how: 2, by: u, t0: b.time }); } }
  /** The next attack on the fleet: smaller and rarer once their carrier is gone. */
  raid() { const b = this.b, F = b.fleets[1].flag, on = F && !F.dead; if (b.wave) this.decoys = Math.min(3, this.decoys + 1); b.wave++; const w = b.wave; b.wave = on ? w : Math.max(1, w >> 1); this.send(b, w); b.wave = w; this.raidT = (on ? 175 : 240) - b.skill * 50 + b.R() * 30; }

  // ---- what the pilots ask --------------------------------------------------------------------------------
  back(p) { return !!p.slot?.jet?.back; }
  /** Is this enemy any of their business? */
  near(p, t) { const j = p.slot.jet, o = j.f.order, d = p.pos.distanceTo(t.pos); if (j.back) return false; if (!o) return d < 9000; if (o.k === 'hit') return d < 6500 || (t.tgtOf === p && d < 11000); if (o.k === 'go') return t === o.t || d < 7000 || t.pos.distanceTo(o.t.pos) < 7000; return d < 9000 || hyp(t.pos.x - o.x, t.pos.z - o.z) < 19000; }
  may(p, u) { const o = p.slot.jet.f.order; return !p.slot.jet.back && o?.k === 'hit' && o.u === u; }
  way(p, out) { const j = p.slot.jet, o = j.f.order, h = this.ship.pos, i = j.f.n * 2 + j.i; if (!o || j.back) return out.set(h.x, 1200, h.z); if (o.k === 'cap') { const a = this.b.time / 26 + i * 3.1; return out.set(o.x + Math.sin(a) * 4200, 5200 + (i % 3) * 500, o.z + Math.cos(a) * 4200); } const q = o.k === 'hit' ? o.u : o.t; return out.set(q.pos.x, o.k === 'hit' ? 3200 : Math.max(3500, q.pos.y + 700), q.pos.z); }
  /** Home, and round the ship until it is their turn to land. */
  homeward(P) { const p = P.p, f = p.f, h = this.ship.pos, dx = h.x - f.pos.x, dz = h.z - f.pos.z, d = hyp(dx, dz) || 1, i = p.slot.jet.f.n * 2 + p.slot.jet.i, y = 900 + i * 170; P.mode = 'home'; p.tgtOf = null; p.trig.fire = false; const k = d < 7500 ? 1 : 0, r = k ? clamp((d - 5200) / 2500, -1, 1) : 1; P.dir.set((dx / d) * (k ? r : 1) - (k * dz) / d, clamp((y - f.pos.y) / 5000 - f.vel.y / 500, -0.24, 0.24), (dz / d) * (k ? r : 1) + (k * dx) / d).normalize(); P.thr = k ? (f.speed > 190 ? 0.55 : 0.85) : f.mach > 0.9 ? 0.85 : 1; P.g = 3; }

  // ---- points --------------------------------------------------------------------------------------------------
  earn(n, why, o = {}) { const s = this.b.me; s.score += n; if (s.plane) s.plane.score = s.score; this.b.ev('award', { pts: n, why, ...o }); }
  hear(e, d) {
    if (e === 'kill') { if (d.p.team === 1 && d.by?.kind === 'plane' && d.by.team === 0) { this.log.down++; if (!d.by.player) this.earn(140, 'Shot down by your pilots'); } }
    else if (e === 'unitdead' && d.u.vessel && d.u.team === 1) { this.log.sunk++; if (!d.by?.player) this.earn(Math.round(d.u.pts * 0.6), 'Ships sunk'); }
  }
}
/** The carrier that sails: the one from the fleet page, or the first of her country. */
export const flagOf = (nation, fleet) => { const l = FLEETS[nation].carriers, c = fleet?.carrier; return l.includes(c) && WINGS[c].every((id) => carrierFor(AIRCRAFT[id], c) === c || c === 'qe' || c === 'inv') ? c : l[0]; };
export { toShip };
