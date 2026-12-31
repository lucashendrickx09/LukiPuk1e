// The Ferrymen: a freight company with an airfield, a squadron and a debt to
// collect. This is the book-keeping: money, aircraft, pilots, buildings, days,
// and what a flight does to all of them. No pictures in here.
import { AIRCRAFT, nameOf } from '../data/aircraft.js';
import { COLOURS, EMBLEM } from '../data/emblems.js';
import { clamp, hashStr, rng } from '../lib/util.js';
import { TASKS, letter, letters } from './days.js';
import { makeJob, pickJobs, scramble } from './jobs.js';
import { lootOf } from './loot.js';
import { FIRST, PILOTS, TRAITS } from './people.js';
import { extraOf } from './work.js';
import { REGIONS, STORY } from './regions.js';
import { AGAIN, BUILD, DIFF, FIT, HELP, MARKET, MEND, NAME, PRESS, REBUILD, REST, SALE, SCRAP, STAR, START, UPS, UP_MAX, fee, grade, loadLevel, loadsFor, nameOfCompany, round, suits, upCost } from './rules.js';

export const EMBLEMS = EMBLEM.map((e) => e.id); export { COLOURS };
const V = 1, MAX_LOG = 60, KEYS_UP = Object.keys(UPS), fin = (v, d = 0) => (Number.isFinite(v) ? v : d), obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {}), list = (a) => (Array.isArray(a) ? a : []);
const STATS = { fly: 0, won: 0, kills: 0, ground: 0, lost: 0, earned: 0, spent: 0, repaired: 0 };

/** A new company. */
export function fresh({ name = 'The Ferrymen', e = 0, c = 0, diff = 1, seed = 1, era = 0 } = {}) {
  const d = { v: V, era, n: 1, name, sign: { e, c }, diff, day: 1, cash: 12000, seed, press: 20, open: 0, done: {}, id: 3, craft: START.map((id, i) => ({ k: `c${i}`, id, hp: 1, up: {}, kills: 0, buy: 1 })), pilots: Object.fromEntries(FIRST.map((id) => [id, pilot(id)])), base: Object.fromEntries(Object.keys(BUILD).map((k) => [k, 1])), jobs: [], bargain: null, log: [], flags: {}, tasks: {}, line: null, ev: null, raid: 0, stats: { ...STATS }, news: [] };
  return d;
}
const pilot = (id) => ({ k: PILOTS[id].k, kills: 0, jobs: 0, tired: 0, hurt: 0, out: 0 });

/** Makes sure that what was stored can be used: null if there is nothing to go on with. */
export function clean(x) {
  if (!x || typeof x !== 'object' || x.v !== V || !Array.isArray(x.craft)) return null; const f = fresh(), o = { ...f, ...x }; for (const k of ['era', 'n', 'day', 'cash', 'seed', 'press', 'open', 'id']) o[k] = Math.round(fin(x[k], f[k])); o.day = Math.max(1, o.day); o.open = clamp(o.open, 0, REGIONS.length - 1); o.press = clamp(o.press, 0, 100); o.diff = DIFF[x.diff] ? x.diff : 1; o.raid = x.raid ? 1 : 0; o.name = String(x.name ?? f.name).slice(0, 24) || f.name; o.sign = { e: EMBLEMS[x.sign?.e] ? x.sign.e : 0, c: COLOURS[x.sign?.c] ? x.sign.c : 0 };
  const used = new Set(); o.craft = x.craft.filter((c) => c && AIRCRAFT[c.id] && typeof c.k === 'string' && !used.has(c.k) && used.add(c.k)).slice(0, 40).map((c) => ({ k: c.k, id: c.id, hp: clamp(fin(c.hp, 1)), up: Object.fromEntries(Object.entries(obj(c.up)).filter(([k, v]) => UPS[k] && v > 0).map(([k, v]) => [k, clamp(Math.round(v), 1, 3)])), kills: Math.max(0, fin(c.kills)), buy: Math.max(1, fin(c.buy, 1)), ...(c.wreck ? { wreck: 1 } : {}), ...(c.build > 0 ? { build: c.build } : {}), ...(AIRCRAFT[c.id].loads[c.load] && loadLevel(c.id, c.load) < 99 ? { load: c.load } : {}), ...(Number.isInteger(c.sch) && c.sch >= 0 && c.sch < 4 ? { sch: c.sch } : {}) }));
  o.pilots = Object.fromEntries(Object.entries(obj(x.pilots)).filter(([id]) => PILOTS[id]).map(([id, p]) => [id, { k: clamp(fin(p?.k, PILOTS[id].k), 0.2, 0.95), kills: Math.max(0, fin(p?.kills)), jobs: Math.max(0, fin(p?.jobs)), tired: clamp(fin(p?.tired), 0, 100), hurt: Math.max(0, fin(p?.hurt)), out: Math.max(0, fin(p?.out)) }])); if (!Object.keys(o.pilots).length) o.pilots = f.pilots;
  o.base = Object.fromEntries(Object.keys(BUILD).map((k) => [k, clamp(Math.round(fin(x.base?.[k], 1)), 1, 5)])); o.done = Object.fromEntries(Object.entries(obj(x.done)).filter(([k, v]) => STORY[k] && v?.s > 0).map(([k, v]) => [k, { s: clamp(Math.round(v.s), 1, 3), n: Math.max(1, fin(v.n, 1)), t: Math.max(0, fin(v.t)) }])); o.jobs = list(x.jobs).filter((j) => j && typeof j.k === 'string' && Number.isFinite(j.s) && REGIONS[j.r]).slice(0, 8); o.log = list(x.log).filter((l) => Array.isArray(l) && l.length >= 2).slice(-MAX_LOG); o.news = list(x.news).filter((n) => n && typeof n.t === 'string').slice(-12); o.flags = { ...obj(x.flags) }; o.tasks = { ...obj(x.tasks) }; o.stats = Object.fromEntries(Object.keys(STATS).map((k) => [k, Math.max(0, fin(x.stats?.[k]))]));
  o.bargain = x.bargain && MARKET[x.bargain.id] ? x.bargain : null; o.ev = x.ev && letter(x.ev.id) ? x.ev : null; o.line = x.line && typeof x.line === 'object' ? x.line : null; return o;
}

