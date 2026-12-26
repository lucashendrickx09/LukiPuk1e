// Stealth missions on the real maps, without a browser: part of npm test
import * as THREE from 'three';
import { AIRCRAFT, NATIONS } from '../src/data/aircraft.js';
import { WEAPONS } from '../src/data/weapons.js';
import { SIZES } from '../src/data/shapes.js';
import { Battle, DT, MODES } from '../src/sim/battle.js';
import { KINDS } from '../src/sim/ground.js';
import { SHAPES } from '../src/sim/plane.js';
import { JOBS, able, advise, hillSpot, jobFor, loud } from '../src/sim/stealth.js';
import { MAPS } from '../src/world/maps.js';
import { clean } from '../src/ui/save.js';
import { mapTerrain } from '../dev/fake.mjs';
import { sortie } from '../dev/stealth.mjs';
import { count, same } from './kit.mjs';

const { ok, part, end } = count('stealth'); Object.assign(SHAPES, SIZES); same();
const land = Object.fromEntries(Object.keys(MAPS).map((m) => [m, mapTerrain(m)])), hyp = Math.hypot;
const start = (id, load, map, seed, skill = 0.45, when = 'night') => { const n = AIRCRAFT[id].nation, e = n === 'ru' ? 'us' : 'ru'; return new Battle({ mode: 'stealth', terrain: land[map], clouds: { at: () => 0 }, nation: n, enemy: e, player: { id, load }, skill, seed, when }); };

part('Weapons and targets');
for (const n in NATIONS) for (const id of NATIONS[n].bomb) {
  const A = AIRCRAFT[id], J = A.loads.map((_, i) => jobFor(id, i)); ok(`${id} can hit something`, J.every((j) => j === null || JOBS[j]) && J.some(Boolean), J.join()); ok(`${id} gets a sensible loadout`, J[advise(id)] && J[advise(id)] !== 'atom', J[advise(id)]);
  A.loads.forEach((L, i) => { if (!J[i]) return; const pen = Math.max(0, ...L.it.map(([w]) => WEAPONS[w].pen ?? 0)), kt = L.it.some(([w]) => WEAPONS[w].kt), hard = { shelter: 'strong', silo: 'silo', bunker: 'citadel', deep: 'deep' }[J[i]]; ok(`${id} load ${i} breaks its target`, kt || !hard || pen >= KINDS[hard].hard, `${J[i]} ${pen}`); ok(`${id} load ${i} does its own job`, able(id, i, J[i])); });
}
ok('a fighter without bombs has no mission', jobFor('f22a', 0) === null); ok('plain bombs cannot do a bunker', !able('b52h', 0, 'bunker')); ok('a nuclear bomb does any job', able('b2a', 4, 'deep')); ok('only big aircraft are escorted', loud('b52h') === 4 && loud('b1b') === 3 && !loud('b2a') && !loud('neuron') && !loud('pakda') && !loud('f35a'));
{ const s = clean({ v: 1, raid: { us: 'b1b', ru: 'b2a', eu: 'zeppelin', xx: 'b1b' }, sortie: { mode: 'golf', map: 'atlantis' }, air: { b2a: { raid: 3, load: 1 } } }); ok('the bomber chosen for a country is remembered', s.raid.us === 'b1b' && !s.raid.ru && !s.raid.eu && !s.raid.xx, JSON.stringify(s.raid)); ok('unknown missions and maps are put right', !!MODES[s.sortie.mode] && !!MAPS[s.sortie.map]); ok('the stealth loadout is remembered', s.air.b2a.raid === 3 && s.air.b2a.load === 1); }
{ const p = new Battle({ mode: 'free', terrain: land.skarnvik ?? Object.values(land)[0], clouds: { at: () => 0 }, nation: 'eu', enemy: 'ru', player: { id: 'tornado', load: 0 }, foes: 0, seed: 7 }).me.plane, w = [...p.groups.flatMap((g) => g.items), ...p.fixed].filter((i) => i.st[0] === 'w'), at = (s) => { p.f.sweep = s; p.swivel(); return w.map((i) => [i.side * i.pos.x, i.pos.z]); }, out = at(0), back = at(1), again = at(0); ok('stores on a swinging wing move in and back with it', w.length > 1 && w.every((_, i) => back[i][0] < out[i][0] - 0.4 && back[i][1] > out[i][1] + 0.6 && Math.abs(again[i][0] - out[i][0]) < 1e-6), JSON.stringify([out[0], back[0]])); }

