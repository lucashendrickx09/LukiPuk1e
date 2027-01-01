// What everything costs, what the buildings do and how the campaign counts. Only
// tables and small sums: camp.js uses them, the screens show them.
import { AIRCRAFT } from '../data/aircraft.js';
import { WEAPONS } from '../data/weapons.js';
import { clamp } from '../lib/util.js';

/** [region from which the broker finds one, price in crowns] */
export const MARKET = {
  f5e: [0, 16000], mig23ml: [0, 18000], miragef1: [0, 20000], su25: [0, 25000], superetendard: [0, 28000], a10a: [0, 31000], seaharrier: [0, 34000],
  mig29: [1, 48000], tornado: [1, 54000], mirage2000: [1, 60000],
  f16c: [2, 72000], mig31: [2, 80000], f15a: [2, 82000], mirage4p: [2, 95000],
  f14d: [3, 85000], su27: [3, 90000], gripen: [3, 98000], vulcan: [3, 110000],
  su33: [4, 110000], fa18e: [4, 120000], tu95ms: [4, 180000], b52h: [4, 190000], neuron: [4, 240000],
  su35: [5, 160000], typhoon: [5, 175000], rafale: [5, 180000], f35a: [5, 210000], f35b: [5, 230000],
  b1b: [6, 260000], tu160: [6, 280000], su57: [6, 300000], f22a: [7, 320000], b2a: [7, 480000],
};
/** Aircraft nobody can buy: a loan, or something that exists only as a drawing. */
export const NOT_SOLD = ['pakda'];
export const START = ['f5e', 'mig23ml', 'miragef1'];

/**
 * How hard it is; can be changed at any time. k: added to the skill of everybody on the other side; soft: how much
 * of a hit own aircraft feel; care: how far they hold back against the player, 2 a lot, 0 not at all; up: how many
 * steps harder a mission reads on its card; crowd: how many more fighters turn up in every goal.
 */
export const DIFF = [
  { n: 'Easy', d: 'Their pilots are careless, and your aircraft take a lot of hits.', k: -0.08, soft: 0.4, care: 2, up: -1, pay: 1 },
  { n: 'Normal', d: 'As it was meant. You will lose an aircraft now and then.', k: 0.03, soft: 0.55, care: 1.3, up: 0, pay: 1 },
  { n: 'Hard', d: 'They fly well, there are more of them, and hits hurt. Pays a fifth more.', k: 0.18, soft: 0.8, care: 0.6, up: 1, crowd: 1, pay: 1.2 },
  { n: 'Brutal', d: 'Expert pilots, and many of them, who hold nothing back. One missile can be the end. Pays half as much again.', k: 0.36, soft: 1, care: 0, up: 2, crowd: 2, pay: 1.5 },
];

/** What people say about the company: [stars needed, words]. Every step raises what the Cordon’s losses are worth. */
export const NAME = [[0, 'Nobody has heard of you'], [8, 'Known at the harbour'], [20, 'Reliable'], [36, 'Usually on time'], [56, 'Asked for by name'], [80, 'Worth the money'], [106, 'Booked out'], [130, 'The Ferrymen']];
export const nameOfCompany = (stars) => { let i = 0; while (i < NAME.length - 1 && stars >= NAME[i + 1][0]) i++; return i; };