export class Camp {
  /** d: the stored state; keep: called after every change. */
  constructor(d, keep = () => {}) { this.d = d; this.onKeep = keep; if (!d.jobs.length) this.fill(); }
  keep() { this.d.n++; this.onKeep(); return true; }
  /** Chance that is the same each time for the same day and purpose. */
  luck(what) { return rng(hashStr(`${this.d.seed}/${this.d.day}/${what}`)); }

  // ---- looking around ----------------------------------------------------------------------------
  get diff() { return DIFF[this.d.diff]; }
  /** Another difficulty, from the next flight on. */
  hard(i) { if (!DIFF[i]) return false; this.d.diff = i; this.keep(); return true; }
  /** What the world needs to draw the company's own yard. */
  get field() { return { ...this.d.base, sign: { ...this.d.sign, t: this.d.name } }; }
  get region() { return REGIONS[this.d.open]; }
  get stars() { return Object.values(this.d.done).reduce((a, x) => a + x.s, 0); }
  get rep() { return nameOfCompany(this.stars); }
  get title() { return NAME[this.rep][1]; }
  /** What one point earned in the air is worth in a region. */
  rate(r) { return (REGIONS[r].pay / 6400) * 1.5 * (1 + 0.08 * this.rep); }
  lv(b) { return this.d.base[b]; }
  val(b) { return BUILD[b].v[this.d.base[b] - 1]; }
  craft(k) { return this.d.craft.find((c) => c.k === k); }
  name(c) { return nameOf(c.id); }
  pilot(id) { return this.d.pilots[id]; }
  has(trait) { return Object.keys(this.d.pilots).some((id) => PILOTS[id].q === trait); }
  /** Can this aircraft fly today? */
  fit(c) { return !!c && !c.wreck && !c.build && c.hp >= FIT; }
  /** Can this pilot fly today? */
  up(id) { const p = this.d.pilots[id]; return !!p && !p.hurt && !p.out && p.tired < 100; }
  state(id) { const p = this.d.pilots[id]; if (!p) return null; return p.out ? { k: 'out', t: `Missing. Expected back in ${p.out} ${p.out > 1 ? 'days' : 'day'}` } : p.hurt ? { k: 'hurt', t: `In hospital, ${p.hurt} ${p.hurt > 1 ? 'days' : 'day'} more` } : p.tired >= 100 ? { k: 'tired', t: 'Too tired to fly' } : p.tired > 70 ? { k: 'worn', t: 'Tired: flies worse than usual' } : { k: 'ok', t: 'Ready' }; }
  /** What is wrong with an aircraft, in words. */
  shape(c) { if (c.build) return { k: 'build', t: `Being rebuilt, ${c.build} ${c.build > 1 ? 'days' : 'day'} more` }; if (c.wreck) return { k: 'wreck', t: 'A wreck' }; if (c.hp >= 0.995) return { k: 'ok', t: 'Ready' }; const n = Math.ceil((1 - c.hp) / this.val('shop')); return { k: c.hp >= FIT ? 'worn' : 'bad', t: `${Math.round(c.hp * 100)}%, done in ${n} ${n > 1 ? 'days' : 'day'}` }; }
  sites() { return this.d.craft.length; }

