// A battle: two teams, their aircraft and ground forces, scoring and rules.
// Runs at a fixed 60 steps a second with no graphics, and reports what happens
// through events that the picture, sound and HUD listen to.
import * as THREE from 'three';
import { AIRCRAFT, NATIONS } from '../data/aircraft.js';
import { WEAPONS, fireball, reachOf } from '../data/weapons.js';
import { ZONES } from '../data/zones.js';
import { clamp, lerp, rng, smooth } from '../lib/util.js';
import { Plane, shapeOf } from './plane.js';
import { Pilot } from './pilot.js';
import { Shots } from './shots.js';
import { Ground, board, hullDist, stand, starts } from './deck.js';
import { lane, wayIn } from './approach.js';
import { Unit, defendBase, placeFleet, placeSite } from './ground.js';
import { MISSIONS, findSea, fleetHurt, navyRules } from './navy.js';
import { Tower, lineUp, refit, turnTime } from './field.js';
import { covert } from './stealth.js';
import { Flair, waveRules, waves } from './flair.js';
import { Mission, crowd } from './mission.js';
import { eyeRange, irRange as irR, radarSees, tailCos } from './sensors.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _p = new V3(); export const DT = 1 / 60;
/** Falling speed in m/s at which a bunker buster goes in to its full depth: about 1800 m of drop. */
export const DROP = 165;

// Radio names are invented; two words so they never read as a real unit.
const CALL = { us: ['Copper', 'Juniper', 'Maverly', 'Saddle', 'Bramble', 'Tacoma', 'Ridge', 'Cobbler'], ru: ['Volna', 'Granit', 'Sokolik', 'Beryoza', 'Iskra', 'Kedr', 'Sapsan', 'Ladoga'], eu: ['Lantern', 'Mistral', 'Harrow', 'Falun', 'Corvin', 'Tempo', 'Bastion', 'Lynx'] };

export const MODES = {
  battle: { name: 'Team battle', blurb: 'Two full squadrons and their ground forces. Drain the other side’s reserves.', time: 900 },
  strike: { name: 'Strike', blurb: 'Destroy a defended target area while fighters come up to stop you.', time: 780 },
  waves: { name: 'Waves', blurb: 'You and one wingman against attackers that never stop. How many waves can you beat with three jets?', time: 0 },
  duel: { name: 'Duel', blurb: 'One against one. Weapons stay safe until you pass each other. First to three wins.', time: 1500 },
  school: { name: 'Carrier school', blurb: 'Off the deck, round the circuit and back onto a wire. Every landing is graded.', time: 0, naval: 1 },
  fleet: { name: 'Fleet battle', blurb: 'Two whole fleets meet. Sink their ships and keep your own carrier afloat.', time: 1080, naval: 1 },
  command: { name: 'Carrier command', blurb: 'You are the captain. Steer the ship, send flights off the deck, and fly any of them yourself.', time: 1500, naval: 1, captain: 1 },
  guard: { name: 'Fleet defence', blurb: 'Waves of attackers bring anti-ship missiles. Stop them before they let go.', time: 1200, naval: 1 },
  hunt: { name: 'Sea strike', blurb: 'Launch, slip past the escorts and sink the marked ships.', time: 960, naval: 1 },
  stealth: { name: 'Stealth strike', blurb: 'Slip through a net of radars, crack a target deep inside and get out unseen.', time: 1500, covert: 1 },
  free: { name: 'Free flight', blurb: 'Any jet, any place, endless weapons and practice targets.', time: 0 },
  mission: { name: 'Mission', blurb: '', time: 0, camp: 1 }, // written down in o.mission; the campaign sends these
};

/** Who answers for an explosion: the aircraft that let go of it, or whoever called for it. */
const author = (own) => (own?.kind === 'plane' ? own : own?.owner ?? null);

