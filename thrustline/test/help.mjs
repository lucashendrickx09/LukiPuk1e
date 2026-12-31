// The help in combat, the two weapon cameras and the way bombers come in, without a browser: part of npm test
import * as THREE from 'three';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { WEAPONS } from '../src/data/weapons.js';
import { STORY } from '../src/camp/regions.js';
import { SIZES } from '../src/data/shapes.js';
import { HELP } from '../src/play/assist.js';
import { draw as rideDraw, flying, follow, hear, quarry, state, stop, watch } from '../src/play/ride.js';
import { harm } from '../src/play/sight.js';
import { NOSE, crossing, lane, meeting, passing, wayIn } from '../src/sim/approach.js';
import { Battle, DT } from '../src/sim/battle.js';
import { outlook } from '../src/sim/foresee.js';
import { SHAPES } from '../src/sim/plane.js';
import { aimGun, fallPoint } from '../src/sim/shots.js';
import { clean } from '../src/ui/save.js';
import { rng } from '../src/lib/util.js';
import { bombers, run as bombRun } from '../dev/bombs.mjs';
import { fakeTerrain, mapTerrain } from '../dev/fake.mjs';
import { cases, meet, noseOf } from '../dev/flank.mjs';
import { sit, sum, table } from '../dev/human.mjs';
import { count, same } from './kit.mjs';

const { ok, part, end } = count('help'), V3 = THREE.Vector3; Object.assign(SHAPES, SIZES); same(); const T = fakeTerrain();
const duel = (o = {}) => { const jet = o.jet ?? 'f15a', b = new Battle({ mode: 'duel', terrain: T, clouds: { at: () => 0 }, player: { id: jet, load: 0 }, nation: AIRCRAFT[jet].nation, enemy: 'ru', foe: { id: 'mig29' }, skill: 0.45, start: 'air', seed: 3, ...o }); return b; };

part('What the help does to a battle');
{
  const at = (help, skill) => { const b = duel({ help, skill }); return b.care; }; const off = at(0, 0.45), some = at(1, 0.45), full = at(2, 0.45);
  ok('without help nothing is held back', off.most === 99 && off.gap === 0 && off.dmg === 1 && off.one > 1); ok('some help sits between none and full', some.dmg < 1 && some.dmg > full.dmg && some.gap > 0 && some.gap < full.gap); ok('with full help fewer go for the player at once', full.most <= 2); ok('one missile never takes all of a healthy jet', full.one < 0.7 && at(2, 0.2).one < full.one);
  ok('the better the enemy, the less is held back', [0.2, 0.45, 0.7, 0.95].every((k, i, l) => !i || (at(2, k).dmg >= at(2, l[i - 1]).dmg && at(2, k).gap <= at(2, l[i - 1]).gap))); ok('aces hold hardly anything back', at(2, 0.95).dmg > 0.9 && at(2, 0.95).most === 99);
  const b = duel({ help: 2 }), me = b.me.plane, foe = b.planes.find((q) => q.team); me.hp = me.maxHp; const k = b.soften(me, foe, me.maxHp * 3); ok('a hit is cut down to its limit', Math.abs(k * me.maxHp * 3 - b.care.one * me.maxHp) < 1e-6); ok('and a second one in the same moment does nothing more', b.soften(me, foe, me.maxHp) < 1e-6); b.time += 1; ok('the next burst counts again', b.soften(me, foe, 10) > 0); ok('own fire, crashes and the enemy are not softened', b.soften(me, null, 99) === 1 && b.soften(foe, me, 99) === 1);
  ok('no missile at the player in the first seconds', !b.mayShoot(me)); b.careT = b.time - 1; ok('later there may be one', b.mayShoot(me)); ok('the enemy has no such rest', b.mayShoot(foe)); ok('three levels of help', HELP.length === 3 && HELP.every((h) => h.n));
}

