// Checks that need no browser: npm test (a few seconds)
import { AIRCRAFT, NATIONS, COST, parentOf, treeOf } from '../src/data/aircraft.js';
import { WEAPONS, GUNS } from '../src/data/weapons.js';
import { TYPES } from '../src/aircraft/index.js';
import { Kit } from '../src/aircraft/kit.js';
import { Battle, DT } from '../src/sim/battle.js';
import { Pilot } from '../src/sim/pilot.js';
import { Save, clean, gains, LEVELS, stepsOf } from '../src/ui/save.js';
import { cloud } from '../src/ui/cloud.js';
import { fakeTerrain } from '../dev/fake.mjs';

let bad = 0, n = 0; const ok = (what, pass, more = '') => { n++; if (!pass) { bad++; console.log(`  FAILED  ${what} ${more}`); } }, part = (t) => console.log(t);
const ids = Object.keys(AIRCRAFT), arena = (o) => new Battle({ terrain: fakeTerrain(), clouds: { at: () => 0 }, nation: 'us', enemy: 'ru', seed: 7, start: 'air', ...o });

part('Aircraft and weapons');
ok('34 aircraft in three nations', ids.length === 34 && Object.keys(NATIONS).length === 3);
for (const id of ids) {
  const a = AIRCRAFT[id]; ok(`${id} has a model`, !!TYPES[id]); ok(`${id} dates from 1975 or later`, a.year >= 1975, a.year); ok(`${id} is in its nation's tree`, treeOf(a.nation).includes(id)); ok(`${id} gun`, !a.gun || !!GUNS[a.gun.id]);
  for (const l of a.loads) for (const [w] of l.it) ok(`${id} ${l.n}: ${w}`, !!WEAPONS[w]);
  ok(`${id} can be reached in the tree`, (() => { let q = id, i = 0; while (parentOf(q) && i++ < 9) q = parentOf(q); return q === NATIONS[a.nation].start; })()); ok(`${id} costs points unless it is a starter`, a.line === 'start' ? COST[a.rank] === 0 : COST[a.rank] > 0);
}
for (const id of ids) for (const lod of [0, 1]) { const k = new Kit({ lod }), add = k.add; let holes = 0; k.add = function (pos, ...r) { if (Array.prototype.some.call(pos, (v) => !Number.isFinite(v))) holes++; return add.call(this, pos, ...r); }; TYPES[id].build(k); ok(`${id} model at detail ${lod}`, holes === 0, `${holes} broken parts`); }

part('Library');
{ const { readFileSync, readdirSync } = await import('node:fs'), root = new URL('../src/', import.meta.url), lib = readFileSync(new URL('lib/three-lib.js', root), 'utf8'), miss = new Set(); for (const f of readdirSync(root, { recursive: true })) if (f.endsWith('.js') && !f.endsWith('three-lib.js')) for (const m of readFileSync(new URL(f, root), 'utf8').matchAll(/THREE\.([A-Za-z0-9_]+)/g)) if (!new RegExp(`\\b${m[1]}\\b`).test(lib)) miss.add(m[1]); ok('everything used from three.js is on board', miss.size === 0, [...miss].join(' '));
  // ground units and ships are written to by the battle and by the drawing: the two must not use one name for different things
  const set = (dirs, re) => { const s = new Set(); for (const d of dirs) for (const f of readdirSync(new URL(d + '/', root))) if (f.endsWith('.js')) for (const m of readFileSync(new URL(`${d}/${f}`, root), 'utf8').matchAll(re)) s.add(m[1]); return s; }, drawn = set(['view', 'world', 'play'], /\bu\.([A-Za-z_]\w*)\s*(?:\?\?)?=(?![=>])/g), flown = set(['sim'], /\bu\.([A-Za-z_]\w*)\s*(?:\?\?)?=(?![=>])/g), both = [...drawn].filter((k) => flown.has(k)); ok('battle and drawing do not write to the same field of a unit', both.length === 0, both.join(' ')); }

