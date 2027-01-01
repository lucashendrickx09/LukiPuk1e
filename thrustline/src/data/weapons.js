// Weapons. Figures are rounded from public sources, then simplified.
//
// Missiles: m mass kg, mp propellant kg, tb burn seconds (or [boost, sustain]
// with share), d diameter m, L length m, g turn limit, wh warhead kg,
// life seconds, cd drag factor.
// Seekers: k ir|sarh|arh, fov and gimbal in degrees, rng seeker range km,
// asp 0 tail only, 1 wide, 2 any aspect, cc resistance to decoys 0..1.
// Heavy weapons: pen metres of concrete it goes through, kt nuclear yield in
// kilotons. Nuclear weapons are here only as names, published yields and an
// effect in the game.

const G = {}; // guns
const gun = (id, name, o) => { G[id] = { id, name, kind: 'gun', ...o }; };
// rpm, v muzzle m/s, w round grams, dmg per hit, sp spread mrad
gun('m39', '20 mm M39', { rpm: 1500, v: 870, w: 100, dmg: 11, sp: 2.4, cal: 20 });
gun('m61', '20 mm M61 Vulcan', { rpm: 6000, v: 1040, w: 102, dmg: 10, sp: 2.2, cal: 20, spin: 0.25 });
gun('gau8', '30 mm GAU-8 Avenger', { rpm: 3900, v: 1010, w: 390, dmg: 34, sp: 2.6, cal: 30, ap: 1, spin: 0.35 });
gun('gau22', '25 mm GAU-22', { rpm: 3300, v: 1040, w: 184, dmg: 18, sp: 2, cal: 25, spin: 0.3 });
gun('gsh23', '23 mm GSh-23L', { rpm: 3400, v: 715, w: 174, dmg: 15, sp: 2.8, cal: 23 });
gun('gsh301', '30 mm GSh-30-1', { rpm: 1650, v: 860, w: 390, dmg: 32, sp: 2, cal: 30 });
gun('gsh302', '30 mm GSh-30-2', { rpm: 3000, v: 870, w: 390, dmg: 31, sp: 2.4, cal: 30, ap: 1 });
gun('gsh623', '23 mm GSh-6-23', { rpm: 8000, v: 715, w: 174, dmg: 13, sp: 3, cal: 23, spin: 0.15 });
gun('defa', '30 mm DEFA 553', { rpm: 1300, v: 815, w: 244, dmg: 23, sp: 2.4, cal: 30 });
gun('defa4', '30 mm DEFA 554', { rpm: 1800, v: 820, w: 244, dmg: 23, sp: 2.3, cal: 30 });
gun('aden', '30 mm ADEN', { rpm: 1300, v: 790, w: 244, dmg: 22, sp: 2.5, cal: 30 });
gun('bk27', '27 mm BK-27', { rpm: 1700, v: 1025, w: 260, dmg: 25, sp: 1.9, cal: 27 });
gun('m791', '30 mm GIAT 30M', { rpm: 2500, v: 1025, w: 275, dmg: 26, sp: 2, cal: 30 });
gun('none', 'No cannon', { rpm: 60, v: 900, w: 100, dmg: 0, sp: 3, cal: 20 }); // most bombers have none facing forward
export const GUNS = G;

const W = {};
const add = (id, name, kind, o) => { W[id] = { id, name, kind, ...o }; if (kind === 'aam') W[id].slow ??= Math.max(0.3, Math.min(0.72, 0.85 - o.g * 0.009)) * (o.tv ? 0.85 : 1); }; // slow: how late an air-to-air missile answers a turn, in seconds

