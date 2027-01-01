// Warships under way: sailing in formation, defending themselves against
// aircraft and missiles, firing at the other fleet, burning and sinking.
// Also the four naval missions.
import * as THREE from 'three';
import { AIRCRAFT, NATIONS } from '../data/aircraft.js';
import { CLASS_MAX, DECKS, FLEETS, FLEET_MAX, FORMS, SHIPS, carrierFor, costOf } from '../data/ships.js';
import { GUNS, WEAPONS } from '../data/weapons.js';
import { approach, clamp, lerp, smooth } from '../lib/util.js';
import { Captain, SIZE, flagOf } from './captain.js';
import { hullDist, swell, toShip, toWorld } from './deck.js';
import { Unit } from './ground.js';
import { lead } from './shots.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), rnd = () => Math.random() * 2 - 1, Z0 = new V3();

export class Ship extends Unit {
  constructor(b, type, team, x, z, ry, o = {}) {
    super(b, type, team, x, z, ry, o); const K = SHIPS[type]; this.vessel = true; this.D = DECKS[K.deck] ?? null; this.S = new V3(); this.S0 = new V3(); this.clock = b.R() * 200; this.speed = o.speed ?? K.speed; this.now = this.speed; this.asm = K.asm ? K.asm[1] : 0; this.marks = []; this.list = 0; this.trim = 0; this.char = 0; this.inT = b.R() * 0.25; this.gun = 0; this.aimY = K.sub ? 2 : Math.min(9, K.H * 0.4); swell(this, this.clock, this.S); this.S0.copy(this.S); this.head(); if (this.D) b.ground.list.push(this);
  }
  head() { this.vel.set(-Math.sin(this.ry) * this.now, 0, -Math.cos(this.ry) * this.now); }
  step(dt) {
    this.clock += dt; this.S0.copy(this.S); swell(this, this.clock, this.S); const K = this.k, h = clamp(this.hp / K.hp);
    if (this.dead) return this.sinking(dt); this.now = approach(this.now, this.halt ? 0 : this.speed * (0.35 + 0.65 * smooth(0, 0.7, h)), dt * 0.3); this.head(); this.pos.addScaledVector(this.vel, dt); this.char = clamp(0.6 - h) * 0.3; if ((this.dryT = (this.dryT ?? 0) - dt) < 0) { this.dryT = 4; const T = this.b.terrain; const dry = T.base(this.pos.x + this.vel.x * 60, this.pos.z + this.vel.z * 60) > -9; if (this.b.captain && !this.team) { const s = Math.max(6, this.now) * 60; this.halt = T.base(this.pos.x - Math.sin(this.ry) * s, this.pos.z - Math.cos(this.ry) * s) > -9; } else if (dry) this.halt = true; }
    super.step(dt); if (!this.b.peace) { this.defend(dt); if (this.volley) this.fireAsm(dt); }
  }
  /** Goes down over about two minutes: settles, leans, then slides under. */
  sinking(dt) {
    const s = (this.fate ??= { t: 0, side: Math.random() < 0.5 ? -1 : 1, end: Math.random() < 0.5 ? -1 : 1, fast: 0.8 + Math.random() * 0.7 }); if (this.pos.y < -75) return; s.t += dt * s.fast; this.now = approach(this.now, 0, dt * 0.35); this.head(); this.pos.addScaledVector(this.vel, dt); const k = s.t; this.char = Math.min(1, this.char + dt * 0.05); this.list = s.side * (0.1 * smooth(2, 30, k) + 0.34 * smooth(25, 120, k)); this.trim = s.end * (0.02 * smooth(5, 40, k) + 0.2 * smooth(45, 130, k)); this.pos.y = -(this.k.H * 0.45 * smooth(4, 75, k) + (this.k.H * 0.9 + 26) * smooth(60, 150, k) ** 1.6 + Math.max(0, k - 150) * 1.4);
  }
  hurt(d, by, how) { super.hurt(d, by, how); if (this.dead && how === 'nuke') this.char = 1; if (this.dead && this.D) { const L = this.b.ground.list, i = L.indexOf(this); if (i >= 0) L.splice(i, 1); } }