/** The buildings. cost: for levels 2 to 5; at: the region that has to be open for it; s: what each level gives, in words. */
export const BUILD = {
  hangar: { n: 'Hangars', rows: (l) => [['Aircraft', [4, 6, 8, 11, 15][l - 1]]], d: 'Room for aircraft. What does not fit under a roof is not bought.', cost: [9000, 28000, 65000, 120000], at: [0, 1, 3, 5], v: [4, 6, 8, 11, 15], s: (v) => `Room for ${v} aircraft` },
  brief: { n: 'Briefing room', rows: (l) => [['Wingmen', [2, 3, 4, 5, 6][l - 1]]], d: 'How many pilots can fly with you on one job.', cost: [11000, 34000, 80000, 150000], at: [0, 1, 3, 5], v: [2, 3, 4, 5, 6], s: (v) => `${v} wingmen` },
  shop: { n: 'Workshop', rows: (l) => [['Repairs a day', `${[30, 42, 55, 75, 100][l - 1]}%`], ['Improvements up to', `step ${UP_MAX[l - 1]}`], ['Rebuilding a wreck', `${Math.max(1, 5 - l)} ${l > 3 ? 'day' : 'days'}`]], d: 'How fast Mats puts things back together, and what he dares to improve.', cost: [8000, 24000, 60000, 110000], at: [0, 1, 3, 5], v: [0.3, 0.42, 0.55, 0.75, 1], s: (v, l) => `Repairs ${Math.round(v * 100)}% of an aircraft a day, improvements up to step ${UP_MAX[l - 1]}` },
  arms: { n: 'Armoury', rows: (l) => [['Weapons', ARMS[l - 1]]], d: 'What is allowed under the wings. The first load of every aircraft is always there.', cost: [10000, 30000, 72000, 130000], at: [0, 1, 3, 5], v: [1, 2, 3, 4, 5], s: (v) => ARMS[v - 1] },
  rooms: { n: 'Quarters', rows: (l) => [['Beds', [5, 7, 9, 12, 16][l - 1]], ['Rest in a night', `${REST[l - 1]}%`]], d: 'Beds for pilots. Better beds, better mornings.', cost: [6000, 18000, 45000, 90000], at: [0, 1, 3, 5], v: [5, 7, 9, 12, 16], s: (v, l) => `${v} beds, pilots recover ${REST[l - 1]}% a day` },
  tower: { n: 'Control tower', rows: (l) => [['Help by radio', TOWER[l - 1]], ['Odd jobs on the map', [2, 2, 3, 3, 4][l - 1]], ['Threat a day', `+${PRESS[l - 1]}%`]], d: 'Ines’s empire: who can help you over the radio, and how early the Cordon is noticed.', cost: [9000, 28000, 70000, 130000], at: [0, 1, 3, 5], v: [1, 2, 3, 4, 5], s: (v) => TOWER[v - 1] },
};
export const UP_MAX = [1, 1, 2, 2, 3], REST = [32, 38, 44, 52, 62];
const ARMS = ['Guns, simple missiles, bombs and rockets', 'Laser bombs and guided missiles for the ground', 'Active radar missiles and missiles against ships', 'Glide bombs and heavy guided bombs', 'Cruise missiles and bunker busters'];
const TOWER = ['A ground crew ready and waiting when you land', 'A radar picture of the whole sky', 'Two more fighters when you call', 'A strike from the sea when you call', 'One support point in hand at take-off'];
/** Which calls the tower can answer at each level. */
export const HELP = [['rearm'], ['rearm', 'sweep'], ['rearm', 'sweep', 'flight'], ['rearm', 'sweep', 'flight', 'strike'], ['rearm', 'sweep', 'flight', 'strike']];
/** Pressure that builds up per day: the Cordon finds the field sooner when nobody is listening. */
export const PRESS = [10, 10, 9, 9, 8];

/** Improvements to one aircraft, three steps each. cost: share of its price for each step. */
export const UPS = {
  thr: { n: 'Engine', d: 'more thrust', step: 0.04, f: (n) => `+${n * 4}% thrust` },
  hp: { n: 'Airframe', d: 'takes more hits', step: 0.12, f: (n) => `+${n * 12}% strength` },
  radar: { n: 'Radar', d: 'sees further', step: 0.14, f: (n) => `+${n * 14}% range` },
  cm: { n: 'Decoys', d: 'more flares and chaff', step: 0.25, f: (n) => `+${n * 25}% flares and chaff` },
  gun: { n: 'Gun', d: 'more rounds that hit harder', step: 0.2, f: (n) => `+${n * 20}% rounds, +${n * 8}% damage` },
};
export const upCost = (id, n) => round((MARKET[id]?.[1] ?? 60000) * 0.05 * n, 100);
export const round = (v, to = 50) => Math.round(v / to) * to;

/** Share of the price for repairing an aircraft completely, for building a wreck up again, for its parts, and for a sale. */
export const MEND = 0.07, REBUILD = 0.3, SCRAP = 0.14, SALE = 0.55;
/** An aircraft this strong may fly. */
export const FIT = 0.55;
/** Pay by stars, and for flying a story mission again. */
export const STAR = [0, 0.85, 1, 1.2], AGAIN = 0.35;