  // ---- buying and selling ----------------------------------------------------------------------------
  price(id) { const M = MARKET[id]; return M ? round(M[1] * (this.has('trade') ? 0.95 : 1), 100) : Infinity; }
  /** Everything the broker knows of: { id, price, open, off } */
  market() { return Object.entries(MARKET).map(([id, [r]]) => ({ id, r, price: this.price(id), open: r <= this.d.open })).sort((x, y) => x.r - y.r || x.price - y.price); }
  can(price) { return this.d.cash >= price ? null : `${money(price - this.d.cash)} short`; }
  /** Why something cannot be bought, or null. */
  whyNot(id, price = this.price(id)) { const M = MARKET[id]; if (!M) return 'Not for sale'; if (M[0] > this.d.open) return `Turns up once ${REGIONS[M[0]].n} is open`; if (this.d.craft.length >= this.val('hangar')) return 'No room in the hangars'; return this.can(price); }
  pay(v, t) { const d = this.d; d.cash += v; if (v > 0) d.stats.earned += v; else d.stats.spent -= v; if (t) { d.log.push([d.day, t, v]); if (d.log.length > MAX_LOG) d.log.splice(0, d.log.length - MAX_LOG); } }
  add(id, o = {}) { const c = { k: `c${this.d.id++}`, id, hp: 1, up: {}, kills: 0, buy: this.d.day, ...o }; this.d.craft.push(c); return c; }
  buy(id, cheap = false) { const B = this.d.bargain; if (cheap && B?.id !== id) return null; const p = cheap ? B.price : this.price(id); if (this.whyNot(id, p)) return null; this.pay(-p, `${nameOf(id)}${cheap ? ', used' : ''}`); const c = this.add(id, cheap ? { hp: B.hp } : {}); if (cheap) this.d.bargain = null; this.d.flags.bought = 1; this.tidy(); this.keep(); return c; }
  /** What the broker gives for an aircraft. */
  worth(c) { const p = MARKET[c.id]?.[1] ?? 60000, ups = KEYS_UP.reduce((a, k) => { for (let i = 1; i <= (c.up[k] ?? 0); i++) a += upCost(c.id, i) * 0.4; return a; }, 0); return round(c.wreck || c.build ? p * SCRAP : p * SALE * (0.45 + 0.55 * c.hp) + ups, 100); }
  /** The last aircraft that can fly stays. */
  noSale(c) { return this.d.craft.filter((q) => q !== c && !q.wreck).length ? null : 'It is the only one you have'; }
  sell(k) { const c = this.craft(k); if (!c || this.noSale(c)) return 0; const v = this.worth(c); this.pay(v, `${nameOf(c.id)} sold${c.wreck ? ' for parts' : ''}`); this.d.craft = this.d.craft.filter((q) => q !== c); this.tidy(); this.keep(); return v; }
  rebuildCost(c) { return round((MARKET[c.id]?.[1] ?? 300000) * REBUILD, 100); }
  rebuildDays() { return Math.max(1, 5 - this.lv('shop')); }
  rebuild(k) { const c = this.craft(k); if (!c?.wreck || c.build) return false; const p = this.rebuildCost(c); if (this.can(p)) return false; this.pay(-p, `${nameOf(c.id)} rebuilt`); c.build = this.rebuildDays(); this.tidy(); return this.keep(); }
  upLimit() { return UP_MAX[this.lv('shop') - 1]; }
  whyNoUp(c, u) { const n = c.up[u] ?? 0; if (c.wreck) return 'Not on a wreck'; if (n >= 3) return 'As good as it gets'; if (n >= this.upLimit()) return `Needs workshop level ${UP_MAX.findIndex((m) => m > n) + 1}`; return this.can(upCost(c.id, n + 1)); }
  /** Pays the workshop to finish an aircraft at once, instead of waiting for it. */
  rushCost(c) { return c && !c.wreck && !c.build && c.hp < 0.995 ? Math.max(100, round(MARKET_OF(c.id) * MEND * 1.2 * (1 - c.hp), 50)) : 0; }
  rush(k) { const c = this.craft(k), v = this.rushCost(c); if (!v || this.can(v)) return false; this.pay(-v, `${nameOf(c.id)}, repaired at once`); c.hp = 1; this.tidy(); return this.keep(); }
  upgrade(k, u) { const c = this.craft(k); if (!c || !UPS[u] || this.whyNoUp(c, u)) return false; const n = (c.up[u] ?? 0) + 1; this.pay(-upCost(c.id, n), `${UPS[u].n} of the ${nameOf(c.id)}`); c.up[u] = n; this.tidy(); return this.keep(); }
  /** What the next level of a building costs, less what captured material saves. */
  cost(b) { const v = BUILD[b].cost[this.lv(b) - 1]; return v === undefined ? 0 : round(v * (1 - (this.d.flags.off ?? 0)), 100); }
  whyNoBuild(b) { const l = this.lv(b), B = BUILD[b]; if (l >= 5) return 'Finished'; if (B.at[l - 1] > this.d.open) return `Once ${REGIONS[B.at[l - 1]].n} is open`; return this.can(this.cost(b)); }
  build(b) { if (!BUILD[b] || this.whyNoBuild(b)) return false; const l = this.lv(b); this.pay(-this.cost(b), `${BUILD[b].n}, level ${l + 1}`); delete this.d.flags.off; this.d.base[b] = l + 1; this.fill(); this.tidy(); return this.keep(); }
  /** Pilots who would come: { id, cost, open, why } */
  hires() { return Object.entries(PILOTS).filter(([id, p]) => !this.d.pilots[id] && p.cost).map(([id, p]) => ({ id, cost: p.cost, open: p.at <= this.d.open, at: p.at, why: this.whyNoHire(id) })).sort((x, y) => x.at - y.at || x.cost - y.cost); }
  whyNoHire(id) { const p = PILOTS[id]; if (!p?.cost || this.d.pilots[id]) return 'Not looking for work'; if (p.at > this.d.open) return `Lives in ${REGIONS[p.at].n}`; if (Object.keys(this.d.pilots).length >= this.val('rooms')) return 'No bed free'; return this.can(p.cost); }
  hire(id) { if (this.whyNoHire(id)) return false; this.pay(-PILOTS[id].cost, `${PILOTS[id].n} hired`); this.d.pilots[id] = pilot(id); this.tidy(); return this.keep(); }