  /** Missiles coming in: long-range ships meet them with missiles, close-in guns do the rest. */
  defend(dt) {
    const K = this.k, b = this.b; if ((this.inT -= dt) <= 0) {
      this.inT = 0.25; let best = null, bs = 1e9; for (const m of b.shots.missiles) { if (m.team === this.team || !m.w.sea && m.w.kind !== 'agm') continue; const d = m.pos.distanceTo(this.pos), s = d - (m.tgt === this ? 2600 : 0); if (s < bs) { bs = s; best = m; this.inD = d; } } this.inb = best;
      if (best && K.sam && K.sreach > 14000 && this.mag > 0 && this.inD < (best.w.low && best.w.low < 60 ? 6500 : 9500) && this.inD > 1800 && !b.blind && b.time > (this.antiT ?? 0) && b.shotsAt(best) < 1) { const w = WEAPONS[K.sam]; this.aim.subVectors(best.pos, this.pos).normalize().add(_b.set(0, 0.45, 0)).normalize(); b.shots.launch(this, w, this.pos.clone().addScaledVector(this.aim, 4).setY(this.pos.y + 15), best, null); this.mag--; if (this.mag <= 0) this.rl = K.reload; this.antiT = b.time + lerp(18, 10, b.skill) * (0.7 + b.R() * 0.6); }
    }
    const m = this.inb; if (!m || !m.alive || !K.ciws || (this.inD = m.pos.distanceTo(this.pos)) > 2300 + K.L * 0.4) { if (this.brr) { this.brr = false; b.ev('ciws', { u: this, on: false }); } return; } if (!this.brr) { this.brr = true; b.ev('ciws', { u: this, on: true }); }
    this.gun -= dt; const G = GUNS.aa30; while (this.gun <= 0) { this.gun += 0.045; const i = (this.mt = ((this.mt ?? 0) + 1) % K.ciws), z = K.L * (K.ciws < 2 ? 0.24 : lerp(-0.36, 0.42, i / (K.ciws - 1))), at = toWorld(this, (i % 2 ? 1 : -1) * K.W * 0.36, z), from = _c.set(at.x, this.pos.y + (this.D ? this.D.y - 1 : K.H * 0.7), at.z).clone(), s = lead(from, Z0, m, G.v * 0.9, _a, 1); if (s > 2.6) continue; _a.normalize().add(_b.set(rnd(), rnd(), rnd()).multiplyScalar(0.007)).normalize(); const B = b.shots.shell(this, from, _a, G, 1); B.life = s * 1.12; B.g = G; if ((this.shot2 = (this.shot2 ?? 0) + 1) % 3 === 0) b.ev('aagun', { u: this, g: G, from }); }
    if (Math.random() < dt * 1.5 * Math.sqrt(K.ciws) * (m.own.player ? 0.6 : 1) * (this.team ? b.captain?.luck ?? 1 : 1) * lerp(0.045, 0.13, b.skill * (this.team ? 1 : 0.4) + (this.team ? 0 : 0.35)) * (m.vel.length() > 420 ? 0.45 : 1) * smooth(2600, 500, this.inD)) { m.end(true); b.ev('intercept', { u: this, m, how: 'guns' }); }
  }

  /** Orders a salvo against another ship. */
  salvo(t, n) { const id = this.k.asm?.[0]; if (!id || this.asm <= 0 || this.volley) return false; this.volley = { t, n: Math.min(n, this.asm), wait: 0.5 + Math.random() * 2, w: WEAPONS[id] }; return true; }
  fireAsm(dt) {
    const V = this.volley, b = this.b; if (V.t.dead) { this.volley = null; return; } if ((V.wait -= dt) > 0) return; V.wait = 1.7; const s = V.n % 2 ? 1 : -1, at = toWorld(this, s * this.k.W * 0.28, this.k.L * 0.06), p = new V3(at.x, this.pos.y + 13, at.z); this.aim.subVectors(V.t.pos, this.pos).setY(0).normalize().setY(0.62).normalize(); b.shots.launch(this, V.w, p, V.t, null); this.asm--; if (--V.n <= 0) this.volley = null;
  }
}