// ---- heat seekers ----
const ir = (id, name, o) => add(id, name, 'aam', { k: 'ir', fov: 2.2, gimbal: 40, cd: 1, life: 38, look: 'sidewinder', ...o });
ir('aim9j', 'AIM-9J', { m: 77, mp: 18.5, tb: 2.4, d: 0.127, L: 3.05, g: 22, wh: 4.5, rng: 7, asp: 0, cc: 0.05, max: 9 });
ir('aim9l', 'AIM-9L', { m: 85, mp: 27, tb: 5.2, d: 0.127, L: 2.87, g: 32, wh: 9.4, rng: 11, asp: 2, cc: 0.2, max: 16 });
ir('aim9m', 'AIM-9M', { m: 86, mp: 27, tb: 5.2, d: 0.127, L: 2.87, g: 33, wh: 9.4, rng: 12, asp: 2, cc: 0.6, max: 16, clean: 1 });
ir('aim9x', 'AIM-9X', { m: 85, mp: 27, tb: 5, d: 0.127, L: 3.02, g: 58, wh: 9.4, rng: 15, asp: 2, cc: 0.92, gimbal: 90, tv: 1, hms: 1, max: 20, look: 'aim9x', clean: 1, cd: 0.75 });
ir('r60', 'R-60', { m: 44, mp: 13, tb: 3.2, d: 0.12, L: 2.09, g: 30, wh: 3, rng: 7, asp: 0, cc: 0.05, max: 8, look: 'r60', gimbal: 45 });
ir('r60m', 'R-60M', { m: 45, mp: 13, tb: 3.2, d: 0.12, L: 2.14, g: 32, wh: 3.5, rng: 9, asp: 1, cc: 0.18, max: 8, look: 'r60', gimbal: 45 });
ir('r73', 'R-73', { m: 105, mp: 34, tb: 5.4, d: 0.17, L: 2.93, g: 45, wh: 7.4, rng: 12, asp: 2, cc: 0.62, gimbal: 60, tv: 1, hms: 1, max: 20, look: 'r73' });
ir('r74m', 'R-74M', { m: 106, mp: 35, tb: 5.6, d: 0.17, L: 2.93, g: 52, wh: 7.4, rng: 15, asp: 2, cc: 0.88, gimbal: 75, tv: 1, hms: 1, max: 24, look: 'r73' });
ir('r23t', 'R-23T', { m: 217, mp: 70, tb: 6, d: 0.2, L: 4.16, g: 20, wh: 25, rng: 11, asp: 1, cc: 0.12, max: 20, look: 'r23t', life: 45 });
ir('r24t', 'R-24T', { m: 235, mp: 80, tb: 7, d: 0.2, L: 4.2, g: 24, wh: 35, rng: 13, asp: 1, cc: 0.2, max: 25, look: 'r23t', life: 50 });
ir('r27et', 'R-27ET', { m: 343, mp: 135, tb: 8.5, d: 0.26, L: 4.5, g: 26, wh: 39, rng: 16, asp: 2, cc: 0.45, max: 45, look: 'r27t', life: 60 });
ir('magic1', 'Magic 1', { m: 89, mp: 27, tb: 2.1, d: 0.157, L: 2.75, g: 35, wh: 12.5, rng: 8, asp: 0, cc: 0.08, max: 9, look: 'magic', gimbal: 45 });
ir('magic2', 'Magic 2', { m: 90, mp: 28, tb: 2.2, d: 0.157, L: 2.75, g: 42, wh: 12.5, rng: 12, asp: 2, cc: 0.55, max: 14, look: 'magic', gimbal: 50 });
ir('micair', 'MICA IR', { m: 112, mp: 40, tb: 4.6, d: 0.16, L: 3.1, g: 50, wh: 12, rng: 18, asp: 2, cc: 0.9, gimbal: 65, tv: 1, hms: 1, max: 45, look: 'mica', life: 60, dl: 1, clean: 1 });
ir('asraam', 'ASRAAM', { m: 88, mp: 32, tb: 4.2, d: 0.166, L: 2.9, g: 50, wh: 10, rng: 18, asp: 2, cc: 0.92, gimbal: 90, hms: 1, max: 26, look: 'asraam', clean: 1, cd: 0.6 });
ir('irist', 'IRIS-T', { m: 88, mp: 29, tb: 4.8, d: 0.127, L: 2.94, g: 60, wh: 11.4, rng: 15, asp: 2, cc: 0.92, gimbal: 90, tv: 1, hms: 1, max: 24, look: 'irist', clean: 1 });

