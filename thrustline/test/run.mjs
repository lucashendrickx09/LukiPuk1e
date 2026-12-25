// Checks that need no browser: npm test (a few seconds)
import { AIRCRAFT, NATIONS, COST, parentOf, treeOf } from '../src/data/aircraft.js';
import { WEAPONS, GUNS } from '../src/data/weapons.js';
import { TYPES } from '../src/aircraft/index.js';
import { Kit } from '../src/aircraft/kit.js';
import { Battle, DT } from '../src/sim/battle.js';
import { Pilot } from '../src/sim/pilot.js';
import { Save, clean, LEVELS } from '../src/ui/save.js';
import { fakeTerrain } from '../dev/fake.mjs';

let bad = 0, n = 0; const ok = (what, pass, more = '') => { n++; if (!pass) { bad++; console.log(`  FAILED  ${what} ${more}`); } }, part = (t) => console.log(t);
const ids = Object.keys(AIRCRAFT), arena = (o) => new Battle({ terrain: fakeTerrain(), clouds: { at: () => 0 }, nation: 'us', enemy: 'ru', seed: 7, start: 'air', ...o });

part('Aircraft and weapons');
ok('21 aircraft in three nations', ids.length === 21 && Object.keys(NATIONS).length === 3);
for (const id of ids) {
  const a = AIRCRAFT[id]; ok(`${id} has a model`, !!TYPES[id]); ok(`${id} dates from 1975 or later`, a.year >= 1975, a.year); ok(`${id} is in its nation's tree`, treeOf(a.nation).includes(id)); ok(`${id} gun`, !a.gun || !!GUNS[a.gun.id]);
  for (const l of a.loads) for (const [w] of l.it) ok(`${id} ${l.n}: ${w}`, !!WEAPONS[w]);
  ok(`${id} can be reached in the tree`, (() => { let q = id, i = 0; while (parentOf(q) && i++ < 9) q = parentOf(q); return q === NATIONS[a.nation].start; })()); ok(`${id} costs points unless it is a starter`, a.line === 'start' ? COST[a.rank] === 0 : COST[a.rank] > 0);
}
for (const id of ids) for (const lod of [0, 1]) { const k = new Kit({ lod }), add = k.add; let holes = 0; k.add = function (pos, ...r) { if (Array.prototype.some.call(pos, (v) => !Number.isFinite(v))) holes++; return add.call(this, pos, ...r); }; TYPES[id].build(k); ok(`${id} model at detail ${lod}`, holes === 0, `${holes} broken parts`); }

part('Progress and saving');
{
  const s = new Save({}); ok('a new player owns the three starters', s.d.own.length === 3); ok('nonsense is not loaded', [null, 7, 'x', { v: 9 }, { v: 1, own: 'all', jet: { us: 'zeppelin' } }].every((x) => { const d = clean(x); return d.own.length === 3 && d.jet.us === 'f5e'; }));
  for (const nation of Object.keys(NATIONS)) { let i = 0; while (treeOf(nation).some((id) => !s.owns(id)) && i++ < 200) s.book({ nation, jets: { [NATIONS[nation].start]: { score: 900, kills: 2, ground: 1, deaths: 0, sorties: 1 } }, score: 900, win: 0, mode: 'battle', skill: 1, time: 300, stats: { air: 2, ground: 1, dead: 0 } }); ok(`${nation} tree can be finished`, treeOf(nation).every((id) => s.owns(id)), `after ${i} flights`); }
  ok('jets reach the top level', s.level('f5e') === LEVELS.length); ok('a saved game loads again', JSON.stringify(clean(JSON.parse(JSON.stringify(s.d)))) === JSON.stringify(s.d)); const free = new Save({}); free.book({ nation: 'us', jets: {}, score: 1000, win: -1, mode: 'free', skill: 1, time: 1, stats: { air: 0, ground: 0, dead: 0 } }); ok('free flight pays a quarter', free.d.prog[free.d.next.us] === 250);
}

part('Every aircraft in the air');
for (const id of ids) { const b = arena({ mode: 'free', nation: AIRCRAFT[id].nation, foes: 0, player: { id, load: 0 } }), p = b.planes[0]; b.peace = true; p.pilot = new Pilot(p, b, 0.7); let top = 0; while (b.time < 40) { b.step(DT); top = Math.max(top, p.f.speed); } ok(`${id} flies for 40 s`, p.alive && Number.isFinite(p.pos.x + p.pos.y + p.pos.z) && top > 120, `alive ${p.alive}, ${top.toFixed(0)} m/s`); }

part('Battles');
for (const o of [{ mode: 'battle', size: 4 }, { mode: 'strike', size: 4 }, { mode: 'duel', foe: { id: 'mig29' } }]) {
  const b = arena({ skill: 0.6, player: { id: 'f16c', load: 0 }, ...o }), count = { launch: 0, kill: 0, unitdead: 0 }; b.on((e) => { if (e in count) count[e]++; }); const me = b.planes[0]; me.pilot = new Pilot(me, b, 0.6); const t0 = Date.now(); let sick = 0;
  while (b.time < 240 && !b.over && Date.now() - t0 < 15000) { b.step(DT); if (me.out && b.me.plane !== me && b.me.plane && !b.me.plane.pilot) b.me.plane.pilot = new Pilot(b.me.plane, b, 0.6); for (const p of b.planes) if (!Number.isFinite(p.pos.x + p.pos.y + p.pos.z + p.f.speed)) sick++; }
  ok(`${o.mode}: numbers stay sound`, sick === 0, `${sick} bad`); ok(`${o.mode}: weapons are used`, count.launch > 0, JSON.stringify(count)); ok(`${o.mode}: someone scores`, count.kill + count.unitdead > 0, JSON.stringify(count)); console.log(`  ${o.mode}: ${b.time.toFixed(0)} s flown, ${count.launch} missiles, ${count.kill} aircraft and ${count.unitdead} ground targets lost`);
}

console.log(bad ? `${bad} of ${n} checks failed` : `All ${n} checks passed`); process.exit(bad ? 1 : 0);
