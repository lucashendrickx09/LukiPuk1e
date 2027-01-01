// What makes a battle more than a row of aircraft shot down: patches for good
// flying, runs that pay more the longer they last, help over the radio, orders
// for the wing, wanted aces, and bombers that have to be stopped or seen through.
import * as THREE from 'three';
import { AIRCRAFT, NATIONS } from '../data/aircraft.js';
import { ACES, CALLS, CALL_MAX, FEATS, RUNS } from '../data/feats.js';
import { WEAPONS } from '../data/weapons.js';
import { clamp, lerp } from '../lib/util.js';
import { lane, wayIn } from './approach.js';
import { defendBase } from './ground.js';
import { need } from './field.js';
import { tailCos } from './sensors.js';

const V3 = THREE.Vector3, _a = new V3();
/** What each kind of flight has of it. A battle can bring its own list. */
const PLAN = {
  battle: { calls: 1, wing: 3, aces: 2, ace: [70, 45], ops: 4, op: [105, 40] }, strike: { calls: 1, wing: 3, aces: 1, ace: [110, 60] }, fleet: { calls: 1, wing: 3, aces: 1, ace: [120, 80] }, guard: { calls: 1, wing: 3, aces: 1, ace: [150, 120] }, hunt: { calls: 1, wing: 3, aces: 1, ace: [130, 80] },
  waves: { calls: 1, wing: 2, only: ['rearm', 'flight'] }, stealth: { wing: 4 }, mission: { calls: 1, wing: 4 }, duel: { skip: ['first', 'back', 'pair', 'three', 'five', 'ended'] }, school: null, free: null,
};
const CRUISE = { us: 'agm86c', ru: 'kh101', eu: 'scalp' }, SEA = { us: 'lrasm', ru: 'kh35', eu: 'am39' }, ATOM = { us: 'agm86b', ru: 'kh55', eu: 'asmp' };
const DROP = { b52h: [0, 16], b1b: [0, 18], tu95ms: [0, 4], tu160: [0, 8], vulcan: [0, 21], mirage4p: [0, 16] }, NUKES = { b1b: 5, tu160: 5, mirage4p: 2, b52h: 3, vulcan: 2 };
const NEAR = 14; // seconds between two aircraft that count as one go

export class Flair {
  constructor(b) {
    this.b = b; const c = PLAN[b.mode]; this.on = c !== null && c !== undefined; this.cfg = this.on ? { ...c, ...(b.o.flair ?? {}) } : {}; Object.assign(this, { run: 0, best: 0, calls: 0, got: {}, last: -99, go: 0, blood: false, foe: null, near: new Map(), hits: new Map(), dust: [], sweepT: -1, ace: null, aceN: 0, op: null, ops: 0, order: null, tick: 0, hitT: -9, long: 0, deaths: 0, asked: {} });
    if (this.on) b.on((e, d) => this[`on_${e}`]?.(d));
  }
  get me() { return this.b.me; }
  get p() { return this.b.me?.plane; }
  mine(q) { return !!q && q.slot === this.me; }

  /** The battle has been set up. */
  begin() {
    if (!this.on) return; const b = this.b, R = b.R, C = this.cfg; if (C.hand) this.calls = C.hand; if (C.ace) this.aceT = C.ace[0] + R() * C.ace[1]; if (C.op) this.opT = C.op[0] + R() * C.op[1]; let n = C.wing ?? 0;
    // two fighters fly with the player, and somebody with something for the ground; whoever keeps up best
    const v0 = AIRCRAFT[b.o.player.id].vsl, l = b.slots.filter((s) => s.team === 0 && !s.player && !s.wing && !s.ally).sort((x, y) => Math.abs(AIRCRAFT[x.id].vsl - v0) - Math.abs(AIRCRAFT[y.id].vsl - v0)), low = l.filter((s) => s.striker ?? AIRCRAFT[s.id].loads[s.load ?? 0].it.some(([w]) => !['aam', 'tank', 'pod'].includes(WEAPONS[w].kind))), up = l.filter((s) => !low.includes(s)); for (const s of [up[0], low[0], up[1], low[1], ...up.slice(2), ...low.slice(2)]) if (s && n > 0) { s.wing = true; n--; } this.fi = 0; for (const s of b.slots) if (s.wing) s.fi = ++this.fi;
  }
  step(dt) {
    if (!this.on || this.b.over || (this.tick -= dt) > 0) return; this.tick = 0.1; const b = this.b; this.dodges(); if (b.time < this.sweepT || this.op || b.mode === 'waves') this.look();
    if (this.aceT !== undefined && b.time > this.aceT && !this.ace && this.aceN < this.cfg.aces) this.hunter(); if (this.op) this.watch(); else if (this.opT !== undefined && b.time > this.opT && this.ops < this.cfg.ops) this.launchOp();
    const O = this.order; if (O?.k === 'attack' && (O.t.kind === 'unit' ? O.t.dead : !O.t.alive || O.t.out)) { this.order = null; b.ev('order', { k: 'attack', done: true, by: this.wing()[0] }); }
  }

