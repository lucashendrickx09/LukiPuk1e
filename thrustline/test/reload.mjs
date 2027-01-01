// Going home for new weapons: nothing comes back in the air, landings that fly themselves, the ground crew, and computer pilots who have to do the same
import { SIZES } from '../src/data/shapes.js';
import { Battle, DT } from '../src/sim/battle.js';
import { FieldLander, Tower, lineUp, need, refit, turnTime } from '../src/sim/field.js';
import { SHAPES } from '../src/sim/plane.js';
import { Skip } from '../src/play/skip.js';
import { table } from '../dev/human.mjs';
import { land } from '../dev/field.mjs';
import { flat, mapTerrain } from '../dev/fake.mjs';
import { count, same } from './kit.mjs';

const { ok, part, end } = count('reload'); Object.assign(SHAPES, SIZES); same();
const start = (o = {}) => { const b = new Battle({ mode: 'battle', terrain: mapTerrain(o.map ?? 'skarnvik'), clouds: { at: () => 0 }, player: { id: o.id ?? 'f16c', load: 0, scheme: 0 }, nation: 'us', enemy: 'ru', size: 6, skill: 0.3, seed: 4, start: 'air', ...o }); b.log = []; b.on((e, d) => b.log.push([e, d])); return b; }, had = (b, e, f = () => true) => b.log.filter(([k, d]) => k === e && f(d));
const run = (b, t, fn) => { const T = b.time + t; while (b.time < T && !b.over) { b.step(DT); if (fn?.() === false) break; } }, strip = (p) => { for (const g of p.groups) g.n = 0; p.gun.ammo = 0; p.cm.flare = 0; }, empty = (p) => p.groups.every((g) => !g.n) && !p.gun.ammo;
/** Nobody to fight with. */
const quiet = (b) => { for (const s of b.slots) if (s.plane && !s.player) { s.lives = 0; s.plane.out = true; } }, at = (p, x, y, z) => { p.f.pos.set(x, y, z); };

part('Nothing in the air');
{ const b = start(), p = b.me.plane, h = b.homeOf(0); b.control = () => {}; quiet(b); strip(p); ok('out of weapons', need(p) === 'Out of weapons'); run(b, 25, () => { at(p, h.x, h.y + 300, h.z); p.f.vel.set(0, 0, -150); p.f.quat.identity(); }); ok('flying low over the field brings nothing', p.alive && empty(p) && !p.cm.flare && !had(b, 'rearm').length); }
{ const b = start(), p = b.me.plane; ok('a full jet has no reason to go home', need(p) === null); p.f.fuel = p.spec.fuel * 0.1; ok('low fuel is one', need(p) === 'Low fuel'); p.f.fuel = p.spec.fuel; p.gun.ammo = 0; ok('so is an empty gun', need(p) === 'Gun empty'); refit(p); p.hp = p.maxHp * 0.3; ok('and damage', need(p) === 'Badly damaged'); refit(p, 0.6); ok('a quick patch is not a new jet', Math.abs(p.hp / p.maxHp - 0.6) < 0.01); refit(p); ok('a proper stop is', p.hp === p.maxHp); }

part('The ground crew');
{ const b = start(), p = b.me.plane, h = b.homeOf(0); b.control = (q) => { q.f.ctl.thr = 0; q.f.ctl.wheel = 1; }; quiet(b); lineUp(p, h, 300); strip(p); p.hp = p.maxHp * 0.5; const t = turnTime(p, false), t0 = b.time; ok('damage takes longer', t > turnTime({ hp: 1, maxHp: 1 }, false)); run(b, t + 6, () => !had(b, 'rearm').length); ok('after a while everything is full', p.groups.every((g) => g.n === g.max) && p.gun.ammo === p.gun.max && p.hp === p.maxHp && had(b, 'crew').length === 1); ok('it takes its time', b.time - t0 >= t - 0.1, `${(b.time - t0).toFixed(1)} s`); ok('and stands at the start of the runway', had(b, 'lined').length === 1 && p.f.onGround && p.f.gspeed < 1); run(b, 20); ok('once is enough', had(b, 'rearm').length === 1);
  strip(p); b.ready = true; const t1 = b.time; run(b, 8, () => had(b, 'rearm').length < 2); ok('a crew standing by is quick', had(b, 'rearm').length === 2 && b.time - t1 < 4 && !b.ready, `${(b.time - t1).toFixed(1)} s`); }
{ const b = start(), p = b.me.plane, h = b.homeOf(1); b.control = (q) => { q.f.ctl.thr = 0; q.f.ctl.wheel = 1; }; quiet(b); lineUp(p, h, 300); strip(p); run(b, 20); ok('the other side does not help', empty(p)); }

