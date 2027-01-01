// Everything that is remembered between visits, and the rules of progression.
import { AIRCRAFT, COST, NATIONS, parentOf, treeOf } from '../data/aircraft.js';
import { CLASS_MAX, FLEETS, FLEET_MAX, FORMS, costOf } from '../data/ships.js';
import { FEATS } from '../data/feats.js';
import { WEAPONS } from '../data/weapons.js';
import { Camp, clean as cleanCamp, fresh as newCamp } from '../camp/camp.js';
import { TYPES } from '../aircraft/index.js';
import { MODES } from '../sim/battle.js';
import { MAPS } from '../world/maps.js';

const KEY = 'thrustline.1';
/** Points flown in one jet to reach each of its five levels, by rank: it is at its best shortly before the next one in its line can be had. */
export const LEVELS = [1, 3, 5.5, 6].map((k) => [0, 900, 2200, 4200, 7000].map((v) => v * k));
export const stepsOf = (id) => LEVELS[AIRCRAFT[id].rank];
/** Until pace 2 everything came sooner: a record from then keeps every aircraft, every level and its share of the way to the next. */
const PACE = 2, WAS = { cost: [0, 2600, 7200, 15000], steps: LEVELS[0] };
function repace(o) {
  for (const id in o.air) { const a = o.air[id], W = WAS.steps, N = stepsOf(id); let l = 0; while (l < 4 && a.xp >= W[l + 1]) l++; a.xp = l === 4 ? Math.round(N[4] + a.xp - W[4]) : Math.floor(N[l] + ((a.xp - W[l]) / (W[l + 1] - W[l])) * (N[l + 1] - N[l])); }
  for (const id in o.prog) { const r = AIRCRAFT[id].rank; if (r) o.prog[id] = Math.floor((o.prog[id] * COST[r]) / WAS.cost[r]); } o.pace = PACE;
}
export const PERKS = [null, null, { t: 'Tougher airframe', d: 'Takes 8% more damage' }, { t: 'Better g-suit', d: 'Stays awake half a g longer' }, { t: 'Armoured tanks', d: 'Takes another 8% more damage' }, { t: 'Crew chief’s best', d: 'A further third of a g' }];
export const SKILLS = [{ v: 0, n: 'Rookie', k: 0.2, pay: 0.8, d: 'Slow to react, poor shots' }, { v: 1, n: 'Regular', k: 0.45, pay: 1, d: 'A fair fight' }, { v: 2, n: 'Veteran', k: 0.7, pay: 1.25, d: 'Good shots who watch their tails' }, { v: 3, n: 'Ace', k: 0.95, pay: 1.55, d: 'Expect to be shot down' }];

/** A fleet that keeps to the rules, whatever was asked for. */
export function sound(n, f) { const D = FLEETS[n], o = f && typeof f === 'object' ? f : {}, given = o.ships && typeof o.ships === 'object' ? o.ships : D.std, ships = {}; let left = FLEET_MAX; for (const id of D.ships) { const c = Math.max(0, Math.min(CLASS_MAX, Math.floor(Number(given[id])) || 0)), k = costOf({ [id]: 1 }); ships[id] = Math.min(c, Math.floor(left / k)); left -= ships[id] * k; } return { carrier: D.carriers.includes(o.carrier) ? o.carrier : D.carriers[0], ships, form: FORMS[o.form] ? o.form : 'ring' }; }
const fresh = () => ({ v: 1, pace: PACE, at: 0, era: 0, page: 'war', nation: 'us', jet: { us: 'f5e', ru: 'mig23ml', eu: 'miragef1' }, own: ['f5e', 'mig23ml', 'miragef1'], prog: {}, bank: { us: 0, ru: 0, eu: 0 }, next: { us: 'f15a', ru: 'mig29', eu: 'mirage2000' }, air: {}, feats: {}, total: { battles: 0, wins: 0, kills: 0, ground: 0, deaths: 0, time: 0 }, seen: {}, sortie: { mode: 'battle', map: 'skarnvik', when: 'evening', enemy: 'ru', skill: 1, size: 8, start: 'air', launch: 'deck', foe: null, guns: false }, fleet: Object.fromEntries(Object.keys(NATIONS).map((n) => [n, sound(n)])), deck: {}, raid: {}, camp: null, campEra: 0, set: { quality: 'auto', res: 'auto', wear: 1, units: 'metric', sens: 1, invert: false, shake: 1, strain: true, slowmo: true, voice: true, chatter: true, vol: { all: 0.8, engine: 0.8, fx: 1, music: 0.6 }, keys: {}, side: 'right', landing: 'guide', help: 2, trigger: 'touch', ride: 'key', fps: false } });

