// Missions of the campaign: a chain of goals with their own people in the air
// and on the ground, two extra goals, and a squadron whose aircraft the player
// can take over. What happens where is written down as data; this carries it out.
//
// Places are [t, w, height]: t from 0, the home airfield, to 1, the other one,
// and w metres to the right of that line.
import { need } from './field.js';
import { AIRCRAFT } from '../data/aircraft.js';
import { carrierFor } from '../data/ships.js';
import { WEAPONS } from '../data/weapons.js';
import { clamp, lerp } from '../lib/util.js';
import { lane, wayIn } from './approach.js';
import { Unit, defendBase, flatSpot, placeFleet, placeSite } from './ground.js';
import { duelShips, placeNavy } from './navy.js';
import { Prize } from './prize.js';
import { covert } from './stealth.js';
import { BOSS, FAR, RUN_IN, SPOT, ahead, cruise, flank, opening, pull } from './tempo.js';

const hyp = Math.hypot, WAR = ['bomb', 'gbu', 'agm', 'rocket'];
/** What counts as a target when a goal does not say so. */
const TARGETS = ['depot', 'post', 'radar', 'sam', 'tubes', 'fuel', 'cargo', 'tanker', 'toll', 'rig', 'watch', 'mast', 'strong', 'silo', 'citadel'];
/** What the pilots of the Cordon call themselves. */
const NAMES = ['Hasp', 'Tollgate', 'Ratchet', 'Drawbar', 'Bollard', 'Sluice', 'Turnkey', 'Capstan', 'Shackle', 'Boom'];
const alive = (s) => !!s.plane?.alive && !s.plane.out;
/** The loadout a computer pilot takes along for a job; never nuclear. */
export function loadFor(id, ag, sea = false) {
  const L = AIRCRAFT[id].loads.map((l, i) => [l, i]).filter(([l]) => !l.it.some(([w]) => WEAPONS[w].kt)), has = (l, f) => l.it.some(([w]) => f(WEAPONS[w])), war = (w) => WAR.includes(w.kind) && !w.sea; const q = sea ? L.filter(([l]) => has(l, (w) => w.sea)) : ag ? L.filter(([l]) => has(l, war)) : L.filter(([l]) => !has(l, (w) => WAR.includes(w.kind))); return (q[0] ?? L[0] ?? [0, 0])[1];
}

/** A way from a to b that keeps to low ground, as points about gap metres apart. */
export function lowWay(T, a, b, { cell = 700, gap = 2600 } = {}) {
  const m = 9000, x0 = Math.min(a.x, b.x) - m, z0 = Math.min(a.z, b.z) - m, W = Math.ceil((Math.abs(a.x - b.x) + 2 * m) / cell), H = Math.ceil((Math.abs(a.z - b.z) + 2 * m) / cell), N = W * H, at = (p) => clamp(Math.round((p.z - z0) / cell), 0, H - 1) * W + clamp(Math.round((p.x - x0) / cell), 0, W - 1), h = new Float32Array(N), G = new Float64Array(N).fill(1e12), from = new Int32Array(N).fill(-1), done = new Uint8Array(N); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) h[j * W + i] = T.surface(x0 + i * cell, z0 + j * cell);
  let low = 1e9; for (const v of h) low = Math.min(low, v); const S = at(a), E = at(b), Q = [[0, S]], push = (v) => { Q.push(v); let i = Q.length - 1; while (i) { const p = (i - 1) >> 1; if (Q[p][0] <= Q[i][0]) break; [Q[p], Q[i]] = [Q[i], Q[p]]; i = p; } }, pop = () => { const t = Q[0], l = Q.pop(); if (Q.length) { Q[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[i][0] <= Q[c][0]) break; [Q[c], Q[i]] = [Q[i], Q[c]]; i = c; } } return t; }; G[S] = 0;
  while (Q.length) { const [, c] = pop(); if (done[c]) continue; done[c] = 1; if (c === E) break; const i = c % W, j = (c / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = i + dx, z = j + dz; if (x < 0 || z < 0 || x >= W || z >= H) continue; const n = z * W + x; if (done[n]) continue; const up = Math.max(0, h[n] - low), g = G[c] + hyp(dx, dz) * (1 + (up / 130) ** 1.5 + Math.abs(h[n] - h[c]) / 90); if (g < G[n]) { G[n] = g; from[n] = c; push([g + hyp((E % W) - x, ((E / W) | 0) - z), n]); } } }
  let P = []; for (let c = E; c >= 0; c = from[c]) P.unshift({ x: x0 + (c % W) * cell, z: z0 + ((c / W) | 0) * cell }); if (P.length < 2) P = [a, b]; P[0] = { x: a.x, z: a.z }; P[P.length - 1] = { x: b.x, z: b.z }; for (let k = 0; k < 2; k++) P = P.map((p, i) => (i && i < P.length - 1 ? { x: (P[i - 1].x + p.x * 2 + P[i + 1].x) / 4, z: (P[i - 1].z + p.z * 2 + P[i + 1].z) / 4 } : p));
  const o = []; let run = 0; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], l = hyp(q.x - p.x, q.z - p.z) || 1; let d = gap - run; while (d <= l) { o.push({ x: lerp(p.x, q.x, d / l), z: lerp(p.z, q.z, d / l) }); d += gap; } run = (run + l) % gap; } const e = o.at(-1); if (e && hyp(e.x - b.x, e.z - b.z) < gap * 0.5) o.pop(); o.push({ x: b.x, z: b.z }); return o;
}

