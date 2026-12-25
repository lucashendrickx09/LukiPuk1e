// Fits lift slope and induced drag so each jet turns like the real one, then writes the table back.
import { readFileSync, writeFileSync } from 'node:fs';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { G0, air, perf, polar } from '../src/sim/flight.js';
import { table } from '../src/lib/util.js';
const WANT = { f5e: [20, 14.5], f15a: [24, 19], f14d: [23, 18], f22a: [30, 26], a10a: [22, 14], f16c: [26, 20.5], f35a: [25, 17.5], mig23ml: [17.8, 14.2], mig29: [27.5, 22], su27: [27.5, 21.8], su57: [31, 25], su25: [18.5, 13], mig31: [12, 9.3], su35: [29, 23], miragef1: [19.5, 14], mirage2000: [30, 17.8], gripen: [29, 19.6], typhoon: [30.5, 24.5], seaharrier: [18, 13.4], tornado: [16.6, 12.8], rafale: [30, 23.4], fa18e: [24.5, 17.8], su33: [26, 20], superetendard: [18.5, 12.6] };
const H = 300, A = air(H, {}), D = 180 / Math.PI;
export function rates(id) {
  const P = perf(id), s = P.s, m = s.m + s.fuel / 2 + 100, r = { inst: 0, vi: 0, sus: 0, vs: 0 };
  for (let v = 80; v <= 380; v += 4) {
    const M = v / A.a, q = 0.5 * A.rho * v * v, t = s.sweep ? table(s.sweep.sched, M) : 0, w = (n) => (G0 * Math.sqrt(Math.max(0, n * n - 1)) / v) * D, T = P.thrust(M, A, 2); if (M > s.vsl) break;
    let nI = 0, nS = 0; for (let a = 0.01; a <= P.acl; a += 0.004) { const o = polar(P, M, t, a), n = (o.CL * q * s.S + T * Math.sin(a)) / (m * G0); if (n > s.g[0]) { nI = s.g[0]; if (T * Math.cos(a) >= o.CD * q * s.S) nS = s.g[0]; break; } nI = Math.max(nI, n); if (T * Math.cos(a) >= o.CD * q * s.S) nS = n; }
    if (w(nI) > r.inst) { r.inst = w(nI); r.vi = v; } if (w(nS) > r.sus) { r.sus = w(nS); r.vs = v; }
  }
  return r;
}
if (process.argv[2] === 'fit') {
  let src = readFileSync(new URL('../src/data/aircraft.js', import.meta.url), 'utf8');
  const only = process.argv.slice(3); for (const [id, [wi, ws]] of Object.entries(WANT)) { if (only.length && !only.includes(id)) continue; // node dev/fit.mjs fit [id ...]
    const s = AIRCRAFT[id], c0 = s.cla, k0 = s.k, sc = s.sweep && { cla: s.sweep.cla / s.cla, k: s.sweep.k / s.k }, put = () => { if (sc) { s.sweep.cla = s.cla * sc.cla; s.sweep.k = s.k * sc.k; } perfReset(id); };
    for (let it = 0; it < 8; it++) { let lo = 1.2, hi = 7; for (let i = 0; i < 16; i++) { s.cla = (lo + hi) / 2; put(); if (rates(id).inst < wi) lo = s.cla; else hi = s.cla; } lo = 0.03; hi = 0.6; for (let i = 0; i < 16; i++) { s.k = (lo + hi) / 2; put(); if (rates(id).sus > ws) lo = s.k; else hi = s.k; } }
    const line = src.split('\n').findIndex((l) => l.startsWith(`jet('${id}'`)), L = src.split('\n'); L[line] = L[line].replace(/ k: [\d.]+, cla: [\d.]+/, ` k: ${s.k.toFixed(3)}, cla: ${s.cla.toFixed(2)}`); if (sc) { const j = L.findIndex((l, i) => i > line && l.includes('sweep:')); L[j] = L[j].replace(/k: [\d.]+, cla: [\d.]+/, `k: ${s.sweep.k.toFixed(3)}, cla: ${s.sweep.cla.toFixed(2)}`); } src = L.join('\n');
    const r = rates(id); console.log(id.padEnd(11), `k ${k0} -> ${s.k.toFixed(3)}`.padEnd(20), `cla ${c0} -> ${s.cla.toFixed(2)}`.padEnd(20), `inst ${r.inst.toFixed(1)}@${r.vi}  sus ${r.sus.toFixed(1)}@${r.vs}`);
  }
  writeFileSync(new URL('../src/data/aircraft.js', import.meta.url), src);
} else for (const id of Object.keys(AIRCRAFT)) { const r = rates(id); console.log(id.padEnd(11), `inst ${r.inst.toFixed(1)}@${r.vi}  sus ${r.sus.toFixed(1)}@${r.vs}`); }
function perfReset(id) { perf.cache.delete(id); }
