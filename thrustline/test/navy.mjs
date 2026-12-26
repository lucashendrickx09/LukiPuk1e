// Ships, decks and naval missions, without a browser: part of npm test
import * as THREE from 'three';
import { AIRCRAFT, NATIONS } from '../src/data/aircraft.js';
import { CLASS_MAX, DECKS, FLEETS, FLEET_MAX, FORMS, SHIPS, carrierFor, costOf } from '../src/data/ships.js';
import { SILHOUETTES } from '../src/data/silhouettes.js';
import { WEAPONS, GUNS } from '../src/data/weapons.js';
import { SIZES } from '../src/data/shapes.js';
import { Battle, DT } from '../src/sim/battle.js';
import { Pilot } from '../src/sim/pilot.js';
import { Plane, SHAPES } from '../src/sim/plane.js';
import { Hoverer, Lander, board, starts } from '../src/sim/deck.js';
import { findSea, stations } from '../src/sim/navy.js';
import { steer } from '../src/sim/steer.js';
import { Save, clean, sound } from '../src/ui/save.js';
import { mapTerrain, sea } from '../dev/fake.mjs';
import { loose } from '../dev/moor.mjs';
import { MAPS } from '../src/world/maps.js';
import { CHARTS } from '../src/data/charts.js';
import { AIRFIELD, Blocks, STYLES, UNITS, townSet } from '../src/world/props.js';
import { shipGeo } from '../src/world/ships.js';
import { count, same } from './kit.mjs';

const { ok, part, end } = count('navy'); Object.assign(SHAPES, SIZES); same();
const ids = Object.keys(SHIPS), jets = Object.keys(AIRCRAFT).filter((i) => AIRCRAFT[i].cv);

part('Maps');
for (const id of Object.keys(MAPS)) {
  const m = MAPS[id], T = mapTerrain(id, 512); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; ok(`${id} has a small chart`, CHARTS[id]?.length > 4000); ok(`${id}: two airfields above the sea`, T.bases.length === 2 && T.bases.every((b) => b.y >= 9));
  if (!m.sea) continue; const two = findSea(T, R); ok(`${id}: room for two fleets`, two && T.lanes.length > 100 && Math.hypot(two[0].x - two[1].x, two[0].z - two[1].z) > 12000, T.lanes.length);
}

part('Ships and fleets');
for (const id of ids) { const s = SHIPS[id]; ok(`${id} has an outline`, SILHOUETTES[id]?.length === 2 && SILHOUETTES[id].every((d) => d.length > 40)); ok(`${id} has something to say`, s.text?.length > 30); ok(`${id} weapons exist`, (!s.sam || !!WEAPONS[s.sam]) && (!s.aa || !!GUNS[s.aa]) && (!s.asm || !!WEAPONS[s.asm[0]]), `${s.sam} ${s.aa} ${s.asm}`); if (s.deck) ok(`${id} has a flight deck`, !!DECKS[s.deck]); }
for (const n of Object.keys(NATIONS)) {
  const F = FLEETS[n]; ok(`${n} standard fleet fits`, costOf(F.std) <= FLEET_MAX && costOf(F.std) > 10, costOf(F.std)); ok(`${n} ships belong to it`, [...F.carriers, ...F.ships].every((i) => SHIPS[i].nation === n));
  for (const f of [undefined, null, 7, { carrier: 'zeppelin', ships: 'many', form: 'star' }, { carrier: F.carriers.at(-1), ships: Object.fromEntries(F.ships.map((i) => [i, 99])), form: 'column' }, { ships: { [F.ships[0]]: -4, [F.ships[1]]: 1.7 } }]) { const g = sound(n, f); ok(`${n} fleet is put right`, F.carriers.includes(g.carrier) && costOf(g.ships) <= FLEET_MAX && !!FORMS[g.form] && Object.values(g.ships).every((c) => Number.isInteger(c) && c >= 0 && c <= CLASS_MAX), JSON.stringify(g)); }
  for (const form of Object.keys(FORMS)) { const S = stations({ carrier: F.carriers[0], ships: sound(n, { carrier: F.carriers[0], ships: Object.fromEntries(F.ships.map((i) => [i, 2])) }).ships, form }); let near = 1e9; S.forEach((a, i) => S.forEach((b, j) => { if (i < j) near = Math.min(near, Math.hypot(a[1] - b[1], a[2] - b[2])); })); ok(`${n} ${form}: ships keep their distance`, S.length > 1 && near > 350, near.toFixed(0)); }
}
{ const s = new Save({}); s.setFleet('us', { carrier: 'lha', ships: { burke: 2 }, form: 'wall' }); const t = clean(JSON.parse(JSON.stringify(s.d))); ok('a fleet is remembered', t.fleet.us.carrier === 'lha' && t.fleet.us.ships.burke === 2 && t.fleet.us.form === 'wall', JSON.stringify(t.fleet.us)); }
{ const s = new Save({}); s.book({ nation: 'us', jets: {}, score: 1000, win: -1, mode: 'school', skill: 1, time: 1, stats: { air: 0, ground: 0, dead: 0 }, traps: [{ pts: 95 }, { pts: 50 }] }); ok('carrier school pays half and is no battle', s.d.prog[s.d.next.us] === 500 && s.d.total.battles === 0); ok('deck landings are counted', s.d.total.traps === 2 && s.d.total.perfect === 1); }