/** How each kind of goal starts, how it goes on, and what it has to say for itself. c is the running goal, c.s how it was written down. */
const STEPS = {
  /** Aircraft to shoot down; some try to get away instead. */
  down: {
    step(M, c) { if (M.left(c) || c.due.length) return; if (c.away > (c.s.slip ?? 0)) M.fail(c.s.lost ?? 'They got away'); else M.next(); },
    view: (M, c) => ({ n: c.fell, of: c.all }),
  },
  /** Bombers to stop before they drop. They fly lower while the player still has to get off the ground, or nobody would catch them on the climb. */
  raid: {
    begin(M, c) { const s = c.s, F = M.b.flair, g = this.way(M, c); c.op = F.bombers(s.atom ? 'atom' : 'raid', 1, { site: g, id: s.bombers[0], n: s.bombers[1], guards: 0, far: s.far, alt: s.alt ?? (M.up ? undefined : 2700), scheme: 'cordon', way: c.way }); c.all = s.bombers[1]; },
    /** Settles where they are going to come from, so that whoever takes off or is put into the air can be told. me: where the player is going to be */
    way(M, c, me) { const s = c.s, g = (c.site ??= M.site(s.site ?? 'home')); c.way ??= M.b.flair.route(s.bombers[0], g, { far: s.far ?? (s.atom ? 165 : 150), side: s.side, head: s.head ?? (M.spec.odd ? undefined : false), me }); return g; },
    step(M, c) { const F = M.b.flair; if (F.op === c.op) return; if (c.op.drop > (c.s.allow ?? 0)) M.fail(c.s.lost ?? `The bombs came down on ${c.site.name}`); else { for (const s of c.men) if (alive(s)) M.leave(s); M.next(); } },
    view: (M, c) => { const L = c.op.slots, w = L.map((s) => s.plane).filter((q) => q.alive && !q.out).map((q) => hyp(q.pos.x - c.site.x, q.pos.z - c.site.z)); return { n: L.filter((s) => !alive(s) && !s.run.hot).length, of: L.length, note: w.length ? `${Math.max(0, Math.min(...w) / 1000).toFixed(0)} km from ${c.site.name}` : null, marks: [{ pos: c.site, label: cap(c.site.name), ward: 1 }] }; },
  },
  /** Friends who only want to get somewhere. */
  escort: {
    begin(M, c) { const s = c.s, W = s.route.map((q) => M.at(q)), id = s.who[0], n = s.who[1], v = Math.min(0.84, AIRCRAFT[id].vsl * (AIRCRAFT[id].ground ? 0.86 : 0.62) + 0.06) * (s.v ?? 300), a = W[0], b = W[1], h = Math.atan2(b.x - a.x, -(b.z - a.z)); c.vip = []; for (let i = 0; i < n; i++) { const w = (i - (n - 1) / 2) * Math.max(120, AIRCRAFT[id].span * 4), y = (s.route[0][2] ?? 3200) + i * 30, S = M.b.slot({ team: 0, id, load: s.load ?? loadFor(id, false), skill: 0.4, scheme: s.scheme ?? 'freight', lives: 1, i, extra: true, vip: s.name ?? 'Our people', name: n > 1 ? `${s.name ?? 'Flight'} ${i + 1}` : s.name, ups: { hp: s.hp ?? 3 }, run: { x: b.x, z: b.z, alt: y, left: 0, ferry: W.slice(1), site: null, v } }), q = M.b.spawn(S); M.b.flair.put(q, a.x + Math.cos(h) * w, a.z + Math.sin(h) * w, y, h, v); if (!s.armed) { q.groups.length = 0; q.fixed.length = 0; q.f.tankFuel = 0; q.weigh(); } c.vip.push(S); } c.need = s.need ?? n; },
    step(M, c) { const home = c.vip.filter((s) => s.run.home).length, up = c.vip.filter((s) => alive(s) && !s.run.home).length; if (home + up < c.need) return M.fail(c.s.lost ?? `${c.s.name ?? 'The flight'} did not make it`); if (!up || (c.men.length && !c.due.length && !M.left(c) && c.lull > 5)) M.next(); },
    view(M, c) { const l = c.vip.find((s) => alive(s) && !s.run.home), p = l?.plane, W = l?.run.ferry; let d = 0; if (p) { let q = p.pos; for (const w of W) { d += hyp(w.x - q.x, w.z - q.z); q = w; } } return { n: c.vip.filter((s) => s.run.home).length, of: c.all0 ?? c.vip.length, bar: p ? [clamp(p.hp / p.maxHp), c.s.name ?? 'Convoy'] : null, far: p ? d : null }; },
  },
  /** Things on the ground to destroy. */
  hit: {
    place(M, c) { c.sites = c.s.sites.map(([kind, t, w, o]) => M.put(kind, 1, t, w, o)).filter(Boolean); },
    begin(M, c) { const want = c.s.goals ?? TARGETS; c.goal = c.sites.flatMap((s) => s.units).filter((u) => want.includes(u.type)); if (!c.goal.length) c.goal = c.sites.flatMap((s) => s.units); const n = c.s.need ?? 1; c.need = clamp(n > 1 ? n : Math.ceil(c.goal.length * n), 1, c.goal.length); for (const u of c.goal) if (!u.dead) u.goal = true; M.b.need = c.need; M.b.done = c.goal.filter((u) => u.dead).length; },
    step(M, c) { if (c.goal.filter((u) => u.dead).length >= c.need) M.next(); },
    end(M, c) { for (const u of c.goal ?? []) u.goal = false; },
    view(M, c) { const l = c.goal.filter((u) => !u.dead), p = M.p?.pos ?? l[0]?.pos, u = l.sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0]; return { n: Math.min(c.need, c.goal.length - l.length), of: c.need, marks: u && u.pos.distanceTo(p) > 5200 ? [{ pos: u.pos, label: c.s.area ?? 'Target area', go: 1 }] : [] }; },
  },
  /** Something of ours that has to be left standing. */
  hold: {
    place(M, c) { const [k, t, w, o] = c.s.site ?? ['home']; c.site = k === 'home' ? M.site('home') : M.put(k, 0, t, w, o); },
    begin(M, c) { c.ward = c.site.units.filter((u) => !['flak', 'gun', 'sam', 'tubes'].includes(u.type) || c.site.kind === 'base'); for (const u of c.ward) { u.ward = true; if (!u.dead) u.hp *= c.s.hp ?? 2.4; } M.b.freeBase = c.site.kind === 'base'; c.lose = c.s.lose ?? 0.6; },
    step(M, c) { if (M.hurt(c.ward) >= c.lose) return M.fail(c.s.lost ?? `${cap(c.site.name)} is gone`); if (!c.due.length && !M.left(c)) return M.next(); if (c.s.time && c.t > c.s.time) { for (const s of c.men) if (alive(s) && !s.ace) M.leave(s); M.next(); } },
    end(M, c) { for (const u of c.ward) u.ward = false; M.b.freeBase = false; },
    view: (M, c) => ({ bar: [clamp(1 - M.hurt(c.ward) / c.lose), cap(c.site.name), 1], left: c.s.time ? Math.max(0, c.s.time - c.t) : null, marks: [{ pos: c.site, label: cap(c.site.name), ward: 1 }], note: c.s.time ? null : `${c.fell} of ${c.all} attackers down` }),
  },
  /** Places to look at from low and close. */
  photo: {
    place(M, c) { M.points(c); },
    begin(M, c) { c.r = c.s.r ?? 850; c.top = c.s.top ?? 900; },
    step(M, c) { const p = M.p; if (!p) return; for (const q of c.pts) if (!q.done && hyp(p.pos.x - q.x, p.pos.z - q.z) < c.r && p.pos.y - q.y < c.top) { q.done = true; M.b.ev('photo', { q, n: c.pts.filter((v) => v.done).length, of: c.pts.length }); } if (c.pts.every((q) => q.done)) M.next(); },
    view: (M, c) => ({ n: c.pts.filter((q) => q.done).length, of: c.pts.length, marks: c.pts.filter((q) => !q.done).map((q) => ({ pos: q, label: q.n, go: 1, r: c.r })), hint: M.high(c) }),
  },
  /** Away from here with people behind: to a place out of their reach, or until nobody is left who minds. */
  dash: {
    begin(M, c) { const q = M.at(c.s.to); c.r = c.s.r ?? 2400; c.to = { x: q.x, z: q.z, y: Math.max(0, M.T.surface(q.x, q.z)) }; },
    step(M, c) { const p = M.p; if (!p) return; if (hyp(p.pos.x - c.to.x, p.pos.z - c.to.z) > c.r && (M.left(c) || c.due.length)) return; for (const s of c.men) if (alive(s)) M.leave(s); M.next(); },
    view: (M, c) => ({ note: M.left(c) ? `${M.left(c)} behind you` : null, marks: [{ pos: c.to, label: c.s.n ?? 'Out of here', go: 1, r: c.r }] }),
  },
  /** Smoke signals: only one of them is the right one. */
  find: {
    place(M, c) { M.points(c); },
    begin(M, c) { c.r = c.s.r ?? 800; c.top = c.s.top ?? 650; c.true = Math.max(1, Math.floor(M.b.R() * c.pts.length)); c.seen = 0; M.smoke = c.pts.map((q) => ({ x: q.x, y: q.y, z: q.z })); },
    step(M, c) { const p = M.p; if (!p) return; for (const q of c.pts) if (!q.done && hyp(p.pos.x - q.x, p.pos.z - q.z) < c.r && p.pos.y - q.y < c.top) { q.done = true; const ok = c.seen++ === c.true || c.seen === c.pts.length; M.b.ev('found', { q, ok, name: c.s.name }); if (ok) { M.spot = q; M.smoke = [q]; return M.next(); } M.smoke = M.smoke.filter((v) => v.x !== q.x); } },
    view: (M, c) => ({ marks: c.pts.filter((q) => !q.done).map((q) => ({ pos: q, label: 'Smoke', go: 1, r: c.r })), hint: M.high(c) }),
  },
  /** Low through a row of gates, against the clock. */
  run: {
    place(M, c) { const T = M.b.terrain, s = c.s, a = M.at(s.from), b = M.at(s.to), W = s.straight ? [a, b] : lowWay(T, a, b, { gap: s.gap ?? 2800 }); c.h = s.h ?? 260; c.g = (s.straight ? W : [a, ...W]).map((q, i, l) => { const n = l[Math.min(i + 1, l.length - 1)], p = l[Math.max(0, i - 1)], d = hyp(n.x - p.x, n.z - p.z) || 1; let top = -1e9; for (let k = -2; k <= 2; k++) top = Math.max(top, T.surface(q.x + ((n.x - p.x) / d) * k * 160, q.z + ((n.z - p.z) / d) * k * 160)); return { x: q.x, z: q.z, y: top + c.h * 0.55, g: top, dx: (n.x - p.x) / d, dz: (n.z - p.z) / d }; }); },
    begin(M, c) { c.i = 0; c.clean = 0; c.missed = 0; M.path = c.g; },
    step(M, c) { const p = M.p; if (!p) return; const q = c.g[c.i], x = p.pos.x - q.x, z = p.pos.z - q.z, along = x * q.dx + z * q.dz, off = Math.abs(x * -q.dz + z * q.dx); if (along < -60 || along > 2500) return; if (off > 2600) return; const ok = off < 420 && p.pos.y - q.g < c.h * 1.35; if (ok) c.clean++; else c.missed++; M.b.ev('gate', { i: c.i, of: c.g.length, ok, low: p.pos.y - q.g < c.h * 1.35 }); M.gates = { clean: c.clean, missed: c.missed, of: c.g.length }; if (++c.i >= c.g.length) M.next(); },
    end(M) { M.path = null; },
    view: (M, c) => ({ n: c.i, of: c.g.length, gates: c.g, at: c.i, marks: [{ pos: c.g[Math.min(c.i, c.g.length - 1)], label: c.i ? 'Next gate' : 'First gate', go: 1, quiet: 1 }], hint: M.p && M.p.pos.y - M.b.terrain.surface(M.p.pos.x, M.p.pos.z) > c.h * 1.9 && c.i ? 'Lower' : null }),
  },
  /** Somebody with a name. */
  ace: {
    begin(M, c) { const s = c.s, b = M.b; b.skill = M.skill; c.a = b.flair.hunter({ who: { ...s.ace, bounty: s.ace.bounty ?? 600 }, id: s.id, hp: s.hp, load: s.load, from: s.from ? M.at(s.from) : { ...ahead(b.R, M.p?.pos ?? b.homeOf(0), b.homeOf(1), BOSS, M.up, 0.6), y: clamp((M.p?.pos.y ?? 4000) + 900, 3600, 7600) }, scheme: s.scheme ?? 'cordon' }); if (s.press) c.a.press = s.press; c.a.boss = true; c.marks = s.marks ?? [0.66, 0.33]; if (s.ir ?? 1) { const q = c.a.plane; q.groups = q.groups.filter((g) => g.w.kind !== 'aam' || g.w.k === 'ir'); q.weigh(); } if (s.leave) { c.a.fated = true; c.a.plane.keepT = Infinity; } },
    step(M, c) { const s = c.a, p = s.plane; if (alive(s) && !s.run && p.hp < p.maxHp * (c.marks[0] ?? -1)) { c.marks.shift(); M.stagger(c, s, (c.phase = (c.phase ?? 0) + 1)); } if (c.s.leave && alive(s) && !s.run && p.hp < p.maxHp * c.s.leave) { M.talk([[s.name, c.s.bye ?? 'Another day.', 1]]); M.leave(s, true); M.b.ev('ace', { s, p, what: 'left' }); M.b.flair.ace = null; return M.next(); } if (!alive(s) && !s.fresh) M.next(); },
    view: (M, c) => ({ boss: alive(c.a) ? { v: clamp(c.a.plane.hp / c.a.plane.maxHp), n: c.a.name, id: c.a.id, at: c.marks } : null, note: M.left(c) ? `${M.left(c)} ${M.left(c) > 1 ? 'friends' : 'friend'} with them` : null }),
  },
  /** Back on the ground at home. */
  land: {
    step(M) { if (M.parked()) M.next(); },
    view: (M) => ({ marks: [{ pos: M.b.homeOf(0), label: M.b.naval ? 'Carrier' : 'Home', go: 1 }] }),
  },
  /** Marked ships of another fleet. */
  sink: {
    begin(M, c) { const all = M.b.fleets[1].ships.filter((u) => !u.k.sub).sort((x, y) => (c.s.flag ? (y.flag ? 1 : 0) - (x.flag ? 1 : 0) : 0) || y.pts - x.pts), n = c.s.n ?? 3; c.goal = c.s.flag === 1 && n === 1 ? all.slice(0, 1) : all.slice(0, n); for (const u of c.goal) u.goal = true; c.need = Math.min(c.s.need ?? c.goal.length, c.goal.length); M.b.need = c.need; M.b.done = 0; },
    step(M, c) { if (c.goal.filter((u) => u.dead).length >= c.need) M.next(); },
    view(M, c) { const l = c.goal.filter((u) => !u.dead), p = M.p?.pos; return { n: Math.min(c.need, c.goal.length - l.length), of: c.need, marks: l.length && p && l[0].pos.distanceTo(p) > 6500 ? [{ pos: l[0].pos, label: 'Their ships', go: 1 }] : [] }; },
  },
  /** Waves with anti-ship missiles against our own ships. */
  guard: {
    begin(M, c) { c.w = 0; c.waves = c.s.waves; c.wait = 4; c.flag = M.b.fleets[0].flag ?? M.b.fleets[0].ships[0]; M.b.relK = 0.6; },
    step(M, c, dt) { if (c.flag.dead) return M.fail(c.s.lost ?? `We lost the ${c.flag.k.short}`); const sky = M.b.shots.missiles.some((m) => m.w.sea && m.team === 1), left = c.men.some((s) => alive(s) && s.plane.groups.some((g) => g.n > 0 && g.w.sea)); if (c.wait != null) { if ((c.wait -= dt) <= 0) { c.wait = null; const l = c.waves[c.w++], side = (M.b.R() - 0.5) * 1.5; l.forEach(([id, n, o = {}], j) => { const way = M.b.sweep(side + j * 0.35, c.w > 1 ? 125 : 150); for (let i = 0; i < n; i++) M.man(c, id, { ...o, raid: { side: side + j * 0.35, way, i, n, st: !o.fight, w: c.w } }); }); M.b.ev('wave', { n: c.w, of: c.waves.length, count: l.reduce((a, q) => a + q[1], 0), id: l[0][0], side }); } } else if (!left && !sky && (M.left(c) < 2 || (c.quiet = (c.quiet ?? 0) + dt) > 40)) { c.quiet = 0; if (c.w >= c.waves.length) return M.next(); c.wait = 24; M.b.ev('wave', { n: c.w, of: c.waves.length, done: true }); } },
    view: (M, c) => { const m = M.b.shots.missiles.filter((q) => q.w.sea && q.team === 1).length; return { note: c.wait != null && c.w ? `Next wave in ${Math.max(1, Math.ceil(c.wait))}` : c.w ? `Wave ${c.w} of ${c.waves.length}` : 'Stand by', bar: [clamp(c.flag.hp / c.flag.k.hp), c.flag.k.short, 1], alarm: m ? `${m} ${m > 1 ? 'missiles' : 'missile'} inbound` : null }; },
  },
  /** Unseen through a net of radars. The rules are those of a stealth strike. */
  covert: { step() {}, view: (M) => { const b = M.b, N = b.net; return N.phase === 'out' ? { sub: 'Follow the way out' } : { n: b.done, of: b.need }; } },
  /** A pause for people to talk. */
  wait: { step(M, c) { if (c.t > (c.s.s ?? 8)) M.next(); }, view: () => ({}) },
};
const cap = (t) => t[0].toUpperCase() + t.slice(1);
export const KINDS_OF_GOAL = Object.keys(STEPS);