  // ---- points, runs and patches ------------------------------------------------------------------
  /** Points count more during a run. */
  get factor() { let k = 1; for (const [n, f] of RUNS) if (this.run >= n) k = f; return k; }
  pay(pts, o) { return this.on && !o.flat ? Math.round(pts * this.factor) : pts; }
  give(id, o = {}) { if (this.cfg.skip?.includes(id)) return; const F = FEATS[id], p = this.p; if (!p) return; this.got[id] = (this.got[id] ?? 0) + 1; const pts = o.pts ?? F.pts, s0 = this.me.score; this.b.award(p, pts, F.n, { feat: id, flat: o.pts !== undefined }); this.b.ev('feat', { id, pts: this.me.score - s0, ...o }); }
  earn(v) { if (!this.cfg.calls) return; const was = Math.floor(this.calls + 1e-6); this.calls = Math.min(CALL_MAX, this.calls + v); const now = Math.floor(this.calls + 1e-6); if (now > was) this.b.ev('support', { n: now, was }); }

  on_hurt({ p, how }) { if (this.mine(p) && how === 'missile') this.hitT = this.b.time; }
  on_mhit({ m, p }) { if (this.mine(m.own)) this.hits.set(p, { d: m.d0, w: m.w }); const s = this.near.get(m); if (s) s.done = true; }
  on_kill({ p, by, how, call }) {
    const b = this.b, me = this.me, m = this.p, v = p.slot, a = by?.slot, ours = p.team === 0, first = !this.blood; if (v) v.row = 0; if (a && p.team !== a.team) a.row = (a.row ?? 0) + 1; if (by && !ours) this.blood = true;
    if (v?.ace) { const by1 = a === me; if (this.ace === v) { this.ace = null; this.aceT = b.time + 100; } b.ev('ace', { s: v, p, what: by1 ? 'out' : 'lost', by }); }
    if (v === me) { this.run = 0; this.go = 0; this.deaths++; this.foe = a && a !== me ? a : null; this.near.clear(); if (a?.ace) { a.ace.bounty += 150; b.ev('ace', { s: a, p: by, what: 'win' }); } return; }
    if (v?.op && a === me && v.run) v.op.mine++; if (a !== me || ours || !m) { if (v?.wing && a && a !== me) v.lostTo = a; return; }
    this.run++; this.best = Math.max(this.best, this.run); if (!call) this.earn(v.ace ? 3 : 1); this.go = b.time - this.last < NEAR ? this.go + 1 : 1; this.last = b.time; if (first) this.give('first'); if (this.go > 1) this.give(this.go === 2 ? 'pair' : this.go === 3 ? 'three' : 'four');
    const W = p.killHow, d = m.pos.distanceTo(p.pos), h = this.hits.get(p), agl = (q) => q.pos.y - b.ground.surface(q.pos.x, q.pos.z, q.pos.y); this.hits.delete(p);
    if (how === 'ground' || how === 'sea') this.give('earth'); else if (W === 'gun') this.give(d < 230 ? 'close' : tailCos(p, m.pos) < -0.75 ? 'headon' : 'gun', { d }); else if (['bomb', 'rocket', 'gbu', 'agm'].includes(W)) this.give('lucky'); else if (h && W === 'missile' && h.d > (h.w.k === 'ir' ? 6000 : 28000)) { this.long = Math.max(this.long, h.d); this.give('long', { d: h.d }); }
    if (!p.f.onGround && agl(p) < 160 && agl(m) < 160 && !m.f.onGround) this.give('low'); const f = this.prey(p); if (f) { this.give('saved', { who: f.name }); f.slot.owes = b.time; } if (v === this.foe) { this.foe = null; this.give('back'); } if ((v.kills ?? 0) >= 3 && !v.ace) this.give('ended', { n: v.kills }); if (m.alive && m.hp < m.maxHp * 0.3) this.give('thread');
    if (this.run === 5) this.give('five'); if (v.ace) this.give('bounty', { pts: v.ace.bounty, who: v.name });
  }
  /** The friend an enemy was after, if any. */
  prey(p) { const b = this.b; for (const f of b.planes) { if (f.team !== 0 || f === this.p || !f.alive || f.out) continue; if (p.tgtOf === f && f.pos.distanceTo(p.pos) < 2600 && tailCos(f, p.pos) > 0.2 && ['gun', 'fight'].includes(p.pilot?.mode)) return f; for (const m of b.shots.missiles) if (m.own === p && m.tgt === f) return f; } return null; }
  on_unitdead({ u, by, call }) {
    if (!this.mine(by) || !u.team) return; const b = this.b; if (call) return; this.earn(u.vessel ? (u.k.war ? 1.5 : 0.7) : u.goal ? 0.34 : 0.2); if (u.k.war) this.give('ship', { who: u.k.short ?? u.name }); this.dust = this.dust.filter((t) => b.time - t < 15); this.dust.push(b.time); if (this.dust.length >= 5) { this.dust.length = 0; this.give('sweep'); }
  }
  on_site({ by, call }) { if (this.mine(by) && !call) this.earn(0.6); }
  on_over({ win }) { const me = this.me; if (win !== 0 || !me?.stats || this.b.mode === 'duel' || this.b.mode === 'waves') return; if (!me.stats.dead && me.stats.air >= 2) this.give('clean'); else if (me.lives === 1 && me.stats.dead > 1) this.give('last'); }