part('Off the deck and back');
for (const id of jets) {
  const n = AIRCRAFT[id].nation, ship = carrierFor(AIRCRAFT[id], FLEETS[n].carriers[0]), b = new Battle({ mode: 'school', terrain: sea(), clouds: { at: () => 0 }, nation: n, enemy: n === 'us' ? 'ru' : 'us', seed: 4, player: { id, load: 0 }, start: 'air', fleet: { carrier: ship, ships: {} } }), u = b.fleets[0].flag, vt = !!AIRCRAFT[id].vtol; b.slots.length = 0;
  for (const [kind, i] of starts({ spec: AIRCRAFT[id], b }, u).slice(0, 2)) {
    const p = new Plane(b, id, 0, { load: 0, player: true, fuel: 0.6 }); b.planes.length = 0; b.planes.push(p); board(p, u, kind, i); let away = false, gone = false, low = 1e9; b.ears.length = 0; b.on((e, d) => { if (e === 'crash') gone = true; if (e === 'deck' && d.what === 'away') away = true; });
    b.control = (q) => { const c = q.f.ctl; if (q.rail) { c.thr = AIRCRAFT[id].T[1] > AIRCRAFT[id].T[0] * 1.05 ? 1.1 : 1; if (vt) q.f.nozT = 50; return; } const d = new THREE.Vector3(q.f.fwd.x, 0, q.f.fwd.z).normalize(); d.y = 0.16; steer(q.f, d.normalize(), c, { level: true, soft: 1 }); };
    for (let t = 0; t < 24 && !gone; t += DT) { b.step(DT); if (away) low = Math.min(low, p.pos.y); } ok(`${id} takes off from ${ship} (${kind} ${i + 1})`, away && !gone && p.pos.y > 60 && low > 12, `away ${away}, crashed ${gone}, ${p.pos.y.toFixed(0)} m, lowest ${low.toFixed(0)}`);
  }
  const p = new Plane(b, id, 0, { load: 0, player: true, fuel: 0.35 }); b.planes.length = 0; b.planes.push(p); let gone = false, res = null; b.ears.length = 0; b.on((e, d) => { if (e === 'crash') gone = true; if (e === 'deck' && d.trap) res = d.trap; });
  if (vt) p.f.set(new THREE.Vector3(u.pos.x + 3200, 420, u.pos.z + 900), -u.ry - 1.2, 150); else { const a = u.ry + 2.7; p.f.set(new THREE.Vector3(u.pos.x + Math.sin(a) * 4000, 480, u.pos.z + Math.cos(a) * 4000), -u.ry + Math.PI * 0.9, 140); }
  const L = vt ? new Hoverer(p, u) : new Lander(p, u); b.control = () => { if (L.phase !== 'done' && !p.rail) L.step(DT); else p.f.ctl.thr = 0; }; let t = 0; while (t < 300 && !gone && !res) { b.step(DT); t += DT; } for (let i = 0; i < 200 && !gone; i++) b.step(DT); ok(`${id} lands on ${ship} by itself`, !!res && !gone && p.alive && p.f.deck, `${gone ? 'crashed' : res ? res.grade : 'never came down'} after ${t.toFixed(0)} s`);
}

