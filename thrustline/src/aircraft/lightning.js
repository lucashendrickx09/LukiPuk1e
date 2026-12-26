// The F-35 airframe shared by the A and the B, which swaps fuel and a gun for a lift fan and a nozzle that turns down.
import { MAT, tint } from './kit.js';
import { lamp, pylon } from './parts.js';

export const LIGHTNING = {
  cg: [0, 0, 8.75], tally: [3.0, 0.05], top: 2.62, wing: [6.9, 12.2], tip: [5.3, 0.06, 1.7], glass: '#4a3b1c', glassA: 0.5, move: { flap: 24, flapRoll: 16, slat: 18, stab: 22, stabRoll: 6, rud: 25 }, bays: { bayA: 90, bayB: -90 },
  st: { b1: [[0.52, -0.84, 7.95]], b2: [[0.94, -0.8, 7.95]], w1: [[4.55, -0.22, 9.7]], w2: [[3.72, -0.52, 9.1]], w3: [[2.6, -0.62, 8.6]] },
};

/** b: the jump-jet version. */
export function lightning(k, b) {
  const Z = 6.1;
  const L = k.loft([[0, 0.012, 0.0, -0.03, -0.015, 1.6, 1.6], [0.2, 0.14, 0.1, -0.12, -0.015, 1.6, 1.7], [0.7, 0.33, 0.26, -0.31, -0.02, 1.6, 1.8], [1.5, 0.54, 0.44, -0.54, -0.03, 1.65, 1.9], [2.5, 0.72, 0.58, -0.72, -0.04, 1.7, 2], [3.6, 0.86, 0.68, -0.86, -0.04, 1.75, 2.1], [4.8, 0.96, 0.8, -0.96, -0.03, 1.8, 2.4], [6, 1.1, 0.98, -1.04, 0, 1.9, 2.8], [7.5, 1.25, 1.08, -1.08, 0, 2, 3.2], [9.5, 1.28, 1.02, -1.06, 0, 2.1, 3.2], [11.5, 1.15, 0.88, -0.92, 0, 2.1, 2.8], [13, 0.92, 0.76, -0.74, 0.01, 2.1, 2.2], [14.0, 0.72, 0.68, -0.68, 0, 2, 2]], { nose: 1.36, n: 24, dz: 0.26, cut: { z0: 2.85, z1: 4.6, sill: [[2.85, 0.5], [4.6, 0.62]], floor: -0.42, wall: 0.05 }, lineOff: 1.7, lineStep: 1.3, longS: [0.48], longT: [-0.55, 0.55] });
  k.plate([[0.2, -0.56, 1.62], [0, -0.66, 1.55], [0, -0.78, 2.05], [0.2, -0.68, 2.2]], 0.02, MAT.lens); k.plate([[0, -0.66, 1.55], [-0.2, -0.56, 1.62], [-0.2, -0.68, 2.2], [0, -0.78, 2.05]], 0.02, MAT.lens);
  k.canopy([[2.3, 0.04, 0.58, 0.48], [2.5, 0.28, 0.74, 0.5], [2.95, 0.46, 1.05, 0.52], [3.6, 0.57, 1.31, 0.56], [4.25, 0.58, 1.37, 0.61], ...(b ? [[4.62, 0.54, 1.33, 0.66], [4.86, 0.44, 1.24, 0.74]] : [[4.9, 0.53, 1.29, 0.68], [5.45, 0.42, 1.15, 0.78]])], { m: tint(MAT.lens, '#33280f', 0.04, 0.4), frames: [{ z: 3.3, w: 0.07, rake: 0.3, th: 0.006 }], frameMat: MAT.black, rail: 0.05 });
  const H = k.loft(b ? [[4.56, 0.6, 1.14, 0.5, 0.68, 3, 3], [5.0, 0.69, 1.25, 0.5, 0.7, 3.2, 3], [6.2, 0.7, 1.29, 0.5, 0.72, 3, 3], [7.5, 0.58, 1.23, 0.6, 0.8, 2.4, 3], [9.0, 0.42, 1.1, 0.7, 0.88, 2, 3], [11, 0.2, 0.95, 0.7, 0.84, 2, 3]] : [[4.62, 0.46, 0.98, 0.6, 0.7, 2.4, 3], [5.3, 0.46, 1.12, 0.6, 0.7, 2.2, 3], [6.4, 0.42, 1.22, 0.6, 0.8, 2, 3], [8, 0.36, 1.16, 0.7, 0.9, 2, 3], [10.5, 0.2, 0.98, 0.7, 0.85, 2, 3]], { n: b ? 22 : 14, dz: 0.3, lines: false, capF: true });
  k.cockpit({ z: 4.0, y: 0.56, w: 0.36, floor: -0.9, panelZ: -0.78, screens: 1, hud: false, seat: 'mb', head: 0.4, coaming: 0.12 });
  k.both((s, S) => {
    // diverterless intake: bump, cheek and duct
    k.loft([[4.75, 0.4, 0.36, -0.7, -0.08, 4, 4, 1.12], [5.7, 0.52, 0.55, -0.88, -0.06, 3.2, 3.6, 1.16], [7, 0.62, 0.72, -0.98, 0, 2.6, 3.4, 1.16], [9, 0.7, 0.74, -0.98, 0.02, 2.4, 3.2, 1.06], [11, 0.66, 0.62, -0.82, 0, 2.4, 3, 0.92], [12.8, 0.4, 0.4, -0.5, 0, 2.2, 2.4, 0.78]], { n: 18, dz: 0.28, shearF: { y: 0.2, k: -0.36, kx: 0.5, x: 0.8, len: 1.3 }, mouth: { th: 0.03, depth: 2.2, r: 0.34, to: [0.75, -0.08], m: tint(MAT.duct, '#aeb3b5'), fan: false }, lineStep: 1.4 });
    k.ball([0.8, -0.06, 4.95], 0.3, MAT.paint, 18, [0.62, 1.5, 2.1]);
    k.wing([{ x: 1.3, y: 0.1, z: 6.45, c: 6.0, t: 0.03 }, { x: 1.75, y: 0.1, z: 7.05, c: 5.2, t: 0.04 }], { ribs: false, foilA: 0.8, foilB: 0.7 });
    k.wing([{ x: 1.2, y: 0.12, z: 6.72, c: 5.5, t: 0.05 }, { x: 1.7, y: 0.1, z: 7.06, c: 5.02, t: 0.05 }, { x: 5.0, y: 0.06, z: 9.29, c: 1.96, t: 0.045 }, { x: 5.35, y: 0.06, z: 9.75, c: 1.25, t: 0.03 }], { dev: [{ n: `slat${S}`, a: 1.95, b: 4.95, h: 0.1, h2: 0.2, le: true }, { n: `flap${S}`, a: 1.75, b: 4.7, h: 0.79, h2: 0.73 }] });
    k.wing([{ x: 1.3, y: 0.42, z: 10.15, c: 3.55, t: 0.05 }, { x: 2.24, y: 2.46, z: 11.95, c: 1.62, t: 0.036 }, { x: 2.32, y: 2.62, z: 12.25, c: 1.05, t: 0.03 }], { span: 'y', dev: [{ n: `rud${S}`, a: 0.62, b: 2.25, h: 0.72, h2: 0.68 }] });
    k.loft([[10.4, 0.2, 0.5, -0.5, 0, 3, 3, 1.18], [12, 0.24, 0.3, -0.4, -0.02, 3, 3, 1.24], [13.6, 0.18, 0.12, -0.18, -0.02, 3, 3, 1.24], [14.4, 0.05, 0.02, -0.06, -0.02, 2, 2, 1.22]], { n: 10, lines: false });
    k.node(`stab${S}`, { pivot: [1.32, -0.02, 13.25] }); k.in(`stab${S}`, () => k.wing([{ x: 1.32, y: -0.02, z: 12.0, c: 3.3, t: 0.045 }, { x: 1.5, y: -0.02, z: 12.12, c: 3.36, t: 0.045 }, { x: 3.2, y: -0.02, z: 13.45, c: 1.45, t: 0.036 }, { x: 3.44, y: -0.02, z: 13.85, c: 0.75, t: 0.03 }]));
    k.leg(`gear${S}`, { top: [1.45, -0.62, 9.55], foot: [1.85, -1.45, 9.65], r: 0.42, w: 0.3, strut: 0.075, up: 84, brace: [1.2, -0.7, 9.0], offset: 0.19, well: [8.6, 10.2, 1.25, 1.95], doors: [{ pts: [[1.72, -0.78, 8.65], [1.7, -0.74, 10.15], [1.25, -0.98, 10.15], [1.25, -1.0, 8.65]], open: 86 }] });
    k.bay('bay1', L, { z0: Z, z1: Z + 3.72, x0: 0.2, x1: 1.17, roof: -0.42, y: -1.045, leaves: false });
    k.node(`bayA${S}`, { pivot: [1.2, -1.06, Z], axis: [0, 0, 1] }); k.in(`bayA${S}`, () => k.plate([[0.74, -1.098, Z + 0.03], [1.2, -1.065, Z + 0.03], [1.2, -1.06, Z + 3.69], [0.74, -1.085, Z + 3.69]], 0.02));
    k.node(`bayB${S}`, { pivot: [0.18, -1.1, Z], axis: [0, 0, 1] }); k.in(`bayB${S}`, () => k.plate([[0.18, -1.108, Z + 0.03], [0.73, -1.1, Z + 0.03], [0.73, -1.087, Z + 3.69], [0.18, -1.092, Z + 3.69]], 0.02));
    lamp(k, [5.31, 0.06, 10.4], s, 0.025, [1, 0.5, 2.4]); lamp(k, [1.62, 0.3, 6.1], s, 0.02, [0.5, 0.5, 2.4]);
    k.detail(() => { k.plate([[0.75, 0.62, 3.0], [0.8, 0.55, 3.05], [0.82, 0.55, 3.25], [0.77, 0.62, 3.2]], 0.012, MAT.lens); k.rod([0.5, 0.0, 1.45], [0.6, 0.0, 1.42], 0.018, 0.005, MAT.steel, 6); });
  });
  if (!b) { // gun blister over the left intake
  k.loft([[5.6, 0.03, 0.72, 0.6, 0.66, 2, 2, -0.98], [6.1, 0.17, 0.95, 0.55, 0.7, 2, 2, -1.0], [7.4, 0.24, 1.06, 0.55, 0.75, 2, 2, -1.0], [9, 0.1, 0.95, 0.6, 0.75, 2, 2, -0.95]], { n: 12, lines: false }); k.gunPort([-0.98, 0.76, 5.85], 0.055, 1.2, { side: 'L' });
  }
  if (b) lift(k, L, H); else k.nozzle({ y: 0, z: 13.95, r0: 0.665, r1: 0.5, len: 1.35, petals: 15, open: 0.24, inner: 2.2, node: 'noz1', m: tint(MAT.petal, '#6a6c6d') });
  for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2, r = 0.5; k.in(b ? 'swvC' : 'noz1', () => k.plate([[Math.sin(a - 0.19) * r, Math.cos(a - 0.19) * r, 15.28], [Math.sin(a + 0.19) * r, Math.cos(a + 0.19) * r, 15.28], [Math.sin(a) * r * 0.95, Math.cos(a) * r * 0.95, 15.5]], 0.025, tint(MAT.petal, '#5d5f60'))); }
  k.leg('gearN', { top: [0, -0.75, 3.85], foot: [0, -1.58, 3.7], r: 0.29, w: 0.21, strut: 0.06, up: 88, fork: true, light: true, brace: [0, -0.85, 3.2], well: [2.6, 4.05, -0.26, 0.26], doors: [{ pts: [[0.26, -0.76, 2.65], [0.26, -0.86, 4.0], [0.01, -0.88, 4.0], [0.01, -0.78, 2.65]], open: 92 }, { pts: [[-0.26, -0.86, 4.0], [-0.26, -0.76, 2.65], [-0.01, -0.78, 2.65], [-0.01, -0.88, 4.0]], open: 92 }] });
   k.both(() => { pylon(k, 4.55, 0.0, 8.95, 1.7, 0.12, 0.05); });
}