  /** Missiles that came close and missed. */
  dodges() {
    const b = this.b, p = this.p; if (!p?.alive || p.out) { this.near.clear(); return; } for (const m of b.shots.missiles) if (m.goal === p && m.team !== p.team) { const d = m.pos.distanceTo(p.pos), s = this.near.get(m); if (!s) this.near.set(m, { d }); else if (d < s.d) s.d = d; else if (!s.done && s.d < 1200 && d > s.d + 160 && m.tgt !== p) this.slip(s); } for (const [m, s] of this.near) if (!m.alive) { this.near.delete(m); if (!s.done && s.d < 1200) this.slip(s); }
  }
  slip(s) { s.done = true; if (this.b.time - this.hitT > 1.2 && this.p.alive) this.give('dodge', { d: s.d }); }

  // ---- the wing ---------------------------------------------------------------------------------------
  /** Pilots that listen to the player and are in the air now. */
  wing() { return this.b.slots.filter((s) => s.wing && !s.run && s.plane?.alive && !s.plane.out); }
  /** Gives an order, or takes it back. t: an aircraft or something on the ground, for attack. */
  command(k, t = null) {
    const b = this.b, w = this.wing(), by = w[0]; if (!w.length) { b.ev('order', { k, no: 'Nobody is with you right now' }); return false; } const O = this.order; if (O?.k === k && (k !== 'attack' || !t || t === O.t)) { this.order = null; b.ev('order', { k, off: true, by }); return true; }
    if (k === 'attack' && !t) { b.ev('order', { k, no: 'Pick a target first' }); return false; } this.order = { k, t, at: b.time }; b.ev('order', { k, t, by, n: w.length }); return true;
  }
  /** The order a pilot has to follow, if any. */
  told(s) { const O = this.order; if (!O || !s?.wing) return null; if (O.k === 'form' || O.k === 'cover') { const p = this.p; if (!p?.alive || p.out) return null; } return O; }