const known = (id) => !!AIRCRAFT[id];
const AIR = { xp: 0, load: 0, raid: 0, scheme: 0, kills: 0, ground: 0, deaths: 0, sorties: 0 }, obj = (o) => (o && typeof o === 'object' ? o : {});
/** Numbers from b over the defaults in a; anything that is not a sensible number is dropped. */
const nums = (a, b, ok = () => true) => { const o = { ...a }; for (const k in obj(b)) if (Number.isFinite(b[k]) && b[k] >= 0 && ok(k)) o[k] = b[k]; return o; };

/** Accepts anything and returns a usable save. */
export function clean(d) {
  const f = fresh(); if (!d || typeof d !== 'object' || d.v !== 1) return f; const o = { ...f, ...d, jet: { ...f.jet, ...obj(d.jet) }, bank: nums(f.bank, d.bank), next: { ...f.next, ...obj(d.next) }, total: nums(f.total, d.total), sortie: { ...f.sortie, ...obj(d.sortie) }, set: { ...f.set, ...obj(d.set), vol: nums(f.set.vol, d.set?.vol), keys: { ...obj(d.set?.keys) } }, prog: nums({}, d.prog, known), air: Object.fromEntries(Object.entries(obj(d.air)).filter(([id]) => known(id)).map(([id, a]) => [id, nums(AIR, a)])), feats: nums({}, d.feats, (k) => !!FEATS[k]), seen: { ...obj(d.seen) } };
  for (const k of ['at', 'era', 'campEra']) if (!Number.isFinite(o[k])) o[k] = 0; o.page = d.page === 'camp' ? 'camp' : 'war'; o.camp = cleanCamp(d.camp); if (o.camp && o.camp.era < o.campEra) o.camp = null; o.own = [...new Set([...f.own, ...(Array.isArray(d.own) ? d.own.filter(known) : [])])]; if (!NATIONS[o.nation]) o.nation = 'us'; if (!NATIONS[o.sortie.enemy] || (o.sortie.enemy === o.nation && o.sortie.mode !== 'duel')) o.sortie.enemy = o.nation === 'ru' ? 'us' : 'ru'; for (const n in NATIONS) { if (!o.own.includes(o.jet[n]) || AIRCRAFT[o.jet[n]].nation !== n) o.jet[n] = NATIONS[n].start; if (o.next[n] && (!known(o.next[n]) || o.own.includes(o.next[n]))) o.next[n] = null; } for (const id of o.own) delete o.prog[id]; if (!(d.pace >= PACE)) repace(o); o.fleet = Object.fromEntries(Object.keys(NATIONS).map((n) => [n, sound(n, obj(d.fleet)[n])])); o.deck = Object.fromEntries(Object.entries(obj(d.deck)).filter(([n, id]) => NATIONS[n] && AIRCRAFT[id]?.cv && AIRCRAFT[id].nation === n)); o.raid = Object.fromEntries(Object.entries(obj(d.raid)).filter(([n, id]) => NATIONS[n] && AIRCRAFT[id]?.nation === n)); if (!MODES[o.sortie.mode] || MODES[o.sortie.mode].camp) o.sortie.mode = f.sortie.mode; if (!MAPS[o.sortie.map]) o.sortie.map = f.sortie.map; for (const [k, l] of [['help', [0, 1, 2]], ['trigger', ['never', 'touch', 'always']], ['ride', ['key', 'auto']]]) if (!l.includes(o.set[k])) o.set[k] = f.set[k]; return o;
}

/** Everything earned, written so that two copies with the same progress read the same. */
export function gains(d) { const o = clean(d), row = (x, ks) => ks.map((k) => x[k]), sorted = (x) => Object.keys(x).filter((k) => x[k]).sort().map((k) => [k, x[k]]); return JSON.stringify([o.era, o.campEra, o.camp ? [o.camp.era, o.camp.n] : 0, [...o.own].sort(), sorted(o.prog), sorted(o.bank), sorted(o.total), sorted(o.feats), Object.keys(o.air).sort().map((id) => [id, ...row(o.air[id], ['xp', 'kills', 'ground', 'deaths', 'sorties'])]).filter((a) => a.slice(1).some(Boolean))]); }
const most = (a, b) => { const r = { ...a }; for (const k in b) r[k] = Math.max(r[k] ?? 0, b[k]); return r; };

