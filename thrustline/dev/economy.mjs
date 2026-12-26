// Plays the campaign's book-keeping without flying: node dev/economy.mjs [players] [skill 0–1] [difficulty]
// Results of flights are drawn at random, about as they came out in dev/camp.mjs.
import { AIRCRAFT } from '../src/data/aircraft.js';
import { Camp, fresh } from '../src/camp/camp.js';
import { REGIONS } from '../src/camp/regions.js';
import { BUILD, FIT } from '../src/camp/rules.js';
import { rng } from '../src/lib/util.js';

/** The result of a flight that nobody flew. */
export function guess(c, m, L, R, s) {
  const b = REGIONS[m.r].k + c.diff.k, win = R() < 0.72 + 0.26 * s - 0.1 * b, stars = win ? 1 + (R() < 0.35 + 0.45 * s) + (R() < 0.3 + 0.45 * s) : 0, craft = {}, lost = [], kills = []; const take = (k, mate, me) => { const down = R() < (me ? 0.2 - 0.16 * s : 0.1) + (win ? 0 : 0.18), hp = down ? 0 : Math.max(0.12, 1 - (R() ** 1.6) * (0.95 - 0.25 * s)) * (c.craft(k)?.hp ?? 1); craft[k] = { hp, lost: down, mate }; if (down) lost.push({ craft: k, mate, me: !!me }); };
  const lead = L.lead.loan ? 'loan' : L.lead.c; take(lead, null, 1); for (const w of L.wing) take(w.c, w.p); const n = Math.round(1 + R() * 2.2 + s), nw = Math.round(L.wing.length * (0.3 + R() * 0.5)); for (let i = 0; i < n; i++) kills.push({ by: 'me', id: 'f5e', how: R() < 0.2 ? 'gun' : 'missile', craft: lead }); for (let i = 0; i < nw; i++) { const w = L.wing[i % L.wing.length]; kills.push({ by: w.p, id: 'f5e', how: 'missile', craft: w.c }); }
  return { id: m.id, win, why: win ? null : 'Lost', stars, extra: [], time: 120 + R() * 260, kills, ground: [], lost, fell: craft[lead].lost ? 1 : 0, craft, landed: R() < 0.2, took: 0, score: Math.round((300 + 900 * R() * (0.6 + s)) * (win ? 1 : 0.6)), wing: Math.round(L.wing.length * (60 + 260 * R())) };
}
/** Somebody plays until the story is over. */
export function play({ seed = 1, s = 0.6, diff = 1, max = 260, first = 'air', tell } = {}) {
  const c = new Camp(fresh({ seed, diff })), R = rng(seed * 7717), log = { raids: 0, ducked: 0, waits: 0, odd: 0, story: 0, red: 0, bought: [], first: null, stuck: 0, open: [1], cash: [] };
  while (!c.d.flags.end && c.d.day < max) {
    // spending: a building or an aircraft whenever there is money for it, with something kept for repairs
    if (c.d.ev) c.answer(R() < 0.5 ? 0 : 1) ?? c.answer(1); const keep = c.region.pay * 0.5; for (let i = 0; i < 6; i++) {
      const free = c.d.cash - keep, bad = c.d.craft.filter((q) => q.wreck && !q.build).sort((x, y) => c.price(y.id) - c.price(x.id))[0]; if (bad && c.rebuildCost(bad) < free) { c.rebuild(bad.k); continue; } if (bad && c.d.craft.length >= c.val('hangar') && c.rebuildCost(bad) > c.price(bad.id) * 0.9) { c.sell(bad.k); continue; }
      const b = Object.keys(BUILD).map((k) => [k, BUILD[k].cost[c.lv(k) - 1] ?? 1e9]).filter(([k, v]) => !c.whyNoBuild(k) && v < free).sort((x, y) => x[1] - y[1])[0], h = c.hires().find((q) => !q.why && q.cost < free); if (h && Object.keys(c.d.pilots).length < c.val('brief') + 3) { c.hire(h.id); continue; } const a = c.market().filter((q) => q.open && !AIRCRAFT[q.id].ground && !c.d.craft.some((x) => x.id === q.id) && q.price < free && !c.whyNot(q.id)).sort((x, y) => y.price - x.price)[0];
      if (first === 'air' && !a && c.d.craft.length < c.val('hangar') && c.d.craft.length < 5 + c.d.open * 1.3 && R() < 0.7) break; if (a && (first === 'air' || c.d.craft.length < 5 || R() < 0.6)) { c.buy(a.id); log.bought.push([c.d.day, a.id]); log.first ??= c.d.day; continue; } if (b) { c.build(b[0]); continue; } if (c.d.craft.length >= c.val('hangar') && R() < 0.5) { const w = c.d.craft.filter((q) => !q.wreck).sort((x, y) => c.price(x.id) - c.price(y.id))[0]; if (c.price(w.id) < c.region.pay * 3 && free > c.region.pay * 5) c.sell(w.k); } break;
    }
    log.cash.push(c.d.cash); if (c.d.cash < 0) log.red++; if (c.d.raid) { const m = c.mission('raid'), L = c.check(m, c.suggest(m)); log.raids++; if (L.lead) c.book(m, guess(c, m, L, R, s), L); else { c.duck(); log.ducked++; } continue; }
    const up = c.d.craft.filter((q) => c.fit(q)); if (up.length < 2 || (up.length < 3 && R() < 0.3)) { c.wait(); log.waits++; if (!up.length) log.stuck++; continue; }
    const st = c.story().filter((q) => q.state === 'open').map((q) => q.m), jobs = c.jobs(), all = [...st, ...st, ...jobs], m = c.d.cash < c.region.pay ? all[Math.floor(R() * all.length)] : R() < 0.6 ? st[0] : jobs[Math.floor(R() * jobs.length)] ?? st[0], L = c.check(m, c.suggest(m)); if (!L.lead) { c.wait(); log.waits++; continue; } const o = c.orders(m, L); if (!o.player.id) throw new Error('no aircraft'); const was = c.d.open, inv = c.book(m, guess(c, m, L, R, s), L); m.odd ? log.odd++ : log.story++; if (c.d.open !== was || inv.end) log.open.push(c.d.day); tell?.(c, m, inv);
  } return { c, log };
}
if (process.argv[1].endsWith('dev/economy.mjs')) {
  const n = +(process.argv[2] ?? 40), s = +(process.argv[3] ?? 0.6), diff = +(process.argv[4] ?? 1), first = process.argv[5] ?? 'air', A = Array.from({ length: n }, (_, i) => play({ seed: i + 1, s, diff, first })), av = (f) => (A.reduce((a, x) => a + f(x), 0) / n), P = (f, q) => { const l = A.map(f).sort((x, y) => x - y); return l[Math.floor(q * (n - 1))]; };
  console.log(`${n} companies, skill ${s}, difficulty ${diff}`); console.log('finished', A.filter((x) => x.c.d.flags.end).length, 'days', av((x) => x.c.d.day).toFixed(0), `(${P((x) => x.c.d.day, 0.1)}–${P((x) => x.c.d.day, 0.9)})`, 'story flights', av((x) => x.log.story).toFixed(0), 'odd', av((x) => x.log.odd).toFixed(0), 'waits', av((x) => x.log.waits).toFixed(1), 'raids', av((x) => x.log.raids).toFixed(1), 'nothing to fly', av((x) => x.log.stuck).toFixed(2)); console.log('first bought on day', av((x) => x.log.first ?? 99).toFixed(1), 'bought', av((x) => x.log.bought.length).toFixed(1), 'owned at the end', av((x) => x.c.d.craft.length).toFixed(1), 'pilots', av((x) => Object.keys(x.c.d.pilots).length).toFixed(1), 'in the red on days', av((x) => x.log.red).toFixed(1)); console.log('earned', Math.round(av((x) => x.c.d.stats.earned)), 'cash at the end', Math.round(av((x) => x.c.d.cash)), 'stars', av((x) => x.c.stars).toFixed(0), 'buildings', av((x) => Object.values(x.c.d.base).reduce((a, b) => a + b, 0) / 6).toFixed(1)); console.log('region opened on day', REGIONS.map((_, i) => av((x) => x.log.open[i] ?? x.c.d.day).toFixed(0)).join(' ')); const x = A[0]; console.log('cash on days 2 5 10 15 20', [1, 4, 9, 14, 19].map((i) => Math.round(av((q) => q.log.cash[i] ?? 0))).join(' ')); console.log('company 1 bought', x.log.bought.map(([d, id]) => `${d} ${id}`).join(', ')); void FIT;
}