  // ---- the work there is ---------------------------------------------------------------------------------
  /** Missions of a region with their state: 'done', 'open' or 'shut'. Two are open at a time, and the last one comes last. */
  story(r = this.d.open) { const L = REGIONS[r].list, D = this.d.done; let n = 0; return L.map((m, i) => { const done = D[m.id], last = i === L.length - 1, rest = L.some((q, j) => j < i && !D[q.id]), open = !done && r <= this.d.open && (last ? !rest : n < 2); if (open) n++; return { m, done, state: done ? 'done' : open ? 'open' : 'shut', last }; }); }
  /** Odd jobs on the board, written out. */
  jobs() { return this.d.jobs.map((j) => this.make(j)); }
  make(j) { return (this.made ??= new Map()).get(`${j.k}/${j.s}/${j.r}/${j.l}`) ?? (() => { const m = makeJob(j, this); this.made.set(`${j.k}/${j.s}/${j.r}/${j.l}`, m); return m; })(); }
  mission(id) { if (id === 'raid') return this.raidJob(); return STORY[id] ?? this.jobs().find((m) => m.id === id) ?? null; }
  raidJob() { return this.d.raid ? (this.raidM?.day === this.d.day ? this.raidM : (this.raidM = scramble(this))) : null; }
  /** Fills the board. */
  fill() { const n = [2, 2, 3, 3, 4][this.lv('tower') - 1]; pickJobs(this, n); }
  /** What a mission pays if it is done well enough for s stars. */
  worthOf(m, s = 2) { const R = REGIONS[m.r], b = R.pay * (m.odd ? 1 : 1.5) * (m.x ?? 1) * this.diff.pay, D = this.d.done[m.id]; return round(b * STAR[s] * (D ? AGAIN : 1), 50); }