// ---- radar guided ----
const rd = (id, name, k, o) => add(id, name, 'aam', { k, fov: 9, gimbal: 55, cd: 1, life: 70, cc: 0.4, look: 'sparrow', ...o });
rd('aim7f', 'AIM-7F Sparrow', 'sarh', { m: 231, mp: 60, tb: [4.5, 11, 0.6], d: 0.203, L: 3.66, g: 25, wh: 39, max: 50, cc: 0.3 });
rd('aim7m', 'AIM-7M Sparrow', 'sarh', { m: 231, mp: 60, tb: [4.5, 11, 0.6], d: 0.203, L: 3.66, g: 26, wh: 40, max: 55, cc: 0.55, loft: 0.6 });
rd('aim120b', 'AIM-120B', 'arh', { m: 157, mp: 50, tb: [3, 5, 0.65], d: 0.178, L: 3.66, g: 35, wh: 22, max: 65, act: 15, cc: 0.62, loft: 1, look: 'amraam', clean: 1 });
rd('aim120c', 'AIM-120C', 'arh', { cd: 0.82, m: 161, mp: 54, tb: [3, 6, 0.62], d: 0.178, L: 3.66, g: 38, wh: 20, max: 95, act: 17, cc: 0.74, loft: 1, look: 'amraamc', clean: 1, life: 90 });
rd('aim120d', 'AIM-120D', 'arh', { cd: 0.78, m: 161, mp: 58, tb: [3, 8, 0.55], d: 0.178, L: 3.66, g: 40, wh: 20, max: 130, act: 19, cc: 0.82, loft: 1, look: 'amraamc', clean: 1, life: 110 });
rd('aim54c', 'AIM-54C Phoenix', 'arh', { cd: 0.62, m: 463, mp: 165, tb: 27, d: 0.38, L: 3.96, g: 18, wh: 61, max: 140, act: 18, cc: 0.45, loft: 1.4, look: 'phoenix', life: 150 });
rd('r23r', 'R-23R', 'sarh', { m: 223, mp: 70, tb: 6, d: 0.2, L: 4.46, g: 20, wh: 25, max: 30, cc: 0.2, look: 'r23r', life: 45 });
rd('r24r', 'R-24R', 'sarh', { m: 243, mp: 82, tb: 7, d: 0.2, L: 4.49, g: 24, wh: 35, max: 40, cc: 0.32, look: 'r23r', life: 50 });
rd('r27r', 'R-27R', 'sarh', { cd: 0.9, m: 253, mp: 80, tb: 6, d: 0.23, L: 4.08, g: 28, wh: 39, max: 55, cc: 0.45, look: 'r27', loft: 0.4 });
rd('r27er', 'R-27ER', 'sarh', { cd: 0.85, m: 350, mp: 140, tb: 8.5, d: 0.26, L: 4.78, g: 28, wh: 39, max: 85, cc: 0.5, look: 'r27e', loft: 0.5, life: 80 });
rd('r77', 'R-77-1', 'arh', { m: 190, mp: 66, tb: [3, 6, 0.6], d: 0.2, L: 3.71, g: 38, wh: 22, max: 100, act: 16, cc: 0.7, loft: 1, look: 'r77', cd: 1.05, life: 90 });
rd('r77m', 'R-77M', 'arh', { cd: 0.95, m: 195, mp: 74, tb: [3, 9, 0.5], d: 0.2, L: 3.71, g: 42, wh: 22, max: 130, act: 19, cc: 0.8, loft: 1, look: 'r77m', life: 110 });
rd('r33', 'R-33', 'sarh', { cd: 0.7, m: 490, mp: 205, tb: 20, d: 0.38, L: 4.15, g: 16, wh: 47, max: 120, cc: 0.4, loft: 1.2, look: 'phoenix', life: 120, tws: 1 });
rd('r37m', 'R-37M', 'arh', { cd: 0.62, m: 510, mp: 240, tb: 28, d: 0.38, L: 4.06, g: 22, wh: 60, max: 200, act: 22, cc: 0.68, loft: 1.6, look: 'r37', life: 190 });
rd('s530f', 'Super 530F', 'sarh', { m: 245, mp: 95, tb: [2, 4, 0.65], d: 0.263, L: 3.54, g: 24, wh: 30, max: 32, cc: 0.32, look: 's530' });
rd('s530d', 'Super 530D', 'sarh', { m: 270, mp: 112, tb: [2, 10, 0.5], d: 0.263, L: 3.8, g: 30, wh: 30, max: 50, cc: 0.55, look: 's530', loft: 0.4 });
rd('skyflash', 'Skyflash', 'sarh', { m: 193, mp: 48, tb: 4, d: 0.203, L: 3.66, g: 28, wh: 39, max: 45, cc: 0.5, look: 'sparrow' });
rd('micaem', 'MICA EM', 'arh', { m: 112, mp: 42, tb: [2.2, 4, 0.6], d: 0.16, L: 3.1, g: 48, wh: 12, max: 60, act: 14, cc: 0.72, tv: 1, loft: 0.8, look: 'mica', clean: 1 });
rd('meteor', 'Meteor', 'arh', { cd: 1.15, m: 190, mp: 74, tb: [2.4, 50, 0.24], d: 0.178, L: 3.7, g: 38, wh: 22, max: 150, act: 18, cc: 0.82, loft: 1, look: 'meteor', clean: 1, life: 120, isp: 560 });

