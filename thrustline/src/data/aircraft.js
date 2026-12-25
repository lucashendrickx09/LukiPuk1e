// The 21 jets. Figures come from public specifications, rounded.
//
// m empty kg, fuel kg, S wing area m2, span m, k induced drag, cla lift slope
// per rad, amax usable angle of attack, T [dry, reheat] newtons per engine,
// vsl / valt top Mach at sea level / at altitude, g [+,-], roll deg/s,
// pit pitch authority rad/s2, rcs frontal m2, hot infrared signature.
const A = {};
const jet = (id, o) => { A[id] = { id, n: 1, eng: 'fan', g: [9, -3], tvc: 0, fbw: 0, sup: 0, cd0: 0.02, stores: 1, ...o }; };
const load = (n, lvl, it, note) => ({ n, lvl, it, note });

// ---------------------------------------------------------------- United States
jet('f5e', { name: 'F-5E Tiger II', maker: 'Northrop', nation: 'us', year: 1975, rank: 0, line: 'start', role: 'Light fighter', m: 4349, fuel: 1996, len: 14.45, S: 17.28, span: 8.13, k: 0.268, cla: 2.63, amax: 23, T: [15500, 22200], n: 2, eng: 'jet', vsl: 1.06, valt: 1.63, g: [7.3, -3], roll: 230, pit: 3.2, rcs: 3, hot: 0.8, cd0: 0.021,
  radar: { name: 'APQ-159', rng: 32, gim: 45, pd: 0 }, rwr: 1, cm: [30, 30], gun: { id: 'm39', n: 2, ammo: 560 },
  loads: [load('Fighter sweep', 1, [['aim9j', ['tip']]]), load('Bombs', 2, [['aim9j', ['tip']], ['mk82', ['w1', 'w2']], ['mk84', ['c1']]]), load('All-aspect', 3, [['aim9l', ['tip']], ['t1000', ['c1']]]), load('Rockets', 4, [['aim9l', ['tip']], ['hydra', ['w1', 'w2']]])],
  text: 'Small, simple and quick to roll. It has no radar missiles, so it has to get close, but its size makes it hard to spot.' });
jet('f15a', { name: 'F-15A Eagle', maker: 'McDonnell Douglas', nation: 'us', year: 1976, rank: 1, line: 'air', role: 'Air superiority', m: 12700, fuel: 5260, len: 19.43, S: 56.5, span: 13.05, k: 0.322, cla: 2.19, amax: 30, T: [65300, 106000], n: 2, vsl: 1.2, valt: 2.5, g: [8, -3], roll: 230, pit: 3.0, rcs: 18, hot: 1.5, cd0: 0.0195,
  radar: { name: 'APG-63', rng: 130, gim: 60, pd: 1, tws: 1 }, rwr: 2, cm: [60, 60], gun: { id: 'm61', n: 1, ammo: 940 },
  loads: [load('Combat air patrol', 1, [['aim7f', ['f1', 'f2']], ['aim9j', ['w1', 'w2']]]), load('Lima', 2, [['aim7f', ['f1', 'f2']], ['aim9l', ['w1', 'w2']]]), load('Long patrol', 3, [['aim7m', ['f1', 'f2']], ['aim9l', ['w1', 'w2']], ['t2300', ['c1']]]), load('Late standard', 5, [['aim7m', ['f1', 'f2']], ['aim9m', ['w1', 'w2']]])],
  text: 'More thrust than it weighs, a big wing and a long-range radar. It wins fights by climbing out of them.' });