  // ---- who flies ------------------------------------------------------------------------------------------
  /** How well somebody flies this mission. */
  skill(id, m) { const p = this.d.pilots[id]; if (!p) return 0.3; const q = PILOTS[id].q, dark = m && ['evening', 'night'].includes(m.when); return clamp(p.k + (q === 'night' && dark ? 0.14 : 0) + (q === 'ground' && m?.kit === 'ground' ? 0.12 : 0) + (q === 'sea' && (m?.naval || m?.kit === 'sea') ? 0.14 : 0) - (p.tired > 70 ? 0.09 : 0), 0.2, 0.98); }
  arms() { return this.lv('arms'); }
  suits(id, m) { return suits(id, m.kit ?? 'air', this.arms(), m.naval); }
  /** The load an aircraft takes along: what the player chose for it if that makes sense here, else the best one. */
  loadFor(c, kit) { const L = loadsFor(c.id, kit === 'covert' ? 'ground' : kit, this.arms()), own = L.find((l) => l.i === c.load); return (own ?? L[0])?.i ?? 0; }
  /** Mission rules on who may come. */
  seats(m) { return m.solo ? 0 : this.val('brief'); }
  loan(m) { return m.loan && !this.d.craft.some((c) => this.fit(c) && this.suits(c.id, m) > 0) ? m.loan : null; }
  /** A line-up that makes sense: the best aircraft in front, rested pilots beside it. */
  suggest(m) {
    const fit = this.d.craft.filter((c) => this.fit(c)), score = (c) => this.suits(c.id, m) * 100000 + MARKET_OF(c.id) * (0.6 + 0.4 * c.hp), loan = this.loan(m), L = fit.filter((c) => this.suits(c.id, m) > 0).sort((x, y) => score(y) - score(x)), lead = loan ? null : L[0] ?? fit[0] ?? null, was = this.d.line, want = was && L.find((c) => c.k === was.lead), top = want && this.suits(want.id, m) >= this.suits(lead.id, m) ? want : lead;
    const rest = fit.filter((c) => c !== top), war = ['ground', 'sea'].includes(m.kit), crew = Object.keys(this.d.pilots).filter((id) => this.up(id) && this.d.pilots[id].tired <= 70).sort((x, y) => this.skill(y, m) - this.skill(x, m)), n = Math.min(this.seats(m), rest.length, crew.length), wing = [], left = [...rest].sort((x, y) => air(y) - air(x)); function air(c) { return MARKET_OF(c.id) * (AIRCRAFT[c.id].ground ? 0.2 : 1) * (0.6 + 0.4 * c.hp); }
    for (let i = 0; i < n; i++) { const job = war && i % 2 === 0 ? m.kit : 'air', pool = left.filter((c) => suits(c.id, job, this.arms(), m.naval) > 0), c = (job === 'air' ? pool[0] : [...pool].sort((x, y) => suits(y.id, job, this.arms()) - suits(x.id, job, this.arms()) || air(y) - air(x))[0]) ?? left[0]; if (!c) break; left.splice(left.indexOf(c), 1); const own = job === 'air' && suits(c.id, 'air', this.arms()) === 0 ? m.kit : job; wing.push({ c: c.k, p: crew[i], load: this.loadFor(c, suits(c.id, own, this.arms()) > 0 ? own : 'ground') }); }
    return { lead: loan ? { loan } : top ? { c: top.k, load: this.loadFor(top, m.kit ?? 'air') } : null, wing };
  }
  /** Leaves only what is possible: every aircraft and pilot once, all of them able to fly. */
  check(m, L) { const cs = new Set(), ps = new Set(), lead = L.lead?.loan ? L.lead : this.fit(this.craft(L.lead?.c)) ? L.lead : null; if (lead?.c) cs.add(lead.c); const wing = (L.wing ?? []).filter((w) => this.fit(this.craft(w.c)) && this.up(w.p) && !cs.has(w.c) && !ps.has(w.p) && cs.add(w.c) && ps.add(w.p)).slice(0, this.seats(m)); return { lead, wing }; }
  ups(c, id) { const u = c?.up ?? {}, q = id ? PILOTS[id].q : null, n = (k) => 1 + (u[k] ?? 0) * UPS[k].step; return { thr: n('thr'), hp: n('hp'), radar: n('radar') * (q === 'eyes' ? 1.35 : 1), cm: n('cm') * (q === 'decoys' ? 1.5 : 1), gun: n('gun') * (q === 'gun' ? 1.3 : 1), bite: 1 + (u.gun ?? 0) * 0.08 + (q === 'gun' ? 0.15 : 0) }; }
  paint(c) { return Number.isInteger(c?.sch) ? c.sch : { own: 1, e: this.d.sign.e, c: this.d.sign.c, n: this.num(c), t: this.d.name }; }
  /** The number on the nose. */
  num(c) { const n = parseInt(String(c?.k ?? '').slice(1), 10); return Number.isFinite(n) ? n + 1 : null; }
  /** Everything a battle needs to know. */
  orders(m, L) {
    const R = REGIONS[m.r], c = this.craft(L.lead?.c), id = L.lead?.loan?.id ?? c.id, nation = AIRCRAFT[id].nation, help = HELP[this.lv('tower') - 1]; return { mode: 'mission', mission: m, grow: this.field, map: m.map ?? R.map, when: m.when ?? 'day', nation, enemy: nation === 'ru' ? 'us' : 'ru', skill: clamp(R.k + this.diff.k + (m.k ?? 0), 0.05, 0.95), soft: this.diff.soft, care: this.diff.care, crowd: this.diff.crowd ?? 0, rate: this.rate(m.r) * this.diff.pay, prize: lootOf(m, R, R.pay * this.diff.pay), start: m.start ?? 'air', seed: hashStr(`${this.d.seed}/${this.d.day}/${m.id}`), flair: { calls: 1, wing: this.seats(m), only: help, hand: this.lv('tower') === 5 ? 1 : 0 },
      player: L.lead?.loan ? { id, load: L.lead.loan.load, craft: 'loan', scheme: 0, ups: {}, hp0: 1 } : { id, load: L.lead.load ?? 0, craft: c.k, scheme: this.paint(c), ups: this.ups(c), hp0: c.hp },
      squad: L.wing.map((w) => { const q = this.craft(w.c), P = PILOTS[w.p]; return { craft: q.k, mate: w.p, id: q.id, load: w.load ?? 0, name: P.c, skill: this.skill(w.p, m), scheme: this.paint(q), ups: this.ups(q, w.p), hp0: q.hp, ...(P.q === 'hot' ? { press: 0.8 } : {}), ...(P.q === 'tough' ? { stay: 0.16 } : {}) }; }) };
  }

