// Flies the story missions of the campaign without a browser, with the kind of
// squadron somebody has by then: node dev/camp.mjs '{"id":"sk1,sk2","n":6,"v":1}'
import { REGIONS, STORY } from '../src/camp/regions.js';
import { loadFor } from '../src/sim/mission.js';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { Battle, DT } from '../src/sim/battle.js';
import { mapTerrain } from './fake.mjs';
import { fly } from './mission.mjs';
import { helm } from './stealth.mjs';

/** Who usually flies in each region: the leader for the air and for the ground, and the wing. */
export const LINES = [
  { air: ['f5e', 0], ground: ['f5e', 1], low: ['miragef1', 0], wing: ['miragef1', 'mig23ml'], k: 0.45, ups: {} },
  { air: ['mig29', 0], ground: ['a10a', 0], low: ['miragef1', 0], wing: ['miragef1', 'mig23ml'], k: 0.48, ups: {} },
  { air: ['mirage2000', 0], ground: ['a10a', 0], low: ['mirage2000', 0], wing: ['mig29', 'miragef1', 'mig23ml'], k: 0.52, ups: { hp: 1.1 } },
  { air: ['f16c', 0], ground: ['f16c', 1], low: ['f16c', 0], wing: ['mirage2000', 'mig29', 'miragef1'], k: 0.56, ups: { hp: 1.15 } },
  { air: ['f15a', 0], ground: ['f16c', 1], low: ['f16c', 0], wing: ['f16c', 'mirage2000', 'mig29', 'mig29'], k: 0.6, ups: { hp: 1.2 } },
  { air: ['fa18e', 0], ground: ['fa18e', 2], sea: ['fa18e', 1], low: ['fa18e', 0], wing: ['su33', 'f15a', 'f16c', 'mirage2000'], k: 0.64, ups: { hp: 1.25 } },
  { air: ['typhoon', 0], ground: ['typhoon', 3], low: ['typhoon', 0], wing: ['fa18e', 'su27', 'f15a', 'f16c', 'mirage2000'], k: 0.68, ups: { hp: 1.3 } },
  { air: ['su35', 0], ground: ['typhoon', 3], low: ['typhoon', 0], wing: ['typhoon', 'rafale', 'su27', 'fa18e', 'f15a'], k: 0.72, ups: { hp: 1.35 } },
];
/** The quiet jobs, flown by the test pilot of the stealth missions. */
export function quiet(m, o = {}) { const { id, load } = o.lead ? { id: o.lead[0], load: o.lead[1] } : m.loan, R = REGIONS[m.r], b = new Battle({ mode: 'mission', mission: m, terrain: mapTerrain(m.map), clouds: { at: () => 0 }, nation: AIRCRAFT[id].nation, enemy: 'ru', player: { id, load }, squad: [], skill: R.k + (o.hard ?? 0), seed: o.seed ?? 1, when: m.when }); b.control = helm(b, {}); const t0 = performance.now(); while (!b.over && b.time < (o.t ?? 1200)) b.step(DT); return { b, M: b.mission, r: b.mission.result(), ms: performance.now() - t0 }; }
/** One flight of mission m by a computer pilot. */
export function sortie(m, o = {}) {
  if (m.covert) return quiet(m, o);
  const L = LINES[o.line ?? m.r], R = REGIONS[m.r], kit = m.kit === 'any' ? 'air' : m.kit, [id, load] = o.lead ?? L[kit] ?? (kit === 'sea' ? L.ground : L.air), war = kit === 'ground' || kit === 'sea', wing = m.solo ? [] : L.wing.map((w, i) => [w, war && i < 2 ? loadFor(w, true, kit === 'sea') : loadFor(w, false), L.k]); return fly(m, { id, load, squad: wing, skill: R.k + (m.k ?? 0) + (o.hard ?? 0), me: o.me ?? 0.68, seed: o.seed ?? 1, t: o.t ?? 1000, v: o.v });
}
if (process.argv[1].endsWith('dev/camp.mjs')) {
  const o = JSON.parse(process.argv[2] ?? '{}'), n = o.n ?? 4; for (const id of o.id ? o.id.split(',') : Object.keys(STORY).filter((k) => !o.r || k.startsWith(o.r))) { const m = STORY[id]; let w = 0, t = 0, lost = 0, st = 0, sc = 0, ws = 0, fell = 0, ms = 0; const why = {}; for (let s = 1; s <= n; s++) { const x = sortie(m, { ...o, seed: s }); t += x.b.time; lost += x.r.lost.length; fell += x.r.fell; sc += x.r.score; ws += x.r.wing; ms += x.ms; if (x.r.win) { w++; st += x.r.stars; } else { const y = x.r.why || `open: ${x.M.cur?.s.t}`; why[y] = (why[y] ?? 0) + 1; } } console.log(`${id} ${m.n.padEnd(24)} won ${w}/${n}  ${String(Math.round(t / n)).padStart(4)} s  stars ${w ? (st / w).toFixed(1) : '-'}  lost ${(lost / n).toFixed(1)}  me down ${(fell / n).toFixed(1)}  score ${Math.round(sc / n)} + ${Math.round(ws / n)}  ${(ms / n / 1000).toFixed(1)} s  ${Object.entries(why).map(([k, v]) => `${v}× ${k}`).join(', ')}`); }
}