  /** Where somebody with a job of their own flies when nothing is in sight. */
  way(p, out) {
    const b = this.b, s = p.slot, me = this.p; if (!this.on || !s) return false; let q = null, r = 5000; if (s.guard && this.op === s.guard) q = this.lead(s.guard); else if ((s.ace || (b.mode === 'waves' && p.team)) && me?.alive && !me.out) { q = me; r = 2500; } if (!q) return false; const R = b.R, v = q.f.vel; out.set(q.pos.x + v.x * 12 + (R() - 0.5) * r, clamp(q.pos.y + 500, 2200, 9000), q.pos.z + v.z * 12 + (R() - 0.5) * r); return true;
  }

  // ---- help from outside ---------------------------------------------------------------------------------
  /** Which calls make sense in this battle. */
  can(k) { const b = this.b; if (!this.cfg.calls) return false; if (k === 'strike') return b.units.some((u) => u.team && !u.dead && !u.base && !u.k.hard); if (k === 'atom') return !b.naval && b.sites.some((s) => s.team && s.kind !== 'fleet' && s.units.some((u) => !u.dead)); return true; }
  list() { return Object.keys(CALLS).filter((k) => this.cfg.only ? this.cfg.only.includes(k) : true); }
  call(k) {
    const b = this.b, C = CALLS[k], p = this.p, no = (why) => { b.ev('refuse', { p, why }); return false; }; if (!C || !this.cfg.calls || !p?.alive || p.out) return false; if (this.calls + 1e-6 < C.cost) return no(`${C.n} needs ${C.cost} ${C.cost > 1 ? 'points' : 'point'} of support`); if (!this.can(k)) return no('There is nothing for them to hit'); const r = this[`do_${k}`](p); if (typeof r === 'string') return no(r); this.calls -= C.cost; this.asked[k] = (this.asked[k] ?? 0) + 1; b.ev('call', { k, ...(r ?? {}) }); return true;
  }
  do_sweep() { this.sweepT = this.b.time + 45; this.look(); return { n: this.b.planes.filter((q) => q.team && q.alive && !q.out).length }; }
  do_rearm() { if (this.b.ready) return 'The crew is already waiting for you'; this.b.ready = true; }
  /** What two friends from outside would come in. */
  pair() { const b = this.b; return this.two ??= [1, 0].map((k) => (b.naval ? this.deckJet(0, b.rank) : NATIONS[b.nations[0]].air[clamp(b.rank - 1 + k, 0, 2)])); }
  do_flight(p) { const b = this.b, l = []; for (let i = 0; i < 2; i++) { const id = this.pair()[i], s = b.slot({ team: 0, id, load: b.bestLoad(id, 0.8, false), skill: 0.8, scheme: b.mission ? 'ally' : 1, lives: 1, i: 6 + i, wing: true, extra: true, fi: ++this.fi }), q = b.spawn(s); this.put(q, p.pos.x - p.f.fwd.x * 5200 + p.f.right.x * (i ? 500 : -500), p.pos.z - p.f.fwd.z * 5200 + p.f.right.z * (i ? 500 : -500), Math.max(p.pos.y + 700, 2200), Math.atan2(p.f.fwd.x, -p.f.fwd.z)); l.push(s); } return { l }; }
  do_strike(p) {
    const b = this.b, n = b.nations[0], w = WEAPONS[b.naval ? SEA[n] : CRUISE[n]], ok = (u) => u.team && !u.dead && !u.base && !u.k.hard && (!b.naval || u.ship); let u0 = ok(p.gtgt ?? {}) ? p.gtgt : null; if (!u0) { let bs = 1e9; for (const u of b.units) if (ok(u)) { _a.subVectors(u.pos, p.pos); const d = _a.length(), s = d * (1.6 - _a.dot(p.f.fwd) / d) - u.pts * 8 - (u.goal ? 4000 : 0); if (s < bs) { bs = s; u0 = u; } } } if (!u0) return 'There is nothing for them to hit';
    const near = b.units.filter((u) => ok(u) && u.pos.distanceTo(u0.pos) < (b.naval ? 3500 : 700)).sort((x, y) => (y === u0) - (x === u0) || y.pts - x.pts), l = []; for (let i = 0; i < 6; i++) l.push(this.fling(w, near[i % near.length], b.naval ? 17000 : 11500, i, 6)); return { u: u0, l };
  }
  do_atom() { const b = this.b, w = WEAPONS[ATOM[b.nations[0]]], l = b.sites.filter((s) => s.team && s.kind !== 'fleet').map((s) => [s, s.units.filter((u) => !u.dead).reduce((a, u) => a + u.pts, 0)]).sort((x, y) => y[1] - x[1])[0]; if (!l || !l[1]) return 'There is nothing for them to hit'; const u = l[0].units.filter((q) => !q.dead).sort((x, y) => Math.hypot(x.pos.x - l[0].x, x.pos.z - l[0].z) - Math.hypot(y.pos.x - l[0].x, y.pos.z - l[0].z))[0]; return { u, site: l[0], l: [this.fling(w, u, 17000, 0, 1)] }; }
  /** Starts a cruise missile that comes in from our side. */
  fling(w, u, far, i, n) {
    const b = this.b, h = b.homeOf(0), l = Math.hypot(h.x - u.pos.x, h.z - u.pos.z), R = Math.min(far, l * 0.85), a = Math.atan2(h.x - u.pos.x, h.z - u.pos.z) + (i - (n - 1) / 2) * 0.17, x = u.pos.x + Math.sin(a) * R, z = u.pos.z + Math.cos(a) * R, dir = new V3(-Math.sin(a), 0, -Math.cos(a)), pos = new V3(x, b.terrain.surface(x, z) + 320 + i * 14, z), own = { kind: 'call', owner: this.p, team: 0, name: 'Missile strike', alive: true, aim: dir };
    const m = b.shots.launch(own, w, pos, u, null); m.vel.copy(dir).multiplyScalar(w.kind === 'agm' && w.mach > 1.5 ? 420 : 255); m.sent = true; return m;
  }
  /** Shows what others can see: everything during a radar picture, and the bombers of a raid always. */
  look() { const b = this.b, tr = b.track[0], all = b.time < this.sweepT || b.mode === 'waves'; for (const t of b.planes) { if (!t.team || !t.alive || t.out || !(all || (t.slot?.op && t.slot.run))) continue; const s = tr.get(t); if (s) { s.t = b.time; s.how = 1; } else tr.set(t, { t: b.time, how: 1, by: this.p, t0: b.time }); } }