jet('f14d', { name: 'F-14D Tomcat', maker: 'Grumman', nation: 'us', year: 1991, rank: 2, line: 'air', role: 'Fleet interceptor', m: 19840, fuel: 7350, len: 19.1, S: 68, span: 19.55, k: 0.161, cla: 2.66, amax: 32, T: [61800, 102800], n: 2, vsl: 1.18, valt: 2.3, g: [7.5, -3], roll: 180, pit: 2.6, rcs: 20, hot: 1.6, cd0: 0.02,
  sweep: { min: 20, max: 68, k: 0.407, cla: 1.84, cd0: 0.0175, sched: [[0.55, 0], [0.75, 0.25], [0.9, 0.75], [1.0, 1]] },
  radar: { name: 'APG-71', rng: 180, gim: 65, pd: 1, tws: 6, irst: 60 }, rwr: 2, cm: [90, 90], gun: { id: 'm61', n: 1, ammo: 676 },
  loads: [load('Mixed', 1, [['aim54c', ['f1']], ['aim7m', ['f2', 'w1']], ['aim9m', ['w2']]]), load('Dogfight', 2, [['aim7m', ['f1', 'f2']], ['aim9m', ['w1', 'w2']]]), load('Phoenix', 3, [['aim54c', ['f1', 'f2']], ['aim7m', ['w1']], ['aim9m', ['w2']]]), load('Laser bombs', 4, [['gbu16', ['f1', 'f2']], ['aim7m', ['w1']], ['aim9m', ['w2']]]), load('Six Phoenix', 5, [['aim54c', ['f1', 'f2', 'w1']], ['aim9m', ['w2']]])],
  text: 'Swing wings, two seats and the Phoenix: it can shoot at several targets from beyond the horizon, then spread its wings and turn.' });
jet('f22a', { name: 'F-22A Raptor', maker: 'Lockheed Martin', nation: 'us', year: 2005, rank: 3, line: 'air', role: 'Stealth air dominance', m: 19700, fuel: 8200, len: 18.92, S: 78.04, span: 13.56, k: 0.141, cla: 3.22, amax: 60, T: [116000, 156000], n: 2, vsl: 1.21, valt: 2.25, g: [9, -3], roll: 250, pit: 4.6, rcs: 0.005, hot: 0.75, cd0: 0.0185, tvc: 20, fbw: 1, sup: 1,
  radar: { name: 'APG-77', rng: 240, gim: 60, pd: 1, tws: 10, aesa: 1 }, rwr: 3, cm: [60, 60], gun: { id: 'm61', n: 1, ammo: 480 }, hmd: 0,
  loads: [load('Air dominance', 1, [['aim120c', ['b1', 'b2', 'b3']], ['aim9m', ['b4']]]), load('Precision', 2, [['gbu32', ['b2']], ['aim120c', ['b1']], ['aim9m', ['b4']]]), load('Sidewinder X', 3, [['aim120c', ['b1', 'b2', 'b3']], ['aim9x', ['b4']]]), load('Small bombs', 4, [['gbu39', ['b2', 'b3'], 2], ['aim120c', ['b1']], ['aim9x', ['b4']]]), load('AIM-120D', 5, [['aim120d', ['b1', 'b2', 'b3']], ['aim9x', ['b4']]])],
  text: 'Nearly invisible to radar, able to cruise above Mach 1.5 without reheat, and it can point its nose almost anywhere.' });
jet('a10a', { name: 'A-10A Thunderbolt II', maker: 'Fairchild Republic', nation: 'us', year: 1977, rank: 1, line: 'multi', role: 'Close air support', m: 11321, fuel: 4990, len: 16.26, S: 47, span: 17.53, k: 0.092, cla: 3.77, amax: 19, T: [40300, 40300], n: 2, eng: 'bypass', vsl: 0.57, valt: 0.62, g: [7.3, -3], roll: 125, pit: 2.6, rcs: 12, hot: 0.55, cd0: 0.034, tough: 2.1, mcrit: 0.56,
  radar: null, rwr: 2, cm: [240, 120], gun: { id: 'gau8', n: 1, ammo: 1174 }, ground: 1,
  loads: [load('Tank hunter', 1, [['agm65', ['w3'], 2], ['mk82', ['w2', 'w4']], ['aim9l', ['w1'], 1, 'one']]), load('Bomb truck', 2, [['mk82', ['w2', 'w3', 'w4', 'f1']], ['aim9l', ['w1'], 1, 'one']]), load('Rockets', 3, [['hydra', ['w2', 'w3']], ['mk84', ['w4']], ['aim9l', ['w1'], 1, 'one']]), load('Full Maverick', 4, [['agm65', ['w3'], 3], ['hydra', ['w2']], ['aim9m', ['w1'], 2, 'one']]), load('Laser bombs', 5, [['gbu12', ['w2', 'w4', 'f1']], ['agm65', ['w3'], 2], ['aim9m', ['w1'], 2, 'one']])],
  text: 'Built around a seven-barrel 30 mm cannon. Slow, very hard to kill, and deadly to anything on the ground.' });
