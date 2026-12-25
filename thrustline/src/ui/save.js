// Everything that is remembered between visits, and the rules of progression.
import { AIRCRAFT, COST, NATIONS, parentOf, treeOf } from '../data/aircraft.js';
import { WEAPONS } from '../data/weapons.js';

const KEY = 'thrustline.1';
/** Points flown in one jet to reach each of its five levels. */
export const LEVELS = [0, 900, 2200, 4200, 7000];
export const PERKS = [null, null, { t: 'Tougher airframe', d: 'Takes 8% more damage' }, { t: 'Better g-suit', d: 'Stays awake half a g longer' }, { t: 'Armoured tanks', d: 'Takes another 8% more damage' }, { t: 'Crew chief’s best', d: 'A further third of a g' }];
export const SKILLS = [{ v: 0, n: 'Rookie', k: 0.2, pay: 0.8, d: 'Slow to react, poor shots' }, { v: 1, n: 'Regular', k: 0.45, pay: 1, d: 'A fair fight' }, { v: 2, n: 'Veteran', k: 0.7, pay: 1.25, d: 'Good shots who watch their tails' }, { v: 3, n: 'Ace', k: 0.95, pay: 1.55, d: 'Expect to be shot down' }];

const fresh = () => ({ v: 1, at: 0, nation: 'us', jet: { us: 'f5e', ru: 'mig23ml', eu: 'miragef1' }, own: ['f5e', 'mig23ml', 'miragef1'], prog: {}, bank: { us: 0, ru: 0, eu: 0 }, next: { us: 'f15a', ru: 'mig29', eu: 'mirage2000' }, air: {}, total: { battles: 0, wins: 0, kills: 0, ground: 0, deaths: 0, time: 0 }, seen: {}, sortie: { mode: 'battle', map: 'skarnvik', when: 'evening', enemy: 'ru', skill: 1, size: 8, start: 'air', foe: null, guns: false }, set: { quality: 'auto', units: 'metric', sens: 1, invert: false, shake: 1, strain: true, voice: true, vol: { all: 0.8, engine: 0.8, fx: 1, music: 0.6 }, keys: {}, side: 'right', fps: false } });

const known = (id) => !!AIRCRAFT[id];
/** Accepts anything and returns a usable save. */
export function clean(d) {
  const f = fresh(); if (!d || typeof d !== 'object' || d.v !== 1) return f; const o = { ...f, ...d, jet: { ...f.jet, ...d.jet }, bank: { ...f.bank, ...d.bank }, next: { ...f.next, ...d.next }, total: { ...f.total, ...d.total }, sortie: { ...f.sortie, ...d.sortie }, set: { ...f.set, ...d.set, vol: { ...f.set.vol, ...d.set?.vol }, keys: { ...d.set?.keys } }, prog: { ...d.prog }, air: { ...d.air }, seen: { ...d.seen } };
  o.own = [...new Set([...f.own, ...(Array.isArray(d.own) ? d.own.filter(known) : [])])]; if (!NATIONS[o.nation]) o.nation = 'us'; if (!NATIONS[o.sortie.enemy] || (o.sortie.enemy === o.nation && o.sortie.mode !== 'duel')) o.sortie.enemy = o.nation === 'ru' ? 'us' : 'ru'; for (const n in NATIONS) { if (!o.own.includes(o.jet[n]) || AIRCRAFT[o.jet[n]].nation !== n) o.jet[n] = NATIONS[n].start; if (o.next[n] && (!known(o.next[n]) || o.own.includes(o.next[n]))) o.next[n] = null; } return o;
}