/** Armoury level a weapon needs. Nuclear ones are never sold to anybody here. */
export function armsLevel(w) {
  if (w.kt) return 99; if (w.kind === 'aam') return w.k === 'arh' ? 3 : 1; if (w.kind === 'bomb') return w.pen ? 5 : 1; if (w.kind === 'rocket') return 1; if (w.kind === 'gbu') return w.pen ? 5 : w.glide || w.m > 700 ? 4 : 2;
  if (w.kind === 'agm') return w.sea ? 3 : w.pen || w.max > 60 ? 5 : 2; return 1;
}
/** What the armoury has to be for load i of aircraft id. The first load always works. */
export function loadLevel(id, i) { const L = AIRCRAFT[id].loads[i], W = L.it.map(([w]) => WEAPONS[w]), hit = W.filter((w) => !['aam', 'tank', 'pod'].includes(w.kind)); let n = 1; for (const w of hit.length ? hit : W) n = Math.max(n, armsLevel(w)); return i === 0 && n < 99 ? 1 : n; }
const has = (L, f) => L.it.some(([w]) => f(WEAPONS[w]));
/** Loads for a kind of work, best first: with an armoury of level a. */
export function loadsFor(id, kit, a) {
  const S = AIRCRAFT[id]; return S.loads.map((L, i) => { if (loadLevel(id, i) > a) return null; let v = -i * 0.01; const n = (f) => L.it.reduce((s, [w, q]) => s + (f(WEAPONS[w]) ? (Array.isArray(q) ? q.length : 1) : 0), 0); const air = n((w) => w.kind === 'aam'), rad = n((w) => w.kind === 'aam' && w.k !== 'ir'), land = has(L, (w) => ['bomb', 'gbu', 'rocket'].includes(w.kind) || (w.kind === 'agm' && !w.sea)), wise = has(L, (w) => ['gbu', 'agm'].includes(w.kind) && !w.sea), sea = has(L, (w) => w.sea);
    if (kit === 'ground') { if (!land) return null; v += (wise ? 2 : 1) + (S.ground ? 1 : 0) + Math.min(air, 2) * 0.2; } else if (kit === 'sea') { if (!sea && !land) return null; v += (sea ? 3 : 0.5) + Math.min(air, 2) * 0.2; } else { if (!air) return null; v += air * 0.3 + rad * 0.35 - (land || sea ? 1 : 0); } return { i, v, sea, land }; }).filter(Boolean).sort((x, y) => y.v - x.v);
}
/** The loads that are made for a kind of work, not only good enough for it. */
export function meant(id, kit, a) { const l = loadsFor(id, kit === 'covert' ? 'ground' : kit, a), own = l.filter((q) => (kit === 'ground' || kit === 'covert' ? q.land : kit === 'sea' ? q.sea : !q.land && !q.sea)); return new Set((own.length ? own : l).map((q) => q.i)); }
/** How well an aircraft is made for a kind of work: 0 not at all, 1 if need be, 2 well, 3 just right. */
export function suits(id, kit, a, naval) {
  const S = AIRCRAFT[id], l = loadsFor(id, kit === 'covert' ? 'ground' : kit, a); if (kit === 'covert') return S.rcs < 0.05 && l.length ? 3 : 0; if (!l.length) return 0; let v = 1;
  if (kit === 'air') v = S.ground ? 0 : S.vsl > 1.05 ? 3 : 2; else if (kit === 'low') v = S.ground ? (S.vsl > 0.7 && !S.uav ? 1 : 0) : S.vsl > 1.1 ? 3 : 2; else if (kit === 'sea') v = l[0].sea ? 3 : 1; else v = S.ground ? 3 : l[0].v > 2 ? 3 : 2;
  if (naval && !S.cv) v = Math.min(v, 1); return v;
}
export const SUIT = ['Not for this', 'If need be', 'Good', 'Just right'];
/** A pilot’s skill in ten steps, as shown. */
export const grade = (k) => clamp(Math.round((k - 0.3) / 0.062), 1, 10);
/** What a pilot costs per flight: a share of the pay of the region. */
export const fee = (k, pay) => round(pay * 0.035 * (0.4 + k), 10);