jet('f16c', { name: 'F-16C Block 50', maker: 'General Dynamics', nation: 'us', year: 1991, rank: 2, line: 'multi', role: 'Multirole fighter', m: 8570, fuel: 3250, len: 15.06, S: 27.87, span: 9.45, k: 0.187, cla: 3.63, amax: 26, T: [76300, 129000], n: 1, vsl: 1.2, valt: 2.0, g: [9, -3], roll: 280, pit: 3.8, rcs: 3, hot: 1.1, cd0: 0.0205, fbw: 1,
  radar: { name: 'APG-68', rng: 110, gim: 60, pd: 1, tws: 2 }, rwr: 2, cm: [60, 60], gun: { id: 'm61', n: 1, ammo: 511 },
  loads: [load('Air superiority', 1, [['aim120b', ['tip', 'w1']], ['aim9m', ['w2']]]), load('Maverick', 2, [['aim120b', ['tip']], ['aim9m', ['w1']], ['agm65', ['w2']], ['t1400', ['w3']]]), load('AIM-120C', 3, [['aim120c', ['tip', 'w1']], ['aim9m', ['w2']], ['t1000', ['c1']]]), load('Laser bombs', 4, [['aim120c', ['tip']], ['aim9m', ['w1']], ['gbu12', ['w2', 'w3']]]), load('Sidewinder X', 5, [['aim120c', ['tip', 'w1']], ['aim9x', ['w2']]])],
  text: 'One engine, one tail and a 9 g wing. It does every job well, and few jets turn harder at 400 knots.' });
jet('f35a', { name: 'F-35A Lightning II', maker: 'Lockheed Martin', nation: 'us', year: 2016, rank: 3, line: 'multi', role: 'Stealth strike fighter', m: 13290, fuel: 8278, len: 15.7, S: 42.7, span: 10.7, k: 0.198, cla: 2.89, amax: 50, T: [128000, 191000], n: 1, vsl: 1.06, valt: 1.6, g: [9, -3], roll: 230, pit: 3.8, rcs: 0.02, hot: 1.0, cd0: 0.021, fbw: 1,
  radar: { name: 'APG-81', rng: 200, gim: 60, pd: 1, tws: 10, aesa: 1, irst: 90 }, rwr: 3, cm: [80, 60], gun: { id: 'gau22', n: 1, ammo: 181 }, hmd: 1,
  loads: [load('Clean fighter', 1, [['aim120c', ['b1', 'b2']]]), load('Clean strike', 2, [['gbu32', ['b2']], ['aim120c', ['b1']]]), load('Close combat', 3, [['aim120c', ['b1', 'b2']], ['aim9x', ['w1']]]), load('Small bombs', 4, [['gbu39', ['b2'], 4], ['aim120c', ['b1']], ['aim9x', ['w1']]]), load('Heavy strike', 5, [['gbu12', ['w2', 'w3']], ['aim120d', ['b1', 'b2']], ['aim9x', ['w1']]])],
  text: 'Sees everything around it and shares it. Not the fastest, but it usually shoots before it is seen.' });

// ---------------------------------------------------------------- Russia
jet('mig23ml', { name: 'MiG-23ML', maker: 'Mikoyan-Gurevich', nation: 'ru', year: 1976, rank: 0, line: 'start', role: 'Swing-wing interceptor', m: 10230, fuel: 3700, len: 16.7, S: 35.6, span: 13.97, k: 0.321, cla: 2.22, amax: 25, T: [83600, 127500], n: 1, eng: 'jet', vsl: 1.12, valt: 2.35, g: [7.5, -3], roll: 180, pit: 2.6, rcs: 7, hot: 1.25, cd0: 0.021,
  sweep: { min: 16, max: 72, k: 0.900, cla: 1.42, cd0: 0.0185, sched: [[0.5, 0], [0.72, 0.5], [0.92, 0.55], [1.05, 1]] },
  radar: { name: 'Sapfir-23ML', rng: 55, gim: 30, pd: 0, irst: 25 }, rwr: 1, cm: [60, 0], gun: { id: 'gsh23', n: 1, ammo: 200 },
  loads: [load('Interceptor', 1, [['r23r', ['w1'], 1, 'one'], ['r23t', ['w1'], 1, 'other'], ['r60', ['f1']]]), load('Bombs', 2, [['fab500', ['w1']], ['fab250', ['f1']]]), load('Twin R-60M', 3, [['r24r', ['w1'], 1, 'one'], ['r24t', ['w1'], 1, 'other'], ['r60m', ['f1'], 2]]), load('Rockets', 4, [['s8', ['w1', 'f1']]])],
  text: 'Built to accelerate, climb and fire. Spread the wings to turn, sweep them back to run anyone down.' });