/** Everything the B opens and turns to stand still in the air. Doors are nodes named stv…, the nozzle is swvA to swvC. */
function lift(k, L, H) {
  const dark = tint(MAT.dark, '#3a4043'), grey = tint(MAT.steel, '#7d8385'), both = (r, o) => { k.rings(r, o); k.rings(r, { ...o, inside: true }); }, FZ = 5.33, top = (z, x, o = 0.012) => H.skin(z, H.over(z, x), o);
  // lift fan in its duct, with a door hinged at the back
  k.hole([4.62, 6.04, -0.6, 0.6], 'stv', true); const ring = (y, r) => Array.from({ length: k.lod ? 12 : 28 }, (_, i) => { const a = (i / (k.lod ? 12 : 28)) * Math.PI * 2; return [Math.sin(a) * r, y, FZ + Math.cos(a) * r]; });
  k.detail(() => {
    k.rings([ring(1.12, 0.68), ring(1.0, 0.61), ring(0.42, 0.6)], { m: grey, inside: true }); k.rings([ring(1.12, 0.68), ring(1.0, 0.61), ring(0.42, 0.6)], { m: grey }); k.box([0, 0.36, FZ], [1.24, 0.06, 1.4], dark);
    for (const [x, z, w, d] of [[0, 4.63, 1.24, 0.03], [0, 6.03, 1.24, 0.03], [0.61, FZ, 0.03, 1.4], [-0.61, FZ, 0.03, 1.4]]) k.box([x, 0.78, z], [w, 0.7, d], dark);
    k.node('lfan', { pivot: [0, 0.55, FZ], axis: [0, 1, 0], ao: false }); k.in('lfan', () => { k.rev([[-0.02, 0.17], [0.1, 0.13], [0.17, 0.02]], { at: [0, 0.55, FZ], ax: 'y', m: grey, seg: 18 }); for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), q = (r, w, y) => [s * r + c * w, 0.55 + y, FZ + c * r - s * w]; k.plate([q(0.15, -0.035, 0.05), q(0.585, -0.075, 0.035), q(0.585, 0.075, -0.035), q(0.15, 0.035, -0.05)], 0.008, tint(MAT.steel, '#9aa1a4')); } });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.rod([0, 0.44, FZ], [Math.sin(a) * 0.6, 0.44, FZ + Math.cos(a) * 0.6], 0.025, 0.025, grey, 6, false); }
  });
  k.node('stvU', { pivot: top(6.06, 0) }); k.nodes.stvU.open = 64; k.in('stvU', () => { k.patch(H, 4.62, 6.05, (z) => [H.over(z, -0.6), H.over(z, 0.6)], { m: { ...MAT.paint, e: 8 }, th: 0.07, out: 0.012, n: 14, dz: 0.24 }); k.detail(() => { for (const x of [-0.3, 0, 0.3]) k.box([x, 1.17, 5.35], [0.05, 0.1, 1.2], MAT.gear); }); });
  // its way out below: a box with turning vanes, and two doors
  k.bay('stvD', L, { z0: 4.62, z1: 6.04, x0: -0.6, x1: 0.6, roof: -0.2, open: 98, kind: 'stv' });
  k.detail(() => { for (let i = 0; i < 7; i++) k.box([0, -0.42, 4.8 + i * 0.175], [1.12, 0.26, 0.022], tint(MAT.steel, '#8d9395'), { rx: 0.08 }); for (const x of [-0.3, 0.3]) k.box([x, -0.42, FZ], [0.03, 0.24, 1.26], grey); });
  // two doors over the extra air inlet
  k.hole([6.2, 7.42, -0.47, 0.47], 'stv', true); k.detail(() => { k.box([0, 0.66, 6.81], [0.98, 0.03, 1.26], tint(MAT.dark, '#15181a')); for (const [x, z, w, d] of [[0, 6.2, 0.98, 0.03], [0, 7.43, 0.98, 0.03], [0.48, 6.81, 0.03, 1.24], [-0.48, 6.81, 0.03, 1.24]]) k.box([x, 0.93, z], [w, 0.52, d], dark); for (let i = 0; i < 5; i++) k.rod([-0.45, 0.78, 6.4 + i * 0.2], [0.45, 0.78, 6.4 + i * 0.2], 0.014, 0.014, grey, 5, false); });
  k.both((s, S) => {
    k.node(`stvA${S}`, { pivot: top(6.2, 0.47), axis: [0, 0, -1] }); k.nodes[`stvA${S}`].open = 82; k.in(`stvA${S}`, () => k.patch(H, 6.2, 7.42, (z) => [H.over(z, 0.006), H.over(z, 0.47)], { m: { ...MAT.paint, e: 8 }, th: 0.04, out: 0.012, n: 7, dz: 0.4 }));
    // roll jets under the wings
    k.detail(() => { k.rev([[-0.012, 0.13], [-0.012, 0.09], [0.02, 0.08]], { at: [2.86, -0.045, 9.75], ax: 'y', m: grey, seg: 16 }); k.box([2.86, -0.03, 9.75], [0.42, 0.012, 0.44], dark); });
    k.node(`stvR${S}`, { pivot: [3.09, -0.045, 9.52], axis: [0, 0, 1] }); k.nodes[`stvR${S}`].open = 100; k.in(`stvR${S}`, () => k.plate([[2.63, -0.062, 9.52], [3.09, -0.05, 9.52], [3.09, -0.05, 9.98], [2.63, -0.062, 9.98]], 0.02, { ...MAT.paint, e: 8 }));
  });
  // the engine nozzle: three short lengths of pipe, each turning a third of the way down
  k.bay('stvN', L, { z0: 12.4, z1: 13.99, x0: -0.6, x1: 0.6, roof: 0.6, open: 86, kind: 'stv' }); const pipe = tint(MAT.titan, '#8b867d'), Y = 0.01, seg = (a, c, r) => k.rings([a, c].map((z) => Array.from({ length: k.lod ? 12 : 30 }, (_, i) => { const t = (i / (k.lod ? 12 : 30)) * Math.PI * 2; return [Math.sin(t) * r, Y + Math.cos(t) * r, z]; })), { m: pipe, capF: true, capB: true });
  both([0.6, 0.73].map((r) => Array.from({ length: 28 }, (_, i) => { const t = (i / 28) * Math.PI * 2; return [Math.sin(t) * r, Math.cos(t) * r, 13.985]; })), { m: dark });
  seg(12.42, 12.9, 0.575); k.ball([0, Y, 12.9], 0.578, pipe, 22);
  k.node('swvA', { pivot: [0, Y, 12.9] }); k.in('swvA', () => { seg(12.9, 13.2, 0.575); k.ball([0, Y, 13.2], 0.578, pipe, 22); });
  k.node('swvB', { parent: 'swvA', pivot: [0, Y, 13.2] }); k.in('swvB', () => { seg(13.2, 13.5, 0.575); k.ball([0, Y, 13.5], 0.578, pipe, 22); });
  k.node('swvC', { parent: 'swvB', pivot: [0, Y, 13.5] }); k.in('swvC', () => { seg(13.5, 13.98, 0.6); k.nozzle({ y: Y, z: 13.95, r0: 0.635, r1: 0.5, len: 1.35, petals: 15, open: 0.24, inner: 0.7, m: tint(MAT.petal, '#6a6c6d') }); });
  // gun in a pod under the belly
  k.loft([[6.3, 0.03, -1.26, -1.36, -1.31, 3, 3], [6.7, 0.16, -1.1, -1.5, -1.3, 3, 3], [7.6, 0.21, -1.02, -1.58, -1.28, 3, 3], [9.4, 0.2, -1.02, -1.56, -1.28, 3, 3], [10.7, 0.03, -1.12, -1.24, -1.18, 3, 3]], { n: 14, dz: 0.4, lines: false }); k.gunPort([0.03, -1.34, 6.34], 0.05, 0.9, { side: 'R' });
}