part('Setting up on every map');
let n = 0; for (const map in MAPS) for (const [id, load] of [['b2a', 1], ['b2a', 5], ['b2a', 4], ['b2a', 0], ['tu160', 2], ['b52h', 2], ['neuron', 0], ['f35a', 5]]) {
  const seed = 40 + n++, b = start(id, load, map, seed, [0.2, 0.45, 0.7, 0.95][n % 4]), N = b.net, T = land[map], S = N.S, t = `${map} ${id}:${load}`, W = N.route; ok(`${t} has targets on dry land`, b.goal.length > 0 && b.goal.every((u) => T.base(u.pos.x, u.pos.z) > 1), b.goal.length); ok(`${t} asks for no more than it can`, b.need >= 1 && b.need <= b.goal.length, `${b.need}/${b.goal.length}`);
  ok(`${t} has radars, none of them at the start`, N.posts.length >= 3 && N.posts.every((u) => hyp(u.pos.x - S.x, u.pos.z - S.z) > 11000), N.posts.length); ok(`${t} has a way in`, W.length >= 2 && hyp(W.at(-1).x - N.T0.x, W.at(-1).z - N.T0.z) < 10 && W.every((w) => Number.isFinite(w.x + w.z)), W.length); ok(`${t} begins unseen, in the air, pointing the right way`, !N.on && N.heat === 0 && b.me.plane.pos.y > T.surface(b.me.plane.pos.x, b.me.plane.pos.z) + 90 && b.me.plane.f.vel.length() > 90);
  ok(`${t} lets the enemy wait for an alarm`, b.slots.filter((s) => s.team === 1 && s.out && s.wait === Infinity).length >= 1 && b.slots.filter((s) => s.team === 1 && s.plane && !s.out).length >= 2); ok(`${t} sends the right escort`, b.slots.filter((s) => s.esc).length === loud(id));
  if (load === 5 && id === 'b2a') { const u = b.goal[0]; if (u.type === 'deep') { const f = (m) => T.base(u.pos.x - Math.sin(u.ry) * m, u.pos.z - Math.cos(u.ry) * m); ok(`${t} portal looks out of the hill`, f(-60) > f(0) + 8 && f(46) < f(0) + 4, `${f(-60).toFixed(0)} ${f(0).toFixed(0)} ${f(46).toFixed(0)}`); } }
}
{ const T = land.skarnvik, h = hillSpot(T, 9000, -21000, 13000, Math.random); ok('there is a slope for a portal in the mountains', !!h && T.base(h[0], h[1]) > 1); }