/** One fleet: the carrier (or leader) in the middle, everyone else at a station around it. */
export function placeNavy(b, team, at, F) {
  const speed = F.speed ?? 13.5, all = []; let flag = null; for (const [id, x, z] of stations(F)) { const w = toWorld({ pos: at, ry: at.ry }, x, z), u = new Ship(b, id, team, w.x, w.z, at.ry, { speed }); all.push(u); if (id === F.carrier && !flag) { flag = u; u.flag = true; } }
  b.units.push(...all); const site = { kind: 'fleet', team, x: at.x, z: at.z, units: all, name: 'Fleet' }; b.sites.push(site); (b.fleets ??= [])[team] = { ships: all, flag, start: all.reduce((a, u) => a + u.pts, 0) }; return b.fleets[team];
}
const RANK = { cruiser: 0, destroyer: 1, frigate: 2, submarine: 3, support: 4 };
/** Who sails where: [class, x, z] with the leader at 0, 0 and the bow towards -z. Warships keep the formation, the rest stay close behind. */
export function stations({ carrier = null, ships = {}, form = 'ring' } = {}) {
  const rank = (id) => RANK[SHIPS[id].role] ?? 5, esc = Object.entries(ships).filter(([id]) => SHIPS[id]).flatMap(([id, n]) => Array(Math.max(0, n | 0)).fill(id)).sort((x, y) => rank(x) - rank(y)), F = FORMS[form] ?? FORMS.ring, war = esc.filter((id) => rank(id) < 3), rest = esc.filter((id) => rank(id) >= 3);
  return [...(carrier ? [[carrier, 0, 0]] : []), ...war.map((id, i) => [id, ...F.at(i, war.length)]), ...rest.map((id, i) => [id, (i % 2 ? 1 : -1) * (620 + Math.floor(i / 2) * 420), 380 + i * 190])];
}

/** Highest land between two places at sea, in metres: a missile that skims the waves does not get over much of it. */
export function ridge(T, x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 600); let m = 0; for (let i = 1; i < n; i++) m = Math.max(m, T.base(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n)); return m; }
/** Two stretches of open water with room to sail, some thirty kilometres apart. */
export function findSea(T, R, far = 32000, open = false) {
  const ok = (T.lanes ??= (() => { const o = [], deep = (x, z) => T.base(x, z) < -11; for (let x = -50000; x <= 50000; x += 2500) for (let z = -50000; z <= 50000; z += 2500) { if (!deep(x, z)) continue; for (let h = 0; h < 8; h++) { const a = (h * Math.PI) / 4, dx = -Math.sin(a), dz = -Math.cos(a); let good = true; for (let s = -3000; s <= 14000 && good; s += 1000) for (const w of [-2400, -1200, 0, 1200, 2400]) if (!deep(x + dx * s - dz * w, z + dz * s + dx * w)) { good = false; break; } if (good) o.push([x, z, a]); } } return o; })()); if (!ok.length) return null;
  let best = null, bs = 1e9; for (let i = 0; i < 700; i++) { const p = ok[Math.floor(R() * ok.length)], q = ok[Math.floor(R() * ok.length)], d = Math.hypot(p[0] - q[0], p[1] - q[1]), end = Math.hypot(p[0] + (-Math.sin(p[2]) + Math.sin(q[2])) * 11000 - q[0], p[1] + (-Math.cos(p[2]) + Math.cos(q[2])) * 11000 - q[1]), s = Math.abs(d - far) + Math.max(0, 15000 - end) * 2 + R() * 1500 + (open && Math.abs(d - far) < bs ? ridge(T, p[0], p[1], q[0], q[1]) * 60 : 0); if (s < bs) { bs = s; best = [p, q]; } } return best.map(([x, z, ry]) => ({ x, z, y: 0, ry, heading: -ry }));
}

