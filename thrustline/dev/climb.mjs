// What a flight pays, and how long the way up the tree is: node dev/climb.mjs '{"mode":"battle","jet":"f5e","n":3,"who":"new"}'
// An ordinary person (dev/human.mjs) flies whole battles; the points are booked as the game books them.
import { sit } from './human.mjs';
import { SKILLS } from '../src/ui/save.js';
import { rng } from '../src/lib/util.js';

const o = JSON.parse(process.argv[2] ?? '{}'), L = SKILLS.find((q) => q.k === (o.skill ?? 0.45)) ?? SKILLS[1], l = [], t0 = Date.now();
for (let i = 0; i < (o.n ?? 3); i++) {
  const seed = (o.seed ?? 1) + i; Math.random = rng(seed * 101 + 7); const r = sit({ foe: 'mig29', who: 'new', help: 2, t: 900, ...o, seed }), won = r.b.over?.win === 0; l.push({ t: r.t, won, kills: r.kills, pts: Math.round(r.b.me.score * L.pay * (won ? 1.3 : 1)) }); if (Date.now() - t0 > (o.max ?? 80) * 1000) break;
}
const P = l.map((r) => r.pts).sort((a, b) => a - b), T = l.reduce((a, r) => a + r.t, 0) / 60, all = P.reduce((a, b) => a + b, 0);
console.log(`${(o.mode ?? 'duel').padEnd(7)} ${(o.jet ?? 'f5e').padEnd(8)} ${o.who ?? 'new'} k${o.skill ?? 0.45}: ${l.length} flights of ${(T / l.length).toFixed(1)} min, ${Math.round(all / l.length)} points each (${P.join(' ')}), ${Math.round(all / T)} a minute, won ${l.filter((r) => r.won).length}, kills ${l.reduce((a, r) => a + r.kills, 0)}  ${Math.round((Date.now() - t0) / 1000)} s`);
