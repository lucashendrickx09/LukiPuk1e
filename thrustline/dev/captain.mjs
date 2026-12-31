// A simulated captain runs carrier command without graphics.
//   node dev/captain.mjs '{"nation":"us","carrier":"cvn","skill":0.45,"n":4,"who":"plain","v":1}'
// who: 'plain' keeps fighters up and sends strikes at the biggest ship; 'idle' does nothing at all.
import { Battle, DT } from '../src/sim/battle.js';
import { SHAPES } from '../src/sim/plane.js';
import { SIZES } from '../src/data/shapes.js';
import { NATIONS } from '../src/data/aircraft.js';
import { FLEETS } from '../src/data/ships.js';
import { rng } from '../src/lib/util.js';
import { mapTerrain } from './fake.mjs';

Object.assign(SHAPES, SIZES);
export function start({ nation = 'us', carrier, skill = 0.45, seed = 1, map = 'meridian', help = 2 } = {}) {
  Math.random = rng(seed * 131 + 5); return new Battle({ mode: 'command', terrain: mapTerrain(map), clouds: { at: () => 0 }, player: { id: NATIONS[nation].start, load: 0 }, nation, enemy: nation === 'ru' ? 'us' : 'ru', fleet: { carrier: carrier ?? FLEETS[nation].carriers[0], ships: FLEETS[nation].std, form: 'ring' }, skill, seed, help });
}
/** What an ordinary captain would do every few seconds. */
export function think(b) {
  const C = b.captain, h = C.ship.pos, t = C.threat(), raid = t?.slot.raid && t.pos.distanceTo(h) < 45000 ? t : null, aim = C.prey(); let caps = 0;
  for (const f of C.flights) { if (!C.alive(f).length) continue; const free = !f.order || f.order.k === 'cap'; if (C.can(f, 'cap') && f.fit !== 'sea' && f.need !== 'sea') { caps++; if (raid && free) C.order(f, { k: 'go', t: raid }); else if (!f.order && caps < 3) C.order(f, C.post(f)); } else if (free && aim) C.order(f, { k: 'hit', u: aim }); }
  if (b.shots.missiles.some((m) => m.team === 1 && m.w.sea && m.pos.distanceTo(h) < 5000)) C.chaff(); if (b.time > 200 && C.tubes && aim) { const p = C.ship.pos, d = aim.pos.distanceTo(p); if (C.fire(aim)) C.course(p.x, p.z + 1); else if (d > 36000 && b.time > (C.nextS ?? 0)) { C.nextS = b.time + 60; C.course(aim.pos.x, aim.pos.z); } }
}
export function run(o = {}) {
  const b = start(o), C = b.captain, why = {}; b.on((e, d) => { if (e === 'wing') why[d.k] = (why[d.k] ?? 0) + 1; if (e === 'deck' && d.p.team === 0) why[d.what] = (why[d.what] ?? 0) + 1; if (o.v && (['wing', 'wave', 'unitdead', 'salvo'].includes(e) || (e === 'kill'))) console.log(b.time.toFixed(0).padStart(5), e, d.k ?? '', d.f?.name ?? '', d.u?.k?.short ?? d.u?.type ?? '', d.p ? `${d.p.name} ${d.p.id} by ${d.by?.name ?? d.how}` : '', d.count ?? ''); });
  let n = 0; while (!b.over && b.time < (o.t ?? 1510)) { if (o.who !== 'idle' && n % 300 === 0) think(b); b.step(DT); n++; if (o.w && n % (60 * o.w) === 0) console.log(b.time.toFixed(0).padStart(5), C.flights.map((f) => `${f.name}/${f.id}/${f.order?.k ?? '-'}:${f.jets.map((j) => `${j.st}${j.back ? '<' : ''}${j.s.plane?.lander ? `(${j.s.plane.lander.phase})` : ''}${j.st === 'work' ? j.t.toFixed(0) : ''}`).join(',')}`).join('  '), 'hp', (C.ship.hp / C.ship.k.hp).toFixed(2), 'them', b.fleets[1].ships.filter((u) => !u.dead).length, C.held ?? ''); }
  return { win: b.over?.win ?? null, t: b.time, hp: C.ship.hp / C.ship.k.hp, score: b.me.score, ...C.log, waves: b.wave, why };
}
if (/dev.captain\.mjs$/.test(process.argv[1] ?? '')) { const o = JSON.parse(process.argv[2] ?? '{}'); for (let i = 1; i <= (o.n ?? 1); i++) { const t0 = performance.now(), r = run({ ...o, seed: (o.seed ?? 0) + i }); console.log(`${o.nation ?? 'us'}/${o.carrier ?? ''} ${o.skill ?? 0.45} #${i}: ${['won', 'lost'][r.win] ?? 'time'} ${r.t.toFixed(0)} s, ship ${(r.hp * 100).toFixed(0)}%, take-offs ${r.up}, landings ${r.home}, lost ${r.lost}, shot down ${r.down}, ships ${r.sunk}, raids ${r.waves}, points ${r.score}`, JSON.stringify(r.why), `${((performance.now() - t0) / 1000).toFixed(0)} s`); } }