// ---- air to ground ----
const bomb = (id, name, o) => add(id, name, 'bomb', { cd: 0.14, look: 'mk', ...o });
bomb('mk82', 'Mk 82', { m: 227, wh: 89, d: 0.273, L: 2.21 });
bomb('mk84', 'Mk 84', { m: 925, wh: 429, d: 0.457, L: 3.28 });
bomb('fab250', 'FAB-250', { m: 250, wh: 100, d: 0.3, L: 2.3, look: 'fab' });
bomb('fab500', 'FAB-500', { m: 500, wh: 213, d: 0.4, L: 2.47, look: 'fab' });
bomb('sc250', 'SAMP 250', { m: 254, wh: 98, d: 0.28, L: 2.2 });
bomb('sc1000', '1000 lb MC', { m: 445, wh: 200, d: 0.42, L: 2.3 });
bomb('m117', 'M117', { m: 340, wh: 183, d: 0.41, L: 2.16 });
bomb('fab1500', 'FAB-1500', { m: 1550, wh: 675, d: 0.63, L: 2.7, look: 'fab' });
bomb('fab3000', 'FAB-3000', { m: 3067, wh: 1387, d: 0.82, L: 3.3, look: 'fab' });
bomb('betab', 'BetAB-500', { m: 477, wh: 90, d: 0.35, L: 2.2, look: 'betab', pen: 1.3 });
const gb = (id, name, o) => add(id, name, 'gbu', { cd: 0.16, g: 6, fov: 40, look: 'lgb', max: 14, ...o });
gb('gbu12', 'GBU-12 Paveway', { m: 277, wh: 89, d: 0.273, L: 3.27 });
gb('gbu16', 'GBU-16 Paveway', { m: 495, wh: 202, d: 0.36, L: 3.7 });
gb('gbu32', 'GBU-32 JDAM', { m: 460, wh: 202, d: 0.36, L: 3.04, look: 'jdam', max: 24, fire: 1 });
gb('gbu39', 'GBU-39 SDB', { m: 129, wh: 45, d: 0.19, L: 1.8, look: 'sdb', max: 60, fire: 1, glide: 1 });
gb('gbu49', 'GBU-49 Paveway', { m: 277, wh: 89, d: 0.273, L: 3.27, fire: 1, max: 15 });
gb('gbu31', 'GBU-31 JDAM', { m: 925, wh: 429, d: 0.457, L: 3.88, look: 'jdam', max: 24, fire: 1 });
gb('blu109', 'GBU-31 with BLU-109', { m: 961, wh: 240, d: 0.37, L: 3.87, look: 'jdam', max: 24, fire: 1, pen: 1.9 });
gb('gbu24', 'GBU-24 with BLU-109', { m: 1066, wh: 240, d: 0.37, L: 4.39, look: 'lgb', max: 19, pen: 1.9 });
gb('gbu28', 'GBU-28 bunker buster', { m: 2130, wh: 286, d: 0.37, L: 5.84, look: 'gbu28', max: 17, pen: 6, fire: 1 });
gb('gbu57', 'GBU-57 MOP', { m: 13600, wh: 2400, d: 0.8, L: 6.2, look: 'mop', max: 16, pen: 18, fire: 1, g: 4 });
gb('kab1500', 'KAB-1500L-Pr', { m: 1500, wh: 210, d: 0.58, L: 4.6, look: 'kab', max: 16, pen: 3 });
gb('kab500', 'KAB-500Kr', { m: 520, wh: 195, d: 0.35, L: 3.05, look: 'kab', max: 15, fire: 1 });
gb('aasm', 'AASM Hammer', { m: 340, wh: 89, d: 0.273, L: 3.1, look: 'aasm', max: 40, fire: 1, mp: 22, tb: 3 });
const agm = (id, name, o) => add(id, name, 'agm', { cd: 0.9, g: 14, fov: 45, life: 70, look: 'maverick', fire: 1, ...o });
agm('agm65', 'AGM-65 Maverick', { m: 210, mp: 34, tb: [0.5, 3.5, 0.5], d: 0.305, L: 2.49, wh: 57, max: 18 });
agm('kh25', 'Kh-25ML', { m: 299, mp: 72, tb: 4, d: 0.275, L: 3.75, wh: 89, max: 12, look: 'kh25', fire: 0 });
agm('kh29', 'Kh-29T', { m: 685, mp: 160, tb: 5, d: 0.38, L: 3.88, wh: 317, max: 14, look: 'kh29' });
agm('kh38', 'Kh-38M', { m: 520, mp: 130, tb: 9, d: 0.31, L: 4.2, wh: 250, max: 35, look: 'kh38' });
agm('brim', 'Brimstone', { m: 49, mp: 14, tb: 2.6, d: 0.18, L: 1.8, wh: 14, max: 14, look: 'brim', heat: 1 });
agm('am39', 'AM39 Exocet', { m: 670, mp: 200, tb: [2, 90, 0.35], d: 0.35, L: 4.69, wh: 165, max: 50, look: 'exocet', sea: 1, life: 170, isp: 300 });
agm('seaeagle', 'Sea Eagle', { m: 580, mp: 90, tb: 220, d: 0.4, L: 4.14, wh: 230, max: 60, look: 'seaeagle', sea: 1, jet: 1, life: 240, isp: 900, cd: 0.75 });
agm('agm84', 'AGM-84 Harpoon', { m: 526, mp: 45, tb: 220, isp: 1900, d: 0.343, L: 3.84, wh: 221, max: 55, look: 'harpoon', sea: 1, jet: 1, life: 230, cd: 0.75 });
agm('kh31', 'Kh-31A', { m: 610, mp: 190, tb: [3, 60, 0.45], isp: 480, d: 0.36, L: 4.7, wh: 94, max: 50, look: 'kh31', sea: 1, low: 130, life: 100, cd: 0.95 });
agm('kh35', 'Kh-35', { m: 520, mp: 45, tb: 220, isp: 2100, d: 0.42, L: 3.85, wh: 145, max: 60, look: 'kh35', sea: 1, jet: 1, life: 240, cd: 0.6 });
agm('lrasm', 'AGM-158C', { m: 1250, mp: 60, tb: 280, isp: 2600, d: 0.55, L: 4.27, wh: 450, max: 70, look: 'jassm', sea: 1, jet: 1, life: 300, cd: 0.6, clean: 1 });
// Cruise missiles: a small jet engine and a warhead, following the ground to a fixed target.
const cruise = (id, name, o) => agm(id, name, { g: 7, mp: 60, tb: 300, isp: 2600, d: 0.55, cd: 0.62, fov: 75, life: 310, max: 75, low: 90, jet: 1, wh: 450, ...o });
cruise('jassm', 'AGM-158 JASSM', { m: 1021, L: 4.27, wh: 450, look: 'jassm', pen: 2.2, clean: 1 });
cruise('scalp', 'Storm Shadow / SCALP', { m: 1300, d: 0.63, L: 5.1, wh: 450, look: 'scalp', pen: 4, cd: 0.52 });
cruise('kh59', 'Kh-59MK2', { m: 770, d: 0.48, L: 4.2, wh: 310, look: 'kh59', pen: 1.5, cd: 0.72, clean: 1 });
cruise('kh101', 'Kh-101', { m: 2400, d: 0.74, L: 7.45, wh: 450, look: 'kh101', pen: 1.5, cd: 0.42, clean: 1, tb: 280 });
cruise('agm86c', 'AGM-86C', { m: 1430, d: 0.62, L: 6.32, wh: 900, look: 'agm86', pen: 1.2, cd: 0.5 });

