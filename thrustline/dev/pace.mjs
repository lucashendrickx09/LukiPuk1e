// How much of a mission is spent flying to where something happens. For every
// story mission: seconds until the first contact, the longest quiet stretch after
// that, and the share of quiet seconds, flown by a computer pilot:
// node dev/pace.mjs '{"r":"sk","n":2}' or '{"id":"sk4,os1"}'
import { REGIONS, STORY } from '../src/camp/regions.js';
import { loadFor } from '../src/sim/mission.js';
import { LINES } from './camp.mjs';
import { fly } from './mission.mjs';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Is there something to do right now? */
export function busy(b, M) {
  const p = b.me?.plane, c = M.cur; if (!p?.alive) return true; const P = p.pos; if (b.planes.some((q) => q.team === 1 && q.alive && !q.out && q.pos.distanceTo(P) < 8500)) return true; if (b.shots.missiles.some((m) => m.team === 1 && m.pos.distanceTo(P) < 6000)) return true; if (!c) return M.phase !== 'on';
  if (c.goal?.some((u) => !u.dead && flat(u.pos, P) < 6500)) return true; if (c.pts?.some((q) => !q.done && flat(q, P) < 3500)) return true; if (c.g) return !!c.i || flat(c.g[0], P) < 3500; if (c.s.k === 'land') return flat(b.homeOf(0), P) < 6000; return b.units.some((u) => u.team === 1 && !u.dead && (u.k.sam || u.k.aa) && flat(u.pos, P) < 6000);
}
export function pace(m, o = {}) {
  const L = LINES[m.r], R = REGIONS[m.r], kit = m.kit === 'any' ? 'air' : m.kit, [id, load] = o.lead ?? L[kit] ?? (kit === 'sea' ? L.ground : L.air), war = kit === 'ground' || kit === 'sea', wing = m.solo ? [] : L.wing.map((w, i) => [w, war && i < 2 ? loadFor(w, true, kit === 'sea') : loadFor(w, false), L.k]); let first = null, quiet = 0, all = 0, gap = 0, run = 0; const hold = [];
  const x = fly(m, { id, load, squad: wing, skill: R.k + (m.k ?? 0), me: 0.68, seed: o.seed ?? 1, t: 900, tell(b, M, n) { if (n % 30 || M.phase !== 'on') return; all += 0.5; if (busy(b, M)) { if (first === null) first = b.time; else if (run > gap) { gap = run; hold[0] = `${Math.round(b.time - run)}–${Math.round(b.time)} ${M.cur?.s.k ?? ''}`; } run = 0; } else { quiet += 0.5; if (first !== null) run += 0.5; } } }); return { x, first: first ?? 999, gap, share: quiet / Math.max(1, all), hold };
}
if (process.argv[1].endsWith('dev/pace.mjs')) {
  const o = JSON.parse(process.argv[2] ?? '{}'), n = o.n ?? 2; for (const id of o.id ? o.id.split(',') : Object.keys(STORY).filter((k) => !o.r || o.r.split(',').some((r) => k.startsWith(r)))) { const m = STORY[id]; if (m.covert) continue; const l = []; for (let s = 1; s <= n; s++) l.push(pace(m, { ...o, seed: s })); const avg = (f) => l.reduce((a, q) => a + f(q), 0) / n; console.log(`${id} ${m.n.padEnd(24)} ${m.steps.map((s) => s.k).join('+').padEnd(16)} first ${avg((q) => q.first).toFixed(0).padStart(3)} s  longest quiet ${avg((q) => q.gap).toFixed(0).padStart(3)} s  quiet ${(avg((q) => q.share) * 100).toFixed(0).padStart(2)}%  length ${avg((q) => q.x.b.time).toFixed(0).padStart(3)} s  won ${l.filter((q) => q.x.r.win).length}/${n}  ${l.map((q) => q.hold[0]).filter(Boolean).join(' | ')}`); }
}