// ---- missions ----------------------------------------------------------------------------------
const seaLoads = (id) => AIRCRAFT[id].loads.map((l, i) => [l, i]).filter(([l]) => l.it.some(([w]) => WEAPONS[w].sea) && !l.it.some(([w]) => WEAPONS[w].kt)).map(([, i]) => i);
const deckJets = (n) => [...N(n)].filter((id) => AIRCRAFT[id].cv), N = (n) => { const o = NATIONS[n]; return [o.start, ...o.air, ...o.multi, ...o.bomb, ...o.sea]; };
const own = (b) => { const o = b.o, n = b.nations[0], F = FLEETS[n], sp = AIRCRAFT[o.player.id]; return { carrier: sp.cv ? carrierFor(sp, o.fleet?.carrier) : o.fleet?.carrier ?? F.carriers[0], ships: o.fleet?.ships ?? F.std, form: o.fleet?.form ?? 'ring' }; };
/** The other side sails with about as much as the player does: a little less for beginners, more for those who asked for it. */
const theirs = (b) => {
  const F = FLEETS[b.nations[1]], R = b.R, s = { ...F.std }, k = Object.keys(s), want = clamp(Math.round(costOf(own(b).ships) * lerp(0.75, 1.15, b.skill)), 7, FLEET_MAX + 4); let c = costOf(s), n = 0;
  while (c !== want && n++ < 60) { const i = k[Math.floor(R() * k.length)], d = SHIPS[i].cost; if (c > want && s[i] > 0 && c - d >= want - 1) { s[i]--; c -= d; } else if (c < want && s[i] < CLASS_MAX && c + d <= want + 1 && SHIPS[i].war) { s[i]++; c += d; } else if (Math.abs(c - want) <= 1) break; }
  return { carrier: F.carriers[Math.floor(R() * F.carriers.length)], ships: s, form: ['ring', 'wedge', 'wall', 'ring'][Math.floor(R() * 4)] };
};
/** A carrier jet for a computer pilot; strikers carry something that hurts ships. */
function crew(b, team, k, strike, o = {}) { const u = b.fleets?.[team]?.flag, l = deckJets(b.nations[team]).filter((id) => !u || carrierFor(AIRCRAFT[id], u.type) === u.type), all = l.length ? l : deckJets(b.nations[team]), hit = all.filter((id) => seaLoads(id).length), id = strike && hit.length ? hit[Math.floor(b.R() * hit.length)] : all[Math.floor(b.R() * all.length)], s = seaLoads(id), load = strike && s.length ? s[Math.floor(b.R() * s.length)] : b.bestLoad(id, k, false); return b.slot({ team, id, load, skill: clamp(k + (b.R() - 0.5) * 0.3, 0.05, 1), scheme: Math.floor(b.R() * 3), lives: 99, i: b.slots.filter((q) => q.team === team).length, striker: strike, ...o }); }
const me = (b, lives) => b.slot({ team: 0, player: true, name: 'You', lives, skill: 1, i: 0, first: b.o.start ?? 'deck', ...b.o.player });