  // ---- after the flight --------------------------------------------------------------------------------------
  /** Books a flight: r is Mission.result(), L the line-up. Returns the invoice. */
  book(m, r, L) {
    const d = this.d, R = REGIONS[m.r], D = d.done[m.id], s0 = this.stars, rep0 = this.rep, luck = this.luck(`book${m.id}`), lines = [], put = (t, v, q) => { if (v) lines.push({ t, v: Math.round(v), ...(q ? { q } : {}) }); }, inv = { id: m.id, n: m.n, day: d.day, r: m.r, win: r.win, why: r.why, stars: r.win ? r.stars : 0, extra: r.extra, time: r.time, lines, crew: [], craft: [], gain: [], news: [] };
    // what comes in
    const flew = L.wing.map((w) => w.p), star = flew.some((id) => PILOTS[id]?.q === 'star'), base = R.pay * (m.odd ? 1 : 1.5) * (m.x ?? 1) * this.diff.pay;
    if (r.win) { const again = D ? AGAIN : 1, main = base * again; put(D && !m.odd ? 'Pay for doing it again' : 'Pay for the job', round(main * STAR[1])); if (r.stars > 1) put(r.stars > 2 ? 'Both extra goals' : 'One extra goal', round(main * (STAR[r.stars] - STAR[1]))); if (star) put('Front page: they asked for Fable', round(main * 0.06)); }
    const rate = this.rate(m.r) * this.diff.pay, mine = r.kills.filter((k) => k.by === 'me').length + r.ground.filter((g) => g.by === 'me').length, theirs = r.kills.length + r.ground.length - mine; put(mine ? 'Destroyed by you' : 'Damage done by you', round(r.score * rate, 10), mine ? String(mine) : ''); put(theirs ? 'Destroyed by your pilots' : 'Damage done by your pilots', round(r.wing * rate * 0.5, 10), theirs ? String(theirs) : '');
    const wrecks = r.kills.filter((k) => PILOTS[k.by]?.q === 'salvage').length; if (r.loot) put(r.loot.bill ?? r.loot.n, r.loot.cash); put('Scrap, sold by Magpie', wrecks * 150 * Math.max(1, Math.round(R.pay / 6400)));
    // what goes out
    let mend = 0; for (const [k, x] of Object.entries(r.craft)) { const c = this.craft(k), pid = L.wing.find((w) => w.c === k)?.p ?? null, q = pid ? PILOTS[pid].q : null; if (k === 'loan') { if (x.lost) put('The aircraft that was only lent', -round(R.pay * 0.6)); inv.craft.push({ k, id: L.lead.loan.id, loan: 1, hp0: 1, hp: x.lost ? 0 : x.hp, lost: x.lost, cost: 0 }); continue; } if (!c) continue; const hp0 = c.hp; let hit = Math.max(0, hp0 - x.hp); if (q === 'light') hit *= 0.67; if (q === 'hot') hit *= 1.15; c.hp = x.lost ? 0 : clamp(hp0 - hit); if (x.lost) { c.wreck = 1; d.stats.lost++; } const cost = x.lost ? 0 : round(MARKET_OF(c.id) * MEND * (hp0 - c.hp) * (q === 'mechanic' ? 0.5 : 1), 10); mend += cost; c.kills += r.kills.filter((e) => e.craft === k).length; inv.craft.push({ k, id: c.id, hp0, hp: c.hp, lost: x.lost, cost, p: pid }); }
    put('Repairs', -mend); put('Flying pay', -flew.reduce((a, id) => a + (this.d.pilots[id] ? fee(this.d.pilots[id].k, R.pay) : 0), 0), `${flew.length} ${flew.length === 1 ? 'pilot' : 'pilots'}`);
    // the pilots
    const taught = flew.some((id) => PILOTS[id].q === 'teacher'); for (const id of flew) { const p = d.pilots[id], P = PILOTS[id]; if (!p) continue; const kills = r.kills.filter((k) => k.by === id).length, gone = r.lost.find((l) => l.mate === id), g0 = grade(p.k), up = (0.008 + 0.006 * kills + (r.win ? 0.004 * r.stars : 0)) * (taught && P.q !== 'teacher' ? 1.5 : 1) * (p.k > 0.8 ? 0.4 : p.k > 0.65 ? 0.7 : 1); p.k = Math.min(0.95, p.k + up); p.kills += kills; p.jobs++; p.tired = Math.min(100, p.tired + (P.q === 'steady' ? 24 : 46)); const x = { id, kills, g0, g: grade(p.k), tired: p.tired, down: !!gone, fate: null };
      if (gone) { const a = luck(), n = luck(); if (P.q === 'lucky' || a < 0.38) x.fate = 'walked'; else if (a < 0.82) { p.hurt = 2 + Math.floor(n * 4); x.fate = 'hurt'; x.days = p.hurt; } else { p.out = 5 + Math.floor(n * 4); x.fate = 'out'; x.days = p.out; d.jobs = d.jobs.filter((j) => j.k !== 'rescue'); d.jobs.push({ k: 'rescue', s: Math.floor(n * 1e6), r: d.open, l: 1, u: d.day + p.out, who: id }); } } inv.crew.push(x); }
    // the story
    d.stats.fly++; d.stats.kills += r.kills.filter((k) => k.by === 'me').length; d.stats.ground += r.ground.filter((g) => g.by === 'me').length; if (r.win) { d.stats.won++; if (!m.odd) { d.done[m.id] = { s: Math.max(D?.s ?? 0, r.stars), n: (D?.n ?? 0) + 1, t: D?.t ? Math.min(D.t, Math.round(r.time)) : Math.round(r.time) }; if (!D) this.gains(m, inv); } else if (m.id !== 'raid') { d.jobs = d.jobs.filter((j) => makeId(j) !== m.id); if (m.who && d.pilots[m.who]?.out) { d.pilots[m.who].out = 0; inv.gain.push({ k: 'back', id: m.who }); } else { const X = extraOf(m), t = X?.give?.(this, m, inv, L); if (t) inv.gift = { sign: X.sign, t }; } } d.press = Math.max(0, d.press - (m.odd ? 4 : 7)); } else d.press = Math.min(100, d.press + 7);
    const F = d.flags, own = r.kills.filter((k) => k.by === 'me'); if (own.some((k) => k.how === 'gun')) F.gun = 1; if (own.some((k) => k.ace)) F.ace = 1; if (r.landed) F.land = 1; if (L.wing.length && L.wing.length >= this.seats(m)) F.full = 1; if (r.win) { if (m.odd && m.id !== 'raid') F.odd = (F.odd ?? 0) + 1; if (m.when === 'night') F.night = 1; if (m.id === 'raid') F.raid = (F.raid ?? 0) + 1; if (m.naval && m.start === 'deck') F.deck = 1; if (R.list.every((q) => d.done[q.id]?.s === 3)) F.gold = 1; } F.row = r.win && !inv.craft.some((c) => c.lost) ? (F.row ?? 0) + 1 : 0; F.rowBest = Math.max(F.rowBest ?? 0, F.row);
    if (m.id === 'raid') { d.raid = 0; if (r.win) d.press = 25; else this.struck(inv); }
    const total = lines.reduce((a, l) => a + l.v, 0); inv.total = total + (inv.more ?? 0); for (const l of lines) this.pay(l.v); d.log.push([d.day, `${m.n}${r.win ? '' : ' (not delivered)'}`, total]); if (d.log.length > MAX_LOG) d.log.shift(); if (this.rep > rep0) { inv.rep = this.title; inv.news.push(`People now say: “${this.title}”. Everything the Cordon loses pays a little more.`); } inv.newStars = this.stars - s0; d.line = { lead: L.lead?.c ?? d.line?.lead ?? null };
    this.dawn(inv.news, new Set(flew)); inv.cash = d.cash; this.tidy(); this.keep(); return inv;
  }
  /** What a story mission brings with it the first time. */
  gains(m, inv) {
    const d = this.d, g = m.gain, r = m.r, L = REGIONS[r].list; if (g?.pilot && !d.pilots[g.pilot]) { d.pilots[g.pilot] = pilot(g.pilot); inv.gain.push({ k: 'pilot', id: g.pilot }); } if (g?.craft) { const c = this.add(g.craft, { hp: 0.75 }); inv.gain.push({ k: 'craft', id: g.craft, c: c.k }); } if (g?.wreck) { const c = this.add(g.wreck, { hp: 0, wreck: 1 }); inv.gain.push({ k: 'wreck', id: g.wreck, c: c.k }); }
    if (m.id === L[L.length - 1].id && r === d.open) { if (r + 1 < REGIONS.length) { d.open = r + 1; d.jobs = d.jobs.filter((j) => j.k === 'rescue'); inv.open = r + 1; } else { d.flags.end = d.day; inv.end = 1; } }
  }
  /** Bombs on the home field: aircraft on the ground are hurt, and something is stolen from the till. */
  struck(inv) { const d = this.d, R = this.luck('struck'), on = d.craft.filter((c) => !c.wreck && !c.build), hit = on.sort(() => R() - 0.5).slice(0, Math.min(2, on.length)), v = round(Math.min(Math.max(d.cash, 0) * 0.08, this.region.pay)); for (const c of hit) c.hp = clamp(c.hp - 0.25 - R() * 0.25, 0.1, 1); if (v > 0) this.pay(-v, 'Damage on the airfield'); d.press = 35; d.raid = 0; const t = `The Cordon reached the airfield. ${hit.map((c) => nameOf(c.id)).join(' and ')} ${hit.length > 1 ? 'were' : 'was'} hit on the ground${v > 0 ? `, and clearing up cost ${money(v)}` : ''}.`; if (inv) inv.news.push(t); else this.say(t); }

