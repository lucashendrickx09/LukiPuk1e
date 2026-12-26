// Warships: real classes with their published sizes, and the flight decks of
// the carriers in ship coordinates: x to starboard, z towards the stern, metres.
import { DEG } from '../lib/util.js';

/** A flight deck. xr/xl: right and left edge as [z, x]; land: the angled strip from the stern (a: degrees to port, wires: distance from the stern end);
 *  cats: [x0, z0, x1, z1]; runs: start points for a rolling take-off; spots: vertical landing circles; ramp: ski-jump; isl: islands and other things to hit [x0, z0, x1, z1, top]. */
export const DECKS = {
  cvn: { L: 332.8, y: 19.8, num: '84', mark: ['84', 2, -134, 19], xr: [[-166.4, 13], [-163, 17.5], [-150, 20], [-118, 23], [-98, 30], [-90, 34.5], [-74, 36], [122, 36], [128, 33], [150, 30], [163, 26], [166.4, 21]], xl: [[-166.4, -13], [-163, -17.5], [-150, -19.5], [-96, -20], [-68, -23], [-61, -36], [-52, -40.8], [94, -40.8], [114, -37], [140, -31], [160, -27], [166.4, -22]],
    land: { x: 3, z: 164, a: 9.05, len: 225, w: 12.5, wires: [52, 64, 76, 88] }, cats: [[13.5, -60, 10.5, -153], [-6.5, -60, -7.5, -153], [-17.5, 34, -30, -57], [-31, 30, -37, -57]], runs: [[8, 60, 0]], spots: [[-14, 40], [-20, 0], [-8, 80]], lifts: [[20, -74, 36, -52], [20, -20, 36, 2], [20, 62, 36, 84], [-40.8, 82, -24, 104]], isl: [[26, 14, 34.5, 45, 46]], ols: [-39, 46], park: [[29, -40, -62], [29, -30, -62], [27.5, 96, -118], [27, 108, -118], [25.5, 120, -118], [23.5, 132, -118], [21, 145, -118], [-33, 118, 62], [27, 52, -90]] },
  lha: { L: 257.3, y: 19.4, num: '14', mark: ['14', 9, -116, 9], xr: [[-128.6, 12], [-125, 15.5], [-118, 16.2], [60, 16.2], [61.5, 27], [77, 27], [78.5, 16.2], [128.6, 16.2]], xl: [[-128.6, -12], [-125, -15.5], [-118, -16.2], [-2, -16.2], [-0.5, -27], [15, -27], [16.5, -16.2], [128.6, -16.2]],
    runs: [[-7, 74, 0], [-7, 40, 0]], spots: [-104, -80, -56, -32, -8, 16, 40, 64, 88].map((z) => [-7, z]), lifts: [[16.2, 61.5, 27, 77], [-27, -0.5, -16.2, 15]], isl: [[7.6, -36, 15.6, 26, 47]], ols: [-15.5, 70], park: [[10.8, 38, -140], [10.8, 52, -140], [10.8, 88, -140], [10.8, 102, -140], [10.8, 116, -140], [10.5, -52, -140], [10.5, -68, -140]] },
  kuz: { L: 305, y: 16.6, num: '071', ramp: { z0: -99, z1: -152.5, deg: 14 }, xr: [[-152.5, 9], [-149, 13], [-120, 15.5], [-100, 17.5], [-72, 23], [-58, 34.5], [112, 34.5], [126, 30], [146, 24], [152.5, 18]], xl: [[-152.5, -9], [-149, -13], [-120, -16], [-90, -18.5], [-62, -23], [-44, -37.5], [100, -37.5], [120, -33], [146, -25], [152.5, -18]],
    land: { x: 3, z: 150, a: 7, len: 190, w: 12.5, wires: [46, 58, 70, 82] }, runs: [[9.5, -44, -2.5], [-9.5, -44, 2.5], [-15, 44, 3.5]], spots: [[-14, 30], [-20, -8], [-8, 74]], lifts: [[20, -55, 34.5, -39], [20, 52, 34.5, 68]], isl: [[21.5, -18, 32.5, 38, 49]], ols: [-36, 40], park: [[27, 84, -118], [26.5, 98, -118], [25, 112, -118], [22, 126, -118], [19, 139, -118], [27, 46, -90], [28, -28, -70]] },
  cdg: { L: 261.5, y: 17, num: 'R97', xr: [[-130.7, 11], [-127, 14.5], [-95, 17], [-70, 24], [-58, 29], [97, 29], [112, 25], [126, 21], [130.7, 17]], xl: [[-130.7, -11], [-127, -14.5], [-72, -18], [-56, -22], [-43, -35.4], [80, -35.4], [100, -31], [125, -24], [130.7, -18]],
    land: { x: 4, z: 128, a: 8.5, len: 172, w: 12, wires: [46, 58, 70] }, cats: [[-2, -44, -5.5, -119], [-15.5, 34, -26.5, -39]], runs: [[2, 60, 0]], spots: [[-13, 30], [-8, 64]], lifts: [[16.5, 2, 29, 21], [16.5, 27, 29, 46]], isl: [[17.5, -50, 27.5, -10, 46]], ols: [-34, 34], park: [[22.5, 58, -118], [22.5, 71, -118], [21, 84, -118], [19.5, 98, -118], [17, 112, -118], [-28, 92, 62]] },
  qe: { L: 284, y: 18, num: 'R12', mark: ['Q', 12, -110, 11], ramp: { z0: -92, z1: -142, deg: 13, x0: -24.5, x1: -2.5 }, xr: [[-142, 13], [-138, 18], [-118, 26], [-100, 34], [128, 34], [138, 30], [142, 24]], xl: [[-142, -24.5], [-138, -26.5], [-120, -32], [-102, -39], [130, -39], [138, -34], [142, -28]],
    runs: [[-13.5, 44, 0], [-13.5, 10, 0]], spots: [-60, -28, 4, 36, 68, 100].map((z) => [-13.5, z]).concat([[15, 112]]), lifts: [[21.5, -30, 34, -12], [21.5, 52, 34, 70]], isl: [[21.5, -68, 31.5, -40, 45], [21.5, 14, 31.5, 44, 46]], ols: [-37, 60], park: [[27, -80, -140], [26, 0, -140], [27, 82, -140], [27, 98, -140], [-32, 40, 130], [-32, 56, 130], [-32, 72, 130], [-32, 88, 130]] },
  inv: { L: 209.1, y: 13.8, num: 'R03', mark: ['N', 5, -84, 8], ramp: { z0: -66, z1: -104.5, deg: 12, x0: -15.5, x1: -2.5 }, xr: [[-104.5, 7], [-100, 10.5], [-60, 13.5], [-50, 17.5], [80, 17.5], [95, 15], [104.5, 12]], xl: [[-104.5, -15.5], [-100, -16.5], [-60, -18.5], [90, -18.5], [104.5, -15]],
    runs: [[-9, 52, 0], [-9, 20, 0]], spots: [-38, -14, 10, 34, 58, 82].map((z) => [-9, z]), lifts: [[-3, -28, 6, -14], [-3, 44, 6, 58]], isl: [[7.5, -36, 16.5, 36, 39]], ols: [-17.5, 50], park: [[11.5, 46, -140], [11.5, 58, -140], [11.5, 70, -140], [11, 82, -140], [9, 94, -140]] },
};
/** x of one deck edge at z; NaN beyond the bow or the stern. */
export function edgeAt(l, z) { if (z < l[0][0] || z > l[l.length - 1][0]) return NaN; let i = 1; while (z > l[i][0]) i++; const [a, x0] = l[i - 1], [b, x1] = l[i]; return x0 + ((x1 - x0) * (z - a)) / (b - a || 1); }
/** Height of the ski-jump above the flat deck. */
export function rampAt(D, x, z) { const r = D.ramp; if (!r || z >= r.z0 || (r.x0 != null && (x < r.x0 || x > r.x1))) return 0; const R = (r.z0 - r.z1) / Math.sin(r.deg * DEG), s = Math.min(1, (r.z0 - z) / R); return R * (1 - Math.sqrt(1 - s * s)); }
export function rampSlope(D, x, z) { const r = D.ramp; if (!r || z >= r.z0 || (r.x0 != null && (x < r.x0 || x > r.x1))) return 0; const R = (r.z0 - r.z1) / Math.sin(r.deg * DEG), s = Math.min(0.9, (r.z0 - z) / R); return s / Math.sqrt(1 - s * s); }
/** Height of the deck above the water at a point in ship coordinates, or NaN off the deck. */
export function deckY(D, x, z) { const r = edgeAt(D.xr, z); return x <= r && x >= edgeAt(D.xl, z) ? D.y + rampAt(D, x, z) : NaN; }
/** A point s metres up the angled landing strip from its stern end: [x, z]. */
export const strip = (D, s) => { const l = D.land, a = l.a * DEG; return [l.x - Math.sin(a) * s, l.z - Math.cos(a) * s]; };

