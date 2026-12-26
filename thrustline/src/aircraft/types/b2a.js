import { MAT, tint } from '../kit.js';
import { lamp, crew } from '../parts.js';

// B-2A: a flying wing, 21.0 m long, 52.4 m span, 5.2 m tall. Every edge in plan lies in one of two directions.
const T = 0.69, TIP = 26.18, le = (x) => T * x;
const W = [[0, 20.42], [4.05, 17.63], [7.12, 19.62], [13.55, 15.12], [22.05, 20.97]]; // trailing edge: x, z
const te = (x) => { for (let i = 0; i < W.length - 1; i++) if (x <= W[i + 1][0]) { const a = W[i], b = W[i + 1]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); } return 20.97 - ((x - 22.05) * (20.97 - le(TIP))) / (TIP - 22.05); };
const st = (x, t, cam = 0, y = 0) => ({ x, y, z: le(x), c: te(x) - le(x), t, cam });
export default {
  id: 'b2a', cg: [0, 0, 9.7], tally: [5.2, 0.5], top: 1.8, r: 1.8, wing: [3, 18], tip: [26.0, 0, 8.6], glass: '#2c2a1c', glassA: 0.5,
  move: { elv: 22, elvRoll: 18, flap: 0 }, brakes: { brakeU: -48, brakeD: 48 }, pods: [],
  hull: [[0, -0.2, 1], [0, -1.34, 7], [0, -0.1, 20], [26, 0, 18.1], [-26, 0, 18.1]],
  st: { b1: [[0.92, -0.5, 9.35]] },
  build(k) {
    // the hump: a sharp shelf of a nose, then a deep belly, flowing out into the wing all round
    const sill = [[1.46, 0.7], [2.4, 0.7], [3.3, 0.7], [4.15, 0.7]];
    const L = k.loft([[0.04, 0.05, 0.03, -0.03, 0], [0.5, 0.7, 0.25, -0.09, 0], [1.0, 1.4, 0.49, -0.13, 0], [1.4, 1.9, 0.69, -0.18, 0], [1.8, 2.3, 0.93, -0.42, 0], [2.4, 2.65, 1.26, -0.77, 0], [2.95, 2.85, 1.54, -1.01, 0], [3.6, 2.95, 1.7, -1.21, 0], [4.4, 3.0, 1.78, -1.31, 0], [6.0, 3.0, 1.8, -1.34, 0], [7.5, 3.0, 1.79, -1.33, 0], [9, 2.98, 1.74, -1.28, 0], [10.9, 2.92, 1.64, -1.16, 0], [12.7, 2.8, 1.35, -1.0, 0], [15.2, 2.4, 0.84, -0.7, 0], [17.3, 1.8, 0.42, -0.4, 0], [18.8, 1.1, 0.17, -0.22, 0], [20.3, 0.12, 0.02, -0.04, 0]], { n: 32, dz: 0.35, bell: [2.3, 3.5], bellB: [3.2, 1.7], cut: { z0: 1.48, z1: 4.15, sill, floor: -0.12, wall: 0.06, half: 1.3 }, lineStep: 2.4, lineOff: 5.2, longS: [0.5], longT: [-0.5, 0.5] });
    // low wrap-round windows: two in front, one each side, under a solid roof
    k.glazing(L, { z0: 1.48, z1: 4.15, sill, solid: [[1.48, 2.5, -0.03, 0.03], [4.02, 4.15, -1, 1]], posts: [[2.86, 0.1, 0.35], [1.52, 0.07]] });
    k.patch(L, 2.34, 4.15, (z) => { const a = L.atY(z, 1.17); return [-a, a]; }, { th: 0.05, n: 16, dz: 0.2 });
    crew(k, L, { x: 0.6, z: 3.05, y: 0.67, w: 0.42, floor: -0.85, panelZ: -0.7, hood: 0.26, screens: 4, head: 0.28, coaming: 0.04, engines: 4 });
    k.both((s, S) => {
      const w = k.wing([st(0, 0.076, -0.008), st(2.4, 0.086, -0.01), st(4.05, 0.088, -0.02), st(7.12, 0.07, -0.011), st(10, 0.07, -0.006), st(13.55, 0.108, 0), st(22.05, 0.09, 0), { x: TIP, y: 0, z: le(TIP), c: 0.06, t: 0.1 }], { sub: 3, foilA: 0.62, foilB: 1.0, dev: [{ n: `elvA${S}`, a: 0.2, b: 2.6, h: 0.93, h2: 0.915 }, { n: `elvB${S}`, a: 7.7, b: 13.2, h: 0.887, h2: 0.735 }, { n: `elvC${S}`, a: 13.9, b: 17.9, h: 0.72 }] });
      const on = (x, z, up = 1, out = 0.012) => { const S0 = w.at(x), p = w.P(S0, Math.max(0, Math.min(1, (z - S0.z) / S0.c)), up); return [p[0], p[1] + out * up, z]; };
      // split drag rudders lie on the outer trailing edge, one above, one below
      for (const [n, up] of [['brakeU', 1], ['brakeD', -1]]) { const a = on(18.2, le(18.2) + 4.0, up), b = on(21.8, le(21.8) + 4.0, up); k.node(`${n}${S}`, { pivot: a, axis: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }); k.in(`${n}${S}`, () => { const q = [a, b, on(21.8, te(21.8) - 0.03, up, 0.006), on(18.2, te(18.2) - 0.03, up, 0.006)]; k.plate(up > 0 ? q : q.slice().reverse(), 0.02); }); }
      // engine housing on the upper side: toothed lip, buried duct, flat exhaust in a trough of heat-stained metal
      const X = 4.1;
      k.loft([[6.0, 1.52, 1.06, 0.15, 0.36, 3, 4, X], [7.0, 1.68, 1.12, 0.15, 0.34, 3, 4, X], [9, 1.75, 1.08, 0.12, 0.32, 3, 4, X], [11, 1.7, 0.9, 0.08, 0.28, 3, 4, X], [13, 1.55, 0.62, 0.02, 0.2, 3, 4, X], [14.6, 1.38, 0.4, -0.05, 0.12, 3, 4, X], [15.1, 1.32, 0.33, -0.08, 0.08, 3, 4, X]], { n: 30, dz: 0.3, lines: false, bell: [3.6, 1.35], shearF: { f: (x) => { const u = Math.abs(x) / 0.76; return u < 1 ? 0.55 * (1 - u) : 0.2 * (u - 1); }, len: 2.0 }, mouth: { th: 0.05, depth: 2.3, r: 0.55, to: [X, 0.5], fan: false, m: tint(MAT.duct, '#6b7074') } });
      k.detail(() => { // slot that swallows the slow air next to the skin
        const p = (i, d) => { const x = X - 1.4 + i * 0.7; return on(x, 5.52 + (i % 2 ? 0.42 : 0) * -1 + 0.2 + d); }; for (let i = 0; i < 4; i++) k.plate([p(i, 0), p(i + 1, 0), p(i + 1, 0.2), p(i, 0.2)].reverse(), 0.02, MAT.dark);
      });
      const hot = tint(MAT.titan, '#5a5550', 0.55, 0.45); // the trough
      for (const [a, b] of [[2.85, X], [X, 5.42]]) { const f = (x) => 14.75 + Math.abs(x - X) * 0.62, g = (x) => te(x) - 0.5, q = [on(a, f(a), 1, 0.016), on(b, f(b), 1, 0.016), on(b, g(b), 1, 0.016), on(a, g(a), 1, 0.016)]; k.plate(q.slice().reverse(), 0.024, hot); }
      k.detail(() => { for (const x of [3.2, 3.65, 4.55, 5.0]) k.plate([on(x - 0.03, 15.5, 1, 0.024), on(x + 0.03, 15.5, 1, 0.024), on(x + 0.03, te(x) - 0.55, 1, 0.024), on(x - 0.03, te(x) - 0.55, 1, 0.024)].reverse(), 0.012, MAT.dark); });
      k.plate([[2.95, 0.0, 15.11], [5.25, 0.0, 15.11], [4.95, 0.3, 15.11], [3.25, 0.3, 15.11]], 0.05, MAT.hot);
      (k.anchors.exhaust ||= []).push({ p: [X * s, 0.28, 15.3], r: 0.36, r0: 1.2, len: 0.4, petals: 0, open: 0.02, node: 'hull', flat: 3 });
      k.bay('bay1', L, { z0: 6.2, z1: 12.5, x0: 0.12, x1: 1.7, roof: 0.36 });
      k.leg(`gear${S}`, { top: [6.1, -0.22, 11.0], foot: [6.1, -2.81, 11.1], r: 0.56, w: 0.34, twin: 0.72, tandem: 1.24, strut: 0.15, axis: [1, 0, 0], up: 88, brace: [6.1, -0.25, 9.7], well: [7.3, 11.9, 5.45, 6.8], doors: [{ pts: [[6.84, -0.74, 7.35], [6.84, -0.66, 11.85], [5.42, -0.76, 11.85], [5.42, -0.86, 7.35]], open: 88 }] });
      lamp(k, [25.6, 0.02, 17.9], s, 0.045); k.detail(() => { for (const [x, z] of [[0.55, 1.0], [1.0, 1.6]]) k.ball(on(x, z, -1, 0), 0.035, MAT.black, 8); });
    });
    k.detail(() => { // dark aerial windows round the nose
      const hug = (z0, z1, a, b) => k.patch(L, z0, z1, (z) => { const u = (z - z0) / (z1 - z0), [p, q] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u].map((x) => L.over(z, x)); return [Math.min(p, q), Math.max(p, q)]; }, { m: MAT.dark, n: 4, dz: 0.1, th: 0.012, out: 0.008 });
      hug(0.52, 0.78, [-0.06, 0.06], [-0.42, 0.42]); hug(0.78, 0.9, [-0.42, 0.42], [-0.34, 0.34]); for (const s of [-1, 1]) hug(1.12, 1.42, [s * 0.72, s * 1.02], [s * 0.86, s * 1.2]);
    });
    k.leg('gearN', { top: [0, -0.1, 1.85], foot: [0, -2.89, 1.45], r: 0.48, w: 0.27, twin: 0.5, strut: 0.11, up: -88, light: true, brace: [0, -0.3, 2.9], well: [1.75, 4.95, -0.42, 0.42], doors: [{ pts: [[0.42, -0.36, 1.85], [0.42, -1.22, 4.9], [0.01, -1.34, 4.9], [0.01, -0.46, 1.85]], open: 92 }, { pts: [[-0.42, -1.22, 4.9], [-0.42, -0.36, 1.85], [-0.01, -0.46, 1.85], [-0.01, -1.34, 4.9]], open: 92 }] });
    k.anchor('gun', { p: [0, -0.1, 0] });
  },
  marks: [
    { k: 'usaf', v: 'T', z: 14.6, h: -15.5, s: 0.5, rot: 90 }, { k: 'usaf', v: 'B', z: 14.6, h: 15.5, s: 0.5, rot: 90 }, { k: 'stencils', v: 'B', z: 10, h: 4, l: 7, n: 40, s: 0.05, both: true }, { k: 'stencils', v: 'T', z: 10.5, h: 8, l: 5, n: 20, s: 0.045, both: true },
  ],
  schemes: [
    { name: 'Dark grey', type: 0, a: '#474d52', u: '#474d52', radome: '#3f454a', accent: '#474d52', die: '#3a4044', under: -9, soft: 0.1, gloss: 0.62, wear: 0.13, ink: '#2b3034' },
    { name: 'Night black', type: 0, a: '#23272a', u: '#23272a', radome: '#1d2023', accent: '#23272a', die: '#1a1d1f', under: -9, soft: 0.1, gloss: 0.6, wear: 0.13, ink: '#3a4044' },
    { name: 'Two greys', type: 1, a: '#474d52', b: '#5c646a', c: '#3a4044', u: '#4f565b', radome: '#3f454a', accent: '#474d52', die: '#3a4044', scale: 0.1, seed: 5.5, soft: 0.2, under: -9, gloss: 0.62, wear: 0.16, ink: '#22272b' },
  ],
};
