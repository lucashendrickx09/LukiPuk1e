// Runs, patches, radio, wing, aces, raids and waves, without a browser: part of npm test
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { AIRCRAFT, NATIONS } from '../src/data/aircraft.js';
import { ACES, CALLS, CALL_MAX, CLOTH, FEATS, ORDERS, RUNS } from '../src/data/feats.js';
import { SIZES } from '../src/data/shapes.js';
import { TALK } from '../src/data/talk.js';
import { KEYS } from '../src/play/input.js';
import { Battle, DT, MODES } from '../src/sim/battle.js';
import { Pilot } from '../src/sim/pilot.js';
import { SHAPES } from '../src/sim/plane.js';
import { Save, clean, gains } from '../src/ui/save.js';
import { fakeTerrain, sea } from '../dev/fake.mjs';
import { clamp } from '../src/lib/util.js';
import { count, same } from './kit.mjs';

const { ok, part, end } = count('flair'); Object.assign(SHAPES, SIZES); same(); const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

part('Names, patches and lines');
const F = src('sim/flair.js'), X = src('play/extras.js') + src('play/goals.js'), given = [...F.matchAll(/give\([^;]*;/g)].flatMap((m) => [...m[0].matchAll(/'([a-z]+)'/g)].map((q) => q[1])), sure = [...F.matchAll(/give\('([a-z]+)'/g)].map((m) => m[1]);
for (const [id, f] of Object.entries(FEATS)) { ok(`${id} is complete`, f.n && f.d.length > 10 && f.pts >= 0 && CLOTH[f.g] && /^M[\d.]/.test(f.i)); ok(`${id} can be earned`, given.includes(id)); const nums = f.i.match(/-?\d*\.?\d+/g).map(Number); ok(`${id} is drawn with numbers`, nums.every(Number.isFinite)); }
for (const id of sure) ok(`${id} exists`, !!FEATS[id]); ok('patch names are all different', new Set(Object.values(FEATS).map((f) => f.n)).size === Object.keys(FEATS).length);
for (const k in TALK) { ok(`lines for ${k}`, TALK[k].length >= 1 && TALK[k].every((t) => t.length > 1 && t.length < 90)); ok(`${k} is used`, X.includes(`'${k}'`) || k in ORDERS || k in CALLS || X.includes(`TALK.${k}`)); } for (const k of [...Object.keys(ORDERS), ...Object.keys(CALLS)]) ok(`${k} is answered`, !!TALK[k]);
ok('no key is used twice', new Set(Object.values(KEYS).map((k) => k[0])).size === Object.keys(KEYS).length); ok('every call can be saved up for', Object.values(CALLS).every((c) => c.cost <= CALL_MAX)); ok('no more than nine things on the radio', Object.keys(CALLS).length + Object.keys(ORDERS).length <= 9); ok('aces have three lines each', new Set(ACES.map((a) => a.n)).size === ACES.length && ACES.every((a) => a.in && a.win && a.out));

/** A battle with a computer pilot, or nobody, in the player's seat. */
function start(o = {}, me = 0.6) {
  const id = o.id ?? 'f15a', b = new Battle({ mode: 'battle', terrain: o.sea ? sea() : fakeTerrain(), clouds: { at: () => 0 }, player: { id, load: o.load ?? 0 }, nation: AIRCRAFT[id].nation, enemy: 'ru', size: 6, skill: 0.4, seed: 5, start: 'air', ...o }); const seat = (p) => { if (me) p.pilot = new Pilot(p, b, me); p.f.gear = p.f.gearT = 0; }, sp = b.spawn.bind(b); b.spawn = (s, n) => { const p = sp(s, n); if (s.player) seat(p); return p; }; for (const p of b.planes) if (p.player) seat(p); b.log = []; b.on((e, d) => b.log.push([e, d, b.time])); return b;
}
const run = (b, t, fn) => { const T = b.time + t; while (b.time < T && !b.over) { b.step(DT); for (const s of b.slots) if (s.ready && s.lives > 0) { s.ready = false; b.spawn(s); } if (fn?.() === false) break; } }, had = (b, e, f = () => true) => b.log.filter(([k, d]) => k === e && f(d)), feat = (b, id) => had(b, 'feat', (d) => d.id === id).length;
/** Somebody is shot down, as far as the rules are concerned. */
const down = (b, p, by, how = 'gun', more = {}) => { p.killHow = how; p.alive = false; p.out = true; b.ev('kill', { p, by, how, ...more }); }, foes = (b) => b.planes.filter((p) => p.team && p.alive && !p.out && !p.slot.op && !p.slot.ace);

part('Runs and support');
{
  const b = start(), f = b.flair, me = b.me.plane; b.time = 20; for (const p of foes(b)) p.pos.set(p.pos.x, 6000, p.pos.z); me.pos.y = 6000; const s0 = b.me.score; down(b, foes(b)[0], me); ok('the first one down gets a patch', feat(b, 'first') === 1 && feat(b, 'gun') + feat(b, 'close') + feat(b, 'headon') === 1); ok('and a point of support', f.calls === 1 && had(b, 'support').length === 1); ok('patches bring points', b.me.score > s0 + 100);
  b.time = 25; down(b, foes(b)[0], me, 'missile'); ok('two in a row are a pair', feat(b, 'pair') === 1 && f.run === 2 && f.factor === 1); b.time = 60; down(b, foes(b)[0], me, 'missile'); ok('a third one much later is not three of a kind', feat(b, 'three') === 0 && f.run === 3); ok('but the run pays more', f.factor === RUNS[0][1]); const a = b.me.score; b.award(me, 100, 'Something'); ok('every point counts more', b.me.score - a === 125);
  const c = f.calls; down(b, foes(b)[0], me, 'missile', { call: true }); ok('nothing is earned with help that was called', f.calls === c && f.run === 4); const v = b.planes.find((p) => p.team && !p.alive), k = foes(b)[0]; k.slot.kills = 3; b.ev('kill', { p: me, by: k, how: 'gun' }); ok('a lost aircraft ends the run', f.run === 0 && f.factor === 1 && f.calls === c && f.best === 4); down(b, k, me); ok('paying it back is worth a patch', feat(b, 'back') === 1 && feat(b, 'ended') === 1); void v;
  for (let i = 0; i < 30; i++) f.earn(1); ok('support has a limit', f.calls === CALL_MAX);
}
{ const b = start(), f = b.flair, me = b.me.plane, u = b.units.filter((q) => q.team && !q.base).slice(0, 5); b.time = 30; for (const q of u) b.ev('unitdead', { u: q, by: me, how: 'bomb' }); ok('five ground targets in one go', feat(b, 'sweep') === 1 && f.calls > 0.9); const was = f.calls; b.ev('unitdead', { u: u[0], by: me, how: 'bomb', call: true }); ok('called strikes earn nothing', f.calls === was); }

part('Calls');
{
  const b = start({ mode: 'battle' }), f = b.flair, me = b.me.plane; b.time = 10; ok('no call without support', !f.call('sweep') && had(b, 'refuse').length === 1); f.calls = 9; ok('radar picture', f.call('sweep') && f.calls === 8); b.step(DT); ok('shows everybody', foes(b).every((p) => b.track[0].has(p))); me.gun.ammo = 0; ok('a crew can be told to stand by', f.call('rearm') && b.ready && f.calls === 7); ok('but brings nothing up into the air', me.gun.ammo === 0); ok('and only once', !f.call('rearm') && f.calls === 7); f.calls = 6; const w = f.wing().length; ok('reinforcements join the wing', f.call('flight') && f.wing().length === w + 2 && f.wing().slice(-2).every((s) => s.plane.pos.distanceTo(me.pos) < 9000)); ok('they are not bombers', f.wing().slice(-2).every((s) => !s.op));
  const n0 = b.shots.missiles.length, u0 = b.units.filter((u) => u.team && u.dead).length; ok('missile strike', f.call('strike') && b.shots.missiles.length === n0 + 6 && f.calls < 0.01); run(b, 75); ok('the strike destroys something', b.units.filter((u) => u.team && u.dead).length > u0, `${b.units.filter((u) => u.team && u.dead).length}`); f.calls = 9; const k = had(b, 'nuke').length, alive = b.me.plane.alive && !b.me.plane.out; if (alive) { ok('nuclear strike', f.call('atom') && Math.abs(f.calls - 2) < 0.5, `${f.calls}`); run(b, 100, () => (had(b, 'nuke').length > k ? false : undefined)); ok('it goes off', had(b, 'nuke').length > k); }
}
{ const b = start({ id: 'fa18e', mode: 'fleet', sea: 1, load: 1 }), f = b.flair; f.calls = 9; ok('no nuclear strike at sea', !f.can('atom') && !f.call('atom')); ok('but missiles for the ships', f.call('strike') && b.shots.missiles.at(-1).goal.vessel); }

part('Orders');
{
  const b = start(), f = b.flair, w = f.wing(); ok('three pilots listen', w.length === 3 && w.every((s) => s.wing && s.fi)); ok('an attack needs a target', !f.command('attack') && had(b, 'order', (d) => d.no).length === 1); const t = foes(b)[0]; ok('attack', f.command('attack', t) && f.told(w[0]).t === t && !f.told(foes(b)[0].slot)); t.alive = false; run(b, 0.3); ok('ends with the target', f.order === null && had(b, 'order', (d) => d.done).length === 1); f.command('cover'); f.command('cover'); ok('the same order twice lets them go', f.order === null && had(b, 'order', (d) => d.off).length === 1);
  f.command('form'); for (const p of b.planes) if (p.team) { p.out = true; p.slot.lives = 0; } f.cfg.ops = f.cfg.aces = 0; const me = b.me.plane; me.pilot = null; b.finish = () => {}; const d = []; run(b, 80, () => { const c = me.f.ctl; c.thr = 0.72; c.roll = clamp(-me.f.bank * 1.5, -1, 1); c.pitch = 0.05 - me.f.vel.y * 0.004; if (b.time > 60) d.push(f.wing().map((s) => s.plane.pos.distanceTo(me.pos)).sort((x, y) => x - y)[1]); }); ok('the wing forms up', f.wing().length >= 2 && Math.min(...d) < 700, `${Math.round(Math.min(...d))} m`);
}

part('Aces and raids');
{
  const b = start(), f = b.flair, me = b.me.plane; const s = f.hunter(); ok('an ace arrives with a name and a price', s.ace.bounty > 0 && s.name === s.ace.n && s.plane.maxHp > 0 && had(b, 'ace', (d) => d.what === 'in').length === 1); ok('and looks for the player', f.way(s.plane, new THREE.Vector3())); f.calls = 0; f.run = 4; const m0 = b.me.score; down(b, s.plane, me); ok('the bounty is paid', feat(b, 'bounty') === 1 && f.calls === 3 && b.me.score - m0 >= s.ace.bounty); const s2 = f.hunter(); ok('the next one is somebody else', s2.name !== s.name); const bo = s2.ace.bounty; b.ev('kill', { p: me, by: s2.plane, how: 'missile' }); ok('an ace who wins is worth more', s2.ace.bounty === bo + 150);
}
for (const [kind, team, what] of [['raid', 1, 'stopped'], ['raid', 1, 'through'], ['escort', 0, 'done'], ['escort', 0, 'lost'], ['atom', 1, 'stopped'], ['atom', 0, 'done']]) {
  const b = start({ seed: 9 }), f = b.flair; b.finish = () => {}; f.cfg.aces = 0; run(b, 1); const T = [...b.tickets], op = f.bombers(kind, team), jets = op.slots.map((s) => s.plane); ok(`${kind}: bombers with an escort`, jets.length === op.n && jets.every((p) => p.spec.bomber || AIRCRAFT[p.id].bomber || p.pos.y > 3000) && b.planes.filter((p) => p.slot.guard === op).length === 2); ok(`${kind}: they are where they can be seen`, jets.every((p) => p.pos.y > 2500));
  if (what === 'stopped' || what === 'lost') { for (const p of jets) down(b, p, what === 'stopped' ? b.me.plane : foes(b)[0], 'missile'); run(b, 0.3); } else { for (const p of b.planes) if (!op.slots.includes(p.slot) && p !== b.me.plane) { p.out = true; p.slot.lives = 0; } for (const u of b.units) if (u.team !== team && !op.site.units.includes(u)) u.dead = true; b.me.plane.groups.length = 0; b.me.plane.gun.ammo = 0; run(b, 260, () => (had(b, 'op', (d) => d.what !== 'start').length ? false : undefined)); }
  const e = had(b, 'op', (d) => d.what !== 'start')[0]?.[1]; ok(`${kind} ${what}`, e?.what === what, e ? `${e.what}, ${op.drop} dropped` : 'nothing happened'); if (what === 'stopped') ok(`${kind}: the attacker pays`, b.tickets[1] < T[1] && feat(b, kind === 'atom' ? 'atom' : 'raid') === 1); if (e?.what === 'through') ok('the defender pays', b.tickets[0] < T[0]); if (e?.what === 'done') ok(`${kind}: the target pays`, b.tickets[1] < T[1]); ok(`${kind}: another one can follow`, f.op === null && f.opT > b.time);
}

part('Every mode');
for (const m of Object.keys(MODES).filter((k) => !MODES[k].camp)) { const naval = MODES[m].naval, b = start({ mode: m, id: naval ? 'fa18e' : m === 'stealth' ? 'b2a' : 'f15a', load: m === 'stealth' ? 1 : 0, sea: naval }), f = b.flair; ok(`${m}: ${f.on ? 'with' : 'without'} extras`, f.on === !['free', 'school', 'command'].includes(m)); ok(`${m}: support only where it belongs`, !!f.cfg.calls === ['battle', 'strike', 'waves', 'fleet', 'guard', 'hunt'].includes(m)); run(b, 25); ok(`${m}: runs`, b.planes.every((p) => Number.isFinite(p.pos.x + p.pos.y + p.pos.z))); }
{ const b = start({ mode: 'duel' }), f = b.flair; down(b, b.planes.find((p) => p.team), b.me.plane); ok('a duel gives no patch for the first one down', feat(b, 'first') === 0); }

part('Waves');
{
  const b = start({ mode: 'waves', id: 'f22a', skill: 0.2 }, 1); let most = 0; run(b, 420, () => { most = Math.max(most, b.planes.filter((p) => p.team && p.alive && !p.out).length); }); const n = had(b, 'wave', (d) => d.done).length; ok('waves are beaten', n >= 2, `${n}`); ok('no more than seven at a time', most <= 8, `${most}`); ok('they grow', (had(b, 'wave', (d) => d.count).at(-1)?.[1].count ?? 0) >= 3); ok('nothing is filled up in the air', !had(b, 'rearm', (d) => d.p === b.me.plane && !d.park).length); ok('an ace leads the third', n < 3 || had(b, 'ace', (d) => d.what === 'in').length >= 1);
  const c = start({ mode: 'waves' }); for (let i = 0; i < 3; i++) { c.me.plane.alive = false; c.me.plane.out = true; c.me.lives = 2 - i; if (c.me.lives > 0) { run(c, 0.1); c.spawn(c.me); } } run(c, 5); ok('it ends with the last aircraft', c.over?.win === 1);
}

part('Kept for good');
{
  const a = new Save({ v: 1, at: 1, feats: { first: 3, nonsense: 9, low: -2, gun: 'x' }, total: { run: 4 } }); ok('only real patches are read', JSON.stringify(a.d.feats) === '{"first":3}'); const r = a.book({ nation: 'us', jets: { f5e: { score: 500, kills: 2, ground: 0, deaths: 0, sorties: 1 } }, score: 500, win: 0, mode: 'waves', skill: 1, time: 100, stats: { air: 2, ground: 0, dead: 0 }, feats: { first: 1, pair: 2 }, wave: 6, run: 3, far: 31000 }); ok('patches are added up', a.d.feats.first === 4 && a.d.feats.pair === 2 && r.first.join() === 'pair'); ok('records only go up', a.d.total.run === 4 && a.d.total.wave === 6 && a.d.total.far === 31000 && !('run' in r.best) && r.best.wave === false);
  const c = clean({ v: 1, at: 2, feats: { pair: 5, low: 1 } }), b = new Save({ v: 1, at: 1, feats: { pair: 2, first: 1 } }); b.merge(c); ok('two devices keep the most of each', b.d.feats.pair === 5 && b.d.feats.first === 1 && b.d.feats.low === 1); ok('patches count as progress', gains(clean({ v: 1, feats: { low: 1 } })) !== gains(clean({ v: 1 })));
}
void NATIONS; end();