// aa/reach/burst: guns against aircraft; ciws: close-in mounts that also shoot at missiles; sam: missiles; asm: anti-ship missiles [id, how many]; cost: points in the fleet screen
const S = (o) => ({ ship: 1, war: 1, radar: 1, size: o.L * 0.46, speed: 13, ...o });
export const SHIPS = {
  cvn: S({ name: 'Nimitz-class carrier', short: 'Nimitz', nation: 'us', role: 'carrier', year: 1975, L: 332.8, W: 60, H: 21, hp: 7600, pts: 2400, cost: 0, deck: 'cvn', aa: 'aa30', reach: 2200, burst: 40, ciws: 3, sam: 'gess', mag: 4, reload: 26, sreach: 11000 }),
  lha: S({ name: 'America-class assault ship', short: 'America', nation: 'us', role: 'carrier', year: 2014, L: 257.3, W: 33, H: 21, hp: 5200, pts: 1800, cost: 0, deck: 'lha', aa: 'aa30', reach: 2200, burst: 40, ciws: 2, sam: 'gess', mag: 4, reload: 30, sreach: 11000 }),
  tico: S({ name: 'Ticonderoga-class cruiser', short: 'Ticonderoga', nation: 'us', role: 'cruiser', year: 1983, L: 172.8, W: 16.8, H: 17, hp: 2100, pts: 760, cost: 5, aa: 'aa30', reach: 2200, burst: 40, ciws: 2, sam: 'gsm2', mag: 4, reload: 22, sreach: 26000, asm: ['agm84', 8] }),
  burke: S({ name: 'Arleigh Burke-class destroyer', short: 'Arleigh Burke', nation: 'us', role: 'destroyer', year: 1991, L: 155.3, W: 20.4, H: 16, hp: 1750, pts: 620, cost: 4, aa: 'aa30', reach: 2200, burst: 40, ciws: 1, sam: 'gsm2', mag: 3, reload: 26, sreach: 24000, asm: ['agm84', 8] }),
  perry: S({ name: 'Oliver Hazard Perry-class frigate', short: 'Perry', nation: 'us', role: 'frigate', year: 1977, L: 138.1, W: 13.7, H: 14, hp: 1150, pts: 420, cost: 2, aa: 'aa30', reach: 2200, burst: 40, ciws: 1, sam: 'gsea', mag: 2, reload: 40, sreach: 13500, asm: ['agm84', 4] }),
  losang: S({ name: 'Los Angeles-class submarine', short: 'Los Angeles', nation: 'us', role: 'submarine', year: 1976, L: 110.3, W: 10, H: 6, hp: 520, pts: 520, cost: 3, war: 0, radar: 0, sub: 1 }),
  supply: S({ name: 'Supply-class support ship', short: 'Supply', nation: 'us', role: 'support', year: 1994, L: 229.9, W: 32.6, H: 18, hp: 1900, pts: 480, cost: 1, war: 0, aa: 'aa30', reach: 2200, burst: 40, ciws: 1, boom: 45 }),
  kuz: S({ name: 'Admiral Kuznetsov-class carrier', short: 'Kuznetsov', nation: 'ru', role: 'carrier', year: 1991, L: 305, W: 55, H: 20, hp: 7000, pts: 2300, cost: 0, deck: 'kuz', aa: 'aa30', reach: 2600, burst: 46, ciws: 4, sam: 'gkin', mag: 6, reload: 22, sreach: 11500, asm: ['p700', 6] }),
  kirov: S({ name: 'Kirov-class battlecruiser', short: 'Kirov', nation: 'ru', role: 'cruiser', year: 1980, L: 252, W: 28.5, H: 21, hp: 3300, pts: 1100, cost: 8, aa: 'aa30', reach: 2600, burst: 46, ciws: 3, sam: 'gfort', mag: 5, reload: 22, sreach: 30000, asm: ['p700', 10] }),
  slava: S({ name: 'Slava-class cruiser', short: 'Slava', nation: 'ru', role: 'cruiser', year: 1982, L: 186.4, W: 20.8, H: 18, hp: 2200, pts: 800, cost: 6, aa: 'aa30', reach: 2600, burst: 46, ciws: 3, sam: 'gfort', mag: 4, reload: 24, sreach: 28000, asm: ['p700', 8] }),
  sovr: S({ name: 'Sovremenny-class destroyer', short: 'Sovremenny', nation: 'ru', role: 'destroyer', year: 1980, L: 156.4, W: 17.3, H: 16, hp: 1650, pts: 600, cost: 4, aa: 'aa57', reach: 4800, burst: 8, ciws: 2, sam: 'gsea', mag: 3, reload: 30, sreach: 15000, asm: ['p270', 8] }),
  udaloy: S({ name: 'Udaloy-class destroyer', short: 'Udaloy', nation: 'ru', role: 'destroyer', year: 1980, L: 163.5, W: 19.3, H: 16, hp: 1650, pts: 580, cost: 3, aa: 'aa57', reach: 4800, burst: 8, ciws: 2, sam: 'gkin', mag: 6, reload: 26, sreach: 11500 }),
  oscar: S({ name: 'Antey-class submarine', short: 'Antey', nation: 'ru', role: 'submarine', year: 1986, L: 154, W: 18.2, H: 9, hp: 700, pts: 600, cost: 4, war: 0, radar: 0, sub: 1 }),
  chilikin: S({ name: 'Boris Chilikin-class oiler', short: 'Chilikin', nation: 'ru', role: 'support', year: 1975, L: 162.3, W: 21.4, H: 16, hp: 1300, pts: 420, cost: 1, war: 0, radar: 0, boom: 45 }),
  cdg: S({ name: 'Charles de Gaulle-class carrier', short: 'Charles de Gaulle', nation: 'eu', role: 'carrier', year: 2001, L: 261.5, W: 48, H: 20, hp: 6200, pts: 2200, cost: 0, deck: 'cdg', aa: 'aa30', reach: 2200, burst: 30, ciws: 2, sam: 'gaster', mag: 5, reload: 20, sreach: 20000 }),
  qe: S({ name: 'Queen Elizabeth-class carrier', short: 'Queen Elizabeth', nation: 'eu', role: 'carrier', year: 2017, L: 284, W: 52, H: 20, hp: 6600, pts: 2200, cost: 0, deck: 'qe', aa: 'aa30', reach: 2200, burst: 40, ciws: 3 }),
  inv: S({ name: 'Invincible-class carrier', short: 'Invincible', nation: 'eu', role: 'carrier', year: 1980, L: 209.1, W: 30, H: 16, hp: 4400, pts: 1700, cost: 0, deck: 'inv', aa: 'aa30', reach: 2200, burst: 40, ciws: 3 }),
  t45: S({ name: 'Daring-class destroyer', short: 'Type 45', nation: 'eu', role: 'destroyer', year: 2009, L: 152.4, W: 21.2, H: 18, hp: 1750, pts: 660, cost: 5, aa: 'aa30', reach: 2200, burst: 40, ciws: 2, sam: 'gaster', mag: 4, reload: 20, sreach: 28000, asm: ['agm84', 8] }),
  horizon: S({ name: 'Horizon-class destroyer', short: 'Horizon', nation: 'eu', role: 'destroyer', year: 2008, L: 152.9, W: 20.3, H: 17, hp: 1750, pts: 640, cost: 5, aa: 'aa76', reach: 5200, burst: 6, ciws: 1, sam: 'gaster', mag: 4, reload: 22, sreach: 27000, asm: ['am39', 8] }),
  fremm: S({ name: 'FREMM-class frigate', short: 'FREMM', nation: 'eu', role: 'frigate', year: 2012, L: 142.2, W: 20, H: 16, hp: 1450, pts: 540, cost: 3, aa: 'aa76', reach: 5200, burst: 6, ciws: 1, sam: 'gaster', mag: 3, reload: 28, sreach: 18000, asm: ['am39', 8] }),
  rubis: S({ name: 'Rubis-class submarine', short: 'Rubis', nation: 'eu', role: 'submarine', year: 1983, L: 73.6, W: 7.6, H: 5, hp: 420, pts: 480, cost: 3, war: 0, radar: 0, sub: 1 }),
  durance: S({ name: 'Durance-class support ship', short: 'Durance', nation: 'eu', role: 'support', year: 1976, L: 157.2, W: 21.2, H: 16, hp: 1300, pts: 420, cost: 1, war: 0, aa: 'aa30', reach: 1800, burst: 20, boom: 45 }),
};
/** What each side sends out by itself: carriers it can choose from, then escorts and how many. The player can change the escorts. */
export const FLEETS = {
  us: { carriers: ['cvn', 'lha'], ships: ['tico', 'burke', 'perry', 'losang', 'supply'], std: { tico: 1, burke: 3, perry: 1, losang: 1, supply: 1 } },
  ru: { carriers: ['kuz'], ships: ['kirov', 'slava', 'sovr', 'udaloy', 'oscar', 'chilikin'], std: { kirov: 1, slava: 0, sovr: 1, udaloy: 2, oscar: 0, chilikin: 1 } },
  eu: { carriers: ['cdg', 'qe', 'inv'], ships: ['t45', 'horizon', 'fremm', 'rubis', 'durance'], std: { t45: 1, horizon: 1, fremm: 2, rubis: 1, durance: 1 } },
};
/** Points a fleet may cost and how many of one class it may hold. */
export const FLEET_MAX = 26, CLASS_MAX = 6;
export const costOf = (l) => Object.entries(l).reduce((t, [k, n]) => t + (SHIPS[k]?.cost ?? 0) * n, 0);
/** Ways to sail: place of the i-th of n escorts round the carrier, [x, z] with the bow towards -z. */
export const FORMS = {
  ring: { name: 'Ring', text: 'Escorts all round. Good against attacks from any side.', at: (i, n) => { const a = ((i + 0.5) / n) * Math.PI * 2, r = 1500 + (i % 2) * 450; return [Math.sin(a) * r, -Math.cos(a) * r]; } },
  wedge: { name: 'Wedge', text: 'Escorts ahead in a V, towards the enemy.', at: (i) => { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2) + 1; return [s * k * 780, -2100 + k * 640]; } },
  column: { name: 'Column', text: 'One line behind the leader. Narrow, and easy to find your way home along.', at: (i) => { const k = i % 2 ? Math.floor(i / 2) + 1 : -Math.floor(i / 2) - 1; return [0, k * 1050]; } },
  wall: { name: 'Wall', text: 'Escorts side by side in front. Strong where it faces, thin at the back.', at: (i, n) => [(i - (n - 1) / 2) * 900, -1500 + Math.abs(i - (n - 1) / 2) * 120] },
};
/** The carrier an aircraft flies from. */
export const carrierFor = (spec, pick) => { const F = FLEETS[spec.nation].carriers; const ok = spec.nation === 'us' ? (spec.cv === 'stovl' ? ['lha', 'cvn'] : ['cvn']) : spec.nation === 'ru' ? ['kuz'] : spec.vtol ? ['inv', 'qe'] : ['cdg']; return ok.includes(pick) ? pick : ok.find((k) => F.includes(k)); };
