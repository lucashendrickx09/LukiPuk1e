// How does one meet the bombers? Flies straight at them in every mission that has some, without a browser,
// and measures the angle between their nose and the player: 0 is head-on, 90 from the side, 180 from behind.
// node dev/flank.mjs '{"n":6,"v":1}'
import { Battle, DT } from '../src/sim/battle.js';
import { steer } from '../src/sim/steer.js';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { STORY } from '../src/camp/regions.js';
import { clamp } from '../src/lib/util.js';
import { LINES } from './camp.mjs';
import { mapTerrain } from './fake.mjs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const dir = new THREE.Vector3(), DEG = Math.PI / 180;
/** Degrees between where q is flying and the way from q to p, seen from above. */
export const noseOf = (q, p) => { const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, l = Math.hypot(dx, dz) || 1, v = q.f.vel, s = Math.hypot(v.x, v.z) || 1; return Math.acos(clamp((dx * v.x + dz * v.z) / (l * s), -1, 1)) / DEG; };
/** Points the player's jet at the nearest of them, full throttle, at their height. */
const chaser = (b, who, out) => (p, dt) => {
  const f = p.f, l = who().sort((x, y) => x.pos.distanceToSquared(p.pos) - y.pos.distanceToSquared(p.pos)), t = l[0]; if (f.onGround) { const h = b.homeOf(0).heading ?? 0; f.ctl.thr = 1; f.ctl.wheel = 0; dir.set(Math.sin(h), f.speed > 74 ? 0.18 : 0.01, -Math.cos(h)).normalize(); steer(f, dir, f.ctl, { level: true }); return; }
  if (f.agl > 14) f.gearT = 0; f.ctl.flap = 0; f.ctl.thr = 1; if (!t) { dir.copy(f.fwd).setY(0.05).normalize(); steer(f, dir, f.ctl, { level: true, soft: 0.8 }); return; }
  const d = t.pos.distanceTo(p.pos); out.seen ??= { d, nose: noseOf(t, p), t: b.time }; for (const m of [10000, 7000, 4000, 2000]) if (d < m && !out[m]) out[m] = { nose: noseOf(t, p), t: b.time, of: t.id }; dir.copy(t.pos).sub(p.pos); let g = -1e9; for (let k = 1; k < 9; k++) g = Math.max(g, b.terrain.surface(f.pos.x + f.vel.x * k, f.pos.z + f.vel.z * k)); if (d > 4000) dir.y = 0; dir.normalize(); dir.y = clamp(Math.max((g + 500 - f.pos.y) / 1500, d > 4000 ? (t.pos.y - f.pos.y) / 6000 - f.vel.y / 400 : dir.y), -0.4, 0.4); dir.normalize(); steer(f, dir, f.ctl, { level: true, soft: 0.8 });
};
/** Flies one battle until the player is close behind them, they have dropped, or time is up. */
export function meet(o, who, max = 260) { const b = new Battle({ clouds: { at: () => 0 }, skill: 0.3, ...o }), out = {}; let drop = 1e9; b.on((e, d) => { if (e === 'dropped' && d.p.team === 1) drop = Math.min(drop, b.time); }); const L = () => who(b).filter((q) => q?.alive && !q.out); b.control = chaser(b, L, out); b.dmgScale = () => 0; if (o.prep) o.prep(b); while (b.time < max && !b.over && !(out[2000] && b.time > out[2000].t + 1)) { b.step(DT); if (b.me.plane) { b.me.plane.hp = b.me.plane.maxHp; b.me.plane.f.fuel = b.me.plane.spec.fuel * 0.5; } if (!L().length && b.time > 40) break; } out.drop = drop; out.b = b; return out; }

const bombers = (b) => { const op = b.flair.op; return op?.team ? op.slots.map((s) => s.plane) : []; };
const strikers = (b) => b.slots.filter((s) => s.team === 1 && s.striker && s.plane).map((s) => s.plane);
const jet = (r, kit = 'air') => { const [id, load] = LINES[r][kit] ?? LINES[r].air; return { player: { id, load, craft: 'c0', scheme: 0 }, nation: AIRCRAFT[id].nation, enemy: AIRCRAFT[id].nation === 'ru' ? 'us' : 'ru' }; };
/** All of it: [name, seed => result] */
export function cases() {
  const l = []; for (const m of Object.values(STORY)) { const i = m.steps.findIndex((s) => s.k === 'raid'), h = m.steps.findIndex((s) => s.k === 'hold' && (s.foes ?? []).some((f) => f[2]?.job === 'strike')); if (i < 0 && h < 0) continue; const s = { ...m, steps: [m.steps[Math.max(i, h)]], bonus: [] }; l.push([`${m.id} ${i < 0 ? 'attackers' : 'bombers'}${m.start === 'runway' ? ', from the runway' : ''}`, (seed) => meet({ mode: 'mission', mission: s, terrain: mapTerrain(m.map), ...jet(m.r), squad: [], seed, when: 'day', start: m.start ?? 'air' }, i < 0 ? strikers : bombers), i < 0 ? 'attackers' : 'bombers']); }
  for (const [n, map, id] of [['battle', 'ostermark', 'mig29'], ['battle', 'skarnvik', 'f16c']]) l.push([`${n} ${map}`, (seed) => meet({ mode: 'battle', terrain: mapTerrain(map), player: { id, load: 0 }, nation: AIRCRAFT[id].nation, enemy: 'us', size: 2, seed, start: 'air', prep: (b) => { b.flair.opT = 1e9; b.step(DT); b.flair.bombers(seed % 3 ? 'raid' : 'atom', 1, { guards: 0 }); } }, bombers), 'bombers']);
  for (const [n, map, id] of [['guard', 'meridian', 'fa18e'], ['guard', 'luma', 'su33']]) l.push([`${n} ${map}`, (seed) => meet({ mode: 'guard', terrain: mapTerrain(map), player: { id, load: 0 }, nation: AIRCRAFT[id].nation, enemy: 'ru', size: 4, seed, start: 'air' }, strikers), 'attackers']);
  return l;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const o = { n: 6, ...JSON.parse(process.argv[2] ?? '{}') }, all = {}; for (const [name, run, kind] of cases().filter(([n]) => !o.only || n.includes(o.only))) { const R = Array.from({ length: o.n }, (_, i) => run((o.seed ?? 1) + i * 7)), q = (k) => R.map((r) => (r[k] ? Math.round(r[k].nose) : '-')).join(' '); (all[kind] ??= []).push(...R); console.log(name.padEnd(30), '| 10 km', q(10000).padEnd(24), '| 7 km', q(7000).padEnd(24), '| 4 km', q(4000).padEnd(24), '| 2 km', q(2000).padEnd(26), '| s until 7 km', R.map((r) => (r[7000] ? Math.round(r[7000].t) : '-')).join(' '), '| s from there to the drop', R.map((r) => (r[7000] && r.drop < 1e8 ? Math.round(r.drop - r[7000].t) : '-')).join(' ')); }
  for (const [k, R] of Object.entries(all)) { const l = R.filter((r) => r[7000]).map((r) => r[7000].nose); console.log(k, `met ${l.length} of ${R.length}:`, `head-on (under 25) ${l.filter((x) => x < 25).length}, 25 to 75 degrees ${l.filter((x) => x >= 25 && x <= 75).length}, more ${l.filter((x) => x > 75).length}`); }
}