part('Aiming the gun');
{
  const b = duel(), me = b.me.plane, foe = b.planes.find((q) => q.team), g = me.gun.g, from = new V3(0, 4000, 0), fv = new V3(0, 0, -250), dir = new V3(); let worst = 0; for (const [x, y, z, vx, vy, vz] of [[0, 4000, -700, 0, 0, -240], [150, 4060, -800, 120, 10, -200], [-200, 3900, -500, -60, -40, -230], [60, 4010, -1000, 200, 0, -80]]) {
    const t = { pos: new V3(x, y, z), vel: new V3(vx, vy, vz), f: { acc: new V3() } }, s = aimGun(from, fv, t, g, dir), p = from.clone(), v = dir.clone().multiplyScalar(g.v).add(fv), q = t.pos.clone(), kd = g.cal > 26 ? 0.00024 : g.cal > 22 ? 0.00042 : 0.00034; let best = 1e9; for (let i = 0; i < 400 * 3; i++) { const h = 1 / 400; v.multiplyScalar(Math.max(0, 1 - kd * Math.exp(-p.y / 9000) * v.length() * h)); v.y -= 9.80665 * h; p.addScaledVector(v, h); q.addScaledVector(t.vel, h); best = Math.min(best, p.distanceTo(q)); } worst = Math.max(worst, best); ok('time of flight is sensible', s > 0.3 && s < 3); }
  ok(`rounds meet a target that flies straight (${worst.toFixed(1)} m off at worst)`, worst < 4); void foe;
}

part('When to shoot');
{
  const b = duel({ help: 2 }), me = b.me.plane, foe = b.planes.find((q) => q.team), i = me.groups.findIndex((q) => q.w.k === 'ir'), w = me.groups[i].w, put = (d, hd = 0) => { me.f.set(new V3(0, 5000, 0), 0, 250); foe.f.set(new V3(0, 5000, -d), hd, 240); for (const p of [me, foe]) p.f.axes(); return outlook(b, me, w, foe); }; const near = put(1300), far = put(9000); ok('close behind it is worth it', near === 2); ok('far away it is not', far < 2); ok('never better from further off', [900, 1300, 2500, 4000, 7000, 12000].map((d) => put(d)).every((v, j, l) => !j || v <= l[j - 1] || j === 1));
}

part('An ordinary player does better with help');
{
  const go = (help, chase = 0, jet = 'f5e', foe = 'mig23ml') => sum([1, 2, 3, 4].map((seed) => sit({ mode: 'duel', jet, foe, skill: 0.45, who: 'new', help, chase, seed: seed * 5, t: 150, terrain: T }))); const a = go(0), c = go(2), d = go(2, 1); ok(`more kills with full help (${a.kills} without, ${c.kills} with)`, c.kills >= a.kills + 3); ok('and shot down no more often', c.deaths <= a.deaths); ok(`with the jet flying after the target it is easier still (${d.kills})`, d.kills >= c.kills && d.deaths <= c.deaths + 1);
}

