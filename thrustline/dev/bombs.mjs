// Bombing runs through the bombing camera, without a browser: does the jet line itself up, hold its height, and hit?
// node dev/bombs.mjs '{"jets":["f4e","su25"],"help":2,"alt":2500}'
import { table } from './human.mjs';
import { Battle, DT } from '../src/sim/battle.js';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { WEAPONS } from '../src/data/weapons.js';
import { fakeTerrain } from './fake.mjs';
import { rng } from '../src/lib/util.js';
import { fileURLToPath } from 'node:url';

/** One run: the jet starts 9 km out and a little beside the line to an enemy site. */
export function run(o) {
  Math.random = rng((o.seed ?? 1) * 97 + 5); const b = new Battle({ mode: 'free', terrain: fakeTerrain(), clouds: { at: () => 0 }, player: { id: o.jet, load: o.load }, nation: AIRCRAFT[o.jet].nation, enemy: AIRCRAFT[o.jet].nation === 'ru' ? 'us' : 'ru', size: 2, skill: 0.1, start: 'air', seed: o.seed ?? 1, help: o.help }), g = table(b, { help: o.help }); g.player.take(b.me.plane); g.focus = b.me.plane; b.on((e, d) => g.sight.hear(e, d));
  const p = b.me.plane, i = p.groups.findIndex((q) => q.w.kind === 'bomb'), site = b.sites.find((s) => s.team && s.kind !== 'base') ?? b.sites.find((s) => s.team), u = site.units.find((q) => !q.dead); p.pick(i); const hd = o.hd ?? 0.7, D = o.far ?? 9000, off = o.off ?? 900, x = u.pos.x - Math.sin(hd) * D + Math.cos(hd) * off, z = u.pos.z + Math.cos(hd) * D + Math.sin(hd) * off, y = u.pos.y + (o.alt ?? 2500); p.f.set({ clone: 0, x, y, z, isVector3: true }, hd, Math.min(230, 300 * p.spec.vsl)); p.f.axes(); p.f.gear = p.f.gearT = 0; g.player.take(p); g.player.thr = 0.9; for (const q of [...b.units]) if (q.k?.sreach) q.mag = 0;
  const n0 = p.arms.n, hits = [], G = { up: 0, down: 0, bank: 0 }; let first = null, near = 1e9; b.on((e, d) => { if (e === 'impact') { const m = Math.min(...b.units.filter((q) => q.team).map((q) => Math.hypot(q.pos.x - d.pos.x, q.pos.z - d.pos.z))); hits.push(Math.round(m)); near = Math.min(near, Math.hypot(u.pos.x - d.pos.x, u.pos.z - d.pos.z)); } }); g.player.frame(DT); g.sight.toggle(true); if (!g.sight.on) return { jet: o.jet, no: g.hud.notes.at(-1) };
  const keys = new Set(), I = g.input; I.held = (k) => keys.has(k); I.pressed = () => false; let t = 0, held = 0; const y0 = p.pos.y; while (t < 90) { const S = g.sight, q = S.sum; if (q && q.go < (o.early ?? 3) && q.go > -1 && held < (o.hold ?? (o.tap ? 0.1 : 0.7))) keys.add('fire'); else keys.delete('fire'); if (keys.has('fire') && (p.arms.n < n0 || o.tap)) held += DT; g.player.frame(DT); b.step(DT); S.update(DT); t += DT; if (S.on && !hits.length) { G.up = Math.max(G.up, p.pos.y - y0); G.down = Math.max(G.down, y0 - p.pos.y); G.bank = Math.max(G.bank, Math.abs(p.f.bank)); } if (first === null && p.arms.n < n0) first = t; if (o.log && Math.round(t / DT) % 60 === 0) console.log(t.toFixed(0), S.on, S.after ? 'after' : '', q ? `go ${q.go.toFixed(1)} la ${q.la.toFixed(0)} ${q.ok}` : '-', `alt ${p.pos.y.toFixed(0)} bank ${(p.f.bank * 57).toFixed(0)}`); if (first !== null && !b.shots.bombs.length && t > first + 2) break; }
  return { jet: o.jet, w: p.arms?.w.name, dropped: n0 - p.arms.n, at: first && +first.toFixed(1), best: Math.round(near), off: hits.slice(0, 8), killed: site.units.filter((q) => q.dead).length, up: Math.round(G.up), down: Math.round(G.down), bank: Math.round(G.bank * 57.3), back: g.hud.notes.slice(-1)[0], on: g.sight.on };
}
/** Every aircraft that can carry bombs that simply fall, with the first load that has some. */
export const bombers = () => Object.entries(AIRCRAFT).map(([id, a]) => [id, a.loads.findIndex((l) => l.it.some(([k]) => WEAPONS[k]?.kind === 'bomb' && !WEAPONS[k].kt))]).filter(([, i]) => i >= 0);
if (process.argv[1] === fileURLToPath(import.meta.url)) { const o = { help: 2, ...JSON.parse(process.argv[2] ?? '{}') }; for (const [jet, load] of o.jets ? bombers().filter(([id]) => o.jets.includes(id)) : bombers()) console.log(JSON.stringify(run({ ...o, jet, load }))); }