  // ---- wanted aces ------------------------------------------------------------------------------------------
  deckJet(team, rank) { const N = NATIONS[this.b.nations[team]], l = [N.start, ...N.air, ...N.multi, ...N.sea].filter((id) => AIRCRAFT[id].cv && !AIRCRAFT[id].ground); return l.sort((x, y) => Math.abs(AIRCRAFT[x].rank - rank) - Math.abs(AIRCRAFT[y].rank - rank))[0]; }
  /** Somebody with a name comes up to look for the player. */
  hunter(o = {}) {
    const b = this.b, R = b.R, l = (this.cfg.names ?? ACES).filter((a) => !(this.met ??= new Set()).has(a.n)), A = o.who ?? l[Math.floor(R() * l.length)]; if (!A) { this.aceT = undefined; return null; } this.met.add(A.n); this.aceN++; const id = o.id ?? A.jet ?? (b.naval ? this.deckJet(1, b.rank + 1) : NATIONS[b.nations[1]].air[clamp(b.rank, 0, 2)]), s = b.slot({ team: 1, id, load: o.load ?? b.bestLoad(id, 1, false), skill: clamp(A.skill ?? b.skill + 0.3, 0.3, 1), scheme: o.scheme ?? 2, lives: 1, i: 0, name: A.n, extra: true, press: 0.6, ups: { hp: o.hp ?? 1.35, g: 1 }, ace: { ...A, bounty: A.bounty ?? 450 + b.rank * 150 } }), q = b.spawn(s), p = this.p; this.ace = s;
    const h = b.homeOf(1), from = p && !p.out ? p.pos : b.mid, d = Math.hypot(h.x - from.x, h.z - from.z) || 1, k = Math.min(24000, Math.max(9000, d)) / d, at = o.from ?? { x: from.x + (h.x - from.x) * k, z: from.z + (h.z - from.z) * k }; this.put(q, at.x, at.z, at.y ?? lerp(5600, 7400, R()), Math.atan2(from.x - at.x, -(from.z - at.z))); b.ev('ace', { s, p: q, what: 'in' }); return s;
  }
  /** Puts an aircraft somewhere in the air. */
  put(q, x, z, y, hd, v = 262) { q.f.set(_a.set(x, Math.max(y, this.b.terrain.surface(x, z) + 700), z), hd, v); q.f.axes(); q.pilot?.dir.copy(q.f.fwd); q.f.gear = q.f.gearT = 0; }