part('Who sees what');
{ const b = start('b2a', 1, 'ostermark', 5), N = b.net, p = b.me.plane, u = N.posts[0], put = (d, h) => { p.f.set(new THREE.Vector3(u.pos.x + d, Math.max(land.ostermark.surface(u.pos.x + d, u.pos.z) + 40, h), u.pos.z), 0, 230); };
  put(6000, 8600); const hi = N.reach(u, p); put(6000, 0); const lo = N.reach(u, p); ok('low flight hides', lo < hi * 0.6, `${lo.toFixed(0)} against ${hi.toFixed(0)}`); put(6000, 8600); p.bayOpen = 1; const open = N.reach(u, p); p.bayOpen = 0; ok('open bomb doors show', open > hi * 1.5, `${open.toFixed(0)} against ${hi.toFixed(0)}`); const c = start('b52h', 0, 'ostermark', 5), v = c.net.posts[0]; c.me.plane.f.set(new THREE.Vector3(v.pos.x + 6000, 8600, v.pos.z), 0, 230); ok('a B-52 is seen from much farther', c.net.reach(v, c.me.plane) > hi * 2, `${c.net.reach(v, c.me.plane).toFixed(0)} against ${hi.toFixed(0)}`); }
{ // noticed, hunted, lost again
  const b = start('b2a', 1, 'ostermark', 6), N = b.net, p = b.me.plane, seen = []; b.on((e) => { if (['sniffed', 'alarm', 'evade'].includes(e)) seen.push(e); }); for (const s of b.slots) if (s.team && s.plane) { s.plane.out = true; s.out = true; s.wait = Infinity; s.alert ??= 9; }
  b.control = (q) => { q.f.ctl.thr = 0.8; q.f.ctl.pitch = 0; }; const u = N.posts.find((q) => q.type === 'radar' && b.units.every((v) => !v.k.sam || v.pos.distanceTo(q.pos) > 9000)), hold = (d, sec) => { for (let t = 0; t < sec; t += DT) { p.f.set(new THREE.Vector3(u.pos.x + d, u.pos.y + 6000, u.pos.z), Math.PI, 230); p.hp = p.maxHp; b.step(DT); } };
  for (let t = 0; t < 7; t += DT) b.step(DT); ok('nobody notices anything in the first seconds', seen.length === 0 && N.heat === 0); hold(3000, 1); const h1 = N.heat; ok('a radar notices bit by bit', h1 > 0.05 && h1 < 1, h1.toFixed(2)); hold(3000, 12); ok('then the alarm is raised', N.on && seen.join() === 'sniffed,alarm' && N.alarms === 1, seen.join()); ok('waiting fighters are sent', b.slots.some((s) => s.alert === 1 && s.wait < Infinity)); for (const s of b.slots) if (s.team) { s.wait = Infinity; if (s.plane) { s.plane.out = true; s.out = true; } } for (const q of b.units) if (q.k.sam) q.dead = true; hold(90000, 23); ok('and called off when nobody sees the aircraft', !N.on && seen.at(-1) === 'evade', seen.join());
}

part('How it ends');
const kill = (b) => { for (const u of b.goal) if (!u.dead) { u.dead = true; b.unitDied(u, b.me.plane); } };
{ const b = start('b2a', 1, 'dahrat', 7), N = b.net, p = b.me.plane; p.f.set(new THREE.Vector3(N.T0.x, 8000, N.T0.z), 0, 230); kill(b); b.step(DT); ok('targets gone: the way out is shown', N.phase === 'out' && b.done >= b.need && N.route.length > 0 && !b.over, `${N.phase} ${b.done}/${b.need}`); p.f.set(new THREE.Vector3(N.E.x, 8000, N.E.z), 0, 230); b.step(DT); ok('reaching the edge wins', b.over?.win === 0 && N.ghost, JSON.stringify(b.over)); }
{ const b = start('b2a', 1, 'dahrat', 8); b.me.plane.f.set(new THREE.Vector3(b.net.T0.x, 8000, b.net.T0.z), 0, 230); kill(b); b.step(DT); b.me.plane.kill('missile'); for (let t = 0; t < 1; t += DT) b.step(DT); ok('shot down on the way home still counts, but not as unseen', b.over?.win === 0 && !b.net.ghost, JSON.stringify(b.over)); }
{ const b = start('b2a', 1, 'dahrat', 9); for (let i = 0; i < 3 && !b.over; i++) { b.me.plane.kill('missile'); for (let t = 0; t < 12 && !b.over; t += DT) { b.step(DT); if (b.me.ready) { b.me.ready = false; b.spawn(b.me); break; } } } ok('no aircraft left: defeat', b.over?.win === 1, JSON.stringify(b.over)); }
for (const [id, load, map, seed] of [['f35a', 5, 'ostermark', 11], ['pakda', 3, 'ostermark', 11]]) { const r = sortie({ id, load, map, seed }); ok(`${id} flies a whole mission on ${map}`, r.b.over && r.n0 > 0 && r.done > 0, `${r.win} ${r.done}/${r.need} after ${r.time.toFixed(0)} s, weapons ${r.n0} to ${r.left}`); }
end();