jet('mig29', { name: 'MiG-29', maker: 'Mikoyan', nation: 'ru', year: 1983, rank: 1, line: 'air', role: 'Frontline fighter', m: 10900, fuel: 3500, len: 17.32, S: 38, span: 11.36, k: 0.181, cla: 3.47, amax: 28, T: [49400, 81400], n: 2, vsl: 1.22, valt: 2.3, g: [9, -3], roll: 235, pit: 3.5, rcs: 9, hot: 1.3, cd0: 0.021,
  radar: { name: 'N019', rng: 75, gim: 65, pd: 1, tws: 1, irst: 28 }, rwr: 1, cm: [60, 0], gun: { id: 'gsh301', n: 1, ammo: 150 }, hmd: 1,
  loads: [load('Frontline', 1, [['r27r', ['w3']], ['r60m', ['w1', 'w2']]]), load('R-73', 2, [['r27r', ['w3']], ['r73', ['w2']], ['r60m', ['w1']]]), load('Bombs', 2, [['fab250', ['w2', 'w3']], ['r60m', ['w1']]]), load('Four R-73', 3, [['r27r', ['w3']], ['r73', ['w1', 'w2']]]), load('Rockets', 4, [['s8', ['w2', 'w3']], ['r73', ['w1']]])],
  text: 'Its helmet sight and R-73 let it shoot at targets well off the nose. Short on fuel, long on bite.' });
jet('su27', { name: 'Su-27S', maker: 'Sukhoi', nation: 'ru', year: 1985, rank: 2, line: 'air', role: 'Air superiority', m: 16380, fuel: 9400, len: 21.9, S: 62, span: 14.7, k: 0.160, cla: 3.09, amax: 32, T: [76200, 122600], n: 2, vsl: 1.13, valt: 2.35, g: [9, -3], roll: 240, pit: 3.5, rcs: 15, hot: 1.55, cd0: 0.0205, fbw: 1,
  radar: { name: 'N001', rng: 100, gim: 60, pd: 1, tws: 1, irst: 50 }, rwr: 2, cm: [96, 0], gun: { id: 'gsh301', n: 1, ammo: 150 }, hmd: 1,
  loads: [load('Long range', 1, [['r27r', ['f1', 'f2', 'n1']], ['r73', ['tip', 'w1']]]), load('R-27ER', 2, [['r27er', ['f1', 'f2', 'n1']], ['r73', ['tip', 'w1']]]), load('Bombs', 2, [['fab500', ['f1', 'f2', 'w2']], ['r73', ['tip']]]), load('Mixed seekers', 3, [['r27er', ['f1', 'f2']], ['r27et', ['w2']], ['r73', ['tip', 'w1']]]), load('Full ten', 5, [['r27er', ['f1', 'f2', 'n1']], ['r27et', ['w2']], ['r73', ['tip', 'w1']]])],
  text: 'Enormous range, ten missiles and beautiful handling at any speed. A big target, but rarely an easy one.' });