// ---- nuclear ----
const nuc = (id, name, o) => add(id, name, 'bomb', { cd: 0.13, look: 'b61', wh: 1000, ...o });
nuc('b61t', 'B61-12', { m: 374, d: 0.34, L: 3.6, kt: 50 });
nuc('b61', 'B61-7', { m: 346, d: 0.34, L: 3.58, kt: 340 });
nuc('b83', 'B83', { m: 1100, d: 0.46, L: 3.66, kt: 1200, look: 'b83' });
nuc('we177', 'WE.177B', { m: 457, d: 0.42, L: 3.38, kt: 450, look: 'we177' });
nuc('an52', 'AN-52', { m: 455, d: 0.6, L: 4.2, kt: 25, look: 'an52' });
nuc('an22', 'AN-22', { m: 700, d: 0.75, L: 4.5, kt: 60, look: 'an22' });
nuc('rn40', 'RN-40', { m: 430, d: 0.45, L: 3.4, kt: 30, look: 'rn' });
nuc('rnh', 'Heavy nuclear bomb', { m: 1500, d: 0.65, L: 3.6, kt: 1000, look: 'rn' }); // the yield is an assumption
cruise('agm86b', 'AGM-86B', { m: 1430, d: 0.62, L: 6.32, wh: 1000, kt: 150, look: 'agm86', cd: 0.5 });
cruise('agm129', 'AGM-129 stealth missile', { m: 1250, d: 0.6, L: 6.35, wh: 1000, kt: 150, look: 'agm129', cd: 0.5, clean: 1 });
cruise('kh55', 'Kh-55SM', { m: 1650, d: 0.51, L: 7.1, wh: 1000, kt: 200, look: 'kh55', cd: 0.72 });
cruise('kh102', 'Kh-102', { m: 2400, d: 0.74, L: 7.45, wh: 1000, kt: 250, look: 'kh101', cd: 0.42, clean: 1, tb: 280 });
agm('asmp', 'ASMP', { m: 860, mp: 260, tb: [5, 75, 0.4], isp: 620, d: 0.42, L: 5.38, wh: 1000, kt: 300, g: 10, fov: 75, life: 110, max: 75, look: 'asmp', cd: 0.95, low: 600 });
const rkt = (id, name, o) => add(id, name, 'rocket', { cd: 0.55, look: 'pod', ...o });
rkt('hydra', 'Hydra 70', { m: 10.4, mp: 3.2, tb: 1.1, d: 0.07, L: 1.4, wh: 4.4, pod: 19, podm: 240, max: 5 });
rkt('s8', 'S-8KOM', { m: 11.3, mp: 3.2, tb: 0.8, d: 0.08, L: 1.57, wh: 4.2, pod: 20, podm: 360, max: 4 });
rkt('s13', 'S-13', { m: 60, mp: 14, tb: 0.9, d: 0.122, L: 2.6, wh: 21, pod: 5, podm: 460, max: 4, look: 'pod5' });
rkt('sneb', 'SNEB 68 mm', { m: 6.2, mp: 1.8, tb: 0.8, d: 0.068, L: 0.9, wh: 3, pod: 18, podm: 185, max: 4 });