/** The extra goals: n: what it says in the briefing; test at the end, and while flying: true done, false lost, null open. */
export const EXTRAS = {
  time: { n: (e) => `Finish within ${Math.floor(e.t / 60)}:${String(e.t % 60).padStart(2, '0')}`, now: (M, e) => (M.phase !== 'on' ? undefined : M.b.time > e.t ? false : null), end: (M, e) => M.wonAt <= e.t },
  whole: { n: () => 'Lose no aircraft', now: (M) => (M.log.lost.length ? false : null), end: (M) => !M.log.lost.length },
  self: { n: () => 'Do not get shot down yourself', now: (M) => (M.log.fell ? false : null), end: (M) => !M.log.fell },
  kills: { n: (e) => `Shoot down ${e.n} yourself`, now: (M, e) => (M.mine() >= e.n ? true : null), end: (M, e) => M.mine() >= e.n, of: (M, e) => [Math.min(M.mine(), e.n), e.n] },
  gun: { n: (e) => (e.n > 1 ? `Shoot down ${e.n} with the gun` : 'Shoot one down with the gun'), now: (M, e) => (M.log.guns >= e.n ? true : null), end: (M, e) => M.log.guns >= e.n, of: (M, e) => [Math.min(M.log.guns, e.n), e.n] },
  ground: { n: (e) => `Destroy ${e.n} ground targets yourself`, now: (M, e) => (M.log.dirt >= e.n ? true : null), end: (M, e) => M.log.dirt >= e.n, of: (M, e) => [Math.min(M.log.dirt, e.n), e.n] },
  wing: { n: (e) => `Let your wing shoot down ${e.n}`, now: (M, e) => (M.wings() >= e.n ? true : null), end: (M, e) => M.wings() >= e.n, of: (M, e) => [Math.min(M.wings(), e.n), e.n] },
  none: { n: () => 'Let no bomb fall', now: (M) => (M.log.bombs ? false : null), end: (M) => !M.log.bombs },
  all: { n: () => 'Bring every one of them through', now: (M) => (M.log.vips ? false : null), end: (M) => !M.log.vips },
  low: { n: (e) => `Miss no more than ${e.n} ${e.n === 1 ? 'gate' : 'gates'}`, now: (M, e) => (M.gates?.missed > e.n ? false : null), end: (M, e) => (M.gates?.missed ?? 9) <= e.n },
  home: { n: () => 'Land at home', now: (M) => (M.landed ? true : null), end: (M) => !!M.landed },
  sound: { n: () => 'Bring your aircraft home with half its strength left', now: () => null, end: (M) => !!M.p && M.p.hp >= M.p.maxHp * 0.5 && !M.log.fell },
  ghost: { n: () => 'Never be seen', now: (M) => (M.b.net?.alarms ? false : null), end: (M) => !!M.b.net && !M.b.net.alarms },
  sites: { n: (e) => e.text ?? 'Destroy their air defences too', now: (M) => (M.spare.length && M.spare.every((u) => u.dead) ? true : null), end: (M) => M.spare.length > 0 && M.spare.every((u) => u.dead), of: (M) => [M.spare.filter((u) => u.dead).length, M.spare.length] },
  ward: { n: () => 'Keep damage on the ground under a third', now: (M) => (M.worst > 0.33 ? false : null), end: (M) => M.worst <= 0.33 },
};