  // ---- bombers ------------------------------------------------------------------------------------------------
  /** Chooses what comes next in a team battle: a raid to stop, bombers to see through, and late on a nuclear one for whoever is behind. */
  launchOp() {
    const b = this.b, T = b.tickets, R = b.R; if (Math.min(...T) < 12) { this.opT = b.time + 30; return; } const n = this.ops, late = !this.atomic && n > 0 && (b.time > 420 || Math.min(...T) < 52); let kind, team; if (late) { kind = 'atom'; this.atomic = true; team = T[0] < T[1] - 8 ? 0 : T[1] < T[0] - 8 ? 1 : R() < 0.5 ? 0 : 1; } else { team = n === 0 ? (R() < 0.6 ? 1 : 0) : 1 - (this.prev ?? 0); kind = team ? 'raid' : 'escort'; this.prev = team; } if (!this.bombers(kind, team)) this.opT = b.time + 40;
  }
  /** Speed of a bomber on its way in. */
  pace(id) { return Math.min(0.84, AIRCRAFT[id].vsl * 0.86 + 0.1) * 315; }
  /** The way enemy bombers take to a place: past the player's side, and only now and then straight at the player's nose. me: where the player is going to be. */
  route(id, site, o = {}) {
    const b = this.b, R = b.R, h = b.bases[1], f = b.front[1], side = o.side ?? (R() < 0.5 ? -1 : 1) * lerp(8000, 13000, R()), p = b.me?.plane, up = !!p?.alive && !p.out, fly = up && !p.f.onGround, q = o.me ?? (fly ? p.pos : b.homeOf(0)); return { side, ...wayIn(R, { site, from: Math.atan2(h.x - f.x * 2500 - f.z * side - site.x, site.z - (h.z - f.z * 2500 + f.x * side)), v: this.pace(id), secs: o.far ?? 150, head: o.head, me: { x: q.x, z: q.z, v: p ? clamp(p.spec.vsl * 262, 165, 290) : 270, wait: o.me || fly ? 0 : up ? 40 : 20 } }) };
  }
  bombers(kind, team, o = {}) {
    const b = this.b, R = b.R, sites = b.sites.filter((s) => s.team !== team && s.kind !== 'fleet' && s.units.some((u) => !u.dead)), B = NATIONS[b.nations[team]].bomb; if (!sites.length && !o.site) return null; this.ops++; const atom = kind === 'atom', site = o.site ?? sites.sort((x, y) => y.units.filter((u) => !u.dead).length - x.units.filter((u) => !u.dead).length)[Math.floor(R() * Math.min(2, sites.length))], id = o.id ?? (atom ? B[1] : B[b.rank > 1 && R() < 0.75 ? 1 : 0]), n = o.n ?? (atom ? 1 : (b.o.size ?? 8) >= 8 ? 3 : 2), [ld, drop] = atom ? [NUKES[id] ?? 0, 1] : DROP[id] ?? [b.bestLoad(id, 0.5, true), 4], op = (this.op = { kind, team, site, way: null, id, n, slots: [], t0: b.time, drop: 0, mine: 0 });
    const h = b.bases[team], f = b.front[team], far = o.far ?? (atom ? 165 : 150), W = team ? o.way ?? this.route(id, site, { ...o, far }) : null, side = W?.side ?? o.side ?? (R() < 0.5 ? -1 : 1) * lerp(8000, 13000, R()), v = this.pace(id), hx = h.x - f.x * 2500 - f.z * side, hz = h.z - f.z * 2500 + f.x * side, l = Math.hypot(site.x - hx, site.z - hz), D = Math.min(l, v * far), path = W ?? { P: [{ x: site.x - ((site.x - hx) / l) * D, z: site.z - ((site.z - hz) / l) * D }, site] }, [S0, S1] = path.P, l1 = Math.hypot(S1.x - S0.x, S1.z - S0.z) || 1, ux = (S1.x - S0.x) / l1, uz = (S1.z - S0.z) / l1, x0 = S0.x, z0 = S0.z, hd = Math.atan2(ux, -uz), alt = (o.alt ?? (atom ? 6400 : 4600)) + R() * 700;
    for (let i = 0; i < n; i++) { const w = (i - (n - 1) / 2) * 230, back = Math.abs(i - (n - 1) / 2) * 190, L = lane(path, w, back), T = L.at(-1), s = b.slot({ team, id, load: ld, skill: 0.5, scheme: o.scheme ?? (atom ? 1 : 0), lives: 1, i, extra: true, op, run: { x: T.x, z: T.z, via: L.slice(1, -1), hx: h.x - f.x * 9000 + f.z * side * 0.4, hz: h.z - f.z * 9000 - f.x * side * 0.4, alt: alt + i * 45, left: drop, site, kt: atom } }), q = b.spawn(s); this.put(q, L[0].x, L[0].z, alt + i * 45, hd, v); op.slots.push(s); } op.way = W;
    for (let i = 0; i < (o.guards ?? 2); i++) { const j = b.pickJet(team, i, b.rank, false), s = b.slot({ team, id: j, load: b.bestLoad(j, 0.6, false), skill: clamp((team ? b.skill : 0.5) + 0.05, 0.1, 1), scheme: 1, lives: 1, i: i + 4, extra: true, guard: op }), q = b.spawn(s), w = i ? 900 : -900; this.put(q, x0 + ux * 900 - uz * w, z0 + uz * 900 + ux * w, alt + 500, hd, 255); } this.look(); b.ev('op', { op, what: 'start', pos: op.slots[0].plane.pos }); return op;
  }
  /** Is the leader of a formation still there to be guarded? */
  lead(op) { for (const s of op.slots) if (s.plane?.alive && !s.plane.out) return s.plane; return null; }
  on_dropped({ p }) { const op = p.slot?.op; if (op) op.drop++; }
  watch() {
    const b = this.b, op = this.op; if (!op.slots.every((s) => s.run.gone || (s.run.done && b.time > s.run.turn + 6) || !s.plane.alive || s.plane.out)) return; /* over once everybody has dropped, or is down */ this.op = null; this.opT = b.time + 30 + b.R() * 30; const T = b.tickets, hit = (t, v) => { if (b.mode === 'battle') T[t] = Math.max(0, T[t] - v); }, atom = op.kind === 'atom', done = op.drop > 0;
    if (op.team) { if (done) hit(0, atom ? 12 : 2.5 * op.drop); else { hit(1, atom ? 5 : 2); if (op.mine) this.give(atom ? 'atom' : 'raid'); } } else if (done) { hit(1, atom ? 12 : 2.5 * op.drop); if (this.p?.alive && !this.p.out) this.give('escort'); } b.ev('op', { op, what: op.team ? (done ? 'through' : 'stopped') : done ? 'done' : 'lost' });
  }
}