part('Landings that fly themselves');
for (const id of ['f5e', 'f16c', 'mig31', 'a10a', 'f35b', 'b52h']) { const r = land(id, flat()); ok(`${id} lands and stops`, r.ok, JSON.stringify(r).slice(0, 160)); }
for (const [id, map] of [['f5e', 'skarnvik'], ['su27', 'ember']]) { const r = land(id, mapTerrain(map)); ok(`${id} at ${map}`, r.ok, JSON.stringify(r).slice(0, 160)); }

part('Skipping the way home');
{ const b = start(), g = table(b), p = b.me.plane, h = b.homeOf(0); quiet(b); g.skip = new Skip(g); at(p, h.x + 3000, 2600, h.z + 15000); p.f.vel.set(0, 0, -230); p.f.quat.identity(); g.player.take(p); for (let i = 0; i < 90; i++) { b.step(DT); g.skip.update(DT); } ok('not without a reason', !g.skip.can); strip(p); const L = (g.carrier.auto = new FieldLander(p, h)); b.control = (q, dt) => { if (g.carrier.auto && L.step(dt) === 'done') g.carrier.auto = null; }; for (let i = 0; i < 180; i++) { b.step(DT); g.skip.update(DT); } ok('offered on the way home', g.skip.can); g.skip.start(); ok('time runs faster', g.skip.on); let n = 0; while (g.skip.on && n++ < 60 * 200) { b.step(DT); g.skip.update(DT); } ok('and slower again before the runway', !g.skip.on && p.alive && !p.f.onGround && g.carrier.auto === L, `${n}`); run(b, 150, () => !!g.carrier.auto); ok('it still lands', p.alive && p.f.onGround); }

part('Computer pilots');
{ const b = start({ size: 4, skill: 0.3 }), s = b.slots.find((q) => q.team === 0 && !q.player), p = s.plane, h = b.homeOf(0); b.control = () => {}; for (const q of b.slots) if (q !== s) { q.lives = 0; q.plane.out = q !== b.me; } at(b.me.plane, 0, 9000, 0); at(p, h.x + 2000, 2200, h.z + 9000); p.f.vel.set(0, 0, -220); strip(p); ok('there is somebody in the tower', b.tower instanceof Tower); let low = 1e9, air = 0; run(b, 400, () => { at(b.me.plane, 0, 9000, 0); b.me.plane.f.vel.set(0, 0, -200); low = Math.min(low, p.f.pos.y - h.y); if (!empty(p) && !p.f.onGround && !had(b, 'rearm').length) air++; return !(had(b, 'rearm').length && !p.lander); }); ok('goes home', had(b, 'homing', (d) => d.p === p).length === 1); ok('lands', p.alive && low < 8, low); ok('gets new weapons on the ground only', !air && had(b, 'rearm', (d) => d.p === p).length === 1 && p.groups.every((g) => g.n === g.max)); ok('and is back in the air', !p.f.onGround && p.f.pos.y - h.y > 150); }
{ const b = start({ mode: 'duel', foe: { id: 'mig29' } }), q = b.slots[1].plane; b.control = () => {}; b.phase = 'fight'; b.phaseT = 0; for (const s of b.slots) strip(s.plane); run(b, 10); ok('nobody lands in a duel', q.pilot.mode !== 'home' && !had(b, 'homing').length); run(b, 6); ok('two empty jets are a draw', had(b, 'score', (d) => d.win === -1).length === 1 || !b.slots.every((s) => s.plane.alive)); }
end();