/** Goals that are about aircraft: the next group comes as soon as the last one is gone. */
const AIRY = ['down', 'ace', 'escort', 'hold'];
/** How long fighters stay around when shooting them down is not what the goal is about, s: then they are short of fuel. */
const FUEL = { hit: 190, photo: 170, run: 170, sink: 240, find: 200, land: 90 };

/** Goals during which more of them may turn up, and titles that say how many there are. */
const BUSY = ['down', 'escort', 'hold', 'raid', 'guard', 'ace', 'hit', 'sink', 'dash'], COUNTED = /\b(one|two|three|four|five|six|both|pair)\b/i;
/** The same mission with n more enemy fighters in every goal, for the higher difficulties. They come a little later than the rest. */
export function crowd(S, n = 0) {
  if (!n || S.covert) return S; return { ...S, steps: S.steps.map((s) => {
    if (!BUSY.includes(s.k) || (s.k === 'down' && COUNTED.test(s.t))) return s; const all = [...(s.foes ?? []), ...(s.more ?? []).flatMap((m) => m.foes ?? []), ...(s.calls ?? []).flatMap((c) => c?.foes ?? (Array.isArray(c) ? c : []))], g = all.find(([, , o = {}]) => !o.job && !o.ace) ?? null, id = g?.[0] ?? (s.k === 'ace' ? S.pool?.[0] ?? s.id : null);
    return id ? { ...s, more: [...(s.more ?? []), { at: 22, crowd: n, foes: [[id, n, {}]] }] } : s; }) };
}
/** Said when there is time to go home. */
const CALMS = ['The sky is quiet for a minute or two. Come home and reload.', 'Nobody close. Land now, the crew is waiting with the trolleys.', 'You have time. Get new weapons before the next ones turn up.'];
export class Mission {
  /** spec: the mission as written down; squad: [{craft, mate, id, load, name, skill, scheme, ups}] */
  constructor(b, spec, squad = []) {
    Object.assign(this, { b, spec, squad, i: -1, cur: null, phase: 'on', wonAt: 1e9, why: '', gap: 0, landed: false, spot: null, smoke: null, path: null, gates: null, spare: [], worst: 0, skill: b.skill, log: { kills: [], ground: [], lost: [], fell: 0, guns: 0, dirt: 0, bombs: 0, vips: 0 }, extra: (spec.bonus ?? []).map((e) => ({ ...e, ok: null })), allies: [], T: b.terrain, tick: 0, prize: b.o?.prize && !spec.covert ? new Prize(this, b.o.prize) : null }); b.on((e, d) => this[`on_${e}`]?.(d));
  }
  get p() { const p = this.b.me?.plane; return p?.alive && !p.out ? p : null; }
  /** Everybody a mission brings along, so that they can be painted before they turn up: [{ id, scheme }] */
  static cast(S, prize = null) {
    const l = [], add = (id, scheme) => { if (AIRCRAFT[id] && !l.some((q) => q.id === id && q.scheme === scheme)) l.push({ id, scheme }); }, group = (g) => { for (const [id, , o = {}] of g ?? []) add(id, o.scheme ?? 'cordon'); };
    if (prize?.id) add(prize.id, 'cordon'); for (const [id, , q = {}] of S.allies ?? []) add(id, q.scheme ?? 0); if (S.covert) for (const id of S.pool ?? []) add(id, 'cordon');
    for (const s of S.steps) { group(s.foes); for (const m of s.more ?? []) group(m.foes); for (const w of s.waves ?? []) group(w); if (s.bombers) add(s.bombers[0], 'cordon'); if (s.who) add(s.who[0], s.scheme ?? 'freight'); if (s.k === 'ace') { add(s.id, s.scheme ?? 'cordon'); for (const g of s.calls ?? []) { group(g?.foes ?? (Array.isArray(g) ? g : null)); if (g?.friend) add(g.friend[0], g.friend[1]?.scheme ?? 0); } } } return l;
  }
  get steps() { return this.spec.steps; }