/** Of two companies the one that was founded later, or else the one that has done more. One that was given up does not come back. */
function company(m, o) { const era = Math.max(m.campEra ?? 0, o.campEra ?? 0), l = [m.camp, o.camp].filter((c) => c && c.era >= era).sort((x, y) => y.era - x.era || y.n - x.n); return { campEra: era, camp: l[0] ?? null }; }

/** Two records of one player as one: every aircraft either of them has, and the further of the two for each score. If one of them started again from 1975, that one counts. */
function both(m, o) {
  if (o.era !== m.era) return o.era > m.era ? o : m; const air = { ...m.air }; for (const id in o.air) { const a = m.air[id], b = o.air[id]; air[id] = a ? { ...most(a, b), load: a.load, raid: a.raid, scheme: a.scheme } : b; }
  return { ...m, own: [...new Set([...m.own, ...o.own])], prog: most(m.prog, o.prog), bank: most(m.bank, o.bank), total: most(m.total, o.total), feats: most(m.feats, o.feats), seen: { ...o.seen, ...m.seen }, air, ...company(m, o) };
}

export class Save {
  constructor(start) { this.raw = null; this.d = clean(start ?? this.stored()); this.ears = []; this.kept = 'browser'; for (const n in NATIONS) this.course(n); }
  on(fn) { this.ears.push(fn); }
  /** Stores the current state; the page keeps working if the browser refuses. */
  keep() { this.sync(); this.d.at = Date.now(); try { const t = JSON.stringify(this.d); localStorage.setItem(KEY, t); this.raw = t; this.ok = true; } catch { this.ok = false; } for (const f of this.ears) f(this.d); }
  /** The browser's copy, unless it is the one this window read or wrote last. */
  stored() { try { const t = localStorage.getItem(KEY); if (!t || t === this.raw) return null; this.raw = t; return JSON.parse(t); } catch { return null; } }
  /** If another window of the game has saved since, what was flown there counts as well. Changes the record in place, because open pages hold on to its parts. */
  sync() { const o = this.stored(); if (!o) return; const m = this.d, n = clean(both(m, clean(o))); if (gains(n) === gains(m)) return; for (const k of ['era', 'own', 'prog', 'bank', 'next', 'total', 'feats', 'seen', 'air', 'camp', 'campEra']) m[k] = n[k]; Object.assign(m.jet, n.jet); for (const q in NATIONS) this.course(q); }
  /** Takes over everything another window has just saved; true if there was something. */
  reread() { const o = this.stored(), d = o && clean(o); if (!d || d.era < this.d.era) return false; this.d = d; for (const q in NATIONS) this.course(q); return true; }
  /** Joins in what was flown on another device. Answers 2 if progress changed, 1 if only choices did, 0 if nothing. */
  merge(d) {
    const o = clean(JSON.parse(JSON.stringify(d))), m = this.d, was = gains(m); if (o.era < m.era) return 0; const mine = { set: m.set, ...(m.auto ? { auto: m.auto } : {}) };
    let n = { ...(m.at ? both(m, o) : o), ...mine }; // a copy that was never saved has nothing to add
    n = clean(n); const more = gains(n) !== was; if (!more && (m.at || !o.at)) return 0; this.d = n; for (const q in NATIONS) this.course(q); this.keep(); return more ? 2 : 1;
  }
  /** The company of the campaign, or null if there is none. */
  get camp() { const d = this.d.camp; if (!d) return (this.co = null); if (this.co?.d !== d) this.co = new Camp(d, () => this.keep()); return this.co; }
  /** Founds a company. o: { name, e emblem, c colour, diff } */
  found(o = {}) { this.d.camp = newCamp({ seed: Math.floor(Math.random() * 1e9), ...o, era: this.d.campEra }); const c = this.camp; c.keep(); return c; }
  /** Gives the company up, on every device. */
  close() { this.d.campEra = Math.max(this.d.campEra, this.d.camp?.era ?? 0) + 1; this.d.camp = null; this.keep(); }
  reset() { const { set, auto, era, campEra } = this.d; this.d = { ...fresh(), set, era: era + 1, campEra: campEra + 1 }; if (auto) this.d.auto = auto; this.keep(); }

  /** The ships that sail with a country's carrier. */
  fleet(n) { return (this.d.fleet[n] ??= sound(n)); }
  setFleet(n, f) { this.d.fleet[n] = sound(n, f); this.keep(); }