// ---- fired from the ground ----
rd('gsam', 'Medium-range SAM', 'sarh', { cd: 0.8, m: 600, mp: 260, tb: [3, 14, 0.35], d: 0.335, L: 5.8, g: 17, wh: 45, max: 22, cc: 0.25, look: 'gsam', life: 40, ground: 1 });
rd('glr', 'Long-range SAM', 'sarh', { cd: 0.8, m: 1500, mp: 850, tb: 10, d: 0.5, L: 7.2, g: 24, wh: 90, max: 48, cc: 0.5, look: 'glr', life: 70, loft: 0.5, ground: 1 });
rd('gsea', 'Naval SAM', 'sarh', { cd: 0.8, m: 510, mp: 220, tb: [4, 14, 0.4], d: 0.34, L: 4.7, g: 24, wh: 60, max: 28, cc: 0.4, look: 'gsam', life: 45, ground: 1 });
ir('gman', 'Short-range SAM', { m: 42, mp: 15, tb: 3.2, d: 0.12, L: 2.2, g: 26, wh: 3.5, rng: 6, asp: 2, cc: 0.15, max: 5.5, look: 'r60', life: 14, ground: 1 });
// ships: missiles of their own and guns that also shoot at missiles
rd('gess', 'Ship missile, short range', 'sarh', { cd: 0.8, m: 280, mp: 100, tb: [3, 6, 0.5], d: 0.254, L: 3.8, g: 34, wh: 39, max: 17, cc: 0.5, look: 'gsam', life: 30, ground: 1 });
rd('gsm2', 'Ship missile, long range', 'sarh', { cd: 0.75, m: 700, mp: 370, tb: [5, 18, 0.45], d: 0.34, L: 4.7, g: 28, wh: 62, max: 60, cc: 0.55, look: 'gsam', life: 70, ground: 1 });
rd('gkin', 'Ship missile, short range', 'sarh', { cd: 0.8, m: 165, mp: 75, tb: 6, d: 0.23, L: 2.9, g: 30, wh: 15, max: 12, cc: 0.45, look: 'gsam', life: 22, ground: 1 });
rd('gfort', 'Ship missile, long range', 'sarh', { cd: 0.75, m: 1500, mp: 850, tb: [6, 14, 0.55], d: 0.5, L: 7.2, g: 25, wh: 130, max: 70, cc: 0.5, look: 'glr', life: 70, ground: 1 });
rd('gaster', 'Ship missile, medium range', 'sarh', { cd: 0.7, m: 420, mp: 230, tb: [3, 12, 0.55], d: 0.22, L: 4.9, g: 46, wh: 15, max: 45, cc: 0.65, look: 'gsam', life: 60, ground: 1 });
agm('p700', 'P-700 Granit', { m: 6900, mp: 520, tb: 160, isp: 1300, d: 0.85, L: 10, wh: 620, max: 300, look: 'kh55', sea: 1, low: 24, jet: 1, life: 230, cd: 0.3 });
agm('p270', 'P-270 Moskit', { m: 3900, mp: 640, tb: 90, isp: 1100, d: 0.76, L: 9.4, wh: 300, max: 100, look: 'kh31', sea: 1, low: 15, jet: 1, life: 110, cd: 0.32 });
G.aa30 = { id: 'aa30', name: '30 mm close-in gun', kind: 'gun', rpm: 4200, v: 1020, w: 390, dmg: 9, sp: 5, cal: 30 };
G.aa76 = { id: 'aa76', name: '76 mm ship gun', kind: 'gun', rpm: 110, v: 920, w: 6300, dmg: 46, sp: 6, cal: 76, flak: 1 };
G.aa23 = { id: 'aa23', name: '23 mm anti-aircraft gun', kind: 'gun', rpm: 1600, v: 960, w: 190, dmg: 9, sp: 7, cal: 23 };
G.aa57 = { id: 'aa57', name: '57 mm anti-aircraft gun', kind: 'gun', rpm: 200, v: 1000, w: 2800, dmg: 34, sp: 8, cal: 57, flak: 1 };

