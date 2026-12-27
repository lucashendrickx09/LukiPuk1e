// Skipping the empty part of a mission, without a browser: part of npm test
import { SIZES } from '../src/data/shapes.js';
import { Battle, DT } from '../src/sim/battle.js';
import { SHAPES } from '../src/sim/plane.js';
import { KEYS } from '../src/play/input.js';
import { FAST } from '../src/play/skip.js';
import { table } from '../dev/human.mjs';
import { mapTerrain } from '../dev/fake.mjs';
import { count, same } from './kit.mjs';

const { ok, part, end } = count('skip'); Object.assign(SHAPES, SIZES); same();
/** A mission with a player at the controls who does nothing by himself. */
function set(steps, more = {}) {
  const map = more.map ?? 'skarnvik', b = new Battle({ mode: 'mission', mission: { map, steps, ...more }, terrain: mapTerrain(map), clouds: { at: () => 0 }, player: { id: more.jet ?? 'f5e', load: 0, craft: 'c0', scheme: 0 }, squad: [], nation: 'us', enemy: 'ru', when: 'day', skill: 0.5, seed: more.seed ?? 5, start: 'air' }), g = table(b, {}); g.M = b.mission; g.real = 0; g.low = 1e9; g.top = 1; g.watching = false; g.player.take(b.me.plane); g.focus = b.me.plane; return g;
}
/** Frames of the game loop, as long as f does not say stop. */
function run(g, secs, f, dt = 1 / 30) {
  const b = g.battle, I = g.input; let acc = 0; for (let t = 0; t < secs && !b.over; t += dt) { g.player.frame(dt); acc += dt * g.skip.k; while (acc >= DT) { b.step(DT); acc -= DT; } g.goals.v = g.M.view(); g.skip.update(dt); I.flush(); g.real += dt; g.top = Math.max(g.top, g.skip.k); const p = g.player.p; if (p.alive) g.low = Math.min(g.low, p.pos.y - b.terrain.surface(p.pos.x, p.pos.z)); if (f?.() === false) return true; } return false;
}
const FAR = [{ k: 'photo', t: 'Look', at: [[0.75, 0, 'Bridge']] }], spot = (g) => { const m = g.M.view().marks[0]; return m.pos.pos ?? m.pos; }, put = (g, d, a = 0, y = 2600) => { run(g, 5, () => !g.M.view().marks.length); const q = spot(g), p = g.player.p, x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; g.battle.flair.put(p, x, z, Math.max(y, g.battle.terrain.surface(x, z) + 500), a + 1.2, 220); g.player.take(p); g.low = 1e9; return g; }, away = (g) => { const m = g.M.view().marks[0], q = m.pos.pos ?? m.pos, p = g.player.p.pos; return Math.hypot(q.x - p.x, q.z - p.z); };

part('Offer');
ok('a key of its own', KEYS.skip?.[0] === 'KeyP' && Object.values(KEYS).filter((k) => k[0] === 'KeyP').length === 1);
{ const g = put(set(FAR), 24000); run(g, 1); ok('not at once', !g.skip.can); g.input.tap('skip'); run(g, 0.1); ok('and the key does nothing before', !g.skip.on); run(g, 3); ok('then it is there', g.skip.can && g.skip.goal.d > 15000); g.input.tap('skip'); run(g, 1); ok('one press', g.skip.on && g.skip.k > 2, g.skip.k); const t0 = g.battle.time, r0 = g.real, d0 = away(g); ok('it ends by itself', run(g, 60, () => g.skip.on)); const d = away(g), r = (g.battle.time - t0) / (g.real - r0); ok('near the goal, not on top of it', d > 5200 && d < 6700, Math.round(d)); ok(`time ran ${FAST} times as fast`, r > FAST - 0.6 && r <= FAST + 0.05, r); ok('and then as always', run(g, 2) === false && g.skip.k === 1); ok('it says so', g.hud.notes.at(-1) === 'Nearly there', g.hud.notes.join()); ok('it flew there', d0 - d > 8000); ok('not offered again so close', !g.skip.can); }

part('Hands on');
for (const [n, f] of [['a key', (I) => I.hold('rollL', true)], ['the gun', (I) => I.tap('gun')], ['the mouse', (I) => (I.mx = 260)], ['the key itself', (I) => I.tap('skip')], ['a thumb', (I) => (I.touch = { on: true, x: 0.6, y: 0, thr: 1, held: {}, hit: {} })]]) { const g = put(set(FAR), 24000); run(g, 3); g.input.tap('skip'); run(g, 2.5); ok(`${n}: it was on`, g.skip.on && g.skip.k > 5); f(g.input); run(g, 0.07); ok(`${n}: stops it`, !g.skip.on); const p = g.player.p; ok(`${n}: the aim is at the nose`, g.player.aim.angleTo(p.f.fwd) < 0.35, g.player.aim.angleTo(p.f.fwd)); ok(`${n}: no words about it`, !g.hud.notes.some((t) => /Nearly|company/.test(t))); run(g, 1); ok(`${n}: time is back`, g.skip.k === 1, g.skip.k); }
{ const g = put(set(FAR), 24000); run(g, 3); g.input.tap('skip'); g.input.mx = 20; run(g, 2, () => { g.input.mx = 1; }); ok('a trembling hand does not', g.skip.on); }

