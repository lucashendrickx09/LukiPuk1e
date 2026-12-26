import { MAT, tint } from '../kit.js';
import { lamp } from '../parts.js';

// B-2A: a flying wing, 21.0 m long, 52.4 m span, 5.2 m tall. Every edge lies in one of two directions, swept 33 degrees.
const T = 0.6494, le = (x) => T * x;
const W = [[0, 21.0], [4.9, 17.82], [7.9, 19.77], [15.96, 14.55], [22.97, 19.1]]; // trailing edge: x, z
const te = (x) => { for (let i = 0; i < W.length - 1; i++) if (x <= W[i + 1][0]) { const a = W[i], b = W[i + 1]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); } return 19.1 - (x - 22.97) * T; };
const st = (x, t, y, tw = 0) => ({ x, y, z: le(x), c: te(x) - le(x), t, tw });
export default {
  id: 'b2a', cg: [0, 0, 10.6], tally: [5.6, 0.4], top: 2.02, r: 1.8, wing: [3, 18], tip: [26.0, 0.1, 6.9], glass: '#2c2a1c', glassA: 0.5,
  move: { elv: 22, elvRoll: 18, flap: 0 }, brakes: { brakeU: -48, brakeD: 48 }, pods: [],
  hull: [[0, -1.1, 3], [0, -1.47, 9], [0, -0.2, 20.6], [26, 0, 17], [-26, 0, 17]],
  st: { b1: [[1.0, -0.42, 10.05]] },
  build(k) {
    const sill = [[2.25, 0.86], [3.2, 1.05], [4.2, 1.22], [5.0, 1.32]];
    const L = k.loft([[0.04, 0.1, -0.1, -0.16, -0.13], [0.5, 0.62, 0.22, -0.4, -0.13], [1.2, 1.15, 0.58, -0.7, -0.12], [2.2, 1.75, 0.94, -0.98, -0.1], [3.0, 2.15, 1.36, -1.14, -0.08], [3.9, 2.55, 1.75, -1.28, -0.06], [5.0, 2.95, 1.96, -1.4, -0.05], [6.6, 3.25, 2.02, -1.46, -0.04], [9, 3.4, 1.96, -1.47, -0.03], [11.5, 3.35, 1.68, -1.4, -0.03], [14, 3.0, 1.24, -1.16, -0.03], [17, 2.2, 0.7, -0.74, -0.03], [19.6, 1.05, 0.25, -0.3, -0.03], [20.9, 0.1, 0, -0.05, -0.03]], { n: 26, dz: 0.4, bell: [2.3, 1.75], bellB: [3.2, 1.7], cut: { z0: 2.27, z1: 5.0, sill, floor: 0.1, wall: 0.06, half: 1.3 }, lineStep: 2.4, lineOff: 5.2, longS: [0.5], longT: [-0.5, 0.5] });
    k.glazing(L, { z0: 2.27, z1: 5.0, sill, solid: [[2.27, 3.9, -0.028, 0.028], [4.02, 5.0, -0.5, 0.5], [4.72, 5.0, -1, 1]], posts: [[3.86, 0.1, 0.3], [2.31, 0.09]] });
    k.aside(-0.62, () => k.cockpit({ z: 4.05, y: 1.12, w: 0.42, floor: -0.92, panelZ: -0.74, screens: 4, head: 0.3, coaming: 0.05, hud: false }));
    k.aside(0.62, () => k.cockpit({ z: 4.05, y: 1.12, w: 0.42, floor: -0.92, panelZ: -0.74, screens: 4, head: 0.3, coaming: 0.05, hud: false, second: true }));
    k.detail(() => k.box([0, 0.72, 3.6], [0.4, 0.45, 0.9], MAT.black));
    k.both((s, S) => {
      const w = k.wing([st(0, 0.088, -0.1), st(2.4, 0.095, -0.08), st(4.9, 0.115, -0.04), st(7.9, 0.1, 0), st(11.9, 0.112, 0), st(15.96, 0.15, 0, 1), st(22.97, 0.115, 0, 0.4), { x: 26.2, y: 0, z: le(26.2), c: 0.06, t: 0.1 }], { sub: 3, foilA: 0.62, foilB: 1.0, dev: [{ n: `elvA${S}`, a: 0.25, b: 2.2, h: 0.93, h2: 0.92 }, { n: `elvB${S}`, a: 8.6, b: 15.2, h: 0.885, h2: 0.72 }, { n: `elvC${S}`, a: 16.6, b: 19.2, h: 0.68 }] });
      const on = (x, z, up = 1, out = 0.012) => { const S0 = w.at(x), p = w.P(S0, Math.max(0, Math.min(1, (z - S0.z) / S0.c)), up); return [p[0], p[1] + out * up, z]; };
      // split drag rudders lie on the outer trailing edge, one above, one below
      for (const [n, up] of [['brakeU', 1], ['brakeD', -1]]) { const a = on(19.5, le(19.5) + 2.75, up), b = on(22.6, le(22.6) + 2.75, up); k.node(`${n}${S}`, { pivot: a, axis: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }); k.in(`${n}${S}`, () => { const q = [a, b, on(22.6, te(22.6) - 0.03, up, 0.006), on(19.5, te(19.5) - 0.03, up, 0.006)]; k.plate(up > 0 ? q : q.slice().reverse(), 0.02); }); }
      // engine housing on the upper side: toothed lip, buried duct, flat exhaust in a V-shaped trough
      const X = 4.35;
      k.loft([[7.3, 2.0, 1.74, 0.3, 0.72, 3, 4, X], [8.4, 2.2, 1.88, 0.3, 0.72, 3, 4, X], [10, 2.3, 1.8, 0.3, 0.72, 3, 4, X], [12.2, 2.15, 1.48, 0.3, 0.68, 3, 4, X], [14.3, 1.7, 1.06, 0.25, 0.55, 3, 4, X], [15.1, 1.5, 0.9, 0.2, 0.46, 3, 4, X]], { n: 30, dz: 0.3, lines: false, bell: [3.6, 1.35], shearF: { f: (x) => 0.95 * Math.abs(((Math.abs(x + 0.02) * 1.24) % 1.98) - 0.99) * -1 + 0.3 + x * 0.36, len: 2.0 }, mouth: { th: 0.05, depth: 2.3, r: 0.62, to: [X, 0.95], fan: false, m: tint(MAT.duct, '#6b7074') } });
      k.detail(() => { // slot that swallows the slow air next to the skin
        const p = [on(X - 1.45, 6.75), on(X + 1.45, 7.75), on(X + 1.42, 8.0), on(X - 1.42, 7.05)]; k.plate(p.reverse(), 0.03, MAT.dark);
      });
      const tr = [on(3.05, 14.5, 1, 0.02), on(5.65, 14.5, 1, 0.02), on(5.55, 16.7, 1, 0.02), on(4.35, 17.65, 1, 0.02), on(3.15, 16.3, 1, 0.02)]; k.plate(tr.slice().reverse(), 0.03, tint(MAT.titan, '#4a4744', 0.6, 0.4));
      k.plate([[3.05, 0.4, 15.11], [5.65, 0.4, 15.11], [5.3, 0.8, 15.11], [3.4, 0.8, 15.11]], 0.05, MAT.hot);
      (k.anchors.exhaust ||= []).push({ p: [X * s, 0.72, 15.3], r: 0.42, r0: 1.3, len: 0.4, petals: 0, open: 0.02, node: 'hull', flat: 3 });
      k.bay('bay1', L, { z0: 6.9, z1: 13.2, x0: 0.14, x1: 1.86, roof: 0.72 });
      k.leg(`gear${S}`, { top: [6.1, -0.3, 12.5], foot: [6.1, -2.62, 12.55], r: 0.56, w: 0.34, twin: 0.72, tandem: 1.24, strut: 0.15, axis: [1, 0, 0], up: 88, brace: [6.1, -0.3, 11.2], well: [9.2, 13.4, 5.45, 6.8], doors: [{ pts: [[6.84, -0.86, 9.25], [6.84, -0.72, 13.35], [5.42, -0.86, 13.35], [5.42, -0.98, 9.25]], open: 88 }] });
      lamp(k, [25.6, 0.02, 16.9], s, 0.045); k.detail(() => { for (const [x, z] of [[0.55, 1.1], [1.1, 1.9]]) k.ball(on(x, z, -1, 0), 0.035, MAT.black, 8); });
    });
    k.leg('gearN', { top: [0, -0.75, 5.6], foot: [0, -2.7, 5.4], r: 0.48, w: 0.27, twin: 0.5, strut: 0.11, up: -88, light: true, brace: [0, -0.8, 6.7], well: [5.3, 6.75, -0.42, 0.42], doors: [{ pts: [[0.42, -1.36, 5.35], [0.42, -1.42, 6.7], [0.01, -1.46, 6.7], [0.01, -1.4, 5.35]], open: 92 }, { pts: [[-0.42, -1.42, 6.7], [-0.42, -1.36, 5.35], [-0.01, -1.4, 5.35], [-0.01, -1.46, 6.7]], open: 92 }] });
    k.anchor('gun', { p: [0, -0.1, 0] });
  },
  marks: [
    { k: 'usaf', v: 'T', z: 13.4, h: -13.2, s: 0.5 }, { k: 'usaf', v: 'B', z: 13.4, h: 13.2, s: 0.5 }, { k: 'stencils', v: 'B', z: 10, h: 4, l: 8, n: 40, s: 0.05, both: true }, { k: 'stencils', v: 'T', z: 11, h: 8, l: 5, n: 20, s: 0.045, both: true },
  ],
  schemes: [
    { name: 'Dark grey', type: 0, a: '#474d52', u: '#474d52', radome: '#3f454a', accent: '#474d52', die: '#3a4044', under: -9, soft: 0.1, gloss: 0.62, wear: 0.13, ink: '#2b3034' },
    { name: 'Night black', type: 0, a: '#23272a', u: '#23272a', radome: '#1d2023', accent: '#23272a', die: '#1a1d1f', under: -9, soft: 0.1, gloss: 0.6, wear: 0.13, ink: '#3a4044' },
    { name: 'Two greys', type: 1, a: '#474d52', b: '#5c646a', c: '#3a4044', u: '#4f565b', radome: '#3f454a', accent: '#474d52', die: '#3a4044', scale: 0.1, seed: 5.5, soft: 0.2, under: -9, gloss: 0.62, wear: 0.16, ink: '#22272b' },
  ],
};