export const MISSIONS = {
  /** Take-offs and landings as often as you like. */
  school(b) {
    b.peace = true; b.endless = true; placeNavy(b, 0, b.bases[0], own(b)); me(b, 9999); const L = b.bases[0], q = b.terrain.lanes.reduce((a, l) => { const s = Math.abs(Math.hypot(l[0] - L.x, l[1] - L.z) - 11000) + Math.abs(Math.sin(l[2] - L.ry)) * 1500; return s < a[0] ? [s, l] : a; }, [1e9, null])[1], at = { x: q[0], z: q[1], ry: q[2] }; placeNavy(b, 1, at, { ships: { [FLEETS[b.nations[1]].ships.at(-1)]: 2, [FLEETS[b.nations[1]].ships[2]]: 1 }, form: 'column', speed: 7 }); for (let i = 0; i < 2; i++) crew(b, 1, 0.05, false, { drone: true, lives: 9999 }); b.pass = []; for (const s of b.slots) b.spawn(s); b.begin();
  },
  /** Both fleets with everything they have. */
  fleet(b) {
    const k = b.skill, n = Math.max(3, Math.round((b.o.size ?? 8) * 0.75)); placeNavy(b, 0, b.bases[0], own(b)); placeNavy(b, 1, b.bases[1], theirs(b)); me(b, 4); for (let i = 1; i < n; i++) crew(b, 0, clamp(0.5 + (0.5 - k) * 0.25), i % 2 === 1, { deck: i < 3 }); for (let i = 0; i < n; i++) crew(b, 1, k, i % 2 === 0, { deck: i < 2 }); b.tickets = [100, 100]; b.duelT = 95 + b.R() * 30; for (const s of b.slots) b.spawn(s); b.begin();
  },
  /** Attackers come in waves; everything depends on stopping them early. */
  guard(b) {
    const k = b.skill, n = Math.max(3, Math.round((b.o.size ?? 8) * 0.55)); placeNavy(b, 0, b.bases[0], own(b)); me(b, 4); for (let i = 1; i < n; i++) crew(b, 0, 0.55, false, { deck: i < 3 }); b.wave = 0; b.waves = 4 + (k > 0.55 ? 1 : 0); b.waveT = 9; b.relK = 0.6; b.tickets = [100, 100]; for (const s of b.slots) b.spawn(s); b.begin();
  },
  /** The player commands the carrier; see captain.js. */
  command(b) {
    const big = SIZE[flagOf(b.nations[0], b.o.fleet)] > 0.62, k = b.skill, F = { carrier: flagOf(b.nations[0], b.o.fleet), ships: b.o.fleet?.ships ?? FLEETS[b.nations[0]].std, form: b.o.fleet?.form ?? 'ring' }; b.o.player.id = b.o.player.id ?? NATIONS[b.nations[0]].start; placeNavy(b, 0, b.bases[0], F); placeNavy(b, 1, b.bases[1], theirs(b)); for (const G of b.fleets) if (G.flag) { G.flag.k = { ...G.flag.k, hp: G.flag.k.hp * (G === b.fleets[0] ? 2 : big ? 1.5 : 1) }; G.flag.hp = G.flag.k.hp; } b.goal = b.fleets[1].ships.filter((u) => !u.k.sub && u.k.role !== 'support').sort((x, y) => y.pts - x.pts).slice(0, big ? 4 : 3); for (const u of b.goal) u.goal = true; b.need = b.goal.length; b.done = 0; b.captain = new Captain(b, F); b.captain.send = attackers; b.wave = 0; b.waves = 0; b.relK = 0.6; b.tickets = [100, 100]; b.duelT = 150 + b.R() * 40; const n = 2 + Math.round(k * 2.4); for (let i = 0; i < n; i++) crew(b, 1, k, false, { lives: 3 }); for (const s of b.slots) if (!s.out) b.spawn(s); b.begin();
  },
  /** A group of enemy ships to sink. */
  hunt(b) {
    const k = b.skill, n = Math.max(3, Math.round((b.o.size ?? 8) * 0.6)), E = theirs(b), big = b.R() < 0.6; placeNavy(b, 0, b.bases[0], own(b)); if (!big) { E.carrier = null; } placeNavy(b, 1, b.bases[1], E); const all = b.fleets[1].ships.filter((u) => !u.k.sub).sort((x, y) => y.pts - x.pts), goal = all.slice(0, clamp(Math.ceil(all.length * 0.5), 3, 4)); for (const u of goal) u.goal = true; b.goal = goal; b.need = goal.length; b.done = 0; b.lost = 0; b.allow = n + 6; b.duelT = 70 + b.R() * 20;
    me(b, 4); for (let i = 1; i < n; i++) crew(b, 0, 0.6, i % 3 !== 2, { deck: i < 3 }); for (let i = 0; i < n; i++) { const s = crew(b, 1, k, false, { lives: 3, deck: i < 2 && big }); s.out = true; s.wait = i < 2 ? 34 + i * 6 : 80 + i * 24; } for (const s of b.slots) if (!s.out) b.spawn(s); b.begin();
  },
};

