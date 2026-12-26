import { MAT, tint } from '../kit.js';
import { lamp } from '../parts.js';

// PAK DA: never shown in public. A flying wing of our own design: 23 m long, 53.4 m span, one notch in each half of the trailing edge.
const T = 0.6745, X1 = 14.1, X2 = 24.4, X3 = 26.7, LC = 22.6, le = (x) => T * x, te = (x) => (x < X1 ? LC - T * x : x < X2 ? LC - T * X1 + T * (x - X1) : LC - T * X1 + T * (X2 - X1) - (x - X2) * 0.9);
const st = (x, t, y = 0, tw = 0) => ({ x, y, z: le(x), c: te(x) - le(x), t, tw });
export default {
  id: 'pakda', cg: [0, 0, 11.5], tally: [6.2, 0.4], top: 2.2, r: 1.8, wing: [4, 19], tip: [26.3, 0.05, 7.6], glass: '#26302f', glassA: 0.5,
  move: { elv: 22, elvRoll: 18, flap: 0 }, brakes: { brakeU: -48, brakeD: 48 }, pods: [],
  hull: [[0, -1.2, 3.2], [0, -1.62, 10], [0, -0.2, 22], [26.5, 0, 18.6], [-26.5, 0, 18.6]],
  st: { b1: [[1.2, -0.5, 11.2]] },
  build(k) {
    const sill = [[2.6, 0.9], [3.6, 1.1], [5.3, 1.32]];
    const L = k.loft([[0.05, 0.1, -0.08, -0.16, -0.12], [0.6, 0.7, 0.24, -0.44, -0.12], [1.5, 1.35, 0.62, -0.8, -0.11], [2.55, 1.95, 0.98, -1.1, -0.1], [3.4, 2.35, 1.42, -1.28, -0.08], [4.4, 2.75, 1.84, -1.42, -0.06], [5.8, 3.15, 2.1, -1.54, -0.05], [8, 3.5, 2.18, -1.62, -0.04], [11, 3.6, 2.02, -1.62, -0.03], [14, 3.4, 1.62, -1.46, -0.03], [17, 2.7, 1.08, -1.1, -0.03], [20, 1.5, 0.5, -0.56, -0.03], [22.4, 0.12, 0.02, -0.08, -0.03]], { n: 26, dz: 0.45, bell: [2.6, 1.5], bellB: [3, 1.6], cut: { z0: 2.62, z1: 5.3, sill, floor: 0.12, wall: 0.06, half: 1.35 }, lineStep: 2.6, lineOff: 5.6, longS: [0.5], longT: [-0.5, 0.5] });
    k.glazing(L, { z0: 2.62, z1: 5.3, sill, solid: [[2.62, 4.0, -0.42, -0.37], [2.62, 4.0, 0.37, 0.42], [4.1, 5.3, -0.62, 0.62], [5.02, 5.3, -1, 1]], posts: [[3.98, 0.12, 0.3], [2.66, 0.09]] });
    k.aside(-0.64, () => k.cockpit({ z: 4.35, y: 1.12, w: 0.42, floor: -0.92, panelZ: -0.74, screens: 4, seat: 'k36', teal: false, head: 0.3, coaming: 0.05, hud: false }));
    k.aside(0.64, () => k.cockpit({ z: 4.35, y: 1.12, w: 0.42, floor: -0.92, panelZ: -0.74, screens: 4, seat: 'k36', teal: false, head: 0.3, coaming: 0.05, hud: false, second: true }));
    k.both((s, S) => {
      const w = k.wing([st(0, 0.085, -0.1), st(2.8, 0.1, -0.08), st(6, 0.115, -0.03), st(10, 0.12), st(X1, 0.15), st(X2, 0.12, 0, 0.4), { x: X3, y: 0, z: le(X3), c: te(X3) - le(X3), t: 0.08 }], { sub: 3, foilA: 0.62, foilB: 1.0, dev: [{ n: `elvA${S}`, a: 0.3, b: 3.6, h: 0.93, h2: 0.915 }, { n: `elvB${S}`, a: 8.2, b: 13.4, h: 0.85, h2: 0.72 }, { n: `elvC${S}`, a: 14.8, b: 19.3, h: 0.72 }] });
      const on = (x, z, up = 1, out = 0.012) => { const S0 = w.at(x), p = w.P(S0, Math.max(0, Math.min(1, (z - S0.z) / S0.c)), up); return [p[0], p[1] + out * up, z]; };
      for (const [n, up] of [['brakeU', 1], ['brakeD', -1]]) { const a = on(20, le(20) + 2.5, up), b = on(23.9, le(23.9) + 2.5, up); k.node(`${n}${S}`, { pivot: a, axis: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }); k.in(`${n}${S}`, () => { const q = [a, b, on(23.9, te(23.9) - 0.03, up, 0.006), on(20, te(20) - 0.03, up, 0.006)]; k.plate(up > 0 ? q : q.slice().reverse(), 0.02); }); }
      // engines buried further out than on the American type, breathing through flush slots with a slanted lip
      const X = 5.3;
      k.loft([[6.5, 1.35, 1.12, 0.3, 0.6, 3, 4, X], [7.9, 1.6, 1.5, 0.3, 0.62, 3, 4, X], [10, 1.75, 1.62, 0.3, 0.64, 3, 4, X], [12.6, 1.7, 1.4, 0.3, 0.62, 3, 4, X], [15.0, 1.5, 1.0, 0.25, 0.5, 3, 4, X], [16.6, 1.3, 0.72, 0.2, 0.42, 3, 4, X]], { n: 26, dz: 0.35, lines: false, bell: [3.2, 1.3], shearF: { f: (x) => x * 0.6745, len: 2.4 }, mouth: { th: 0.05, depth: 2.4, r: 0.55, to: [X, 0.75], fan: false, m: tint(MAT.duct, '#6b7074') } });
      const tr = [on(X - 1.2, 16.0, 1, 0.02), on(X + 1.2, 16.0, 1, 0.02), on(X + 1.1, 17.9, 1, 0.02), on(X - 1.1, 18.9, 1, 0.02)]; k.plate(tr.slice().reverse(), 0.03, tint(MAT.titan, '#4a4744', 0.6, 0.4)); k.plate([[X - 1.15, 0.36, 16.62], [X + 1.15, 0.36, 16.62], [X + 0.95, 0.64, 16.62], [X - 0.95, 0.64, 16.62]], 0.05, MAT.hot);
      (k.anchors.exhaust ||= []).push({ p: [X * s, 0.62, 16.8], r: 0.42, r0: 1.2, len: 0.4, petals: 0, open: 0.02, node: 'hull', flat: 3 });
      k.bay('bay1', L, { z0: 7.0, z1: 15.2, x0: 0.14, x1: 2.24, roof: 0.62 });
      k.leg(`gear${S}`, { top: [6.4, -0.35, 13.6], foot: [6.4, -2.85, 13.65], r: 0.58, w: 0.36, twin: 0.76, tandem: 1.3, strut: 0.16, axis: [1, 0, 0], up: 88, brace: [6.4, -0.35, 12.2], well: [10.1, 14.5, 5.7, 7.1], doors: [{ pts: [[7.14, -0.95, 10.15], [7.14, -0.82, 14.45], [5.68, -0.98, 14.45], [5.68, -1.1, 10.15]], open: 88 }] });
      lamp(k, [26.4, 0.02, 18.4], s, 0.045); k.detail(() => { for (const [x, z] of [[0.6, 1.3], [1.2, 2.2]]) k.ball(on(x, z, -1, 0), 0.035, MAT.black, 8); });
    });
    k.leg('gearN', { top: [0, -0.8, 6.0], foot: [0, -2.93, 5.8], r: 0.5, w: 0.28, twin: 0.54, strut: 0.12, up: -88, light: true, brace: [0, -0.85, 7.1], well: [5.4, 6.9, -0.44, 0.44], doors: [{ pts: [[0.44, -1.46, 5.45], [0.44, -1.53, 6.85], [0.01, -1.57, 6.85], [0.01, -1.5, 5.45]], open: 92 }, { pts: [[-0.44, -1.53, 6.85], [-0.44, -1.46, 5.45], [-0.01, -1.5, 5.45], [-0.01, -1.57, 6.85]], open: 92 }] });
    k.anchor('gun', { p: [0, -0.1, 0] });
  },
  marks: [
    { k: 'vks', v: 'T', z: 15.6, h: 17.2, s: 0.7, both: true }, { k: 'vks', v: 'B', z: 15.6, h: 17.2, s: 0.7, both: true }, { k: 'text', v: 'S', z: 5.6, h: 0.5, t: '01', s: 0.42, ink: '#a3232c' }, { k: 'stencils', v: 'B', z: 11, h: 4, l: 9, n: 40, s: 0.05, both: true }, { k: 'stencils', v: 'T', z: 12, h: 9, l: 5, n: 20, s: 0.045, both: true },
  ],
  schemes: [
    { name: 'Blue-black', type: 0, a: '#3c464f', u: '#3c464f', radome: '#353e46', accent: '#3c464f', die: '#2f373e', under: -9, soft: 0.1, gloss: 0.6, wear: 0.13, ink: '#8f9aa2' },
    { name: 'Trials white', type: 0, a: '#d9dddd', u: '#d9dddd', radome: '#c9cecd', accent: '#d9dddd', die: '#b9c0c0', under: -9, soft: 0.1, gloss: 0.44, wear: 0.16, ink: '#2a3036' },
    { name: 'Two-tone night', type: 1, a: '#2d343a', b: '#48535c', c: '#2d343a', u: '#39434b', radome: '#2d343a', accent: '#2d343a', die: '#262c31', scale: 0.1, seed: 8.2, soft: 0.2, under: -9, gloss: 0.6, wear: 0.13, ink: '#8f9aa2' },
  ],
};