export class Save {
  constructor(start) { let d = start; if (!d) try { d = JSON.parse(localStorage.getItem(KEY)); } catch { d = null; } this.d = clean(d); this.ears = []; for (const n in NATIONS) this.course(n); }
  on(fn) { this.ears.push(fn); }
  /** Stores the current state; the page keeps working if the browser refuses. */
  keep() { this.d.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(this.d)); this.ok = true; } catch { this.ok = false; } for (const f of this.ears) f(this.d); }
  /** Takes a copy from another device if more has been flown there. */
  merge(d) { const o = clean(d), w = (x) => x.total.battles * 10 + x.own.length * 100 + Object.values(x.air).reduce((a, b) => a + (b.xp ?? 0), 0); if (w(o) <= w(this.d)) return false; o.set = this.d.at > o.at ? this.d.set : o.set; this.d = o; this.keep(); return true; }
  reset() { const s = this.d.set; this.d = fresh(); this.d.set = s; this.keep(); }

  owns(id) { return this.d.own.includes(id); }
  /** One jet's record: {xp, load, scheme, kills, ground, deaths, sorties}. */
  air(id) { return (this.d.air[id] ??= { xp: 0, load: 0, scheme: 0, kills: 0, ground: 0, deaths: 0, sorties: 0 }); }
  level(id) { const x = this.air(id).xp; let l = 1; while (l < 5 && x >= LEVELS[l]) l++; return l; }
  ups(id) { const l = this.level(id); return { hp: 1 + (l >= 2 ? 0.08 : 0) + (l >= 4 ? 0.08 : 0), g: (l >= 3 ? 0.5 : 0) + (l >= 5 ? 0.35 : 0) }; }
  /** Level needed for a paint scheme: the first is free. */
  paintLevel(i) { return [1, 2, 4][i] ?? 4; }
  canStart(id) { const p = parentOf(id); return !this.owns(id) && (!p || this.owns(p)); }
  cost(id) { return COST[AIRCRAFT[id].rank]; }

  /** Points for the aircraft being researched; anything over is banked for the next one. */
  course(n, id) {
    const d = this.d; if (id !== undefined) d.next[n] = id; if (!d.next[n]) { const c = treeOf(n).filter((q) => this.canStart(q)); d.next[n] = c.sort((a, b) => this.cost(a) - this.cost(b))[0] ?? null; } const got = []; let t = d.next[n];
    if (t && d.bank[n] > 0) { const need = this.cost(t) - (d.prog[t] ?? 0), take = Math.min(need, d.bank[n]); d.prog[t] = (d.prog[t] ?? 0) + take; d.bank[n] -= take; } if (t && (d.prog[t] ?? 0) >= this.cost(t)) { d.own.push(t); delete d.prog[t]; got.push(t); d.next[n] = null; got.push(...this.course(n)); } return got;
  }

  /** Books a finished flight and reports what changed, for the log page. */
  book({ nation, jets, score, win, mode, skill, time, stats }) {
    const d = this.d, k = SKILLS[skill].pay * (win === 0 ? 1.3 : 1) * (mode === 'free' ? 0.25 : 1), pts = Math.round(score * k), r = { pts, k, jets: [], before: null, got: [] }; r.before = d.next[nation] ? { id: d.next[nation], p: d.prog[d.next[nation]] ?? 0 } : null;
    for (const [id, j] of Object.entries(jets)) { const a = this.air(id), l0 = this.level(id), x = Math.round(j.score * k); a.xp += x; a.kills += j.kills; a.ground += j.ground; a.deaths += j.deaths; a.sorties += j.sorties; const l1 = this.level(id); r.jets.push({ id, x, l0, l1, news: l1 > l0 ? this.news(id, l0, l1) : [] }); } d.bank[nation] += pts; r.got = this.course(nation); const t = d.total; if (mode !== 'free') { t.battles++; if (win === 0) t.wins++; } t.kills += stats.air; t.ground += stats.ground; t.deaths += stats.dead; t.time += time; this.keep(); return r;
  }
  /** What a jet gains between two levels. */
  news(id, a, b) { const o = []; for (let l = a + 1; l <= b; l++) { o.push(PERKS[l].t); for (const L of AIRCRAFT[id].loads) if (L.lvl === l) o.push(`Loadout: ${L.n}`); for (let i = 1; i < 3; i++) if (this.paintLevel(i) === l) o.push('New paint'); } return [...new Set(o)]; }
}

/** "4 × AIM-7F, 2 × AIM-9L" from a loadout. */
export function contents(rig) { const m = new Map(); for (const i of [...rig.groups.flatMap((g) => g.items), ...rig.fixed]) m.set(i.w.id, (m.get(i.w.id) ?? 0) + 1); return [...m].map(([id, n]) => ({ n, w: WEAPONS[id] })); }
