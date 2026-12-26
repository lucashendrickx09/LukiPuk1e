// Flies the odd jobs of the campaign without a browser:
// node dev/odd.mjs '{"k":"road,boats","r":"0,3","l":"1,3","n":2}'
import { Camp, fresh } from '../src/camp/camp.js';
import { KINDS, makeJob, scramble } from '../src/camp/jobs.js';
import { REGIONS } from '../src/camp/regions.js';
import { sortie } from './camp.mjs';

const SEA = (r) => !['ostermark', 'corrada'].includes(REGIONS[r].map), OWN = ['f5e', 'mig29', 'mirage2000', 'f16c', 'fa18e', 'fa18e', 'typhoon', 'su35'];
export const camp = (r = 0, seed = 1) => { const c = new Camp(fresh({ seed })); c.d.open = r; for (const k in c.d.base) c.d.base[k] = Math.min(5, 1 + Math.floor((r + 1) / 2)); c.add('neuron'); c.add(OWN[r]); return c; };
/** One job of kind k in region r at level l. */
export const job = (k, r, l, s) => (k === 'raid' ? scramble(camp(r, s)) : makeJob({ k, r, l, s: s * 7919, u: 9, who: k === 'rescue' ? 'aas' : undefined }, camp(r)));
export const possible = (k, r) => k === 'raid' || ((KINDS[k].at ?? 0) <= r && (!KINDS[k].sea || SEA(r)));
if (process.argv[1].endsWith('dev/odd.mjs')) {
  const o = JSON.parse(process.argv[2] ?? '{}'), L = (x, d) => (x ? String(x).split(',') : d), n = o.n ?? 2; for (const k of L(o.k, [...Object.keys(KINDS), 'raid'])) { let row = `${k.padEnd(10)}`; const why = {}; for (const r of L(o.r, ['0', '2', '4', '7']).map(Number)) { if (!possible(k, r)) { row += `  R${r + 1} –`.padEnd(26); continue; } for (const l of k === 'raid' ? [2] : L(o.l, ['2']).map(Number)) { let w = 0, t = 0, lost = 0, sc = 0; for (let s = 1; s <= n; s++) { const m = job(k, r, l, s + (o.s ?? 0)), x = sortie(m, { seed: s, t: 900, ...(k === 'quiet' ? { lead: ['neuron', 0] } : {}) }); t += x.b.time; lost += x.r.lost.length; sc += x.r.score; if (x.r.win) w++; else { const y = `R${r + 1} ${x.r.why || `open: ${x.M.cur?.s.t}`}`; why[y] = (why[y] ?? 0) + 1; } } row += `  R${r + 1}/${l} ${w}/${n} ${Math.round(t / n)}s ${(lost / n).toFixed(1)}† ${Math.round(sc / n)}`.padEnd(26); } } console.log(row, Object.entries(why).map(([y, v]) => `${v}× ${y}`).join('; ')); }
}