export class Battle {
  /** o: {mode, terrain, clouds, player:{id,load,scheme,ups}, nation, size, skill, seed, rank, foe:{id}, start} */
  constructor(o) {
    Object.assign(this, { o, mode: o.mode ?? 'battle', terrain: o.terrain, clouds: o.clouds, skill: o.skill ?? 0.5, time: 0, planes: [], units: [], sites: [], slots: [], over: null, track: [new Map(), new Map()], ears: [], feed: [], acc: 0, wrecks: 0, nukes: [], dark: 0 }); o.terrain.uncut?.(); this.dry = o.terrain.map?.tree === 'scrub'; this.R = rng(o.seed ?? 1); this.shots = new Shots(this); this.nations = [o.nation ?? 'us', o.enemy ?? 'ru']; this.tickets = [100, 100]; this.start = [100, 100]; this.scanT = 0; this.dir = []; this.ground = new Ground(this); this.naval = !!(MODES[this.mode].naval || o.mission?.naval); const bs = (this.bases = (this.naval && findSea(o.terrain, this.R, this.mode === 'command' ? 42000 : this.mode === 'fleet' ? 34000 : 30000, this.mode === 'command')) || o.terrain.bases); this.front = [0, 1].map((t) => { const a = bs[t], b = bs[1 - t], l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l, l, h: Math.atan2(b.x - a.x, -(b.z - a.z)) }; }); this.mid = { x: (bs[0].x + bs[1].x) / 2, z: (bs[0].z + bs[1].z) / 2 }; this.limit = MODES[this.mode].time; this.endless = this.mode === 'free'; this.rank = AIRCRAFT[o.player.id].rank; this.flair = new Flair(this); this.tower = new Tower(this); if (this.naval && MISSIONS[this.mode]) MISSIONS[this.mode](this); else this[`make_${this.mode}`](); this.flair.begin(); this.ease(o.help);
  }
  /**
   * How hard the enemy goes at the player, by their skill and by how much help the player wants (0 to 2).
   * In the campaign the difficulty says so instead (o.care).
   * most: how many go for the player at once; at, gap: missiles in the air at a time, and seconds between
   * them; dmg: what a hit costs; one: the most that one missile, or one burst, may take away.
   */
  ease(help = 0) {
    help = this.o.care ?? help; const k = this.skill, s = (help / 2) * (1 - smooth(0.55, 1, k) * 0.8), on = help > 0 && k < 0.85, net = this.mode === 'stealth';
    this.care = { most: !on ? 99 : k < 0.35 ? 1 : k < 0.6 ? 2 : 3, gap: net ? 0 : s * lerp(18, 5, k), at: help && k < 0.6 ? 1 : 2, dmg: 1 - s * lerp(0.6, 0.3, k), one: on ? lerp(0.3, 0.9, smooth(0.1, 0.85, k)) / (help / 2) ** 0.6 : 9, t: -9, sum: 0 };
    if (on && !net && this.time < 3) this.careT = this.time + s * lerp(50, 22, k); if (!this.mission) this.dmgScale = help ? (p, by, d) => this.soften(p, by, d) : undefined;
  }
  /** What part of a hit the player feels. */
  soften(p, by, d) { const c = this.care; if (!p.player || !by || by.team === p.team || !(d > 0)) return 1; if (this.time - c.t > 0.4) { c.t = this.time; c.sum = 0; } const k = Math.min(c.dmg, Math.max(0, c.one * p.maxHp - c.sum) / d); c.sum += d * k; return k; }
  /** May a computer pilot, or a launcher on the ground, fire a missile at this aircraft now? */
  mayShoot(t, sam = false, by = null) { const n = this.shotsAt(t); if (by && this.mission && !this.mission.lets(by, t)) return false; if (!t.player) return n < (sam ? 1 : 2); return n < (sam ? 1 : this.care.at) && this.time > (this.careT ?? 0) - (sam ? this.care.gap * 0.4 : 0); }
  on(fn) { this.ears.push(fn); return this; }
  ev(type, d = {}) { for (const f of this.ears) f(type, d); }

  // ---- queries shared by sensors, pilots and missiles -------------------------------
  irRange(w, t, from) { const c = tailCos(t, from); let k = 1; if (w.asp === 0) k = c > 0.35 ? 1 : c > -0.15 && t.f.ab > 0.5 ? 0.35 : 0; else if (w.asp === 1) k = c > -0.5 ? 1 : 0.4; return k ? irR(w.rng, t, from, this.clouds) * k : 0; }
  hunters(t, me) { let n = 0; for (const p of this.planes) if (p !== me && p.alive && p.tgtOf === t) n++; return n; }
  shotsAt(t) { let n = 0; for (const m of this.shots.missiles) if (m.tgt === t) n++; return n; }
  tracked(team, t) { const s = this.track[team].get(t); return s && this.time - s.t < 2.5; }
  /** Launch zone in metres for the current geometry: {min, ne (no escape), max}. */
  zone(w, p, t) {
    const z = ZONES[w.id] ?? { t: [w.max * 90, w.max * 260], h: [w.max * 330, w.max * 1000] }, h = clamp((p.pos.y + t.pos.y) / 2 / 10000), c = tailCos(t, p.pos), k = Math.pow(h, 0.9), tail = lerp(z.t[0], z.t[1], k), head = lerp(z.h[0], z.h[1], k), v = 0.72 + 0.28 * clamp(p.f.mach / 0.9, 0.3, 1.9), up = clamp(1 + (p.pos.y - t.pos.y) / 24000, 0.7, 1.3); let max = lerp(head, tail, smooth(-1, 1, c)) * v * up; if (w.k === 'ir') max = Math.min(max, this.irRange(w, t, p.pos) || 0); if (w.k !== 'ir' && p.spec?.radar) max = Math.min(max, p.spec.radar.rng * 1500);
    return { min: (w.k === 'ir' ? (w.tv ? 320 : w.m > 150 ? 1100 : 420) : w.tv ? 700 : 1100) * (c < 0 ? 1.7 : 1), ne: tail * v * up * 0.62, max };
  }

  // ---- setting up ------------------------------------------------------------------------
  slot(o) { const s = { lives: 1, kills: 0, score: 0, stats: null, wait: 0, ...o }; s.name ??= this.callsign(s); this.slots.push(s); return s; }
  /** Where a side goes home to: its carrier while that floats, else its airfield. */
  homeOf(team) { const u = this.fleets?.[team]?.flag; if (u && !u.dead) return u.pos; return this.bases[team]; }
  callsign(s) { const n = AIRCRAFT[s.id].nation, l = CALL[n], used = (this.used ??= {}); const i = this.slots.filter((q) => q.team === s.team && !q.player).length, g = Math.floor(i / 2); const base = (used[s.team + n] ??= Math.floor(this.R() * l.length)); return `${l[(base + g) % l.length]} ${i % 2 + 1}`; }
  /** Puts a jet in the air (or on the runway) for a slot. */
  spawn(s, near = false) {
    const b = this.homeOf(s.team), f = this.front[s.team], sp = AIRCRAFT[s.id], ship = this.fleets?.[s.team]?.flag, deck = sp.cv && ship && !ship.dead && !near && (s.player ? ['deck', 'vertical'].includes(s.first ?? this.o.start ?? 'deck') : s.deck), up = deck && s.player && sp.vtol && (s.first ?? this.o.start) === 'vertical', ground = s.player && !this.naval ? (s.first ?? this.o.start) === 'runway' : false; s.first = undefined; const p = new Plane(this, s.id, s.team, { load: s.load ?? 0, name: s.name, player: !!s.player, skill: s.skill, scheme: s.scheme ?? 0, fuel: sp.nation && sp.vtol ? 0.75 : 0.6, ups: s.ups }); p.slot = s; if (s.hp0 < 1) p.hp = p.maxHp * Math.max(0.2, s.hp0); if (s.stats) p.stats = s.stats; else s.stats = p.stats; s.plane = p;
    const spot = deck && (up ? ['up'] : starts(p, ship)[0]); if (up) stand(p, ship); else if (spot) { board(p, ship, spot[0], spot[1], s.player ? 0 : 3 + this.R() * 9); } else if (s.raid) this.raider(p, s.raid); else if (this.net) this.net.place(p, s); else if (ground) { const c = Math.cos(b.heading), si = Math.sin(b.heading), v = -1330; p.f.gear = p.f.gearT = 1; const w = Math.min(...p.shape.wheels.map((q) => q.y)); p.f.set(_p.set(b.x + v * si, b.y - w + 0.03, b.z - v * c), b.heading, 0); p.f.spool = 0.05; p.f.ctl.thr = 0; p.f.ctl.flap = 0.5; p.f.ctl.wheel = 1; p.f.sweep = 0; p.f.onGround = true; } else {
      const i = s.i ?? this.slots.indexOf(s), side = ((i % 2 ? 1 : -1) * (Math.floor((i % 10) / 2) + 0.6)) * (this.mode === 'duel' ? 250 : 900), duel = this.mode === 'duel', back = near ? f.l * 0.5 - 2500 : duel ? f.l * 0.5 - 4200 : this.mode === 'strike' ? (s.team ? 2500 : f.l * 0.5 - 10500 - Math.abs(side) * 0.6) : lerp(6000, 9500, this.R()), h = sp.ground ? 1900 : lerp(3600, 6200, this.R()) + (sp.rcs > 15 ? 900 : 0); const x = b.x + f.x * back - f.z * side, z = b.z + f.z * back + f.x * side; p.f.set(_p.set(x, Math.max(this.terrain.surface(x, z) + 900, this.mode === 'duel' ? 4500 : h), z), f.h, sp.vtol || sp.ground ? Math.min(0.85, sp.vsl * 0.75) * 320 : 265); }
    p.f.ctl.thr = ground || spot ? 0 : 1; if (!s.player) { p.pilot = new Pilot(p, this, s.skill); p.pilot.striker = s.striker ?? p.groups.some((g) => g.w.kind !== 'aam'); if (!spot) p.f.gear = p.f.gearT = 0; if (s.drone) { p.drone = true; p.radarOn = false; } } p.f.axes(); if (this.o.guns) { p.groups.length = 0; p.fixed = p.fixed.filter((q) => q.w.kind === 'pod'); p.f.tankFuel = 0; p.weigh(); } this.planes.push(p); s.wait = 0; s.out = false; this.ev('spawn', { p }); return p;
  }
  /** The way one wave takes to the ships: past them on one side, then in, so that whoever goes out meets them from the flank. side: how far round from their own side of the map, in radians. */
  sweep(side, secs = 205) { const h = this.homeOf(0), f = this.front[1], a = Math.atan2(-f.x, -f.z) + side, p = this.me?.plane, up = !!p?.alive && !p.out, fly = up && !p.f.onGround && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < 30000, q = fly ? p.pos : h; return wayIn(this.R, { site: { x: h.x, z: h.z }, from: Math.atan2(Math.sin(a), -Math.cos(a)), v: 250, secs, run: 21000, me: { x: q.x, z: q.z, v: p ? clamp(p.spec.vsl * 262, 165, 290) : 270, wait: fly ? 0 : up ? 30 : 15 } }); }
  /** Attackers of one wave come in side by side from far out. */
  raider(p, r) { const W = r.way; if (W) { const w = (r.i - (r.n - 1) / 2) * 900, L = lane(W, w, r.st ? 0 : -3500), q = L[0]; if (r.st) p.slot.via = L.slice(1, -1).map((v) => ({ ...v, h: 900 })); p.f.set(_p.set(q.x, Math.max(this.terrain.surface(q.x, q.z) + 700, r.st ? 2600 + r.i * 120 : 6200), q.z), W.hd, Math.min(0.85, p.spec.vsl * 0.8) * 320); return; } const h = this.homeOf(0), f = this.front[1], a = Math.atan2(-f.x, -f.z) + r.side, d = 47000 + (r.st ? 0 : -3500), x = h.x + Math.sin(a) * d, z = h.z + Math.cos(a) * d, w = (r.i - (r.n - 1) / 2) * 900, X = x + Math.cos(a) * w, Z = z - Math.sin(a) * w; p.f.set(_p.set(X, Math.max(this.terrain.surface(X, Z) + 700, r.st ? 2600 + r.i * 120 : 6200), Z), Math.atan2(-Math.sin(a), Math.cos(a)), Math.min(0.85, p.spec.vsl * 0.8) * 320); }
  pickJet(team, i, rank, ground) { const n = this.nations[team], N = NATIONS[n], R = this.R, r = clamp(rank + (R() < 0.3 ? (R() < 0.5 ? -1 : 1) : 0), 0, 3); if (r === 0) return N.start; return (ground ? N.multi : R() < 0.62 ? N.air : N.multi)[r - 1]; }
  /** Something a computer pilot of this skill would hang on; never a nuclear weapon. */
  bestLoad(id, k, ag) { const L = AIRCRAFT[id].loads, top = Math.max(1, Math.round(1 + k * 4)), all = L.map((l, i) => [l, i]).filter(([l]) => !l.it.some(([w]) => WEAPONS[w].kt)), low = all.filter(([l]) => l.lvl <= top), ok = low.length ? low : all.length ? all : L.map((l, i) => [l, i]), is = ([l]) => l.it.some(([w]) => ['bomb', 'gbu', 'agm', 'rocket'].includes(WEAPONS[w].kind)); const own = ok.filter(([l]) => this.rank > 2 || !l.it.some(([w]) => WEAPONS[w].kind === 'aam' && (WEAPONS[w].cc > 0.76 || WEAPONS[w].max > 150))), era = own.length ? own : ok.slice(0, 1); /* the newest missiles of all stay among the newest jets */ const a = era.filter((l) => is(l) === ag); const c = a.length ? a : era; return c[Math.floor(this.R() * c.length)][1]; }

  fill(team, n, rank, sk, ag) { for (let i = this.slots.filter((s) => s.team === team).length; i < n; i++) { const g = i < ag, id = this.pickJet(team, i, rank, g), k = clamp(sk + (this.R() - 0.5) * 0.4, 0.05, 1); this.slot({ team, id, load: this.bestLoad(id, k, g || (AIRCRAFT[id].ground && true)), skill: k, scheme: Math.floor(this.R() * 3), lives: 99, i }); } }

  make_battle() {
    const o = this.o, rank = AIRCRAFT[o.player.id].rank, n = o.size ?? 8, k = this.skill; this.slot({ team: 0, player: true, name: 'You', lives: 4, skill: 1, i: 0, first: o.start, ...o.player }); this.fill(0, n, rank, clamp(0.5 + (0.5 - k) * 0.25), 3); this.fill(1, n, rank, k, 3); this.score = [0, 0]; this.tickets = [100, 100];
    const f = this.front[0], m = this.mid, half = f.l * 0.5; for (const team of [0, 1]) { const s = team ? 1 : -1, at = (d, w) => [m.x + f.x * s * d - f.z * w, m.z + f.z * s * d + f.x * w]; const kinds = ['column', 'camp', 'battery', 'depot', 'armor']; for (const [i, k2] of kinds.entries()) { const [x, z] = at(half * [0.16, 0.3, 0.34, 0.46, 0.22][i], [-5200, 3800, -1500, -7000, 8200][i] * s); placeSite(this, k2, team, x, z, 5200, this.R); } if (this.terrain.map.sea ?? this.terrain.map.tree !== 'broad') { const [x, z] = at(half * 0.3, 14000 * s); placeFleet(this, team, x, z, 15000, this.R); } defendBase(this, team, this.R); } for (const s of this.slots) this.spawn(s); this.begin();
  }
  make_strike() {
    const o = this.o, rank = AIRCRAFT[o.player.id].rank, k = this.skill, n = Math.max(4, Math.round((o.size ?? 8) * 0.65)); this.slot({ team: 0, player: true, name: 'You', lives: 3, skill: 1, i: 0, first: o.start, ...o.player }); this.fill(0, n, rank, 0.6, 3); this.fill(1, n, rank, k, 0); let late = 0; for (const s of this.slots) if (s.team === 1) { s.lives = 3; s.out = true; s.wait = s.i < 2 ? 22 + s.i * 4 : 65 + late++ * 35; } else s.striker = !s.player && s.i < 3; this.lost = 0; this.allow = n + 3;
    const f = this.front[0], m = this.mid, half = f.l * 0.5, at = (d, w) => [m.x + f.x * d - f.z * w, m.z + f.z * d + f.x * w]; for (const [k2, d, w] of [['battery', 0.27, 3000], ['column', 0.2, -3000], ['depot', 0.38, 1500], ['camp', 0.42, -2600], ['battery', 0.46, -5200], ['armor', 0.3, 6000]]) { const [x, z] = at(half * d, w); placeSite(this, k2, 1, x, z, 4200, this.R); } if (this.terrain.map.sea ?? ['palm', 'conifer'].includes(this.terrain.map.tree)) { const [x, z] = at(half * 0.35, 9000); placeFleet(this, 1, x, z, 16000, this.R); } this.goal = this.units.filter((u) => ['depot', 'post', 'radar', 'sam', 'cargo', 'tanker', 'fuel'].includes(u.type)); this.need = Math.max(4, Math.round(this.goal.length * 0.6)); for (const u of this.goal) u.goal = true; this.done = 0; defendBase(this, 0, this.R); for (const s of this.slots) if (!s.out) this.spawn(s); this.begin();
  }
  make_stealth() { covert(this); }
  make_mission() { this.mission = new Mission(this, crowd(this.o.mission, this.o.crowd), this.o.squad); this.mission.setup(); }
  make_waves() { waves(this); }
  make_duel() { const o = this.o; this.slot({ team: 0, player: true, name: 'You', lives: 99, skill: 1, i: 0, ...o.player }); this.slot({ team: 1, id: o.foe?.id ?? NATIONS[this.nations[1]].start, load: o.foe?.load ?? this.bestLoad(o.foe?.id ?? NATIONS[this.nations[1]].start, this.skill * 0.8, false), skill: this.skill, scheme: 0, lives: 99, i: 0 }); this.wins = [0, 0]; this.first = o.first ?? 3; this.round = 0; this.newRound(); this.begin(); }
  /** Both jets back on the start line, repaired and rearmed. */
  newRound() { this.round++; this.phase = 'merge'; this.phaseT = 0; this.hold = true; for (const p of this.planes) p.out = true; this.planes.length = 0; this.shots.clear(); for (const t of this.track) t.clear(); for (const s of this.slots) { s.wait = 0; s.ready = false; this.spawn(s); } this.ev('round', { n: this.round, wins: this.wins, p: this.me.plane }); }
  duel(dt) {
    const [a, b] = this.slots.map((s) => s.plane), up = a.alive && b.alive; this.phaseT += dt;
    if (this.phase === 'merge') { const d = _a.subVectors(b.pos, a.pos).length(), apart = _b.subVectors(b.vel, a.vel).dot(_a) > 0; if (!up || d < 450 || (this.phaseT > 4 && apart) || this.phaseT > 40) { this.phase = 'fight'; this.phaseT = 0; this.hold = false; this.ev('fight', {}); } }
    else if (this.phase === 'fight') { const dry = (p) => p.gun.ammo <= 0 && p.groups.every((g) => !g.n); this.dryT = up && dry(a) && dry(b) ? (this.dryT ?? 0) + dt : 0; if (!up || this.phaseT > 240 || this.dryT > 12) { /* nobody lands in a duel: with both of them empty the round is a draw */ this.dryT = 0; this.phase = 'end'; this.late = up; this.phaseT = 0; } }
    else if (this.phase === 'end') { if (this.phaseT > 3.2 || this.late) { const win = a.alive === b.alive ? -1 : a.alive ? 0 : 1; if (win >= 0) this.wins[win]++; this.phase = 'pause'; this.phaseT = 0; this.ev('score', { win, wins: this.wins, late: this.late }); } }
    else if (this.phaseT > 2.6) { const top = Math.max(...this.wins); if (top >= this.first) return this.finish(this.wins[0] === top ? 0 : 1); this.newRound(); }
  }
  make_free() { const o = this.o; this.slot({ team: 0, player: true, name: 'You', lives: 9999, skill: 1, i: 0, first: o.start, ...o.player }); this.peace = true; const m = this.terrain.bases[0], f = this.front[0]; const at = (d, w) => [m.x + f.x * d - f.z * w, m.z + f.z * d + f.x * w]; for (const [k, d, w] of [['column', 11000, 1500], ['depot', 13500, -3500], ['armor', 16000, 4000], ['camp', 19000, 0]]) { const [x, z] = at(d, w); placeSite(this, k, 1, x, z, 5000, this.R); } if (this.terrain.map.sea ?? this.terrain.map.tree !== 'broad') { const [x, z] = at(12000, 9000); placeFleet(this, 1, x, z, 18000, this.R); } if (o.foes !== 0) for (let i = 0; i < (o.foes ?? 2); i++) this.slot({ team: 1, id: this.pickJet(1, i, AIRCRAFT[o.player.id].rank, false), skill: 0.05, lives: 9999, drone: true, i }); for (const s of this.slots) this.spawn(s); this.begin(); }
  begin() { this.unitsDirty = true; }
  get me() { return this.slots.find((s) => s.player); }

  waypoint(p, out) { if (p.slot?.jet) return this.captain.way(p, out); if (this.net) return this.net.way(p, out); if (this.mission) return this.mission.way(p, out); const f = this.front[p.team], m = this.mid, R = this.R; if (this.mode === 'guard' && p.team === 0) { const h = this.homeOf(0), a = Math.atan2(f.x, f.z) + (R() - 0.5) * 1.6, r = 9000 + R() * 9000; return out.set(h.x + Math.sin(a) * r, 5000 + R() * 2500, h.z + Math.cos(a) * r); } if (this.naval && this.peace) { const h = this.homeOf(0); return out.set(h.x + (R() - 0.5) * 26000, 2500 + R() * 2500, h.z + (R() - 0.5) * 26000); } if (this.mode === 'free') { const b = this.terrain.bases[1]; return out.set(b.x * 0.5 + (R() - 0.5) * 16000, 3500 + R() * 2500, b.z * 0.4 + (R() - 0.5) * 16000); } const d = lerp(-3000, 9000, R()), w = (R() - 0.5) * 15000; return out.set(m.x + f.x * d - f.z * w, p.spec.ground ? 2000 : lerp(3500, 7500, R()), m.z + f.z * d + f.x * w); }

  // ---- running --------------------------------------------------------------------------------
  update(dt) { this.acc = Math.min(this.acc + dt, 0.12); let n = 0; while (this.acc >= DT) { this.acc -= DT; this.step(DT); n++; } return n; }
  step(dt) {
    this.time += dt; if ((this.scanT -= dt) <= 0) { this.scanT = 0.25; this.scan(); }
    for (const p of this.planes) { if (p.out) continue; if (p.pilot) p.pilot.step(dt); else this.control?.(p, dt); } for (const p of this.planes) p.step(dt); for (const u of this.units) u.step(dt); this.shots.step(dt); if (this.nukes.length) this.fronts(dt); if (this.net && !this.over) this.net.step(dt); this.bump(); this.bounds(dt); this.service(dt); this.flair.step(dt);
    for (let i = this.planes.length - 1; i >= 0; i--) if (this.planes[i].out && (this.planes[i].goneT = (this.planes[i].goneT ?? 0) + dt) > 0.1) this.planes.splice(i, 1);
    for (const s of this.slots) if (s.out && !this.over && s.wait > 0 && (s.wait -= dt) <= 0) { if (!s.player) { if (s.lives > 0) this.spawn(s); } else s.ready = true; } if (!this.over) this.rules(dt);
  }
  scan() {
    const T = this.terrain, N = this.net; for (const p of this.planes) { if (!p.alive || p.out) continue; const tr = this.track[p.team], foe = N && p.team; p.near = null; for (const t of this.planes) { if (t.team === p.team || !t.alive || t.out) continue; const d = p.pos.distanceTo(t.pos); let how = 0; if (d < eyeRange(t, p.pos) * (p.player ? 1.15 : foe ? N.eyes : 1) && !T.blocked(p.pos, t.pos) && !(this.clouds?.at && this.fogged(p.pos, t.pos))) how = 1; if (!how && !this.blind && radarSees(p, t, T)) how = 2; if (!how && p.spec.radar?.irst && d < irR(p.spec.radar.irst * (foe ? (N.on ? 0.24 : 0.09) : 0.6), t, p.pos, this.clouds) && _a.subVectors(t.pos, p.pos).dot(p.f.fwd) > d * 0.5 && !T.blocked(p.pos, t.pos)) how = 3; if (how && foe && !N.saw(p, t, how)) how = 0; if (how) { const s = tr.get(t); if (s) { s.t = this.time; s.how = how; s.by = p; } else { tr.set(t, { t: this.time, how, by: p, t0: this.time }); if (p.team === 0) this.ev('contact', { t, by: p }); } if (p.player) { (p.own ??= new Map()).set(t, { t: this.time, how }); } } } }
    for (const u of this.units) if (!u.dead && u.type === 'radar' && !this.peace && !this.blind) for (const t of this.planes) if (t.team !== u.team && t.alive && !(N && t === N.p) && u.pos.distanceTo(t.pos) < 38000 * Math.pow(t.spec.rcs / 5, 0.25) && !T.blocked(_b.copy(u.pos).setY(u.pos.y + 12), t.pos)) { const tr = this.track[u.team], s = tr.get(t); if (s) s.t = this.time; else tr.set(t, { t: this.time, how: 2, by: u, t0: this.time }); }
    for (const tr of this.track) for (const [t, s] of tr) if (t.out || this.time - s.t > 14) tr.delete(t);
  }
  fogged(a, b) { let s = 0; for (let i = 1; i < 4; i++) { _b.lerpVectors(a, b, i / 4); s += this.clouds.at(_b.x, _b.y, _b.z); } return s > 0.6; }
  bump() { const P = this.planes; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j]; if (a.out || b.out || a.f.onGround || b.f.onGround) continue; const r = (a.spec.len + b.spec.len) * 0.2; if (a.pos.distanceToSquared(b.pos) < r * r && !(a.pilot && b.pilot && a.team === b.team)) { a.hurt(300, 'body', b.team !== a.team ? b : null, 'ram'); b.hurt(300, 'body', a.team !== b.team ? a : null, 'ram'); } } }
  bounds(dt) { for (const p of this.planes) { const d = Math.max(Math.abs(p.pos.x - this.mid.x), Math.abs(p.pos.z - this.mid.z)); if (d > 58000 && p.player && this.mode !== 'free' && !this.peace) { p.away = (p.away ?? 0) + dt; if (p.away > 45) { p.away = 0; p.kill('left the area'); p.explode(); } } else p.away = 0; } }

  /** New weapons, fuel and repairs for whoever has landed at home and stands still. Nothing of it comes back in the air. */
  service(dt) {
    this.tower.step(dt); const p = this.me?.plane; if (!p?.alive || p.out || this.mode === 'duel' || (this.endless && !this.naval)) return; const b = this.homeOf(p.team), f = p.f, sea = this.naval, near = Math.hypot(p.pos.x - b.x, p.pos.z - b.z) < 4200, park = near && f.onGround && f.gspeed < 4 && !(p.rail && p.rail.kind !== 'trap') && (!sea || f.deck); if (p.fresh && !f.onGround) p.fresh = false; if (sea && park) return p.fresh ? undefined : this.crewWork(p, dt); if (this.endless) return; this.nearBase = near;
    if (park && !sea && f.ctl.thr < 0.25 && p.wants(true)) { if (!p.fill) { p.turn = turnTime(p, false, this.ready); this.ev('crew', { p }); } p.fill = Math.min(1, (p.fill ?? 0) + dt / p.turn); if (p.fill >= 1) { p.fill = 0; this.ready = false; refit(p); lineUp(p, b); this.ev('rearm', { p, park: true }); this.ev('lined', { p }); } } else p.fill = Math.max(0, (p.fill ?? 0) - dt * 0.6);
  }

  /** On deck after a landing: repairs, weapons and fuel, then back to a catapult or a take-off line. */
  crewWork(p, dt) {
    this.nearBase = true; const f = p.f, u = f.deck; if (p.rail?.kind === 'trap' && p.rail.phase !== 'stop') return; if (f.ctl.thr > 0.25 && !p.rail) { p.fill = 0; return; } if (!p.fill) { p.turn = this.endless ? 5 : turnTime(p, true, this.ready); this.ev('deck', { p, u, what: 'park' }); } p.fill = Math.min(1, (p.fill ?? 0) + dt / p.turn); if (p.fill < 1) return; p.fill = 0; this.ready = false; refit(p); const s = starts(p, u)[0]; if (s) board(p, u, s[0], s[1]); this.ev('rearm', { p, park: true, deck: u }); this.ev('deck', { p, u, what: 'respot' });
  }

  /** Everything an explosion on the ground touches. How it is counted: a strike called over the radio is the caller's. */
  blast(pos, wh, own, how, w, v) { const by = author(own), was = this.byCall; this.byCall = own?.kind === 'call' || (how === 'boom' && was); const R = 7 + Math.sqrt(wh) * 2.1; for (const u of this.units) { if (u.dead || (by && u.team === by.team)) continue; const d = u.vessel ? hullDist(u, pos) : Math.max(0, u.pos.distanceTo(pos) - u.size * 0.55); if (d > R) continue; const k = (1 - d / R) ** 1.3; if (u.vessel) { const at = hullDist.at, n = wh * 5 * k + (d < 4 && w?.kind === 'agm' ? 260 : d < 2 ? 80 : 0); if (d < 6 && u.marks.length < 9) u.marks.push({ x: at.x, y: Math.max(2, hullDist.y), z: at.z, r: 2 + Math.sqrt(wh) * 0.35, t: u.clock }); this.ev('shiphit', { u, by, how, w, d, k: n / u.k.hp, at: { x: at.x, y: hullDist.y, z: at.z } }); u.hurt(n, by, how); continue; }
      if (u.k.hard) { // concrete and rock: only a hit that goes through counts, and several on the same spot dig deeper
        const pen = (w?.pen ?? 0) * (v == null ? 1 : clamp(v / DROP, 0.3, 1)), q = pen / u.k.hard; if (d > 3 || !pen) { if (by && d < 6) this.ev('held', { u, by, w }); continue; } u.hurt(u.k.hp * (q >= 1 ? 1.01 : Math.max(0.04, 0.5 * q * q)), by, how); if (!u.dead) this.ev('held', { u, by, w, q, low: v != null && v < DROP * 0.97 }); continue; } u.hurt(wh * 7 * k * (u.armor ? (d < 3 ? 1 : 0.35) : 1) + (d < 1.5 ? 60 + (w?.kind === 'agm' ? 220 : 0) : 0), by, how); } for (const p of this.planes) if (!p.out && p.pos.y - pos.y < R * 1.4) { const d = p.pos.distanceTo(pos); if (d < R * 1.3 && p !== own) p.hurt(wh * 1.6 * (1 - d / (R * 1.3)), 'body', p.team !== own?.team ? by : null, how); } this.byCall = was; }

  /** A nuclear burst: the flash at once, the pressure wave as fast as sound, and radar blinded for a while. */
  nuke(pos, kt, own, w) {
    const R = reachOf(kt), n = { pos: pos.clone(), kt, R, r0: fireball(kt), own, by: author(own), w, t: 0, front: 0, call: own?.kind === 'call', tau: 0.25 * Math.cbrt(kt), done: new Set(), dead: 0, ground: this.terrain.surface(pos.x, pos.z) }; this.nukes.push(n); this.dark = Math.max(this.dark, this.time + 5 + Math.log10(kt) * 2.4); this.ev('nuke', n); const was = this.byCall; this.byCall = n.call;
    for (const p of this.planes) { if (!p.alive || p.out) continue; const d = p.pos.distanceTo(pos); if (d < R * 0.45) { p.lastHit = n.by !== p ? n.by : p.lastHit; p.lastHitT = this.time; p.lastHow = 'nuke'; p.kill('nuke'); p.explode(); } else if (d < R * 1.2 && !this.terrain.blocked(pos, p.pos)) p.hurt(34 * (1 - (d / R - 0.45) / 0.75), 'body', p.team !== own?.team ? n.by : null, 'nuke'); }
    for (const m of this.shots.missiles) if (m.pos.distanceTo(pos) < R * 0.5) m.t = 1e4; this.byCall = was; return n;
  }
  /** Moves every pressure wave outwards and hits what it reaches. */
  fronts(dt) {
    for (let i = this.nukes.length - 1; i >= 0; i--) {
      const n = this.nukes[i], R = n.R; n.t += dt; n.front = 343 * n.t + R * 0.3 * (1 - Math.exp(-n.t / n.tau)); if (n.front > R * 6 + 3000) { this.nukes.splice(i, 1); continue; } this.byCall = n.call;
      if (n.front < R * 1.2) for (const u of this.units) { if (u.dead || n.done.has(u) || (n.by && u.team === n.by.team)) continue; const d = u.pos.distanceTo(n.pos); if (d > n.front) continue; n.done.add(u); const k = u.k, reach = R * (k.hard ? clamp(1 - k.hard / 18, 0.18, 0.95) : k.armor ? 0.75 : k.ship ? 0.82 : 1); if (d < reach) { u.hurt(k.hp * 5, n.by, 'nuke'); n.dead++; } else if (d < reach * 1.25) u.hurt(k.hp * 0.45, n.by, 'nuke'); }
      for (const p of this.planes) { if (p.out || n.done.has(p)) continue; const d = p.pos.distanceTo(n.pos); if (d > n.front) continue; n.done.add(p); const k = clamp((R * 1.65 - d) / (R * 0.85)), far = clamp(R / d) ** 1.4; this.ev('shock', { p, n, k: Math.max(k, far * 0.6), d }); if (!p.alive) continue; if (!p.f.onGround) { _a.subVectors(p.pos, n.pos).normalize(); p.f.vel.addScaledVector(_a, 34 * far * Math.min(1, 20000 / (p.f.m ?? 14000))); p.f.w.x += (Math.random() - 0.5) * 1.6 * far; p.f.w.z += (Math.random() - 0.5) * 3 * far; } if (k > 0) p.hurt(150 * k ** 1.3, ['body', 'tail', 'wingL', 'wingR'][(Math.random() * 4) | 0], n.by !== p && n.by?.team !== p.team ? n.by : null, 'nuke'); }
    }
    this.byCall = false;
  }
  /** Radar shows nothing for a few seconds after a nuclear burst. */
  get blind() { return this.time < this.dark; }

  // ---- scoring ------------------------------------------------------------------------------------
  award(p, pts, why, o = {}) { if (p?.kind !== 'plane' || !p.slot) return; if (p.player) pts = this.flair.pay(pts, o); p.slot.score += pts; p.score = p.slot.score; if (p.player) this.ev('award', { pts, why, ...o }); }
  died(p, by, how) {
    const s = p.slot; if (s) s.stats.dead++; const val = 300 + AIRCRAFT[p.id].rank * 40; if (by?.kind === 'plane' && by.slot && by.team !== p.team) { by.slot.kills++; by.stats.air++; this.award(by, val, 'Aircraft destroyed', { t: p }); for (const [q, d] of p.hurtBy) if (q !== by && d > 18 && q.kind === 'plane' && q.slot && q.team !== p.team) { q.stats.assist++; this.award(q, Math.round(val * 0.35), 'Assist', { t: p }); } }
    const line = { t: this.time, a: by && by !== p ? by : null, d: p, how, w: p.killHow }; this.feed.push(line); this.ev('kill', { p, by, how, line, call: this.byCall }); if (this.mode === 'battle') this.tickets[p.team] = Math.max(0, this.tickets[p.team] - (3.2 + AIRCRAFT[p.id].rank * 0.4)); if (this.mode === 'fleet') this.tickets[p.team] = Math.max(0, this.tickets[p.team] - 1.6); if ((this.mode === 'strike' || this.mode === 'hunt') && p.team === 0) this.lost++; if (s) { s.lives--; }
  }
  gone(p) { const s = p.slot; if (!s || s.out) return; s.out = true; s.wait = this.net && !s.player ? Infinity : this.mode === 'duel' ? 0 : s.player ? (this.mission ? 1.6 : 3.2) : (this.mode === 'strike' || this.mode === 'hunt') && p.team ? 28 + this.R() * 14 : 14 + this.R() * 14; this.ev('gone', { p }); }
  unitDied(u, by, how) { if (by) { by.stats.ground++; this.award(by, u.pts, `${u.name} destroyed`, { t: u }); } this.unitsDirty = true; this.ev('unitdead', { u, by, how, call: this.byCall }); if (u.vessel && this.fleets) this.tickets[u.team] = Math.max(0, this.tickets[u.team] - fleetHurt(this, u)); if (this.mode === 'battle' && !u.base) this.tickets[u.team] = Math.max(0, this.tickets[u.team] - u.pts / 95); if (u.goal) { this.done++; this.ev('goal', { u, done: this.done, need: this.need }); } const st = this.sites.find((q) => q.units.includes(u)); if (st && !st.clear && st.units.every((q) => q.dead)) { st.clear = true; this.ev('site', { site: st, by, call: this.byCall }); if (by) this.award(by, 150, `${st.name} cleared`); } if (u.k.boom) this.blast(u.pos, u.k.boom * 3, by, 'boom'); }
  rules(dt) { if (this.mission) return this.mission.rules(dt); if (this.mode === 'duel') this.duel(dt); if (this.over) return; if (this.net) { this.net.rules(); if (this.over) return; } if (this.naval) { navyRules(this, dt); if (this.over) return; } if (this.mode === 'waves') return waveRules(this, dt); if (this.mode === 'battle') { if (this.tickets[1] <= 0) return this.finish(0); if (this.tickets[0] <= 0) return this.finish(1); } if (this.mode === 'strike' || this.mode === 'hunt') { if (this.done >= this.need) return this.finish(0); if (this.lost >= this.allow) return this.finish(1); } const me = this.me; if (me && me.lives <= 0 && me.out && !this.peace && this.mode !== 'free' && this.mode !== 'duel') { if (this.mode === 'strike' || this.mode === 'hunt') return this.finish(1); if (!this.spect) { this.spect = true; this.ev('spectate', {}); } } if (this.limit && this.time > this.limit) this.finish(this.mode === 'strike' || this.mode === 'hunt' || this.net ? 1 : this.mode === 'guard' ? 0 : this.mode === 'duel' ? (this.wins[0] === this.wins[1] ? -1 : this.wins[0] > this.wins[1] ? 0 : 1) : this.tickets[0] === this.tickets[1] ? -1 : this.tickets[0] > this.tickets[1] ? 0 : 1); }
  finish(win) { if (this.over) return; this.over = { win, t: this.time }; this.ev('over', this.over); }
}
export { shapeOf };