// ---- wave after wave ------------------------------------------------------------------------------------------------
/** Three aircraft, one wingman, and attackers that never stop coming. */
export function waves(b) {
  const o = b.o; b.slot({ team: 0, player: true, name: 'You', lives: 3, skill: 1, i: 0, first: o.start, ...o.player }); const id = b.pickJet(0, 1, b.rank, false); b.slot({ team: 0, id, load: b.bestLoad(id, 0.6, false), skill: 0.6, scheme: 1, lives: 99, i: 3 }); b.wave = 0; b.waveT = 7; b.on((e, d) => { const q = d.p, p = b.me.plane; if (e !== 'spawn' || !q || q.team || q.player || b.time < 5 || !p?.alive || p.out) return; b.flair.put(q, p.pos.x - p.f.fwd.x * 4500, p.pos.z - p.f.fwd.z * 4500, p.pos.y + 400, Math.atan2(p.f.fwd.x, -p.f.fwd.z)); }); // the wingman comes back close by
  defendBase(b, 0, b.R); for (const s of b.slots) b.spawn(s); b.begin();
}
export function waveRules(b, dt) {
  const me = b.me, p = me.plane, F = b.flair; if (!p?.alive || p.out) { if (me.lives <= 0 && (b.fallT = (b.fallT ?? 0) + dt) > 3) b.finish(b.wave > 5 ? 0 : 1); return; } const left = b.planes.filter((q) => q.team === 1 && q.alive && !q.out); b.left = left.length; const hot = clamp((b.time - (b.waveAt ?? 0) - 12) / 30); for (const q of left) q.slot.press = Math.max(hot, q.slot.ace ? 0.6 : 0); // first the long shots, then they come in close
  for (const q of left) if (q.pilot?.mode === 'home' && q.pos.distanceTo(p.pos) > 15000) { q.lander = null; q.out = true; b.gone(q); } // with nothing left to shoot they go home for good
  if (b.waveT != null) { const h = b.homeOf(0), go = b.rest && (p.f.onGround || (need(p) && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < 14000)); if (go) b.waveT = Math.max(b.waveT, 25); else if (b.rest && !need(p)) { b.rest = false; b.waveT = Math.min(b.waveT, 15); } if ((b.waveT -= dt) <= 0) { b.waveT = null; nextWave(b); } return; } if (left.length) return;
  const n = b.wave; b.award(p, 60 + n * 40, 'Wave beaten'); if (n === 5) F.give('wave'); b.rest = !!need(p) || p.hp < p.maxHp * 0.6 || p.groups.reduce((a, g) => a + g.n, 0) < p.groups.reduce((a, g) => a + g.max, 0) * 0.35; b.waveT = b.rest ? 90 : 14; b.ev('wave', { n, done: true, rest: b.rest });
}
function nextWave(b) {
  b.waveAt = b.time; const n = ++b.wave, R = b.R, F = b.flair, p = b.me.plane, c = Math.min(7, 2 + Math.floor((n - 1) * 0.5) - (n % 3 ? 0 : 1)), rank = clamp(b.rank - 1 + Math.floor((n + 1) / 3), 0, 3), k = clamp(b.skill * 0.55 + (n - 1) * 0.045, 0.05, 1), f = b.front[1], a0 = Math.atan2(-f.x, -f.z) + (R() - 0.5) * 1.9; b.slots = b.slots.filter((s) => s.team === 0 || !s.out);
  for (let i = 0; i < c; i++) { const id = b.pickJet(1, i, rank, false), s = b.slot({ team: 1, id, load: b.bestLoad(id, k, !!AIRCRAFT[id].ground), skill: clamp(k + (R() - 0.5) * 0.25, 0.05, 1), scheme: Math.floor(R() * 3), lives: 1, i, extra: true }), q = b.spawn(s), a = a0 + (i - (c - 1) / 2) * 0.09, d = 17500 + (i % 2) * 900; F.put(q, p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, clamp(p.pos.y + (R() - 0.4) * 2600, 2600, 8200), Math.atan2(-Math.sin(a), Math.cos(a))); }
  const ace = n % 3 === 0 ? F.hunter() : null; if (!ace && n % 3 === 0) F.met?.clear(); b.left = c + (ace ? 1 : 0); b.ev('wave', { n, count: b.left, ace, id: b.slots.at(-1).id });
}