part('Not now');
{ const g = put(set(FAR), 24000); run(g, 3); ok('quiet at first', g.skip.can); const b = g.battle, p = g.player.p, s = b.slot({ team: 1, id: 'mig23ml', load: 0, skill: 0.3, lives: 1, i: 0, extra: true }), q = b.spawn(s); b.flair.put(q, p.pos.x + 11000, p.pos.z, p.pos.y, 0, 230); run(g, 0.5); ok('nobody skips a fight', !g.skip.can && !g.skip.goal); q.f.pos.x += 60000; run(g, 2.5); ok('gone: it is back', g.skip.can); g.input.tap('skip'); run(g, 1.5); ok('on again', g.skip.on); q.f.pos.set(p.pos.x + 9000, p.pos.y, p.pos.z); run(g, 0.5); ok('and off when somebody turns up', !g.skip.on && g.hud.notes.at(-1) === 'Look out: company', g.hud.notes.join()); }
{ const g = set([{ k: 'dash', t: 'Run', to: [0.95, 0], foes: [] }], { from: [0.1, 0, 3000] }); run(g, 4); ok('not with people behind', !g.skip.can); }
{ const g = set([{ k: 'run', t: 'Low', from: [0.3, 0], to: [0.7, 0], straight: 1 }], { from: [0.02, 0, 1500] }); run(g, 3); const c = g.M.cur; if (g.skip.goal) ok('to the first gate at most', g.skip.goal.stop < 6000); c.i = 1; run(g, 1); ok('never between gates', !g.skip.can); }
{ const g = set([{ k: 'covert', t: 'Quiet' }], { map: 'isfall', covert: true, pool: ['mig29'], when: 'night', jet: 'b2a' }); run(g, 4); ok('never past radars', !g.skip.can); }
{ const g = put(set(FAR), 24000); g.carrier.mode = 'approach'; run(g, 4); ok('not on the way to a deck', !g.skip.can); g.carrier.mode = null; g.sight.on = true; run(g, 0.2); ok('not over a bomb sight', !g.skip.goal); }

part('The way there');
for (const map of ['skarnvik', 'corrada', 'isfall', 'ember']) for (const seed of [1, 2]) { const g = set([{ k: 'photo', t: 'Look', at: [[0.8, seed === 1 ? 9000 : -9000, 'Place']] }], { map, seed }); put(g, 23000, seed * 2.1 + map.length, 1300); run(g, 2.6); ok(`${map} ${seed}: offered`, g.skip.can); g.input.tap('skip'); run(g, 0.2); const there = run(g, 60, () => g.skip.on && g.player.p.alive); ok(`${map} ${seed}: gets there`, there && g.player.p.alive && away(g) < 6800, `${Math.round(away(g))} ${g.player.p.alive}`); ok(`${map} ${seed}: clear of the hills`, g.low > 180, Math.round(g.low)); }
{ const g = set([{ k: 'down', t: 'Down', foes: [['f5e', 1, { from: [0.98, 0, 5000] }]] }]); run(g, 3); const s = g.M.cur.men[0].plane; s.f.pos.x += 9000; run(g, 0.4); if (g.skip.goal) ok('towards whoever has to go down', g.skip.goal.stop > 15000); ok('and never up to them', !g.skip.on); }
{ const g = set([{ k: 'down', t: 'Down', foes: [['f5e', 1]] }], { bonus: [{ k: 'home' }] }), M = g.M; M.next(); g.player.p.f.pos.x += 5000; M.won(); run(g, 0.2); const h = g.battle.homeOf(0), p = g.player.p; p.f.pos.set(h.x + 26000, p.pos.y, h.z); for (const q of g.battle.planes) if (q.team) q.out = true; run(g, 3); ok('home for the landing', M.phase === 'won' && M.stays() && g.skip.can, `${M.phase} ${M.stays()}`); g.input.tap('skip'); run(g, 40, () => { if (g.skip.on || g.real < 4) return true; return false; }); ok('up to the field', Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < 9000 && M.phase === 'won', Math.round(Math.hypot(p.pos.x - h.x, p.pos.z - h.z))); }
end();