part('Progress and saving');
{
  const s = new Save({}); ok('a new player owns the three starters', s.d.own.length === 3); ok('nonsense is not loaded', [null, 7, 'x', { v: 9 }, { v: 1, own: 'all', jet: { us: 'zeppelin' } }].every((x) => { const d = clean(x); return d.own.length === 3 && d.jet.us === 'f5e'; }));
  for (const nation of Object.keys(NATIONS)) { let i = 0; while (treeOf(nation).some((id) => !s.owns(id)) && i++ < 900) s.book({ nation, jets: { [NATIONS[nation].start]: { score: 900, kills: 2, ground: 1, deaths: 0, sorties: 1 } }, score: 900, win: 0, mode: 'battle', skill: 1, time: 300, stats: { air: 2, ground: 1, dead: 0 } }); ok(`${nation} tree can be finished`, treeOf(nation).every((id) => s.owns(id)), `after ${i} flights`); }
  ok('jets reach the top level', s.level('f5e') === LEVELS[0].length); ok('a saved game loads again', JSON.stringify(clean(JSON.parse(JSON.stringify(s.d)))) === JSON.stringify(s.d)); const free = new Save({}); free.book({ nation: 'us', jets: {}, score: 1000, win: -1, mode: 'free', skill: 1, time: 1, stats: { air: 0, ground: 0, dead: 0 } }); ok('free flight pays a quarter', free.d.prog[free.d.next.us] === 250);
  const all = Object.keys(NATIONS).flatMap((n) => treeOf(n)), kin = all.filter((id) => parentOf(id)); ok('a jet is nearly at its best when the next one comes', kin.filter((id) => AIRCRAFT[id].rank === AIRCRAFT[parentOf(id)].rank + 1).every((id) => { const k = stepsOf(parentOf(id))[4] / COST[AIRCRAFT[id].rank]; return k > 0.65 && k <= 1; })); ok('and has had its first improvement long before', kin.every((id) => stepsOf(parentOf(id))[1] * 5 < COST[AIRCRAFT[id].rank])); ok('every step is longer than the one before', LEVELS.every((l) => l.every((v, i) => i < 2 || v - l[i - 1] > l[i - 1] - l[i - 2])));
  // a record from the time when everything came sooner
  const WAS = [0, 900, 2200, 4200, 7000], lvl = (x) => WAS.filter((v) => x >= v).length, xs = [0, 1, 899, 900, 2199, 2200, 4199, 4200, 6999, 7000, 9100], old = (id, xp) => ({ v: 1, own: ['f15a', 'f14d', 'f22a'], air: { [id]: { xp, kills: 3 } }, prog: { f16c: 3600, a10a: 2599, f35a: 15000 * 0.4 } }); ok('an old record keeps its levels', ['f5e', 'f15a', 'f14d', 'f22a'].every((id) => xs.every((x) => new Save(old(id, x)).level(id) === lvl(x)))); const o = clean(old('f15a', 3000)); ok('its aircraft', ['f5e', 'f15a', 'f14d', 'f22a'].every((id) => o.own.includes(id)) && o.air.f15a.kills === 3); ok('and its share of the way', o.prog.f16c === COST[2] / 2 && o.prog.a10a < COST[1] && o.prog.f35a === COST[3] * 0.4, JSON.stringify(o.prog)); ok('it is brought over once only', gains(clean(JSON.parse(JSON.stringify(o)))) === gains(o)); const m = new Save({}); m.merge(old('f15a', 3000)); ok('the same from another device', gains(m.d) === gains(o));
}