part('Wheels and flaps');
{
  const N = new THREE.Vector3(0, 0, -1), D = new THREE.Vector3(), set = (help, o = {}) => { const b = new Battle({ mode: 'mission', mission: { map: 'skarnvik', start: o.start ?? 'runway', steps: [{ k: 'wait', t: 'x', s: 9999 }], ...o.spec }, terrain: mapTerrain(o.spec?.map ?? 'skarnvik'), clouds: { at: () => 0 }, player: { id: o.id ?? 'f5e', load: 0, craft: 'c0', scheme: 0 }, squad: [], nation: 'us', enemy: 'ru', when: 'day', skill: 0.3, seed: 5, start: o.start ?? 'runway' }), g = table(b, { help }); g.player.take(b.me.plane); return g; };
  /** Full power and a little above the horizon for so many seconds, or until f says so. */
  const go = (g, secs, f, el = 0.12) => { const b = g.battle, P = g.player; for (let i = 0; i < secs / DT; i++) { const p = P.p, h = Math.atan2(p.f.fwd.x, -p.f.fwd.z); g.input.hold('thrUp', true); P.aimQ.setFromUnitVectors(N, D.set(Math.sin(h), el, -Math.cos(h)).normalize()); P.frame(DT); b.step(DT); g.input.flush(); if (f?.(p, P)) return i * DT; } return -1; };
  { const g = set(2), P = g.player; ok('on the runway they are out', P.gearDown && P.flap === 0.5); const t0 = go(g, 60, (p) => !p.f.onGround && p.f.agl > 6), t = go(g, 30, () => !P.gearDown); let low = 1e9; const all = (p) => { low = Math.min(low, p.f.agl); return false; }; ok('up soon after the wheels leave the ground', t0 > 0 && t >= 0 && t < 6, `${t0} ${t}`); ok('the flaps follow', go(g, 20, (p) => all(p) || P.flap === 0) >= 0); go(g, 6, all); ok('and all of it is in', P.p.f.gear === 0 && P.p.f.flap === 0 && g.hud.notes.filter((n) => n === 'Gear up').length === 1, g.hud.notes.join()); ok('nothing sinks back to the ground', P.p.alive && low > 6 && P.p.f.agl > 40, `${low} ${P.p.f.agl}`); }
  { const g = set(1); ok('with a little help too', go(g, 80, (p, P) => !p.f.onGround && !P.gearDown && !P.flap) > 0); }
  { const g = set(0), P = g.player; go(g, 60, (p) => !p.f.onGround && p.f.agl > 6); go(g, 12); ok('without help that is up to the player', P.gearDown && P.flap === 0.5 && g.hud.notes.filter((n) => /Wheels still down/.test(n)).length === 1, g.hud.notes.join()); g.input.tap('gear'); go(g, 0.1); ok('who only has to press the key', !P.gearDown); }
  { const g = set(2), P = g.player; go(g, 80, () => !P.gearDown); g.input.tap('gear'); go(g, 0.1); ok('a key pressed at the same moment does not undo it', !P.gearDown); go(g, 4); g.input.tap('gear'); go(g, 0.1); ok('later it counts', P.gearDown); go(g, 8); ok('and then the hand decides', P.gearDown); }
  const come = (o = {}) => { const g = set(o.help ?? 2, { start: 'air' }), P = g.player, p = P.p, b = g.battle, h = b.homeOf(0), a = b.bases[0].heading; let q = null; if (o.foe) { const s = b.slot({ team: 1, id: 'f5e', load: 0, skill: 0.2, lives: 1, i: 0, extra: true }); q = b.spawn(s); b.flair.put(q, h.x - Math.sin(a) * 2600, h.z + Math.cos(a) * 2600, h.y + 900, a, 90); } p.f.set(new THREE.Vector3(h.x - Math.sin(a) * 5200, h.y + 380, h.z + Math.cos(a) * 5200), a, o.v ?? 105); P.take(p); P.thr = o.thr ?? 0.4; for (let i = 0; i < 6 / DT; i++) { if (q) b.track[0].set(q, { t: b.time, how: 2, by: p, t0: 0 }); P.aimQ.setFromUnitVectors(N, D.set(Math.sin(a), -0.05, -Math.cos(a)).normalize()); P.frame(DT); b.step(DT); g.input.flush(); } return P; };
  { const P = come(); ok('slow and in front of the runway: out again', P.gearDown && P.flap === 1 && P.p.f.gearT === 1, `${P.gearDown} ${P.flap}`); ok('not without help', !come({ help: 0 }).gearDown); ok('not on a fast pass', !come({ v: 230, thr: 1 }).gearDown); ok('not in the middle of a fight', !come({ foe: true }).gearDown); }
  { const g = set(2, { id: 'fa18e', start: 'deck', spec: { map: 'meridian', naval: true, fleet: { ships: { burke: 1 } } } }), P = g.player; ok('from a deck as well', go(g, 60, (p) => !p.rail && !p.f.onGround && !P.gearDown && P.p.f.hookT === 0) > 0); }
}