  owns(id) { return this.d.own.includes(id); }
  /** One jet's record: {xp, load, scheme, kills, ground, deaths, sorties}. */
  air(id) { return (this.d.air[id] ??= { ...AIR }); }
  level(id) { const x = this.air(id).xp, N = stepsOf(id); let l = 1; while (l < 5 && x >= N[l]) l++; return l; }
  ups(id) { const l = this.level(id); return { hp: 1 + (l >= 2 ? 0.08 : 0) + (l >= 4 ? 0.08 : 0), g: (l >= 3 ? 0.5 : 0) + (l >= 5 ? 0.35 : 0) }; }
  /** Level needed for a paint scheme: the first is free, and so is going without paint. */
  paintLevel(i, id) { return TYPES[id]?.schemes[i]?.type === 5 ? 1 : ([1, 2, 4][i] ?? 4); }
  canStart(id) { const p = parentOf(id); return !this.owns(id) && (!p || this.owns(p)); }
  cost(id) { return COST[AIRCRAFT[id].rank]; }

  /** Points for the aircraft being researched; anything over is banked for the next one. */
  course(n, id) {
    const d = this.d; if (id !== undefined) d.next[n] = id; if (!d.next[n]) { const c = treeOf(n).filter((q) => this.canStart(q)); d.next[n] = c.sort((a, b) => this.cost(a) - this.cost(b))[0] ?? null; } const got = []; let t = d.next[n];
    if (t && d.bank[n] > 0) { const need = this.cost(t) - (d.prog[t] ?? 0), take = Math.min(need, d.bank[n]); d.prog[t] = (d.prog[t] ?? 0) + take; d.bank[n] -= take; } if (t && (d.prog[t] ?? 0) >= this.cost(t)) { d.own.push(t); delete d.prog[t]; got.push(t); d.next[n] = null; got.push(...this.course(n)); } return got;
  }

  /** Books a finished flight and reports what changed, for the log page. */
  book({ nation, jets, score, win, mode, skill, time, stats, traps = [], ghost = false, feats = {}, wave = 0, run = 0, far = 0 }) {
    this.sync(); const d = this.d, k = SKILLS[skill].pay * (win === 0 ? 1.3 : 1) * (mode === 'free' ? 0.25 : mode === 'school' ? 0.5 : 1), pts = Math.round(score * k), r = { pts, k, jets: [], before: null, got: [], first: Object.keys(feats).filter((q) => !d.feats[q]), best: {} }; for (const q in feats) d.feats[q] = (d.feats[q] ?? 0) + feats[q]; for (const [q, v] of [['wave', wave], ['run', run], ['far', far]]) if (v > (d.total[q] ?? 0)) { r.best[q] = !!d.total[q]; d.total[q] = v; } r.before = d.next[nation] ? { id: d.next[nation], p: d.prog[d.next[nation]] ?? 0 } : null;
    for (const [id, j] of Object.entries(jets)) { const a = this.air(id), l0 = this.level(id), x = Math.round(j.score * k); a.xp += x; a.kills += j.kills; a.ground += j.ground; a.deaths += j.deaths; a.sorties += j.sorties; const l1 = this.level(id); r.jets.push({ id, x, l0, l1, news: l1 > l0 ? this.news(id, l0, l1) : [] }); } d.bank[nation] += pts; r.got = this.course(nation); const t = d.total; t.traps = (t.traps ?? 0) + traps.length; if (mode === 'stealth' && win === 0) t.raids = (t.raids ?? 0) + 1; if (ghost) t.ghost = (t.ghost ?? 0) + 1; t.perfect = (t.perfect ?? 0) + traps.filter((q) => q.pts >= 86).length; if (mode !== 'free' && mode !== 'school') { t.battles++; if (win === 0) t.wins++; } t.kills += stats.air; t.ground += stats.ground; t.deaths += stats.dead; t.time += time; this.keep(); return r;
  }
  /** What a jet gains between two levels. */
  news(id, a, b) { const o = []; for (let l = a + 1; l <= b; l++) { o.push(PERKS[l].t); for (const L of AIRCRAFT[id].loads) if (L.lvl === l) o.push(`Loadout: ${L.n}`); TYPES[id].schemes.forEach((_, i) => { if (i && this.paintLevel(i, id) === l) o.push('New paint'); }); } return [...new Set(o)]; }
}

/** "4 × AIM-7F, 2 × AIM-9L" from a loadout. */
export function contents(rig) { const m = new Map(); for (const i of [...rig.groups.flatMap((g) => g.items), ...rig.fixed]) m.set(i.w.id, (m.get(i.w.id) ?? 0) + 1); return [...m].map(([id, n]) => ({ n, w: WEAPONS[id] })); }