jet('su57', { name: 'Su-57', maker: 'Sukhoi', nation: 'ru', year: 2020, rank: 3, line: 'air', role: 'Stealth fighter', m: 18500, fuel: 10300, len: 20.1, S: 78.8, span: 14.1, k: 0.146, cla: 3.39, amax: 65, T: [93100, 147000], n: 2, vsl: 1.15, valt: 2.1, g: [9, -3], roll: 270, pit: 4.8, rcs: 0.2, hot: 1.15, cd0: 0.0185, tvc: 18, fbw: 1, sup: 1,
  radar: { name: 'N036', rng: 220, gim: 110, pd: 1, tws: 10, aesa: 1, irst: 80 }, rwr: 3, cm: [64, 64], gun: { id: 'gsh301', n: 1, ammo: 150 }, hmd: 1,
  loads: [load('Internal', 1, [['r77', ['b1', 'b2']], ['r74m', ['b3']]]), load('Guided strike', 2, [['kh38', ['b1']], ['r77', ['b2']], ['r74m', ['b3']]]), load('R-77M', 3, [['r77m', ['b1', 'b2']], ['r74m', ['b3']]]), load('Guided bombs', 4, [['kab500', ['b1', 'b2']], ['r74m', ['b3']]]), load('Long reach', 5, [['r37m', ['b1']], ['r77m', ['b2']], ['r74m', ['b3']]])],
  text: 'Three-dimensional thrust vectoring, side-looking radars and hidden weapon bays. It can stop, turn and shoot.' });
jet('su25', { name: 'Su-25', maker: 'Sukhoi', nation: 'ru', year: 1981, rank: 1, line: 'multi', role: 'Close air support', m: 9500, fuel: 3000, len: 15.53, S: 33.7, span: 14.36, k: 0.237, cla: 3.28, amax: 19, T: [40200, 40200], n: 2, eng: 'jet', vsl: 0.78, valt: 0.8, g: [6.5, -2], roll: 130, pit: 2.6, rcs: 12, hot: 0.8, cd0: 0.028, tough: 1.9, mcrit: 0.72,
  radar: null, rwr: 1, cm: [256, 0], gun: { id: 'gsh302', n: 1, ammo: 250 }, ground: 1,
  loads: [load('Close support', 1, [['s8', ['w2', 'w3']], ['fab250', ['w4', 'w5']], ['r60m', ['w1']]]), load('Bomb truck', 2, [['fab250', ['w2', 'w3', 'w4', 'w5']], ['r60m', ['w1']]]), load('Kh-25', 3, [['kh25', ['w4', 'w5']], ['s8', ['w2', 'w3']], ['r60m', ['w1']]]), load('Heavy rockets', 4, [['s13', ['w3', 'w4']], ['kh25', ['w5']], ['s8', ['w2']], ['r60m', ['w1']]]), load('Kh-29', 5, [['kh29', ['w5']], ['kh25', ['w4']], ['s8', ['w2', 'w3']], ['r60m', ['w1']]])],
  text: 'A titanium bathtub with ten pylons. Faster than its American rival and just as stubborn.' });
jet('mig31', { name: 'MiG-31', maker: 'Mikoyan', nation: 'ru', year: 1981, rank: 2, line: 'multi', role: 'Long-range interceptor', m: 21820, fuel: 13000, len: 22.69, S: 61.6, span: 13.46, k: 0.600, cla: 2.45, amax: 18, T: [93000, 152000], n: 2, vsl: 1.22, valt: 2.83, g: [5, -2], roll: 110, pit: 1.7, rcs: 20, hot: 2, cd0: 0.0185,
  radar: { name: 'Zaslon', rng: 200, gim: 70, pd: 1, tws: 10, irst: 40 }, rwr: 2, cm: [64, 64], gun: { id: 'gsh623', n: 1, ammo: 260 },
  loads: [load('Interceptor', 1, [['r33', ['f1', 'f2']], ['r60m', ['w1'], 2]]), load('Long patrol', 2, [['r33', ['f1', 'f2']], ['r60m', ['w1'], 2], ['t2300', ['w2']]]), load('Active radar', 3, [['r33', ['f1', 'f2']], ['r77', ['w1']]]), load('R-37M', 5, [['r37m', ['f1', 'f2']], ['r77', ['w1']]])],
  text: 'The fastest thing in the sky. It fires from the edge of space and leaves, and it must never turn with anyone.' });