/** Runs every step of a naval mission. */
export function navyRules(b, dt) {
  const F = b.fleets, f0 = F[0]?.flag; const mode = b.mode; if (mode === 'school') return;
  if (f0?.dead && !b.over && (b.sunkT = (b.sunkT ?? 0) + dt) > 4) { b.captain?.leave(); return b.finish(1); }
  if (mode === 'fleet') {
    const f1 = F[1]?.flag; if (f1?.dead && (b.sunkT1 = (b.sunkT1 ?? 0) + dt) > 4) return b.finish(0); duel(b, dt, [0, 1]);
    if (b.tickets[1] <= 0) return b.finish(0); if (b.tickets[0] <= 0) return b.finish(1);
  }
  if (mode === 'command') { b.captain.step(dt); if (b.done >= b.need && !b.over && (b.sunkT1 = (b.sunkT1 ?? 0) + dt) > 4) { b.captain.leave(); return b.finish(0); } if (b.limit && b.time > b.limit - 0.05 && !b.over) { b.captain.leave(); return b.finish(b.done * 2 >= b.need ? 0 : -1); } duel(b, dt, [1]); }
  if (mode === 'hunt') duel(b, dt, [0]);
  if (mode === 'guard') {
    const on = b.planes.filter((p) => p.team === 1 && p.alive && !p.out), left = on.some((p) => p.groups.some((g) => g.n > 0 && g.w.sea)), sky = b.shots.missiles.some((m) => m.w.sea && m.team === 1); if (b.waveT != null) { if ((b.waveT -= dt) <= 0) { b.waveT = null; b.wave++; attackers(b); } } else if (!left && !sky && on.length < 2 || (b.quiet = left || sky ? 0 : (b.quiet ?? 0) + dt) > 45) { b.quiet = 0; if (b.wave >= b.waves) return b.finish(0); b.waveT = b.wave ? 24 : 5; b.ev('wave', { n: b.wave, of: b.waves, done: true }); } if (b.tickets[0] <= 0) return b.finish(1);
  }
}
/** Now and then a ship lets go of its own missiles against the other fleet. */
function duel(b, dt, teams) {
  if ((b.duelT -= dt) > 0) return; b.duelT = (teams.length > 1 ? 60 : 75) + b.R() * 45; const F = b.fleets;
  for (const t of teams) { const S = F[t].ships.filter((u) => !u.dead && u.asm > 0 && !u.volley), E = F[1 - t].ships.filter((u) => !u.dead && (teams.length > 1 || u.goal)); if (!S.length || !E.length) continue; const s = S[Math.floor(b.R() * S.length)], w = E.filter((u) => s.pos.distanceTo(u.pos) < 52000), q = w.sort((x, y) => (y.flag ? 1 : 0) * b.R() - (x.flag ? 1 : 0) * b.R())[Math.floor(b.R() * w.length * 0.6)]; if (q && s.salvo(q, 2 + Math.floor(b.R() * 3))) b.ev('salvo', { u: s, t: q, team: t }); }
}
/** The same for a mission of the campaign, as long as there are two fleets. */
export const duelShips = (b, dt, teams = [0]) => { if (b.fleets?.[0] && b.fleets[1]) duel(b, dt, teams); };
function attackers(b, name = b.wave) {
  const k = b.skill, w = b.wave, z = b.captain?.size ?? 1, n = Math.max(2, Math.round(Math.min(7, 2 + Math.round(w * 0.7 + k * 1.6)) * z)), e = Math.floor(Math.min(4, Math.floor(w * 0.7 + k)) * z), nat = b.nations[1], pool = N(nat).filter((id) => seaLoads(id).length && AIRCRAFT[id].rank <= Math.max(1, b.rank + (w > 3 ? 1 : 0))), hit = pool.length ? pool : N(nat).filter((id) => seaLoads(id).length), side = (b.R() - 0.5) * 1.5, way = b.sweep(side), id = hit[Math.floor(b.R() * hit.length)]; for (let i = 0; i < n + e; i++) { const st = i < n, j = st ? (w > 2 && i > n / 2 ? hit[Math.floor(b.R() * hit.length)] : id) : b.pickJet(1, i, b.rank, false), L = seaLoads(j), s = b.slot({ team: 1, id: j, load: st ? L[Math.floor(b.R() * L.length)] : b.bestLoad(j, k, false), skill: clamp(k + (b.R() - 0.5) * 0.3, 0.05, 1), scheme: Math.floor(b.R() * 3), lives: 1, i, striker: st, raid: { side, way, i, n, st, w: name } }); b.spawn(s); } b.ev('wave', { n: name, of: b.waves, count: n, id, side });
}
/** Tickets of a fleet: what is still afloat, the carrier counting most. */
export function fleetHurt(b, u) { const F = b.fleets?.[u.team]; if (!F) return 0; const rest = F.start - (F.flag?.pts ?? 0); return u.flag ? 100 : (u.pts / Math.max(1, rest)) * (b.mode === 'guard' ? 80 : 90); }
export { hullDist, toShip };