part('Progress on several devices');
{
  // a stand-in for the account store: frozen copies, keys in another order, answers after a moment
  const store = () => { const docs = new Map(), ears = new Set(), T = { writes: 0, reads: 0, slow: 5, refuse: null, docs }, deep = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(deep); Object.freeze(o); } return o; }, turned = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).reverse().map(([k, v]) => [k, turned(v)])) : o); const snap = (path) => { const v = docs.get(path); return { exists: v !== undefined, data: () => (v === undefined ? undefined : deep(turned(JSON.parse(v)))), metadata: { fromCache: false, hasPendingWrites: false } }; };
    T.api = (who) => ({ use: async (n) => (n === 'user' ? { id: async () => who } : { doc: (path) => { if (path.split('/').length % 2) throw new TypeError('path'); return { set: async (d) => { if (T.refuse) throw { code: T.refuse }; T.writes++; docs.set(path, JSON.stringify(d)); setTimeout(() => ears.forEach((e) => e.path === path && e.f(snap(path))), T.slow); }, onSnapshot: (f) => { const e = { path, f }; ears.add(e); T.reads++; setTimeout(() => f(snap(path)), T.slow); return () => ears.delete(e); } }; } }) }); return T; };
  const rest = (ms = 120) => new Promise((r) => setTimeout(r, ms)), fly = (s, nation, score = 900) => s.book({ nation, jets: { [NATIONS[nation].start]: { score, kills: 1, ground: 0, deaths: 0, sorties: 1 } }, score, win: 0, mode: 'battle', skill: 1, time: 100, stats: { air: 1, ground: 0, dead: 0 } }), join = (T, s, who = 'u_1', o = {}) => cloud(T.api(who), { save: s, idle: () => true, wait: 10, ...o });
  { const T = store(), a = new Save({}); await join(T, a); await rest(); ok('a new player writes nothing', T.writes === 0); fly(a, 'us'); fly(a, 'us'); await rest(); ok('a flight is stored once', T.writes === 1, T.writes); ok('settings stay on the device', !/"set"/.test([...T.docs.values()][0]));
    const b = new Save({}); await join(T, b); await rest(); ok('a second device gets everything', gains(b.d) === gains(a.d)); b.d.nation = 'ru'; b.keep(); fly(b, 'ru', 8000); fly(a, 'eu', 700); await rest(300); ok('two devices end up the same', gains(b.d) === gains(a.d)); ok('nothing is lost', a.owns('mig29') && a.d.prog.mirage2000 === b.d.prog.mirage2000 && a.d.total.battles >= 3, JSON.stringify(a.d.total)); const n = T.writes; await rest(300); ok('they do not write back and forth', T.writes === n && n < 8, `${n} then ${T.writes}`); ok('each keeps its own country', a.d.nation === 'us' && b.d.nation === 'ru');
    a.reset(); await rest(300); ok('starting again reaches the other device', !b.owns('mig29') && b.d.total.battles === 0 && gains(a.d) === gains(b.d)); fly(b, 'us'); await rest(300); ok('and flying on after that works', a.d.total.battles === 1); }
  { const T = store(), a = new Save({}); fly(a, 'us'); await join(T, a); await rest(); const b = new Save({}); fly(b, 'ru', 2000); let idle = false, told = 0; const S = await join(T, b, 'u_1', { idle: () => idle, joined: () => told++ }); await rest(); ok('nothing changes during a flight', b.d.total.battles === 1 && told === 0); idle = true; S.take(); await rest(); ok('it is joined back in the hangar', told === 1 && gains(b.d) === gains(a.d), `${told} ${gains(b.d)} ${gains(a.d)}`); }
  { const T = store(), a = new Save({}); T.refuse = 'invalid_argument'; const S = await join(T, a); await rest(); fly(a, 'us'); await rest(); ok('a viewer who may not save keeps the browser copy', !S.on && a.kept === 'browser' && a.d.total.battles === 1); T.refuse = null; const c = new Save({}); await join(T, c, 'u_2'); await rest(); ok('people do not see each other', c.d.total.battles === 0); ok('works without an account', (await cloud(undefined, { save: a })) === null && (await cloud({ use: async () => null }, { save: a })) === null); }

  part('The game open in two windows');
  const box = new Map(), had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, String(v)) } });
  { const a = new Save(), b = new Save(); fly(a, 'us', 8000); b.d.set.sens = 1.5; b.keep(); const c = new Save(); ok('the older window does not undo a flight', c.owns('f15a') && c.d.set.sens === 1.5 && c.d.total.battles === 1, gains(c.d));
    fly(b, 'ru', 8000); fly(a, 'eu', 8000); const d = new Save(); ok('flights in both windows count', ['f15a', 'mig29', 'mirage2000'].every((id) => d.owns(id)) && d.d.total.battles === 3, gains(d.d)); fly(a, 'us', 1000); fly(b, 'us', 1000); fly(a, 'us', 1000); const u = new Save(); ok('points add up', u.air('f5e').xp === 14300 && treeOf('us').filter((q) => u.owns(q)).reduce((t, q) => t + u.cost(q), 0) + treeOf('us').reduce((t, q) => t + (u.d.prog[q] ?? 0), 0) + u.d.bank.us === 14300, `${u.air('f5e').xp} ${JSON.stringify(u.d.prog)} ${JSON.stringify(u.d.bank)}`);
    const set = b.d.set, trip = b.d.sortie; a.reset(); b.keep(); ok('starting again counts in both', !b.owns('f15a') && !new Save().owns('f15a') && b.d.total.battles === 0); ok('an open page stays connected', b.d.set === set && b.d.sortie === trip); fly(b, 'us', 8000); ok('an idle window catches up', a.reread() && a.owns('f15a') && !a.reread()); a.keep(); ok('and has nothing to add', !b.reread() || gains(a.d) === gains(b.d)); }
  { box.set('thrustline.1', '{broken'); const a = new Save(); fly(a, 'us', 8000); ok('a damaged copy is replaced', new Save().owns('f15a')); }
  if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage;
}