jet('su35', { name: 'Su-35S', maker: 'Sukhoi', nation: 'ru', year: 2014, rank: 3, line: 'multi', role: 'Multirole fighter', m: 19000, fuel: 11500, len: 21.9, S: 62, span: 14.75, k: 0.123, cla: 3.91, amax: 65, T: [86300, 142000], n: 2, vsl: 1.15, valt: 2.25, g: [9, -3], roll: 260, pit: 4.6, rcs: 4, hot: 1.55, cd0: 0.0205, tvc: 18, fbw: 1,
  radar: { name: 'Irbis-E', rng: 230, gim: 110, pd: 1, tws: 8, irst: 70 }, rwr: 3, cm: [98, 98], gun: { id: 'gsh301', n: 1, ammo: 150 }, hmd: 1,
  loads: [load('Air superiority', 1, [['r77', ['f1', 'f2', 'n1', 'w2']], ['r73', ['tip', 'w1']]]), load('Kh-29', 2, [['kh29', ['w2', 'n1']], ['r77', ['f1', 'f2']], ['r73', ['tip', 'w1']]]), load('R-74M', 3, [['r77', ['f1', 'f2', 'n1', 'w2']], ['r74m', ['tip', 'w1']]]), load('Guided bombs', 4, [['kab500', ['f1', 'f2', 'n1']], ['r77', ['w2']], ['r74m', ['tip', 'w1']]]), load('Long reach', 5, [['r37m', ['w2']], ['r77m', ['f1', 'f2', 'n1']], ['r74m', ['tip', 'w1']]])],
  text: 'The Flanker with everything turned up: vectoring nozzles, a huge radar and twelve weapon stations.' });

// ---------------------------------------------------------------- Europe
jet('miragef1', { name: 'Mirage F1C-200', maker: 'Dassault', nation: 'eu', from: 'France', year: 1977, rank: 0, line: 'start', role: 'Interceptor', m: 7400, fuel: 3435, len: 15.3, S: 25, span: 8.44, k: 0.238, cla: 2.93, amax: 22, T: [49000, 70600], n: 1, eng: 'jet', vsl: 1.18, valt: 2.2, g: [7.5, -3], roll: 240, pit: 3.0, rcs: 4, hot: 1.05, cd0: 0.0195,
  radar: { name: 'Cyrano IV', rng: 60, gim: 45, pd: 0 }, rwr: 1, cm: [30, 30], gun: { id: 'defa', n: 2, ammo: 270 },
  loads: [load('Interceptor', 1, [['magic1', ['tip']], ['s530f', ['w1']]]), load('Bombs', 2, [['magic1', ['tip']], ['sc250', ['w1', 'w2', 'c1']]]), load('Magic 2', 3, [['magic2', ['tip']], ['s530f', ['w1']], ['t1000', ['c1']]]), load('Rockets', 4, [['magic2', ['tip']], ['sneb', ['w1', 'w2']]])],
  text: 'A fast, clean interceptor with a proper tail. Give it height and speed and it is a nasty surprise.' });
jet('mirage2000', { name: 'Mirage 2000C', maker: 'Dassault', nation: 'eu', from: 'France', year: 1984, rank: 1, line: 'air', role: 'Air defence', m: 7500, fuel: 3160, len: 14.36, S: 41, span: 9.13, k: 0.305, cla: 2.76, amax: 29, T: [64300, 95100], n: 1, vsl: 1.17, valt: 2.2, g: [9, -3.2], roll: 270, pit: 3.8, rcs: 2.5, hot: 1.0, cd0: 0.0175, fbw: 1,
  radar: { name: 'RDI', rng: 100, gim: 60, pd: 1, tws: 1 }, rwr: 2, cm: [60, 60], gun: { id: 'defa4', n: 2, ammo: 250 },
  loads: [load('Air defence', 1, [['magic2', ['w1']], ['s530d', ['w2']]]), load('Bombs', 2, [['magic2', ['w1']], ['sc250', ['f1', 'f2', 'c1']]]), load('Long patrol', 3, [['magic2', ['w1']], ['s530d', ['w2']], ['t1400', ['c1']]]), load('Rockets', 4, [['magic2', ['w1']], ['sneb', ['w2']]])],
  text: 'A pure delta that snaps round instantly, then bleeds speed. Win in the first turn, or leave.' });