part('Manual, hybrid and assisted');
{
  const [M, Y, A] = HELP, on = (l) => ['auto', 'wheels', 'speed', 'decoys', 'ground', 'chase'].filter((k) => l[k]).length; ok('their names', [M, Y, A].map((q) => q.n).join() === 'Manual,Hybrid,Assisted'); ok('manual does nothing at all', on(M) === 0 && !M.pull && !M.hold && !M.bend && !M.pad && !M.tol && M.push === 1 && M.grip === 1 && M.luck === 1); ok('hybrid sits in between', on(Y) > 0 && on(Y) < on(A) && Y.pull < A.pull && Y.push < A.push);
  for (const level of [0, 1, 2]) { const b = duel({ help: level }), g = table(b, { help: level }), P = g.player; P.take(b.me.plane); const foe = b.planes.find((q) => q.team === 1); b.flair.put(foe, P.p.pos.x + P.p.f.fwd.x * 3000, P.p.pos.z + P.p.f.fwd.z * 3000, P.p.pos.y, 0, 200); b.track[0].set(foe, { t: b.time, how: 2, by: P.p, t0: 0 }); P.target = foe; P.as.trig = 'always'; b.hold = false; g.input.hold('chase', true); g.input.hit.add('chase'); P.frame(DT); ok(`${HELP[level].n}: the chase key ${level === 2 ? 'works' : 'does nothing'}`, P.as.chasing === (level === 2) && P.as.trigger === (level === 2), String(P.as.chasing)); if (level < 2) ok('and says so', g.hud.notes.some((n) => n.includes(HELP[level].n))); }
}

part('Taking off');
{
  const N = new THREE.Vector3(0, 0, -1), D = new THREE.Vector3(), set = (help, id = 'f5e') => { const b = new Battle({ mode: 'mission', mission: { map: 'skarnvik', start: 'runway', steps: [{ k: 'wait', t: 'x', s: 9999 }] }, terrain: mapTerrain('skarnvik'), clouds: { at: () => 0 }, player: { id, load: 0, craft: 'c0', scheme: 0 }, squad: [], nation: 'us', enemy: 'ru', when: 'day', skill: 0.3, seed: 5, start: 'runway' }), g = table(b, { help }); g.player.take(b.me.plane); return g; };
  /** Nothing but full power, in one of the ways to steer. */
  const run = (g, secs, how = {}) => { const b = g.battle, P = g.player, I = g.input; if (how.pad) { I.pad = { x: 0, y: how.push ?? 0, lx: 0, ly: 0, thr: 1 }; I.last = 'pad'; } if (how.cursor) I.locked = false; let off = -1, top = 0, low = 1e9; for (let i = 0; i < secs / DT; i++) { if (!how.pad) I.hold('thrUp', !how.idle); P.frame(DT); b.step(DT); I.flush(); const f = P.p.f; if (off < 0 && i * DT > 2 && !f.onGround && f.agl > 7) off = i * DT; if (off >= 0) { top = Math.max(top, f.agl); if (i * DT > off + 3) low = Math.min(low, f.agl); } } return { off, top, low, P, f: P.p.f }; };
  for (const id of ['f5e', 'f15a', 'a10a', 'su25', 'mig31', 'tornado', 'vulcan']) { const r = run(set(2, id), 40); ok(`${id} lifts off with nothing but the throttle`, r.off > 0 && r.P.p.alive && r.top > 60 && r.low > 8 && !r.P.gearDown, `${r.off.toFixed(1)} s, ${r.low | 0}–${r.top | 0} m`); }
  ok('with some help as well', run(set(1), 40).off > 0); ok('without help it stays down', run(set(0), 25).off < 0); ok('without power too', run(set(2), 20, { idle: true }).off < 0); for (const k of ['pad', 'cursor']) { const r = run(set(2), 40, { [k]: 1 }); ok(`steered with the ${k}`, r.off > 0 && r.P.p.alive && r.top > 45, `${r.off} ${r.top | 0}`); }
  { const g = set(1), P = g.player; run(g, 40); const p = P.p, h = Math.atan2(p.f.fwd.x, -p.f.fwd.z), y = p.pos.y; ok('well above the ground the hand has it again', !P.as.lifting); for (let i = 0; i < 4 / DT; i++) { P.aimQ.setFromUnitVectors(N, D.set(Math.sin(h), -0.1, -Math.cos(h)).normalize()); P.frame(DT); g.battle.step(DT); } ok('and may go down', p.f.fwd.y < 0, `${p.f.fwd.y} ${y} ${p.pos.y}`); }
}