  // ---- days ----------------------------------------------------------------------------------------------------
  say(t, k) { this.d.news.push({ t, ...(k ? { k } : {}) }); if (this.d.news.length > 12) this.d.news.shift(); }
  /** One night passes. */
  dawn(news = null, flew = new Set()) {
    const d = this.d, say = (t, k) => { this.say(t, k); }; d.day++; d.news = (news ?? []).map((t) => ({ t })); const w = this.val('shop'); for (const c of d.craft) { if (c.build) { if (--c.build <= 0) { delete c.build; delete c.wreck; c.hp = 1; say(`The ${nameOf(c.id)} is an aircraft again.`, 'mats'); } } else if (!c.wreck && c.hp < 1) { c.hp = Math.min(1, c.hp + w); if (c.hp >= 0.995) { c.hp = 1; say(`The ${nameOf(c.id)} is ready.`, 'mats'); } } }
    const rest = REST[this.lv('rooms') - 1]; for (const [id, p] of Object.entries(d.pilots)) { p.tired = Math.max(0, p.tired - rest); if (p.hurt && !flew.has(id) && --p.hurt === 0) { p.tired = 0; say(`${PILOTS[id].c} is out of hospital.`, 'ines'); } if (p.out && !flew.has(id) && --p.out === 0) { p.tired = 60; say(`${PILOTS[id].c} walked in at breakfast and asked for coffee.`, 'ines'); } }
    d.press = Math.min(100, d.press + PRESS[this.lv('tower') - 1]); if (d.raid) this.struck(null); if (d.press >= 100 && !d.raid) { d.raid = 1; say('Aircraft on the radar, coming straight for the field.', 'ines'); }
    d.jobs = d.jobs.filter((j) => j.u >= d.day && (j.k !== 'rescue' || d.pilots[j.who]?.out)); this.fill(); this.bargain(); this.help(); if (!d.ev && !d.raid) { const L = letters(this), R = this.luck('letter'); if (L.length && R() < 0.38) { const id = L[Math.floor(R() * L.length)]; d.ev = { id, s: Math.floor(R() * 1e6), day: d.day }; } }
  }
  wait() { if (this.d.raid) return false; this.dawn(); this.tidy(); return this.keep(); }
  /** Lets the Cordon come without going up. */
  duck() { if (!this.d.raid) return false; this.d.raid = 0; this.d.news = []; this.struck(null); return this.keep(); }
  /** Something used and cheap turns up every few days. */
  bargain() { const d = this.d, B = d.bargain; if (B && B.u >= d.day) return; const R = this.luck('bargain'); d.bargain = null; if (!d.flags.bought && !d.open) { /* the first one: cheap enough for the pay of one or two jobs, so that nobody waits long for an aircraft of their own choosing */ const id = R.pick(['a10a', 'superetendard', 'seaharrier']); d.bargain = { id, price: round(MARKET[id][1] * 0.45, 100), hp: 0.4, u: d.day + 6 }; return; } if (R() < 0.45) return; const l = Object.entries(MARKET).filter(([, m]) => m[0] <= d.open + (R() < 0.2 ? 1 : 0)).filter(([, m]) => m[1] > this.region.pay * 2.2), [id, m] = l[Math.floor(R() * l.length)] ?? []; if (id) d.bargain = { id, price: round(m[1] * (0.6 + R() * 0.12), 100), hp: Math.round((0.35 + R() * 0.3) * 100) / 100, u: d.day + 2 + Math.floor(R() * 3) }; }
  /** Nobody is left without an aircraft: Mats puts one together for nothing. */
  help() { const d = this.d; if (d.craft.some((c) => !c.wreck && c.hp >= FIT - this.val('shop') * 2)) return; if (d.craft.some((c) => c.build && c.build <= 2)) return; const w = d.craft.filter((c) => c.wreck && !c.build).sort((x, y) => MARKET_OF(x.id) - MARKET_OF(y.id))[0]; if (w) { delete w.wreck; w.hp = 0.7; this.say(`Mats has not slept. The ${nameOf(w.id)} is standing outside, still warm, and he does not want to talk about money.`, 'mats'); } else { this.add('f5e', { hp: 0.7 }); this.say('Yusra has found an old F-5E that nobody will miss. She says we do not owe her anything. She has never said that before.', 'yusra'); } }
  /** Answers the letter on the desk. */
  answer(i) { const e = this.d.ev, l = e && letter(e.id); if (!l) return null; const a = l.a[i]; if (!a || a.no?.(this)) return null; const t = a.f(this, rng(e.s + i * 7919)); this.d.ev = null; this.d.flags[`l_${e.id}`] = this.d.day; this.tidy(); this.keep(); return t; }