part('Naval missions');
for (const [mode, nation, enemy, id] of [['fleet', 'us', 'ru', 'fa18e'], ['guard', 'ru', 'eu', 'su33'], ['hunt', 'eu', 'us', 'rafale'], ['school', 'us', 'ru', 'f35b']]) {
  const b = new Battle({ mode, terrain: sea(), clouds: { at: () => 0 }, nation, enemy, seed: 5, skill: 0.5, start: mode === 'school' ? 'vertical' : 'deck', player: { id, load: 1 } }), c = {}; b.on((e, d) => { c[e] = (c[e] ?? 0) + 1; if (e === 'launch' && d.m.w.kt) c.nuke = 1; }); const me = b.me.plane; if (mode !== 'school') me.pilot = new Pilot(me, b, 0.7); let sick = 0; const T = mode === 'school' ? 20 : 150;
  while (b.time < T && !b.over) { b.step(DT); if (b.me.ready) { b.me.ready = false; b.spawn(b.me); } for (const p of b.planes) if (!Number.isFinite(p.pos.x + p.pos.y + p.pos.z + p.f.speed)) sick++; for (const u of b.units) if (!Number.isFinite(u.pos.x + u.pos.y + u.pos.z + u.ry)) sick++; }
  ok(`${mode}: numbers stay sound`, sick === 0, sick); ok(`${mode}: the fleet sails`, b.fleets[0].flag.vel.length() > 4); if (mode === 'school') ok('school: the F-35B waits on deck', me.alive && me.f.onGround && me.f.deck); else { ok(`${mode}: something happens`, (c.launch ?? 0) > 5 && (c.deck ?? 0) > 2, JSON.stringify(c)); ok(`${mode}: no nuclear weapons`, !c.nuke); } console.log(`  ${mode}: ${b.time.toFixed(0)} s, ${c.launch ?? 0} missiles, ${c.shiphit ?? 0} hits on ships, ${c.intercept ?? 0} stopped`);
}
// nothing on a ship hangs in the air
for (const id of Object.keys(SHIPS)) { const L = loose(id); ok(`${id}: every fitting stands on something`, L.length === 0, L.map((q) => `${q.kind} x ${q.x[0].toFixed(1)} y ${q.y[0].toFixed(1)} z ${q.z[0].toFixed(1)}`).join('; ')); }
// no wall is inside out: the side a triangle shows is the side its stored normal points to
const turned = (g) => {
  const p = g.attributes.position.array, n = g.attributes.normal.array, good = new Set(), bad = [];
  for (let i = 0; i < p.length; i += 9) {
    const e = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], f = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]], q = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const key = [0, 3, 6].map((k) => [0, 1, 2].map((m) => p[i + k + m].toFixed(3)).join()).sort().join(' '), side = [0, 1, 2].reduce((m, k) => m + q[k] * (n[i + k] + n[i + 3 + k] + n[i + 6 + k]), 0);
    if (side < 0) bad.push([key, Math.hypot(...q) / 2]); else good.add(key);
  }
  return bad.reduce((m, [key, area]) => m + (good.has(key) ? 0 : area), 0); // a strip drawn from both sides is all right
};
for (const id of Object.keys(SHIPS)) { const a = turned(shipGeo(id)); ok(`${id}: no wall is inside out`, a < 0.2, `${a.toFixed(2)} m²`); }
for (const [set, name] of [[AIRFIELD, 'airfield'], [UNITS, 'unit']]) for (const [id, make] of Object.entries(set)) { const b = new Blocks(); make(b); const a = turned(b.geo()); ok(`${name} ${id}: no wall is inside out`, a < 0.01, `${a.toFixed(2)} m²`); }
for (const s of Object.keys(STYLES)) { const a = townSet(s).reduce((m, x) => m + turned(x.geo), 0); ok(`${s} houses: no wall is inside out`, a < 0.01, `${a.toFixed(2)} m²`); }
end();