part('Settings');
{
  const c = (set) => clean({ v: 1, set }).set; ok('full help is where everybody starts', clean({ v: 1 }).set.help === 2 && c({}).trigger === 'touch' && c({}).ride === 'key'); ok('a choice is kept', c({ help: 0 }).help === 0 && c({ trigger: 'always' }).trigger === 'always' && c({ ride: 'auto' }).ride === 'auto'); ok('nonsense is not', c({ help: 7 }).help === 2 && c({ help: 'x' }).help === 2 && c({ trigger: 5 }).trigger === 'touch' && c({ ride: {} }).ride === 'key');
}

part('Where a bomb falls');
{
  for (const [jet, load] of bombers().filter((_, i) => i % 4 === 0)) { const b = new Battle({ mode: 'free', terrain: T, clouds: { at: () => 0 }, player: { id: jet, load }, nation: AIRCRAFT[jet].nation, enemy: 'ru', size: 2, start: 'air', seed: 2 }), p = b.me.plane, i = p.groups.findIndex((q) => q.w.kind === 'bomb' && !q.w.kt), at = new V3(); p.pick(i); p.f.set(new V3(2000, 3500, 3000), 0.4, 200); p.f.axes(); const it = p.arms.items.find((q) => q.rounds), t = fallPoint(p, p.arms.w, T, at, it.pos), from = p.pos.clone(); let o = null, end = null; b.on((e, d) => { if (e === 'bomb') o = d.o; if (e === 'impact' && !end) end = d.pos.clone(); }); b.control = () => {}; if (it.inside) p.bayT = 9; for (let n = 0; n < 60 * 60 && !end; n++) { if (!o) { p.release(); from.copy(p.pos); if (!o) fallPoint(p, p.arms.w, T, at, it.pos); } b.step(DT); } ok(`${jet}: the mark is where the bomb lands (${end && Math.round(end.distanceTo(at))} m off)`, end && end.distanceTo(at) < 22 && t > 5); }
  ok('a bigger bomb does harm further away', harm({ wh: 900 }) > harm({ wh: 87 }) && harm({ wh: 87 }) > 15);
}

part('The bombing camera');
{
  const L = bombers(); for (const [jet, load] of [L[0], L[Math.floor(L.length / 2)], L.at(-1)]) { const r = bombRun({ jet, load, help: 2, alt: 2500, off: 500, tap: 1, seed: 2 }); ok(`${jet} opens the camera with ${r.w}`, !r.no); ok(`${jet} keeps its height`, r.up < 60 && r.down < 60); ok(`${jet} lines itself up and a tap lets go at the mark, ${r.off[0]} m off`, r.dropped >= 1 && r.off[0] < 35 && r.killed >= 1); }
  const b = duel({ jet: 'f15a' }), g = table(b, { help: 2 }); g.player.take(b.me.plane); ok('not without bombs', !g.sight.can()); g.sight.toggle(true); ok('and it says so', !g.sight.on && /bombs/i.test(g.hud.notes.at(-1)));
}

