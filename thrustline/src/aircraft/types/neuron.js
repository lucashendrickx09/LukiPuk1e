import { MAT, tint } from '../kit.js';
import { lamp } from '../parts.js';

// nEUROn: a pilotless flying wing, 9.3 m long, 12.5 m span, one engine, two weapon bays.
const T = 1.0, X1 = 3.6, X2 = 5.55, X3 = 6.24, LC = 9.3, le = (x) => T * x, te = (x) => (x < X1 ? LC - T * x : x < X2 ? LC - T * X1 + T * (x - X1) : LC - T * X1 + T * (X2 - X1) - (x - X2) * 1.0);
const st = (x, t, y = 0) => ({ x, y, z: le(x), c: te(x) - le(x), t });
export default {
  id: 'neuron', cg: [0, 0, 4.95], tally: [2.6, 0.2], top: 1.02, r: 1.0, wing: [2, 7.5], tip: [6.1, 0.02, 1.9],
  move: { elv: 24, elvRoll: 18, flap: 0 }, brakes: { brakeU: -50, brakeD: 50 }, pods: [],
  hull: [[0, -0.5, 1.4], [0, -0.68, 4.5], [0, -0.1, 9.1], [6.2, 0, 7], [-6.2, 0, 7]],
  st: { b1: [[0.86, -0.32, 4.75]] },
  build(k) {
    const L = k.loft([[0.02, 0.04, -0.04, -0.08, -0.06], [0.3, 0.34, 0.12, -0.2, -0.06], [0.9, 0.75, 0.34, -0.42, -0.05], [1.7, 1.15, 0.56, -0.58, -0.04], [2.6, 1.45, 0.72, -0.66, -0.03], [3.8, 1.65, 0.84, -0.69, -0.02], [5.2, 1.6, 0.78, -0.68, -0.02], [6.6, 1.3, 0.56, -0.54, -0.02], [8, 0.75, 0.28, -0.3, -0.02], [9.2, 0.08, 0.0, -0.05, -0.02]], { n: 26, dz: 0.25, bell: [2.4, 1.5], bellB: [3.2, 1.4], lineStep: 1.2, lineOff: 1.8, longS: [0.5], longT: [-0.5, 0.5] });
    // single intake on top with a pointed lip, and a flat exhaust in a trough ahead of the tail
    k.loft([[2.05, 0.62, 0.78, 0.2, 0.44, 3, 4], [2.7, 0.72, 0.96, 0.25, 0.46, 3, 4], [3.8, 0.78, 1.02, 0.3, 0.48, 3, 4], [5.4, 0.74, 0.92, 0.3, 0.46, 3, 4], [6.8, 0.62, 0.66, 0.2, 0.36, 3, 4], [7.7, 0.52, 0.42, 0.14, 0.24, 3, 4]], { n: 26, dz: 0.22, lines: false, bell: [3, 1.2], shearF: { f: (x) => Math.abs(x) * 1.0 - 0.45, len: 1.2 }, mouth: { th: 0.03, depth: 1.5, r: 0.36, to: [0, 0.5], fan: false, m: tint(MAT.duct, '#6b7074') } });
    k.plate([[-0.46, 0.13, 7.71], [0.46, 0.13, 7.71], [0.38, 0.36, 7.71], [-0.38, 0.36, 7.71]], 0.03, MAT.hot); (k.anchors.exhaust ||= []).push({ p: [0, 0.26, 7.85], r: 0.22, r0: 0.5, len: 0.2, petals: 0, open: 0.02, node: 'hull', flat: 3 });
    k.both((s, S) => {
      const w = k.wing([st(0, 0.09, -0.05), st(1.0, 0.105, -0.03), st(2.2, 0.12), st(X1, 0.13), st(X2, 0.115), { x: X3, y: 0, z: le(X3), c: te(X3) - le(X3), t: 0.08 }], { sub: 3, foilA: 0.62, foilB: 1.0, dev: [{ n: `elvA${S}`, a: 0.3, b: 1.6, h: 0.9, h2: 0.87 }, { n: `elvB${S}`, a: 1.8, b: 3.4, h: 0.86, h2: 0.7 }, { n: `elvC${S}`, a: 3.8, b: 4.6, h: 0.72 }] });
      const on = (x, z, up = 1, out = 0.008) => { const S0 = w.at(x), p = w.P(S0, Math.max(0, Math.min(1, (z - S0.z) / S0.c)), up); return [p[0], p[1] + out * up, z]; };
      for (const [n, up] of [['brakeU', 1], ['brakeD', -1]]) { const a = on(4.65, le(4.65) + 1.55, up), b = on(5.45, le(5.45) + 1.55, up); k.node(`${n}${S}`, { pivot: a, axis: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }); k.in(`${n}${S}`, () => { const q = [a, b, on(5.45, te(5.45) - 0.02, up, 0.004), on(4.65, te(4.65) - 0.02, up, 0.004)]; k.plate(up > 0 ? q : q.slice().reverse(), 0.012); }); }
      k.bay('bay1', L, { z0: 3.0, z1: 6.55, x0: 0.44, x1: 1.24, roof: 0.16, th: 0.03 });
      k.leg(`gear${S}`, { top: [1.75, -0.18, 5.7], foot: [1.75, -1.22, 5.75], r: 0.27, w: 0.17, strut: 0.06, axis: [1, 0, 0], up: 88, brace: [1.75, -0.2, 5.1], well: [4.4, 6.05, 1.5, 2.0], doors: [{ pts: [[2.02, -0.36, 4.45], [2.02, -0.3, 6.0], [1.48, -0.42, 6.0], [1.48, -0.48, 4.45]], open: 88 }] });
      lamp(k, [6.12, 0.02, 7.1], s, 0.026); k.plate([on(0.55, 1.2, -1, 0.012), on(0.95, 1.6, -1, 0.012), on(0.6, 2.0, -1, 0.012), on(0.2, 1.6, -1, 0.012)], 0.01, MAT.lens);
    });
    k.leg('gearN', { top: [0, -0.34, 2.0], foot: [0, -1.27, 1.9], r: 0.22, w: 0.14, strut: 0.05, up: -88, fork: true, light: true, brace: [0, -0.36, 2.6], well: [1.75, 2.75, -0.18, 0.18], doors: [{ pts: [[0.18, -0.56, 1.8], [0.18, -0.64, 2.72], [-0.18, -0.64, 2.72], [-0.18, -0.56, 1.8]], open: 92 }] });
    k.anchor('gun', { p: [0, -0.06, 0] }); k.anchor('eye', { p: [0, 0.42, 1.9] }); k.detail(() => { k.rod([0, -0.06, 0.05], [0, -0.06, -0.55], 0.018, 0.008, MAT.steel, 8); k.ball([0, 0.3, 1.0], 0.06, MAT.lens, 10); });
  },
  marks: [
    { k: 'france', v: 'T', z: 5.4, h: -3.4, s: 0.24 }, { k: 'france', v: 'B', z: 5.4, h: 3.4, s: 0.24 }, { k: 'text', v: 'T', z: 4.2, h: 2.2, t: 'nEUROn', s: 0.34, rot: 180 }, { k: 'stencils', v: 'B', z: 4.6, h: 1.6, l: 4, n: 26, s: 0.035, both: true }, { k: 'stencils', v: 'T', z: 5, h: 2.6, l: 2.6, n: 14, s: 0.035, both: true },
  ],
  schemes: [
    { name: 'Trials grey', type: 0, a: '#5a6268', u: '#5a6268', radome: '#50585e', accent: '#5a6268', die: '#4a5156', under: -9, soft: 0.1, gloss: 0.55, wear: 0.13, ink: '#c9cecf' },
    { name: 'Midnight', type: 0, a: '#262b2f', u: '#262b2f', radome: '#21262a', accent: '#262b2f', die: '#1e2225', under: -9, soft: 0.1, gloss: 0.6, wear: 0.13, ink: '#767f84' },
    { name: 'Pale sky', type: 0, a: '#93a3ac', u: '#a9b7be', radome: '#8b9ba4', accent: '#93a3ac', die: '#8b9ba4', under: -0.1, fade: 0.4, soft: 0.1, gloss: 0.5, wear: 0.16, ink: '#2b3338' },
  ],
};