jet('gripen', { name: 'JAS 39C Gripen', maker: 'Saab', nation: 'eu', from: 'Sweden', year: 2002, rank: 2, line: 'air', role: 'Multirole fighter', m: 6800, fuel: 2270, len: 14.1, S: 30, span: 8.4, k: 0.205, cla: 3.15, amax: 28, T: [54000, 80500], n: 1, vsl: 1.15, valt: 2.0, g: [9, -3], roll: 260, pit: 4.2, rcs: 1.2, hot: 0.9, cd0: 0.0195, fbw: 1,
  radar: { name: 'PS-05/A', rng: 120, gim: 60, pd: 1, tws: 4 }, rwr: 3, cm: [80, 80], gun: { id: 'bk27', n: 1, ammo: 120 }, hmd: 1,
  loads: [load('Air defence', 1, [['aim9l', ['tip']], ['aim120b', ['w1', 'w2']]]), load('Maverick', 2, [['aim9l', ['tip']], ['agm65', ['w1', 'w2']]]), load('IRIS-T', 3, [['irist', ['tip']], ['aim120c', ['w1', 'w2']]]), load('Laser bombs', 4, [['irist', ['tip']], ['gbu12', ['w2', 'c1']], ['aim120c', ['w1']]]), load('Meteor', 5, [['irist', ['tip']], ['meteor', ['w1', 'w2']]])],
  text: 'Tiny, hard to see on radar and cheap to run. With Meteor it reaches further than jets twice its size.' });
jet('typhoon', { name: 'Eurofighter Typhoon', maker: 'Eurofighter', nation: 'eu', from: 'Germany', year: 2003, rank: 3, line: 'air', role: 'Air superiority', m: 11000, fuel: 4996, len: 15.96, S: 51.2, span: 10.95, k: 0.186, cla: 2.94, amax: 32, T: [60000, 90000], n: 2, vsl: 1.25, valt: 2.05, g: [9, -3], roll: 255, pit: 4.2, rcs: 0.8, hot: 1.1, cd0: 0.0178, fbw: 1, sup: 1,
  radar: { name: 'Captor', rng: 160, gim: 70, pd: 1, tws: 6, irst: 70 }, rwr: 3, cm: [64, 128], gun: { id: 'bk27', n: 1, ammo: 150 }, hmd: 1,
  loads: [load('Quick reaction', 1, [['irist', ['w1']], ['aim120c', ['f1', 'f2']]]), load('Laser bombs', 2, [['irist', ['w1']], ['aim120c', ['f1', 'f2']], ['gbu16', ['w2', 'w3']]]), load('Eight and two', 3, [['irist', ['w1']], ['aim120c', ['f1', 'f2', 'w2', 'w3']]]), load('Brimstone', 4, [['asraam', ['w1']], ['aim120c', ['f1', 'f2']], ['brim', ['w2', 'w3'], 3]]), load('Meteor', 5, [['asraam', ['w1']], ['meteor', ['f1', 'f2', 'w2']], ['t1000', ['c1']]])],
  text: 'Climbs like a rocket and holds its energy better than anything else. Best at high speed and high altitude.' });
jet('seaharrier', { name: 'Sea Harrier FRS.1', maker: 'British Aerospace', nation: 'eu', from: 'United Kingdom', year: 1980, rank: 1, line: 'multi', role: 'Jump jet', m: 6374, fuel: 2295, len: 14.5, S: 18.68, span: 7.7, k: 0.251, cla: 2.68, amax: 21, T: [95600, 95600], n: 1, eng: 'vector', vsl: 0.96, valt: 0.95, g: [7.8, -3], roll: 210, pit: 2.8, rcs: 6, hot: 0.85, cd0: 0.026, vtol: 1, mcrit: 0.84,
  radar: { name: 'Blue Fox', rng: 45, gim: 45, pd: 0 }, rwr: 1, cm: [40, 40], gun: { id: 'aden', n: 2, ammo: 260 },
  loads: [load('Combat air patrol', 1, [['aim9l', ['w1']]]), load('1000 lb bombs', 2, [['aim9l', ['w1']], ['sc1000', ['w2', 'c1']]]), load('Twin Sidewinders', 3, [['aim9l', ['w1'], 2]]), load('Rockets', 3, [['aim9l', ['w1']], ['sneb', ['w2']]]), load('Sea Eagle', 5, [['aim9m', ['w1'], 2], ['seaeagle', ['w2']]])],
  text: 'Four swivelling nozzles let it take off, land and stop in the air. In a slow fight, that is a dirty trick.' });