part('Following a missile');
{
  const b = duel({ help: 2 }), g = table(b, { help: 2 }), me = b.me.plane, foe = b.planes.find((q) => q.team), E = { g, set: { ride: 'key', slowmo: true }, ride: null, mine: [], autoT: 0, quietT: 0, was: '', slowT: 0, last: null, used: 0, tipT: 9, key: (a, t) => t.replace('%k', a) }, down = new Set(), hit = new Set(), I = g.input; I.held = (a) => down.has(a); I.pressed = (a) => hit.has(a); g.stage.shots = new Map(); g.sound = null; g.player.steady ??= () => {}; g.player.settle ??= () => {}; g.warn.missiles.length = 0; g.player.take(me); b.hold = false; me.f.set(new V3(0, 5000, 0), 0, 260); foe.f.set(new V3(0, 5000, -9000), 0, 240); for (const p of [me, foe]) p.f.axes();
  const shot = (d = 9000) => { const m = { w: WEAPONS.aim7f, alive: true, t: 1, tgt: foe, goal: foe, d0: d, pos: me.pos.clone(), vel: new V3(0, 0, -700), dir: new V3(0, 0, -1), own: me }; follow(E, m); return m; }, tick = (n = 1, keys = []) => { for (let i = 0; i < n; i++) { for (const k of keys) hit.add(k); watch(E, DT); hit.clear(); keys = []; } };
  let m = shot(); tick(5); ok('nothing happens without the key', !E.ride && flying(E).length === 1); down.add('ride'); tick(1, ['ride']); ok('the key starts it', E.ride?.o === m && quarry(m) === foe); down.clear(); tick(3); ok('after a tap the view stays', E.ride?.stay === true); tick(20); tick(1, ['ride']); ok('and the next tap ends it', !E.ride);
  E.quietT = 0; down.add('ride'); tick(1, ['ride']); tick(40); ok('holding the key', !!E.ride && !E.ride.stay); down.clear(); tick(2); ok('letting go brings the jet back', !E.ride); E.quietT = 0; tick(1, ['ride']); down.clear(); tick(2); ok('riding again', !!E.ride); g.warn.missiles.push({ alive: true, tgt: me, pos: new V3(0, 5000, -2500), vel: new V3(0, 0, 700), w: WEAPONS.r27r }); tick(1); ok('a missile coming in ends it at once', !E.ride && /missile/i.test(g.hud.notes.at(-1))); g.warn.missiles.length = 0;
  E.quietT = 0; tick(1, ['ride']); tick(2); hear(E, 'hurt', { p: me, by: foe }); ok('so does a hit', !E.ride); E.quietT = 0; tick(1, ['ride']); tick(2); m.tgt = null; m.goal = null; tick(60 * 3); ok('and a missile that has lost its target', !E.ride && /lost/i.test(g.hud.notes.at(-1))); m.alive = false; m = shot(); E.quietT = 0; tick(1, ['ride']); tick(2); hear(E, 'mhit', { m }); m.alive = false; foe.dead = false; tick(20); ok('the picture stays for the hit', !!E.ride && E.ride.res === 'Hit'); tick(120); ok('and then goes back', !E.ride && !flying(E).length);
  E.set.ride = 'auto'; m = shot(9000); tick(10); ok('by itself only after a moment', !E.ride); tick(40); ok('a long shot is followed by itself', !!E.ride); stop(E); m.alive = false; m = shot(2500); E.was = ''; tick(60); ok('a short one is not', !E.ride); m.alive = false; const w = (k, o = {}) => state({ w: WEAPONS[k], tgt: foe, ...o })[0]; ok('it says what guides it', new Set([w('aim9j'), w('aim7f'), w('aim120b', { act: true })]).size === 3 && state({ w: WEAPONS.aim9j, tgt: { kind: 'decoy', type: 'flare' } })[1] === 0 && state({ w: WEAPONS.aim9j, tgt: null })[1] === 0); ok('there is something to draw', typeof rideDraw === 'function');
}