  // ---- places ------------------------------------------------------------------------------------
  /** A place on the map: [t, w, height above the home field], 'spot' for where somebody was found. */
  at(q) { if (q === 'spot') return this.spot ?? this.at([0.4, 0]); const b = this.b, f = b.front[0], [B] = b.bases, t = q[0] * f.l; return { x: B.x + f.x * t - f.z * q[1], z: B.z + f.z * t + f.x * q[1], y: q[2] === undefined ? undefined : q[2] + Math.max(0, b.homeOf(0).y ?? 0) }; }
  /** A group of vehicles, buildings or ships near a place. o: {n: name, r: how far it may be moved} */
  put(kind, team, t, w, o = {}) {
    const b = this.b, q = this.at([t, w]), R = b.R; if (kind === 'convoy') { const s = placeFleet(b, team, q.x, q.z, o.r ?? 15000, R, o.ships); if (s && o.n) s.name = o.n; for (const u of s?.units ?? []) { u.hp *= o.hp ?? 1; if (o.still) { u.speed = 0; u.vel?.set(0, 0, 0); } } return s; } if (['strong', 'silo', 'citadel', 'watch', 'mast', 'rig', 'depot1', 'post1'].includes(kind)) return this.block(kind.replace('1', ''), team, q, o);
    const s = placeSite(b, kind, team, q.x, q.z, o.r ?? 4200, R); if (s && o.n) s.name = o.n; return s;
  }
  /** Single buildings standing together. */
  block(type, team, q, o) { const b = this.b, n = o.k ?? 1, R = b.R, wet = type === 'rig', s = flatSpot(b.terrain, q.x, q.z, o.r ?? 3600, R, 0.08, wet); if (!s) return null; const list = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + 0.6, d = n > 1 ? (wet ? 900 : 260) : 0, p = n > 1 ? flatSpot(b.terrain, s[0] + Math.cos(a) * d, s[1] + Math.sin(a) * d, wet ? 700 : 190, R, 0.1, wet) ?? s : s; if (!wet) b.terrain.cut?.(p[0], p[1], 150); list.push(new Unit(b, type, team, p[0], p[1], R() * 6.28)); } if (o.flak) for (let i = 0; i < o.flak; i++) { const a = i * 2.4 + 1, p = flatSpot(b.terrain, s[0] + Math.cos(a) * 620, s[1] + Math.sin(a) * 620, 260, R, 0.1); if (p) list.push(new Unit(b, i % 2 ? 'gun' : 'flak', team, p[0], p[1], R() * 6.28)); } b.units.push(...list); const site = { kind: type, team, x: s[0], z: s[1], units: list, name: o.n ?? list[0].name }; b.sites.push(site); return site; }
  /** Where another fleet lies: open water closer than the other end of the map, so that there is something to attack within a minute. */
  waters() { const b = this.b, [A, B] = b.bases, f = b.front[0], x0 = A.x + f.x * 31000, z0 = A.z + f.z * 31000; let best = null, bd = 12000; for (const [x, z, ry] of b.terrain.lanes ?? []) { const d = hyp(x - x0, z - z0) + Math.abs(hyp(x - A.x, z - A.z) - 31000); if (d < bd) { bd = d; best = { x, z, y: 0, ry, heading: -ry }; } } return best ?? B; }
  /** Points to fly over, each on a spot worth looking at. */
  points(c) { const T = this.T, R = this.b.R; c.pts = c.s.at.map(([t, w, n, site]) => { let q = this.at([t, w]); const s = site ? this.put(site, 1, t, w) : flatSpot(T, q.x, q.z, 2500, R, 0.2); if (s) q = site ? { x: s.x, z: s.z } : { x: s[0], z: s[1] }; return { x: q.x, z: q.z, y: T.surface(q.x, q.z), n: n ?? 'Look here', done: false }; }); }
  /** Something of ours by name: the airfield, or a group that is put there now. */
  site(q) { const b = this.b; if (q !== 'home') { const [k, t, w, o] = q, s = (this.kept ??= new Map()).get(q) ?? this.put(k, 0, t, w, o); this.kept.set(q, s); return s; } if (this.base) return this.base; if (!b.units.some((u) => u.base && u.team === 0)) defendBase(b, 0, b.R); const h = b.bases[0]; return (this.base = { kind: 'base', team: 0, x: h.x, z: h.z, units: b.units.filter((u) => u.base && u.team === 0), name: 'our airfield' }); }
  /** How much of a group has been lost, from 0 to 1. */
  hurt(l) { const all = l.reduce((a, u) => a + u.pts, 0) || 1, k = l.reduce((a, u) => a + (u.dead ? u.pts : 0), 0) / all; this.worst = Math.max(this.worst, k); return k; }

  // ---- setting up ----------------------------------------------------------------------------------
  setup() {
    const b = this.b, S = this.spec, o = b.o, soft = o.soft ?? 0.55; b.dmgScale = (p, by, d) => Math.min(this.spare1(p, d, soft, by), b.soften(p, by, d)); if (S.rank !== undefined) b.rank = S.rank; if (S.calm) b.peace = true;
    if (S.covert) { covert(b); this.men = b.slots.filter((s) => s.team === 0); return this.start(); }
    if (b.naval) { const sp = AIRCRAFT[o.player.id]; placeNavy(b, 0, b.bases[0], { ships: {}, ...S.fleet, carrier: sp.cv ? carrierFor(sp, S.fleet?.carrier) : S.fleet?.carrier ?? 'cvn' }); if (S.foeFleet) placeNavy(b, 1, this.waters(), S.foeFleet); b.duelT = 80; b.tickets = [100, 100]; }
    b.slot({ team: 0, player: true, name: 'You', skill: 1, i: 0, first: S.start ?? 'air', ...o.player, lives: 1 }); this.squad.forEach((q, i) => b.slot({ team: 0, ...q, lives: 1, i: i + 1, wing: true, deck: b.naval && i < 2 })); this.allies = (S.allies ?? []).flatMap(([id, n, q = {}]) => Array.from({ length: n }, (_, i) => b.slot({ team: 0, id, load: q.load ?? loadFor(id, false), skill: q.skill ?? 0.5, scheme: q.scheme ?? 0, lives: 1, i: 6 + i, extra: true, ally: q, wing: false, name: n > 1 ? `${q.name} ${i + 1}` : q.name })));
    if (S.home || S.steps.some((s) => s.k === 'raid' && !s.site)) this.site('home'); for (const [kind, team, t, w, q] of S.place ?? []) { const s = kind === 'base' ? (defendBase(b, team, b.R), null) : this.put(kind, team, t, w, q); if (s && q?.spare) this.spare.push(...s.units.filter((u) => u.k.sam || u.k.aa || u.type === 'radar')); }
    this.list = S.steps.map((s) => ({ s, k: STEPS[s.k], t: 0, men: [], due: [], all: 0, fell: 0, away: 0 })); for (const c of this.list) { c.k.place?.(this, c); if (c.s.k === 'raid' && c.s.site && c.s.site !== 'home') this.site(c.s.site); }
    this.prize?.place(); for (const s of b.slots) b.spawn(s); this.line(); this.start();
  }
  start() { const b = this.b; b.begin(); this.list ??= [{ s: this.spec.steps[0], k: STEPS.covert, t: 0, men: [], due: [], all: 0, fell: 0, away: 0 }]; this.wait = this.spec.start === 'runway' ? 1.5 : 1.2; this.opening = true; }
  /** The squadron takes its places: behind the leader, or in a wide circle over the field until the leader is up. */
  line() {
    const b = this.b, S = this.spec, me = b.me.plane, F = b.flair, wing = b.slots.filter((s) => s.wing && s.plane && !s.plane.f.onGround); if (!me.f.onGround) { const sp = me.spec, c0 = this.list?.[0], a = opening(this.at(S.from ?? [0.13, 0]), c0?.sites ?? c0?.pts, c0?.s.k, sp, S.kit === 'sea' || !!c0?.sites?.some((s) => s.units.some((u) => u.ship))), t = this.aim(a) ?? b.bases[1], hd = Math.atan2(t.x - a.x, -(t.z - a.z)); if (!b.naval || S.from) F.put(me, a.x, a.z, S.from?.[2] ?? (sp.ground ? 1900 : 3300), hd, me.f.speed); }
    this.allies.forEach((s, j) => { const q = s.ally, a = this.at(q.from ?? [0.13, 2500, 4500]), t = b.bases[1], hd = Math.atan2(t.x - a.x, -(t.z - a.z)); F.put(s.plane, a.x + Math.cos(hd) * 420 * (6 + j), a.z + Math.sin(hd) * 420 * (6 + j), a.y + 60 * j, hd, 262); });
    const f = me.f, hd = Math.atan2(f.fwd.x, -f.fwd.z), c = Math.cos(hd), n = Math.sin(hd); wing.forEach((s, i) => { const q = s.plane, side = i % 2 ? 1 : -1, row = Math.floor(i / 2) + 1; if (me.f.onGround) { const h = b.homeOf(0), a = hd + side * 1.2 * row; F.put(q, h.x + Math.sin(a) * 3000, h.z - Math.cos(a) * 3000, h.y + 1500 + i * 220, a + side * 1.6, Math.min(230, q.f.speed)); } else F.put(q, f.pos.x - n * 260 * row + c * side * 320 * row, f.pos.z + c * 260 * row + n * side * 320 * row, f.pos.y + 90 * row, hd, Math.max(f.speed, 150)); });
  }
  /** Where the first goal is, to point the nose at. */
  aim(me) { const c = this.list?.[0]; if (!c) return null; const s = c.s; if (s.k === 'raid') { c.k.way(this, c, me); return c.way.P[0]; } if (s.k === 'hold') for (const [id, , o] of s.foes ?? []) if (o?.job === 'strike' && o.from && !this.b.naval) { c.way = this.round(c.site, this.at(o.from), Math.min(0.8, AIRCRAFT[id].vsl * 0.85) * 320, me); (c.ways ??= new Map()).set(o, c.way); return c.way.P[0]; } const l = c.sites ?? c.pts; if (l?.length) return me ? l.reduce((m, q) => (hyp(q.x - me.x, q.z - me.z) < hyp(m.x - me.x, m.z - me.z) ? q : m)) : l[0]; if (c.g) return c.g[0]; if (s.route) return this.at(s.route[1]); const f = s.foes?.[0]?.[2]?.from; return f ? this.at(f) : null; }

  // ---- people --------------------------------------------------------------------------------------
  /** One enemy aircraft for a goal. o: {from, to, skill, load, job: 'strike' | 'flee' | 'drone', ace, gap} */
  man(c, id, o = {}) {
    const b = this.b, ag = o.job === 'strike', s = b.slot({ team: 1, id, load: o.load ?? loadFor(id, ag, !!o.raid?.st), skill: clamp(this.skill + (o.skill ?? 0) + (b.R() - 0.5) * 0.16, 0.05, 1), scheme: o.scheme ?? 'cordon', lives: 1, i: 0, extra: true, striker: ag || !!o.raid?.st, prey: o.prey ?? (c.vip ? 'vip' : null), guard: c.op && !o.from ? c.op : undefined, press: o.press ?? 0, drone: o.job === 'drone', raid: o.raid, goalOf: c, ups: o.hp ? { hp: o.hp } : undefined, name: o.name }), q = b.spawn(s); if (o.ir ?? (c.vip ? 1 : this.spec.ir)) { q.groups = q.groups.filter((g) => g.w.kind !== 'aam' || g.w.k === 'ir'); q.weigh(); } c.men.push(s); c.all++; return s;
  }
  /** Sends a list of groups: [[type, how many, {…}], …] */
  send(c, l = []) {
    const b = this.b, F = b.flair, R = b.R; for (const [id, n, o = {}] of l) { const call = NAMES[(this.calls = (this.calls ?? Math.floor(R() * NAMES.length)) + 1) % NAMES.length], nm = (i) => o.name ?? (n > 1 ? `${call} ${i + 1}` : call);
      const L = c.op && !o.from ? F.lead(c.op) : null; if (L) { const v = L.f.vel, hd = Math.atan2(v.x, -v.z); for (let i = 0; i < n; i++) { const q = this.man(c, id, { ...o, name: nm(i) }).plane, w = (i % 2 ? 1 : -1) * (700 + Math.floor(i / 2) * 500); F.put(q, L.pos.x + Math.sin(hd) * 900 + Math.cos(hd) * w, L.pos.z - Math.cos(hd) * 900 + Math.sin(hd) * w, L.pos.y + 450 + i * 60, hd, 255); } continue; } const p = this.p?.pos ?? b.homeOf(0), a = this.origin(c, o), y = o.from?.[2] ?? clamp((this.p?.pos.y ?? 3500) + (R() - 0.35) * 1800, 2400, 7600), to = o.to ? this.at(o.to) : o.job === 'flee' ? this.at([1.35, (R() - 0.5) * 9000]) : o.job === 'strike' && c.site ? c.site : p, v = AIRCRAFT[id].ground ? Math.min(0.8, AIRCRAFT[id].vsl * 0.85) * 320 : 262, W = o.job === 'strike' && c.site && o.from && !b.naval ? c.ways?.get(o) ?? this.round(c.site, a, v) : null, hd = W ? W.hd : Math.atan2(to.x - a.x, -(to.z - a.z));
      for (let i = 0; i < n; i++) { const s = this.man(c, id, { ...o, name: nm(i) }), w = (i - (n - 1) / 2) * (o.gap ?? 420); if (o.job === 'flee') s.run = { x: to.x, z: to.z, alt: y + i * 40, left: 0, ferry: [to], flee: true, v: o.v ?? v }; if (W) { const L = lane(W, w); s.via = L.slice(1, -1); F.put(s.plane, L[0].x, L[0].z, y + i * 50, hd, v); } else F.put(s.plane, a.x + Math.cos(hd) * w, a.z + Math.sin(hd) * w, y + i * 50, hd, o.v ?? v); }
    }
  }
  /** The leader, once in the air. */
  get up() { const p = this.p; return p && !p.f.onGround ? p : null; }
  /** Where a group turns up: close enough to be there soon, and not at the player's back. */
  origin(c, o) {
    const b = this.b, R = b.R, p = this.p?.pos ?? b.homeOf(0), H = b.homeOf(1), v = o.job ? null : c.vip?.find(alive); if (v) return flank(R, v.plane, H, (this.hand = -(this.hand ?? (R() < 0.5 ? -1 : 1))), o.far); if (o.from) { const a = this.at(o.from); return o.job || c.s.quiet ? a : pull(p, a, this.up ? FAR : FAR - 1500); }
    return o.to === 'spot' ? this.around('spot', o.far ?? SPOT) : ahead(R, p, H, o.far ?? FAR + R() * 2000, this.up);
  }
  /** Attackers on the ground come round a corner too, instead of straight at whoever guards the place. a: about where they start */
  round(site, a, v, me) { const q = this.p, h = this.b.homeOf(0), fly = !!me || (!!q && !q.f.onGround), m = me ?? (fly ? q.pos : h); return wayIn(this.b.R, { site, from: Math.atan2(a.x - site.x, site.z - a.z), v, secs: Math.min(RUN_IN, (hyp(a.x - site.x, a.z - site.z) + 5000) / v), run: 7000, head: this.spec.odd ? undefined : false, me: { x: m.x, z: m.z, v: q ? cruise(q.spec) : 270, wait: fly ? 0 : 35 } }); }
  /** Our own people are harder to bring down, and whatever would finish a wingman the first time only sends that wingman home. */
  spare1(p, d, soft, by) { const s = p.slot, b = this.b; if (p.team && s?.boss) return this.tough(p, s, d, by); if (p.team && s?.fated) return p.hp - d < p.maxHp * 0.14 ? clamp((p.hp - p.maxHp * 0.14) / Math.max(d, 1)) : 1; if (p.team || !(s?.craft || s?.vip)) return 1; if (s.grace > b.time) return 0; const low = p.maxHp * 0.3; if (s.mate && !s.player && !s.saved && !b.net && d > 0 && p.hp - d * soft < low) { s.saved = true; s.grace = p.keepT = b.time + 2.5; return clamp((p.hp - low) / d); } return soft; }
  /** Somebody with a name does not go down at the first hit: one blow takes a quarter at most, and everybody else leaves most of it, and the last of it, to the leader. */
  tough(p, s, d, by) {
    const b = this.b, T = b.time; if (s.grace > T) return 0; if (T - (s.blowT ?? -9) > 1.1) { s.blowT = T; s.blow = 0; } const k = !by || by.slot?.player ? 1 : 0.4, top = Math.max(0, p.maxHp * 0.25 - s.blow); let e = Math.min(d * k, top); if (k < 1) { if (p.hp > p.maxHp * 0.12) s.lowT = T; if (T - (s.lowT ?? T) < 40) e = Math.min(e, Math.max(0, p.hp - p.maxHp * 0.1)); } if (s.fated) e = Math.min(e, Math.max(0, p.hp - p.maxHp * 0.14)); s.blow += e; return e / Math.max(d, 1e-3);
  }
  /** A named pilot has lost another third: flares, a word, and somebody they have been keeping back. n: 1 or 2 */
  stagger(c, s, n) { const b = this.b, p = s.plane, A = s.ace; s.grace = p.keepT = b.time + 2; s.press = Math.min(1, (s.press ?? 0.6) + 0.2); s.flareT = b.time + 2.5; const t = A.mid?.[n - 1]; if (t) this.talk([[s.name, t, 1]]); const g = c.s.calls?.[n - 1]; if (g) { const all = c.all, F = g.foes ?? (Array.isArray(g) ? g : null); if (F) this.send(c, F); c.all = all; if (g.friend) this.join(g.friend); this.talk(g.say); } b.ev('ace', { s, p, what: 'hurt', n }); }

  /** Has the player used up what the goal asks for? */
  spent() { const p = this.up; if (!p || this.b.net) return false; const war = ['hit', 'sink'].includes(this.cur?.s.k), l = p.groups.filter((g) => (g.w.kind === 'aam') !== war), q = l.length ? l : p.groups; return q.length ? q.every((g) => !g.n) : p.gun.max > 0 && p.gun.ammo <= 0; }

  /** A target on the ground, and nobody left who carries anything for it? Then somebody is borrowed who does. Four times a second. */
  lend(c) {
    const b = this.b, k = c.s.k; if (b.net || (k !== 'hit' && k !== 'sink') || !this.up || b.planes.some((p) => !p.team && p.alive && !p.out && p.groups.some((g) => g.max > 0 && WAR.includes(g.w.kind)))) { this.bareT = 0; return; } if ((this.bareT = (this.bareT ?? 0) + 0.25) < 8) return; this.bareT = -25; this.lent = (this.lent ?? 0) + 1;
    const id = b.naval ? 'superetendard' : 'tornado', sea = k === 'sink' || this.spec.kit === 'sea'; for (let i = 0; i < 2; i++) this.join([id, { name: `Handcart ${this.lent * 2 - 1 + i}`, load: loadFor(id, true, sea), scheme: 'freight', skill: 0.7 }], i);
    this.talk([['ines', this.lent > 1 ? 'Two more with bombs, Chief. I am running out of people who owe me a favour.' : 'Nobody up there has anything left for the target. I have borrowed two who do. Stay close to it, and they will follow you.']]);
  }
  /** Somebody from outside comes to help in the middle of it. g: [type, {name, scheme, skill, load}]; n: how many are there already, so that they keep their distance */
  join([id, o = {}], n = 0) { const b = this.b, p = this.p; if (!p) return null; const s = b.slot({ team: 0, id, load: o.load ?? loadFor(id, false), skill: o.skill ?? 0.6, scheme: o.scheme ?? 0, lives: 1, i: 9, extra: true, ally: o, name: o.name }), q = b.spawn(s), a = Math.atan2(p.f.fwd.x, p.f.fwd.z) + (this.from = n ? this.from : (b.R() < 0.5 ? -1 : 1) * 0.8) + n * 0.07; b.flair.put(q, p.pos.x + Math.sin(a) * 5200, p.pos.z + Math.cos(a) * 5200, p.pos.y + 1400 + n * 90, Math.atan2(-Math.sin(a), Math.cos(a)), 270); this.allies.push(s); return s; }

  // ---- the wing ------------------------------------------------------------------------------------
  /** May this wingman let go of a missile now? The wing helps, but the leader is meant to do the shooting: one missile at a time for all of them together, nothing at long range while the leader is far off, and hands off whoever the leader has picked. Until the leader is off the ground it only shoots back. */
  lets(q, t) {
    const s = q.slot, b = this.b, me = this.up; if (!s?.wing || b.net) return true; if (!me) return this.flown || b.time > 60 || (t.tgtOf === q && t.pos.distanceTo(q.pos) < 5000); const O = b.flair.told(s); if (O?.k === 'attack' && O.t === t) return true; if (t.tgtOf === me && t.pos.distanceTo(me.pos) < 2500) return true; if (t === (me.lock ?? me.seek?.tgt)) return false; return b.time > (this.wingT ?? 0) && t.pos.distanceTo(me.pos) < 13000;
  }
  /** Is this one any business of a wingman's? The wing stays within reach of its leader, or of the field while nobody is up. */
  near(q, t, O) { if (this.b.net || (O?.k === 'attack' && O.t === t) || t.tgtOf === q) return true; const me = this.p, a = me ? (me.f.onGround ? this.b.homeOf(0) : (this.where = me.pos)) : this.where ?? this.b.homeOf(0); return hyp(t.pos.x - a.x, t.pos.z - a.z) < 15000; }
  fired(w) { const n = this.b.slots.filter((s) => s.wing && alive(s)).length; this.wingT = this.b.time + (w.k === 'ir' ? 8 : 13) / (0.6 + 0.2 * Math.max(1, n)); }
  /** How far down on a wingman's list somebody stands: the named ones, and what the leader is already after. */
  shy(t) { const me = this.p; return (t.slot?.boss ? 14 : 0) + (me && t === (me.lock ?? me.seek?.tgt) ? 5 : 0); }
  /** A wingman who has had enough goes home while there is still an aircraft to go home in. */
  retire(s) { const h = this.b.homeOf(0), p = s.plane; s.run = { x: h.x, z: h.z, alt: clamp(p.pos.y, 1500, 5000), left: 0, ferry: [{ x: h.x, z: h.z }], flee: true, v: 270 }; this.b.ev('retire', { s, p }); }
  /** A point some way off from a place, on the enemy's side of it. */
  around(q, d) { const p = this.at(q), H = this.b.homeOf(1), a = Math.atan2(H.x - p.x, H.z - p.z) + (this.b.R() - 0.5) * 1.1; return { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }; }
  left(c) { return c.men.filter((s) => alive(s) && !s.left && !s.run?.home).length; }
  /** Turns somebody around for good. fast: with everything the engine has. */
  leave(s, fast) { if (s.left) return; s.left = true; if (s.goalOf) s.goalOf.fell++; const h = this.b.homeOf(1), p = s.plane.pos, d = hyp(h.x - p.x, h.z - p.z) || 1, k = 26000 / d; s.run = { x: p.x + (h.x - p.x) * k, z: p.z + (h.z - p.z) * k, alt: clamp(p.y, 2500, 8000), left: 0, ferry: [{ x: p.x + (h.x - p.x) * k, z: p.z + (h.z - p.z) * k }], flee: true, v: fast ? 340 : 280 }; }

  // ---- the chain -------------------------------------------------------------------------------------
  talk(l) { for (const [who, t, foe] of l ?? []) this.b.ev('radio', { who, t, foe: !!foe }); }
  next() {
    const c = this.cur; if (c) { c.k.end?.(this, c); c.over = true; this.talk(c.away && c.s.gone ? c.s.gone : c.s.done); this.b.ev('stepdone', { i: this.i, s: c.s }); this.cur = null; this.wait = c.s.gap ?? 2.6; } if (this.i + 1 >= this.list.length) return this.won();
  }
  begin() {
    const c = (this.cur = this.list[++this.i]), s = c.s; if (!this.spec.covert) { for (const m of s.more ?? []) { c.due.push(m); c.all += m.foes.reduce((a, q) => a + q[1], 0); } c.k.begin?.(this, c); const n0 = c.all; this.send(c, s.foes); if (s.more) c.all = n0 + (s.foes ?? []).reduce((a, q) => a + q[1], 0); } this.talk(s.say); this.b.ev('step', { i: this.i, of: this.list.length, s });
  }
  won() { if (this.phase !== 'on') return; this.phase = 'won'; this.wonAt = this.b.time; this.wait = 5; this.talk(this.spec.end); this.b.ev('won', { stay: this.stays() }); }
  /** With a landing among the extra goals the mission waits for it. */
  /** Whoever has to go home to reload gets the time for it: the next ones hold off while the leader is on the way, on the ground or just off it again. True as long as they wait. */
  breather(dt) {
    const b = this.b, p = this.up; if (!p || b.net || this.spec.covert) return false; const C = (this.calm ??= { t: 0, n: 0, said: -99 }), f = p.f, h = b.homeOf(0), dx = h.x - p.pos.x, dz = h.z - p.pos.z, d = hyp(dx, dz) || 1, why = need(p, this), down = f.onGround || p.fill > 0 || !!p.rail; if (!why && !down && !(C.t > 0 && d < 5000)) { C.t = 0; return false; } const going = down || d < 7000 || (f.vel.x * dx + f.vel.z * dz) / d > 60; C.t += dt; if (C.t > 240 || (C.t > 14 && !going)) return false;
    if (why && !down && b.time - C.said > 120) { C.said = b.time; this.talk([['ines', CALMS[C.n++ % CALMS.length]]]); } return true;
  }
  stays() { return !!this.p && this.extra.some((e) => e.k === 'home' && !this.landed); }
  fail(why) { if (this.phase !== 'on') return; this.phase = 'lost'; this.why = why; this.wait = 4.5; this.cur?.k.end?.(this, this.cur); this.b.ev('lost', { why }); }
  /** The player has seen enough. */
  close() { if (this.phase === 'won') this.done(); }
  done() { const b = this.b; if (b.over) return; const win = this.phase === 'won'; for (const e of this.extra) e.ok = win ? !!EXTRAS[e.k].end(this, e) : false; this.stars = win ? 1 + this.extra.filter((e) => e.ok).length : 0; b.finish(win ? 0 : 1); }

  /** Is the player standing at home? */
  parked() { const p = this.p, b = this.b, h = b.homeOf(0); return !!p && p.f.onGround && p.f.gspeed < 12 && hyp(p.pos.x - h.x, p.pos.z - h.z) < 3600 && !p.rail && (p.stats.land > 0 || this.flown); }

  rules(dt) {
    const b = this.b, me = b.me; if (this.p && !this.p.f.onGround && b.time > 8) this.flown = true;
    if (b.naval && !b.over) { duelShips(b, dt, this.spec.duel ? [0, 1] : [0]); if (b.fleets[0].flag?.dead && this.phase === 'on') this.fail(`We lost the ${b.fleets[0].flag.k.short}`); }
    // somebody has to lead: a wingman's aircraft, or nobody is left
    if (me.out && this.phase === 'on') { const l = this.heirs(); if (!l.length) { if ((this.noneT = (this.noneT ?? 0) + dt) > 2.5) this.fail('Nobody is left to finish it'); } else if (me.ready && (this.askT = (this.askT ?? 0) + dt) > 6) this.takeOver(l[0]); } else this.askT = this.noneT = 0;
    if (b.net) { b.net.rules(); if (b.over) return; if (this.phase !== 'on') { if ((this.wait -= dt) <= 0) this.done(); return; } if (this.opening && (this.wait -= dt) <= 0) { this.opening = false; this.begin(); } return this.checks(dt); }
    this.checks(dt); this.prize?.step(dt); if (this.phase !== 'on') { if (this.phase === 'won' && this.parked()) this.landed = true; if ((this.wait -= dt) <= 0 && !(this.phase === 'won' && this.stays())) this.done(); return; }
    if (!this.cur) { if (me.out && !this.heirs().length) return; if (!this.opening && this.wait <= dt && this.breather(dt)) return; if ((this.wait -= dt) <= 0) { this.opening = false; this.begin(); } return; }
    const c = this.cur; c.t += dt; c.lull = this.left(c) || (c.a && alive(c.a)) ? 0 : (c.lull ?? 0) + dt; if (c.due.length) { const calm = !this.left(c) && this.breather(dt), soon = c.men.length && AIRY.includes(c.s.k) && c.lull > 4 ? c.due.find((m) => m.at !== undefined) : null; c.due = c.due.filter((m) => { if (calm && m.at === undefined && m.hit === undefined) return true; if (!(m === soon || (m.hit !== undefined ? c.t >= (m.at ?? 1e9) || (c.goal ?? []).filter((u) => u.dead).length >= m.hit : m.at !== undefined ? c.t >= m.at : this.left(c) <= (m.left ?? 0)))) return true; const n = c.all; this.send(c, m.foes); c.all = n; this.talk(m.say); b.ev('more', { m }); return false; }); if (soon) c.lull = 0; }
    if ((this.tick -= dt) <= 0) { this.tick = 0.25; this.watch(c); this.lend(c); } if (c.s.limit && c.t > c.s.limit) return this.fail(c.s.late ?? 'Too late'); c.k.step(this, c, dt);
  }
  /** Keeps the people a goal is about on the scope, and lets those go who have had enough. */
  watch(c) {
    const b = this.b, tr = b.track[0]; for (const s of [...c.men, ...(c.a ? [c.a] : [])]) { const p = s.plane; if (!alive(s)) continue; if (!c.s.quiet) { const q = tr.get(p); if (q) q.t = b.time; else tr.set(p, { t: b.time, how: 2, by: this.p, t0: b.time }); } if (s.run?.flee && !s.left && !s.run.home && !s.ace && c.t > 25 && this.p && p.pos.distanceTo(this.p.pos) > 15000) { if ((s.lostT = (s.lostT ?? 0) + 0.25) > 5) { s.run.home = b.time; b.ev('escaped', { s }); } } if (p.pilot?.mode === 'home') { s.idle = (s.idle ?? 0) + 0.25; if (s.idle > 6 && !s.run) this.leave(s); } else s.idle = 0; if (!s.run && !s.ace && FUEL[c.s.k] && (s.airT = (s.airT ?? 0) + 0.25) > (c.s.stay ?? FUEL[c.s.k])) this.leave(s); }
    for (const s of b.slots) if (s.wing && s.mate && !s.run && alive(s) && s.plane.hp < s.plane.maxHp * (s.stay ?? 0.36) && !b.net) this.retire(s);
    if (c.a && this.p) { const e = b.track[1], q = e.get(this.p); if (q) q.t = b.time; else e.set(this.p, { t: b.time, how: 2, by: null, t0: b.time }); }
    for (const t of c.vip ?? []) if (alive(t)) { const e = b.track[1], q = e.get(t.plane); if (q) q.t = b.time; else e.set(t.plane, { t: b.time, how: 2, by: null, t0: b.time }); }
  }
  /** Which extra goals are settled already. */
  checks(dt) { if ((this.chk = (this.chk ?? 0) - dt) > 0) return; this.chk = 0.3; for (const e of this.extra) { if (e.ok !== null) continue; const v = EXTRAS[e.k].now(this, e); if (v === true || v === false) { e.ok = v; this.b.ev('extra', { e, ok: v, n: EXTRAS[e.k].n(e) }); } } }

  // ---- going on in another aircraft ----------------------------------------------------------------------
  /** Wingmen still flying, the healthiest first. */
  heirs() { return this.b.slots.filter((s) => (s.wing || s.esc) && s.mate && !s.safe && alive(s)).sort((x, y) => (x.run ? 1 : 0) - (y.run ? 1 : 0) || y.plane.hp / y.plane.maxHp - x.plane.hp / x.plane.maxHp); }
  takeOver(s) {
    const b = this.b, old = b.me, p = s?.plane; if (!old?.out || !s || !alive(s) || this.phase !== 'on' || b.over) return null; old.player = false; old.ready = false; old.wait = 0; old.was = true; s.player = true; s.wing = false; s.run = null; s.ready = false; s.out = false; s.own = s.score; s.score = old.score; p.score = s.score; p.player = true; p.pilot = null; p.tgtOf = null; p.aimAt = null; Object.assign(p.trig, { gun: false, fire: false, flare: false, chaff: false }); this.askT = this.noneT = 0; this.took = (this.took ?? 0) + 1; p.hp = Math.max(p.hp, p.maxHp * 0.55); p.fire = 0; b.ev('takeover', { s, p, from: s.name, old }); return p;
  }

  // ---- what others ask ------------------------------------------------------------------------------------
  /** Where a computer pilot flies when nothing is in sight. */
  way(p, out) {
    const b = this.b, s = p.slot, R = b.R, me = this.p, c = this.cur, rnd = (r) => (R() - 0.5) * r; if (p.team === 0 && (!me || me.f.onGround)) { const h = b.homeOf(0), a = b.time * 0.03 + (s?.i ?? 0) * 1.6; return out.set(h.x + Math.sin(a) * 4200, h.y + 1500 + (s?.i ?? 0) * 200, h.z + Math.cos(a) * 4200); }
    const w = p.team === 0 ? me : s?.prey === 'vip' ? c?.vip?.find(alive)?.plane ?? me : s?.striker && c?.site ? { pos: { x: c.site.x, y: 2600, z: c.site.z }, f: null } : me, q = w?.pos ?? b.homeOf(0), v = w?.f?.vel, d = hyp(q.x - p.pos.x, q.z - p.pos.z), t = clamp(d / 520, 2, 16), r = clamp(d * 0.22, 900, 4000); return out.set(q.x + (v?.x ?? 0) * t + rnd(r), clamp((q.y ?? 3000) + 400 + rnd(900), 1800, 9000), q.z + (v?.z ?? 0) * t + rnd(r));
  }
  /** May this pilot attack that target on the ground without being told to? */
  may(p, u) { const s = p.slot, me = this.p; if (p.team) return !!u.ward || !!s?.raid || !s?.striker; if (!me || me.f.onGround) return false; const d = u.pos.distanceTo(me.pos); return u.goal ? d < 16000 : d < 7000 && !this.cur?.goal; }
  /** A word about height for goals that want the player low. */
  high(c) { const p = this.p; if (!p) return null; const q = c.pts.filter((v) => !v.done).sort((a, b) => hyp(a.x - p.pos.x, a.z - p.pos.z) - hyp(b.x - p.pos.x, b.z - p.pos.z))[0]; return q && hyp(q.x - p.pos.x, q.z - p.pos.z) < 5000 && p.pos.y - q.y > c.top ? 'Lower' : null; }
  mine() { return this.log.kills.filter((k) => k.by === 'me').length; }
  wings() { return this.log.kills.filter((k) => k.by && k.by !== 'me').length; }
  /** Everything the display wants to know. */
  view() { const c = this.cur, S = this.spec; if (this.phase === 'won') return { title: this.stays() ? 'Land at home, or end the mission' : 'Mission complete', good: 1, marks: this.stays() ? [{ pos: this.b.homeOf(0), label: this.b.naval ? 'Carrier' : 'Home', go: 1 }] : [] }; if (this.phase === 'lost') return { title: this.why, bad: 1, marks: [] }; if (!c) return { title: this.opening ? S.title : '', marks: [] }; const v = c.k.view(this, c); return { title: c.s.t, limit: c.s.limit ? Math.max(0, c.s.limit - c.t) : null, marks: [], ...v }; }

  // ---- the books --------------------------------------------------------------------------------------------
  who(q) { const s = q?.slot; return !s || s.team ? null : s.player ? 'me' : s.mate ?? null; }
  on_kill({ p, by, how, call }) {
    const L = this.log, s = p.slot, w = by?.kind === 'plane' ? this.who(by) : null; if (p.team === 1) { if (s?.goalOf && !s.left) s.goalOf.fell++; if (w || call) L.kills.push({ by: w ?? 'me', id: p.id, how: p.killHow, ace: s?.ace?.id ?? s?.ace?.n ?? null, craft: by?.slot?.craft }); if (w === 'me' && p.killHow === 'gun') L.guns++; return; }
    if (s?.vip) { if (!s.run.home) L.vips++; return; } if (!s?.craft && !s?.player) return; const me = s.player; if (me) L.fell++; L.lost.push({ craft: s.craft, id: p.id, mate: me ? s.mate ?? 'me' : s.mate, me: !!me, how: p.killHow ?? how, by: by && by !== p ? by.name ?? by.k?.name : null, x: p.pos.x, z: p.pos.z });
  }
  on_unitdead({ u, by }) { if (u.team !== 1) return; const w = by?.kind === 'plane' ? this.who(by) : null; if (!w) return; this.log.ground.push({ by: w, type: u.type, pts: u.pts, craft: by.slot.craft }); if (w === 'me') this.log.dirt++; }
  on_dropped({ p }) { if (p.team === 1) this.log.bombs++; }
  on_escaped({ s }) { if (s.craft) { s.safe = { hp: clamp(s.plane.hp / s.plane.maxHp) }; return; } if (s.goalOf && !s.left) s.goalOf.away++; }
  on_over({ win }) { if (!this.b.net || this.phase !== 'on') return; this.phase = win === 0 ? 'won' : 'lost'; this.wonAt = this.b.time; if (win) { this.why = this.b.me.out ? 'You were shot down' : 'Out of time'; this.b.ev('lost', { why: this.why }); } else { this.talk(this.spec.end); this.b.ev('won', { stay: false }); } for (const e of this.extra) e.ok = win === 0 ? !!EXTRAS[e.k].end(this, e) : false; this.stars = win === 0 ? 1 + this.extra.filter((e) => e.ok).length : 0; }
  /** What the campaign needs to know afterwards. */
  result() {
    const b = this.b, L = this.log, craft = {}; for (const s of b.slots) if (s.team === 0 && s.craft) craft[s.craft] = { hp: s.safe ? s.safe.hp : alive(s) ? clamp(s.plane.hp / s.plane.maxHp) : 0, lost: !alive(s) && !s.safe, mate: s.mate ?? null }; return { id: this.spec.id, win: b.over?.win === 0, why: this.why, stars: this.stars ?? 0, extra: this.extra.map((e) => ({ k: e.k, n: EXTRAS[e.k].n(e), ok: !!e.ok })), time: b.time, kills: L.kills, ground: L.ground, lost: L.lost, fell: L.fell, craft, landed: this.landed, took: this.took ?? 0, loot: L.loot ?? null, score: b.me?.score ?? 0, wing: b.slots.reduce((a, s) => a + (s.mate && !s.was ? (s.player ? s.own ?? 0 : s.score) : 0), 0) };
  }
}