// ---- carried but not fired ----
const tank = (id, name, litres, d, L, look = 'tank') => add(id, name, 'tank', { m: litres * 0.09 + litres * 0.8, dry: litres * 0.09, fuel: litres * 0.8, d, L, look });
tank('t1000', 'Drop tank 1000 L', 1000, 0.6, 5.2); tank('t1400', 'Drop tank 1400 L', 1400, 0.67, 5.7); tank('t2300', 'Drop tank 2300 L', 2300, 0.84, 6.6); tank('t800', 'Drop tank 800 L', 800, 0.55, 4.9);
add('ltp', 'Targeting pod', 'pod', { m: 200, d: 0.36, L: 2.2, look: 'ltp' });
export const WEAPONS = W;

/** Short label for the weapon type shown in menus and on the HUD. */
export const kindName = (w) => (w.kind === 'aam' ? { ir: 'Heat seeking', sarh: 'Radar guided', arh: 'Active radar' }[w.k] : { bomb: w.kt ? 'Nuclear bomb' : w.pen ? 'Bunker buster' : 'Bomb', gbu: w.pen ? 'Bunker buster' : 'Guided bomb', agm: w.kt ? 'Nuclear missile' : w.sea ? 'Anti-ship missile' : w.jet ? 'Cruise missile' : 'Guided missile', rocket: 'Rockets', tank: 'Fuel tank', pod: 'Pod', gun: 'Cannon' }[w.kind]);

// ---- what a nuclear burst does, in metres -------------------------------------------------
/** Radius of the ball of fire. */
export const fireball = (kt) => 50 * kt ** 0.4;
/** Everything soft inside this radius is destroyed; aircraft are damaged out to 1.6 times it. */
export const reachOf = (kt) => 590 * Math.cbrt(kt);
/** How far above the ground a falling bomb goes off. */
export const airburst = (kt) => 58 * Math.cbrt(kt);
/** Yield in words. */
export const yieldName = (kt) => (kt >= 1000 ? `${+(kt / 1000).toFixed(1)} megaton${kt === 1000 ? '' : 's'}` : `${kt} kilotons`);