part('Where bombers come from');
{
  const site = { x: -4500, z: 21500 }, from = Math.atan2(14000, 43000), angles = [], heads = []; for (let s = 1; s <= 300; s++) { const R = rng(s * 71), me = { x: -3000 + R() * 6000, z: 15000 - R() * 9000, v: 270 }, W = wayIn(R, { site, from, v: 245, secs: 165, me }); if (W.head) heads.push(W.nose); else angles.push(W.nose); ok('the way ends at the target', W.P.at(-1).x === site.x && W.P.at(-1).z === site.z) ; const h = Math.atan2(W.P[1].x - W.P[0].x, -(W.P[1].z - W.P[0].z)); ok('and begins in its direction', Math.abs(Math.atan2(Math.sin(h - W.hd), Math.cos(h - W.hd))) < 1e-9); }
  const q = (k) => [...angles].sort((a, b) => a - b)[Math.floor(k * (angles.length - 1))]; ok(`mostly from the side: ${Math.round(q(0.05))} to ${Math.round(q(0.95))} degrees at 7 km`, q(0.05) > 38 && q(0.95) < 65); ok(`head-on only now and then: ${heads.length} of 300`, heads.length > 300 * NOSE * 0.5 && heads.length < 300 * NOSE * 1.7); ok('there is time left to stop them', angles.length > 200);
  ok('left and right are told apart', crossing({ x: 0, z: -9000 }, Math.PI / 2, { x: 0, z: 0 }) === -1 && crossing({ x: 0, z: -9000 }, -Math.PI / 2, { x: 0, z: 0 }) === 1 && crossing({ x: 0, z: -9000 }, Math.PI, { x: 0, z: 0 }) === 0 && /left to right/.test(passing({ P: [{ x: 0, z: -9000 }], hd: Math.PI / 2 }, { x: 0, z: 0 })));
  const P = [{ x: 0, z: 0 }, { x: 0, z: -20000 }, { x: 10000, z: -20000 }], a = lane({ P }, 200), c = lane({ P }, -200, 100); ok('a formation keeps its places round the bend', Math.hypot(a[0].x - c[0].x, a[0].z - c[0].z) > 390 && Math.abs(a[1].x - P[1].x) < 210 && a[1].r > 700 && Math.hypot(a[2].x - P[2].x, a[2].z - P[2].z) <= 101); const m = meeting(P, 250, { x: 9000, z: -8000, v: 270 }); ok('a meeting on paper', m && m.nose > 0 && m.t > 0 && m.left > 0);
  for (const m1 of Object.values(STORY)) for (const s of m1.steps) if (s.k === 'raid') for (const seed of [1, 15, 29]) { const b = new Battle({ mode: 'mission', mission: { ...m1, steps: [s], bonus: [] }, terrain: mapTerrain(m1.map), clouds: { at: () => 0 }, player: { id: 'f16c', load: 0, craft: 'c0' }, nation: 'us', enemy: 'ru', squad: [], seed, when: 'day', start: m1.start ?? 'air' }), W = b.mission.list[0].way; ok(`${m1.id}: never head-on in the story (${Math.round(W.nose)} degrees)`, !W.head && W.nose > 36 && W.nose < 70 && W.left > 60); }
}

part('Meeting them in the air');
{
  for (const [name, go] of cases().filter(([n]) => /^(sk2|is3|co5|battle ost|guard mer)/.test(n))) { const r = go(8), n = r[7000]?.nose; ok(`${name}: ${Math.round(n)} degrees at 7 km, ${Math.round(r[4000]?.nose)} at 4 km`, n > 35 && n < 75 && r[4000].nose > n); } ok('the angle is measured', typeof noseOf === 'function' && typeof meet === 'function');
}
end();