  // ---- Ines’s list ------------------------------------------------------------------------------------------------
  /** The next three things to do. */
  tasks() { return TASKS.filter((t) => !this.d.tasks[t.id] && (t.at ?? 0) <= this.d.open).slice(0, 3).map((t) => ({ ...t, v: this.taskPay(t), have: t.have?.(this) })); }
  taskPay(t) { return round(t.pay * (this.region.pay / 6400) ** 0.8, 100); }
  /** Ticks off what is done. */
  tidy() { const got = []; for (let n = 0; n < 8; n++) { const t = TASKS.find((q) => !this.d.tasks[q.id] && (q.at ?? 0) <= this.d.open && q.ok(this)); if (!t) break; const v = this.taskPay(t); this.d.tasks[t.id] = this.d.day; this.pay(v, `Ines’s list: ${t.t}`); got.push({ t: t.t, v }); } if (!got.length) return; const l = got.map((x) => x.t.charAt(0).toLowerCase() + x.t.slice(1)), last = l.pop(); this.say(`Done: ${l.length ? `${l.join(', ')} and ${last}` : last}. ${money(got.reduce((a, x) => a + x.v, 0))} from the petty cash.`, 'ines'); (this.ticked ??= []).push(...got); }
}
const MARKET_OF = (id) => MARKET[id]?.[1] ?? 400000;
export const makeId = (j) => `odd-${j.k}-${j.s}`;
/** 12,500 cr */
export const money = (v) => `${Math.round(v).toLocaleString('en-US').replace('-', '−')} cr`;
export { TRAITS };
