import { MAT, tint } from '../kit.js';
import { lamp, strip } from '../parts.js';

// nEUROn: a pilotless flying wing. The body is 9.3 m long, the swept tips reach 10 m; 12.5 m span, one engine, two weapon bays.
// The front edges sweep 56 degrees; every rear edge lies in one of two directions, 36 degrees either way.
const SW = 1.476, ST = 0.733, X1 = 2.18, X2 = 5.26, X3 = 6.25, Z1 = 9.3 - ST * X1;
const le = (x) => SW * x, te = (x) => (x < X1 ? 9.3 - ST * x : x < X2 ? Z1 + ST * (x - X1) : Z1 + ST * (2 * X2 - X1 - x));
const st = (x, t) => ({ x, y: 0, z: le(x), c: Math.max(0.03, te(x) - le(x)), t });
export default {
  id: 'neuron', cg: [0, 0, 4.6], tally: [2.9, 0.62], top: 1.18, r: 1.0, wing: [2.5, 9], tip: [5.8, 0, 5.0],
  move: { elv: 24, elvRoll: 18, flap: 0 }, brakes: { brakeU: -50, brakeD: 50 }, pods: [],
  hull: [[0, -0.05, 0.3], [0, -0.3, 4.5], [0, -0.02, 9.2], [6.1, 0, 9.2], [-6.1, 0, 9.2]],
  st: { b1: [[0.79, -0.02, 4.9]] },
  build(k) {
    let W; k.both((s, S) => { // the wing runs from edge to edge; the body is laid over it
      const w = k.wing([st(0, 0.043), st(1.1, 0.046), st(X1, 0.066), st(3.7, 0.076), st(X2, 0.078), { x: X3, y: 0, z: le(X3), c: 0.03, t: 0.1 }], { sub: 3, foilA: 0.6, foilB: 0.98, dev: [{ n: `elvA${S}`, a: 2.34, b: 3.76, h: 0.886, h2: 0.842 }, { n: `elvB${S}`, a: 3.86, b: 5.2, h: 0.836, h2: 0.705 }] }); if (s > 0) W = w;
    });
    const half = (x, z) => { const S0 = W.at(x), f = (z - S0.z) / S0.c; return f > 0 && f < 1 ? W.P(S0, f, 1)[1] : 0; }; // half the thickness of the wing there
    // both shells swell out of the wing's own skin, so that no edge shows: height over the skin fades to nothing at t = 1
    const swell = (z, x, w, h, p, q, back = 0) => { const zz = z - back * x; return half(x, zz) + (h - half(0, zz)) * Math.pow(1 - Math.pow(Math.min(1, x / w), p), q); };
    const hump = (z, w, top, p = 2, q = 1.6, soft = 0.3) => { const back = ST * Math.max(0, 1 - (9.2 - z) / 1.3); return [z, [...[0, 0.13, 0.26, 0.4, 0.54, 0.67, 0.78, 0.87, 0.94, 1].map((t) => [w * t, swell(z, w * t, w, top, p, q, back) + 0.004]), [w * 0.55, -0.02], [0, -0.02]], [...Array(7).fill(soft), 0.06, 0.03, 0.002, 0.02, 0.02]]; };
    // the keel: a flat-topped nose that turns into the ramp of the intake, and a shallow belly
    const keel = (z, w, top, bot) => [z, [...[0, 0.3, 0.55, 0.75, 0.9].map((t) => [w * t, swell(z, w * t, w, top, 3.6, 1.3)]), [w, 0], ...[0.9, 0.76, 0.6, 0.42, 0.22, 0].map((t) => [w * t, -swell(z, w * t, w, bot, 2.4, 1.7) - 0.004])], [0.2, 0.2, 0.2, 0.2, 0.1, 0.012, 0.1, 0.2, 0.2, 0.2, 0.2, 0.2]];
    const F = k.poly([keel(0.03, 0.02, 0.012, 0.014), keel(0.12, 0.078, 0.05, 0.036), keel(0.35, 0.235, 0.15, 0.08), keel(0.65, 0.44, 0.25, 0.12), keel(1.0, 0.675, 0.335, 0.16), keel(1.35, 0.91, 0.38, 0.2), keel(1.7, 1.145, 0.39, 0.23), keel(2.1, 1.41, 0.36, 0.26), keel(2.6, 1.75, 0.22, 0.285), keel(3.5, 2.36, 0.19, 0.3), keel(4.5, 3.0, 0.2, 0.305), keel(5.5, 3.2, 0.2, 0.3), keel(6.5, 2.95, 0.19, 0.27), keel(7.3, 2.4, 0.14, 0.215), keel(8.0, 1.65, 0.09, 0.145), keel(8.6, 0.9, 0.05, 0.08), keel(9.1, 0.24, 0.015, 0.03), keel(9.27, 0.03, 0.005, 0.01)], { dz: 0.22, crease: 60, lineStep: 1.5, lineOff: 1.2 });
    // the hump over the engine: its front edge is the lip of the intake, its rear edge the lid of the flat exhaust
    const mouth = [1.55, [[0, 0.8], [0.17, 0.805], [0.34, 0.803], [0.5, 0.785], [0.545, 0.705], [0.59, 0.62], [0.635, 0.53], [0.68, 0.445], [0.725, 0.35], [0.77, 0.25], [0.42, 0.375], [0, 0.405]], [0.02, 0.05, 0.05, 0.05, 0.03, 0.03, 0.03, 0.03, 0.03, 0.02, 0.06, 0.05]];
    const L = k.poly([mouth, hump(1.95, 1.22, 0.95, 2.1, 1.5, 0.12), hump(2.3, 1.42, 1.03, 2, 1.6, 0.2), hump(2.6, 1.6, 1.075), hump(2.9, 1.79, 1.11), hump(3.25, 2.004, 1.14), hump(3.6, 2.259, 1.16), hump(3.95, 2.504, 1.172), hump(4.3, 2.748, 1.175), hump(4.65, 2.993, 1.165), hump(5.0, 3.15, 1.14), hump(5.35, 3.2, 1.105), hump(5.7, 3.2, 1.06), hump(6.05, 3.1, 1.0), hump(6.4, 2.95, 0.925), hump(6.7, 2.77, 0.85), hump(7.0, 2.57, 0.765), hump(7.3, 2.36, 0.665), hump(7.6, 2.14, 0.55), hump(7.9, 1.87, 0.44), hump(8.2, 1.7, 0.345), hump(8.65, 1.38, 0.23, 2.4, 1.4), hump(9.2, 1.02, 0.13, 3.2, 1.1, 0.1)], { dz: 0.2, crease: 60, lineStep: 1.35, lineOff: 1.3, shearF: { k: 1.067, kx: 0.58, x: 0.77, y: 0.25, len: 1.1 }, shearB: { kx: -ST, len: 1.3 }, mouth: { th: 0.025, depth: 2.6, r: 0.34, to: [0, 0.56], fan: false, m: tint(MAT.duct, '#6b7074') } });
    const T = (x, z, out = 0.012) => L.skin(z, L.over(z, x), out), pale = tint(MAT.gear, '#d3d7d7', 0.6, 0);
    k.both((s, S) => {
      const on = (x, z, up = 1, out = 0.01) => { const S0 = W.at(x), p = W.P(S0, Math.max(0, Math.min(1, (z - S0.z) / S0.c)), up); return [p[0], p[1] + out * up, z]; };
      // split brake: thin plates above and below the outer elevon
      for (const [n, up] of [['brakeU', 1], ['brakeD', -1]]) { const h = (x) => te(x) - (0.53 + (x - 3.86) * 0.1) + 0.06, a = on(4.2, h(4.2), up), b = on(5.0, h(5.0), up); k.node(`${n}${S}`, { pivot: a, axis: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }); k.in(`${n}${S}`, () => { const q = [a, b, on(5.0, te(5.0) - 0.05, up, 0.005), on(4.2, te(4.2) - 0.05, up, 0.005)]; k.plate(up > 0 ? q : q.slice().reverse(), 0.01); }); }
      k.bay('bay1', F, { z0: 3.2, z1: 6.6, x0: 0.4, x1: 1.18, roof: 0.42, th: 0.03 }); k.poly([[3.17, [[0.37, 0.45], [1.21, 0.45], [1.21, 0.17], [0.37, 0.17]], 0.004], [3.9, [[0.37, 0.45], [1.21, 0.45], [1.21, 0.38], [0.37, 0.38]], 0.004]], { closed: true, dz: 0.8, lines: false, m: tint(MAT.gear, '#9fab9b', 0.62) }); // under the air duct
      k.leg(`gear${S}`, { top: [1.52, -0.08, 5.22], foot: [1.56, -1.0, 5.08], r: 0.27, w: 0.16, strut: 0.055, axis: [1, 0, 0], up: 88, brace: [1.52, -0.12, 4.6], well: [3.95, 5.4, 1.27, 1.82], doors: [{ pts: [[1.8, -0.2, 4.0], [1.8, -0.235, 5.35], [1.28, -0.28, 5.35], [1.28, -0.268, 4.0]], open: 88 }] });
      // flat exhaust: a dark slot along the rear edge, wide and low so that it shows little heat
      k.plate([[0.02, 0.0, 9.19], [0.98, 0.0, 8.485], [0.93, 0.03, 8.52], [0.02, 0.112, 9.19]].reverse(), 0.02, MAT.hot);
      // the joint of the outer wing, and pale sealed edges as on the trials aircraft
      const run = (pts, d, m, up) => { for (let i = 0; i < pts.length - 1; i++) strip(k, pts[i], pts[i + 1], d, m); };
      const over = (x, z, o) => { const a = z < 7.4 && L.f(z)[0] > x ? T(x, z, o) : on(x, z, 1, o), b = on(x, z, 1, o); return a[1] > b[1] ? a : b; }, js = Array.from({ length: 11 }, (_, i) => 4.0 + i * 0.35);
      run(js.map((z) => over(X1 + 0.02, z, 0.012)), [0.045, -0.012, 0], MAT.dark); run([[X1 + 0.02, 4.0], [X1 + 0.02, 7.3]].map(([x, z]) => on(x, z, -1, 0.012)), [0.045, 0, 0], MAT.dark);
      k.detail(() => {
        const hinge = (x) => te(x) - (x < 3.8 ? 0.62 : 0.67 + (x - 3.86) * 0.1); run([2.5, 3.1, 3.75, 4.4, 5.05].map((x) => on(x, hinge(x), 1, 0.008)), [0, 0, 0.045], pale);
        for (const [x, z] of [[3.05, 7.2], [4.55, 8.35]]) { const q = [[0, -0.16], [0.13, 0], [0.13, 0.12], [0, 0.26], [-0.1, 0.12], [-0.1, -0.02]].map(([a, b]) => on(x + a, z + b, 1, 0.008)); for (let i = 0; i < 6; i++) k.rod(q[i], q[(i + 1) % 6], 0.012, 0.012, pale, 4); }
        for (const [x, z] of [[1.42, 2.85], [1.68, 3.2]]) k.plate(Array.from({ length: 14 }, (_, i) => { const a = (i * Math.PI) / 7; const X = x + 0.085 * Math.sin(a), Z = z + 0.085 * Math.cos(a); return over(X, Z, 0.014); }), 0.01, tint(MAT.dielectric, '#39424c')); // air-data windows
        // edges of the big hatch over the engine, and the V in front of the intake
        const lid = [[0.62, 3.35], [0.62, 4.0], [0.62, 4.7], [0.62, 5.4]]; for (let i = 0; i < 3; i++) strip(k, T(...lid[i], 0.008), T(...lid[i + 1], 0.008), [0.04, -0.02, 0], pale); for (const [z, d] of [[3.0, 0.35], [3.75, 0.2], [5.4, -0.25]]) for (let i = 0; i < 3; i++) { const x0 = (0.62 * i) / 3, x1 = (0.62 * (i + 1)) / 3; strip(k, T(x0 + 0.001, z + (d * x0) / 0.62, 0.008), T(x1, z + (d * x1) / 0.62, 0.008), [0, 0, 0.04], pale); }
        const G = (x, z, o) => F.skin(z, F.over(z, x), o); for (let i = 0; i < 4; i++) { const x0 = 0.215 * i + 0.001, x1 = 0.215 * (i + 1), v = (x) => 0.78 + 1.0 * x; strip(k, G(x0, v(x0), 0.008), G(x1, v(x1), 0.008), [0, 0.01, 0.035], pale); }
      });
      lamp(k, [6.15, 0.01, 9.1], s, 0.022);
    });
    (k.anchors.exhaust ||= []).push({ p: [0, 0.07, 9.0], r: 0.22, r0: 0.6, len: 0.2, petals: 0, open: 0.02, node: 'hull', flat: 5 });
    k.leg('gearN', { top: [0, -0.06, 1.12], foot: [0, -1.07, 1.42], r: 0.2, w: 0.11, twin: 0.26, strut: 0.048, up: -88, light: true, brace: [0, -0.1, 1.85], well: [1.2, 3.0, -0.3, 0.3], doors: [{ pts: [[0.3, -0.172, 1.2], [0.3, -0.29, 3.0], [0.01, -0.294, 3.0], [0.01, -0.184, 1.2]], open: 90 }, { pts: [[-0.3, -0.29, 3.0], [-0.3, -0.172, 1.2], [-0.01, -0.184, 1.2], [-0.01, -0.294, 3.0]], open: 90 }] });
    k.anchor('gun', { p: [0, -0.02, 0] }); k.anchor('eye', { p: [0, 0.5, 1.15] });
  },
  marks: [
    { k: 'france', v: 'T', z: 4.55, h: -0.95, s: 0.13, both: true }, { k: 'text', v: 'T', z: 4.6, h: 1.75, t: 'nEUROn', s: 0.17, rot: 180 }, { k: 'stencils', v: 'B', z: 4.8, h: 1.4, l: 4, n: 26, s: 0.035, both: true }, { k: 'stencils', v: 'T', z: 5.4, h: 1.5, l: 3.4, n: 18, s: 0.03, both: true }, { k: 'stencils', v: 'T', z: 7.6, h: 3.6, l: 2, n: 8, s: 0.03, both: true },
  ],
  schemes: [
    { name: 'Trials grey', type: 0, a: '#858b8e', u: '#7d8488', radome: '#7b8286', accent: '#858b8e', die: '#4a5156', under: -0.1, fade: 0.4, soft: 0.1, gloss: 0.5, wear: 0.13, ink: '#30363a' },
    { name: 'Midnight', type: 0, a: '#2e3236', u: '#2e3236', radome: '#292d31', accent: '#2e3236', die: '#1e2225', under: -9, soft: 0.1, gloss: 0.6, wear: 0.13, ink: '#767f84' },
    { name: 'Pale sky', type: 0, a: '#93a3ac', u: '#a9b7be', radome: '#8b9ba4', accent: '#93a3ac', die: '#8b9ba4', under: -0.1, fade: 0.4, soft: 0.1, gloss: 0.5, wear: 0.16, ink: '#2b3338' },
  ],
};