// the same battles every time; SEED=2 npm test flies others
Math.random = ((a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(Number(process.env.SEED ?? 1));

part('Every aircraft in the air');
for (const id of ids) { const b = arena({ mode: 'free', nation: AIRCRAFT[id].nation, foes: 0, player: { id, load: 0 } }), p = b.planes[0]; b.peace = true; p.pilot = new Pilot(p, b, 0.7); let top = 0; while (b.time < 40) { b.step(DT); top = Math.max(top, p.f.speed); } ok(`${id} flies for 40 s`, p.alive && Number.isFinite(p.pos.x + p.pos.y + p.pos.z) && top > 120, `alive ${p.alive}, ${top.toFixed(0)} m/s`); }

part('Computer pilots');
{ const b = arena({ mode: 'free', foes: 0, player: { id: 'f16c', load: 0 } }); let nuke = 0; for (const id of ids) for (let i = 0; i < 60; i++) { const L = AIRCRAFT[id].loads[b.bestLoad(id, (i % 10) / 9, i % 2 === 0)]; if (L.it.some(([w]) => WEAPONS[w].kt) && AIRCRAFT[id].loads.some((l) => !l.it.some(([w]) => WEAPONS[w].kt))) nuke++; } ok('they never choose nuclear weapons', nuke === 0, nuke); }

part('Tail gunners');
for (const id of ids.filter((q) => AIRCRAFT[q].tail)) {
  const nation = AIRCRAFT[id].nation, foe = nation === 'us' ? 'mig29' : 'f15a', b = arena({ mode: 'free', nation, enemy: AIRCRAFT[foe].nation, foes: 0, player: { id, load: 0 } }), p = b.planes[0]; b.slots.length = 0; b.peace = false; p.pilot = null; const q = b.spawn(b.slot({ team: 1, id: foe, load: 0, skill: 0.5, lives: 1 })) ?? b.planes[1]; q.pilot = null; const V = p.pos.constructor;
  p.f.set(new V(0, 5000, 0), 0, 210); b.control = () => {}; let used = 0, hurt = 0; b.on((e, d) => { if (e === 'bhit' && d.p === q) hurt++; }); q.f.set(new V(0, 4990, 700), 0, 210); while ((b.time < 14 || (!hurt && b.time < 70)) && q.alive) { if (b.time > 14) p.tail.ammo = p.tail.max; b.step(DT); const f = q.f; f.pos.set(p.pos.x, p.pos.y - 10, p.pos.z + 650); f.vel.copy(p.f.vel); f.quat.copy(p.f.quat); f.fwd.copy(p.f.fwd); used = Math.max(used, p.tail.max - p.tail.ammo); }
  ok(`${id}: the gunner shoots at what follows`, used > 60, used); ok(`${id}: and hits now and then`, hurt > 0, `${hurt} hits with ${used} rounds`); console.log(`  ${id}: ${used} rounds, ${hurt} hits in ${b.time.toFixed(0)} s${q.alive ? '' : ', shot down'}`);
}

part('Battles');
for (const o of [{ mode: 'battle', size: 4 }, { mode: 'strike', size: 4 }, { mode: 'duel', foe: { id: 'mig29' } }]) {
  const b = arena({ skill: 0.6, player: { id: 'f16c', load: 0 }, ...o }), count = { launch: 0, kill: 0, unitdead: 0 }; b.on((e) => { if (e in count) count[e]++; }); const me = b.planes[0]; me.pilot = new Pilot(me, b, 0.6); const t0 = Date.now(); let sick = 0, guns = 0;
  while (b.time < 240 && !b.over && Date.now() - t0 < 15000) { b.step(DT); if (me.out && b.me.plane !== me && b.me.plane && !b.me.plane.pilot) b.me.plane.pilot = new Pilot(b.me.plane, b, 0.6); for (const p of b.planes) { if (!Number.isFinite(p.pos.x + p.pos.y + p.pos.z + p.f.speed)) sick++; if (p.trig.gun) guns += DT; } }
  ok(`${o.mode}: numbers stay sound`, sick === 0, `${sick} bad`); ok(`${o.mode}: weapons are used`, count.launch > 0 || guns > 0, JSON.stringify(count)); ok(`${o.mode}: someone scores`, count.kill + count.unitdead > 0, JSON.stringify(count)); console.log(`  ${o.mode}: ${b.time.toFixed(0)} s flown, ${count.launch} missiles, ${guns.toFixed(0)} s of gunfire, ${count.kill} aircraft and ${count.unitdead} ground targets lost`);
}

console.log(bad ? `${bad} of ${n} checks failed` : `All ${n} checks passed`); process.exit(bad ? 1 : 0);