jet('tornado', { name: 'Tornado F.3', maker: 'Panavia', nation: 'eu', from: 'United Kingdom', year: 1986, rank: 2, line: 'multi', role: 'Long-range interceptor', m: 14500, fuel: 5990, len: 18.68, S: 31, span: 13.91, k: 0.201, cla: 3.49, amax: 22, T: [40500, 73500], n: 2, vsl: 1.2, valt: 2.2, g: [7.5, -3], roll: 180, pit: 2.6, rcs: 9, hot: 1.3, cd0: 0.0215, fbw: 1,
  sweep: { min: 25, max: 67, k: 0.566, cla: 2.36, cd0: 0.0185, sched: [[0.6, 0], [0.78, 0.45], [0.9, 0.6], [1.0, 1]] },
  radar: { name: 'Foxhunter', rng: 160, gim: 60, pd: 1, tws: 6 }, rwr: 3, cm: [90, 120], gun: { id: 'bk27', n: 1, ammo: 180 },
  loads: [load('Interceptor', 1, [['skyflash', ['f1', 'f2']], ['aim9l', ['w1', 'w2']]]), load('1000 lb bombs', 2, [['sc1000', ['f1', 'f2']], ['aim9l', ['w1', 'w2']]]), load('Long patrol', 3, [['skyflash', ['f1', 'f2']], ['aim9m', ['w1', 'w2']], ['t1400', ['w3']]]), load('Late standard', 5, [['aim120b', ['f1', 'f2']], ['asraam', ['w1', 'w2']]])],
  text: 'Made to wait far out over the sea and shoot first. Fast and stable at low level, and heavy in a turn.' });
jet('rafale', { name: 'Rafale C', maker: 'Dassault', nation: 'eu', from: 'France', year: 2006, rank: 3, line: 'multi', role: 'Omnirole fighter', m: 9850, fuel: 4700, len: 15.27, S: 45.7, span: 10.86, k: 0.185, cla: 2.95, amax: 32, T: [50000, 75000], n: 2, vsl: 1.13, valt: 1.8, g: [9, -3.2], roll: 270, pit: 4.3, rcs: 0.6, hot: 1.0, cd0: 0.0182, fbw: 1, sup: 1,
  radar: { name: 'RBE2', rng: 170, gim: 60, pd: 1, tws: 8, aesa: 1, irst: 70 }, rwr: 3, cm: [80, 112], gun: { id: 'm791', n: 1, ammo: 125 }, hmd: 1,
  loads: [load('Air defence', 1, [['micair', ['tip']], ['micaem', ['w1', 'f2']]]), load('Hammer', 2, [['micair', ['tip']], ['micaem', ['f2']], ['aasm', ['w2'], 3]]), load('Eight MICA', 3, [['micair', ['tip', 'w1']], ['micaem', ['w2', 'f2']]]), load('Exocet', 4, [['micair', ['tip']], ['micaem', ['w1', 'f2']], ['am39', ['c1']]]), load('Meteor', 5, [['micair', ['tip', 'w1']], ['micaem', ['w2']], ['meteor', ['f2']]])],
  text: 'Does everything on one sortie. Agile, well armed and very good at not being hit.' });

export const AIRCRAFT = A;

export const NATIONS = {
  us: { name: 'United States', short: 'USA', start: 'f5e', air: ['f15a', 'f14d', 'f22a'], multi: ['a10a', 'f16c', 'f35a'] },
  ru: { name: 'Russia', short: 'Russia', start: 'mig23ml', air: ['mig29', 'su27', 'su57'], multi: ['su25', 'mig31', 'su35'] },
  eu: { name: 'Europe', short: 'Europe', start: 'miragef1', air: ['mirage2000', 'gripen', 'typhoon'], multi: ['seaharrier', 'tornado', 'rafale'] },
};
/** Research points needed to unlock a jet, by rank. */
export const COST = [0, 2600, 7200, 15000];
/** The jet that must be owned first. */
export const parentOf = (id) => { const a = A[id], n = NATIONS[a.nation]; if (a.line === 'start') return null; const l = n[a.line], i = l.indexOf(id); return i ? l[i - 1] : n.start; };
export const treeOf = (n) => [NATIONS[n].start, ...NATIONS[n].air, ...NATIONS[n].multi];
