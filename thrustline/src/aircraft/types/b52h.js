import { MAT, tint } from '../kit.js';
import { lamp, pod, pylon, wicks, crew } from '../parts.js';

// B-52H: 48.5 m long, 56.4 m span, 12.4 m tall; eight turbofans in four pods. y = 0 is the middle of the fuselage side.
const LE = (x) => 10.13 + 0.749 * x, C = (x) => 10.25 - 0.236 * x, Y = (x) => 1.26 - 0.002 * x; // wing: leading edge, chord, height
const st = (x, t, tw) => ({ x, y: Y(x), z: LE(x), c: C(x), t, tw });
export default {
  id: 'b52h', cg: [0, 0, 20.7], tally: [6.2, 0.4], top: 8.92, r: 1.9, wing: [11.3, 21.2], tip: [28.15, 1.2, 14], glass: '#26323a', glassA: 0.4, smoke: 0.8, flex: [-1.6, 1.4],
  move: { flap: 32, stab: 9, stabRoll: 0, rud: 18, spoil: 48 }, pods: [[10.35, -0.2, 18.8], [18.15, 0, 24.8]],
  hull: [[0, -1.5, 3.1], [0, -1.95, 20], [0, 0, 47.6], [28.1, 1.2, 32.7], [-28.1, 1.2, 32.7]],
  st: { b1: [[0, -0.6, 20.5]], w1: [[5.6, -0.12, 15.1]] },
  build(k) {
    // tall narrow body: round above, flat-sided below, tapering to a thin upright tail
    const sill = [[1.62, 1.08], [2.3, 1.08], [3.2, 1.08], [4.2, 1.08]];
    const L = k.loft([[0, 0.02, 0.03, -0.02, 0], [0.1, 0.26, 0.25, -0.24, 0], [0.4, 0.48, 0.47, -0.42, 0], [1.0, 0.78, 0.78, -0.65, 0], [1.6, 1.04, 1.07, -0.89, 0, 2, 2.1], [2.05, 1.23, 1.4, -1.07, 0.04, 2, 2.2], [2.5, 1.38, 1.71, -1.25, 0.1, 2, 2.3], [3.1, 1.46, 1.86, -1.48, 0.2, 2, 2.6], [3.6, 1.5, 1.95, -1.66, 0.3, 2, 3], [4.5, 1.52, 2.08, -1.77, 0.48, 2, 3.4], [6.5, 1.53, 2.13, -1.76, 0.58, 2, 3.6], [13, 1.53, 2.12, -1.8, 0.6, 2, 3.7], [22, 1.52, 2.04, -1.89, 0.55, 2, 3.7], [27, 1.46, 1.98, -1.96, 0.5, 2.1, 3.5], [30.5, 1.38, 1.94, -1.96, 0.45, 2.2, 3.4], [32.6, 1.31, 1.93, -1.88, 0.45, 2.2, 3.2], [35.5, 1.17, 1.92, -1.53, 0.5, 2.3, 3], [40, 0.9, 1.92, -0.95, 0.6, 2.6, 2.8], [44, 0.63, 1.92, -0.48, 0.7, 3, 2.8], [46.6, 0.44, 1.92, -0.28, 0.8, 3.6, 3], [47.5, 0.37, 1.91, -0.2, 0.8, 4, 3.4], [47.72, 0.33, 1.84, -0.08, 0.8, 4, 3.6]], { n: 26, dz: 0.55, nose: 1.5, capB: true, crease: 34, cut: { z0: 1.66, z1: 4.2, sill, floor: 0.08, wall: 0.06, half: 1.25 }, lineStep: 1.7, lineOff: 3.2, longS: [0.24, 0.5, 0.76], longT: [-0.6, 0, 0.6] });
    // flight deck: middle windscreen with one either side, three side windows, brow windows in the roof
    k.glazing(L, { z0: 1.66, z1: 4.2, sill, solid: [[2.5, 3.06, -0.56, 0.56], [3.06, 4.2, -0.68, 0.68], [4.08, 4.2, -1, 1]], lean: [[2.14, 1, 2.62, 0.5, 0.1]], posts: [[3.08, 0.09], [3.56, 0.08]] });
    for (const s of [-1, 1]) k.patch(L, 1.74, 2.5, (z) => { const p = L.over(z, s * 0.25), q = L.over(z, s * 0.34); return [Math.min(p, q), Math.max(p, q)]; }, { n: 2, dz: 0.2, th: 0.05 });
    k.detail(() => { for (const s of [-1, 1]) k.patch(L, 3.1, 4.0, (z) => { const p = L.over(z, s * 0.62), q = L.over(z, s * 0.98); return [Math.min(p, q), Math.max(p, q)]; }, { n: 3, dz: 0.3, th: 0.02, out: 0.008, m: tint(MAT.black, '#10171c', 0.2) }); });
    crew(k, L, { x: 0.56, z: 3.0, y: 1.08, w: 0.4, floor: -1.05, panelZ: -0.62, hood: 0.18, screens: 4, head: 0.32, coaming: 0.05, engines: 8 });
    // low-light and infrared turrets under the chin, jammer blisters on the cheeks
    k.both((s) => {
      k.loft([[2.15, 0.03, -1.0, -1.1, -1.05, 2, 2, 0.8], [2.4, 0.22, -0.88, -1.3, -1.1, 2, 2, 0.8], [2.95, 0.33, -0.95, -1.62, -1.28, 2, 2.2, 0.8], [3.4, 0.34, -1.1, -1.88, -1.5, 2, 2.4, 0.78], [4.3, 0.3, -1.35, -1.91, -1.65, 2, 2.4, 0.74], [6.1, 0.12, -1.68, -1.8, -1.75, 2, 2, 0.66]], { n: 12, lines: false, dz: 0.25 }); k.ball([0.78, -1.62, 3.06], 0.24, MAT.lens, 14, [1, 0.95, 0.8]);
      k.loft([[1.85, 0.02, 0.08, -0.08, 0, 2, 2, 1.12], [2.3, 0.14, 0.14, -0.14, 0, 2, 2, 1.28], [3.1, 0.14, 0.14, -0.14, 0, 2, 2, 1.44], [3.6, 0.02, 0.07, -0.07, 0, 2, 2, 1.5]], { n: 9, lines: false, dz: 0.4, m: MAT.dielectric });
      k.loft([[32.2, 0.02, 0.55, 0.35, 0.45, 2, 2, 1.34], [32.7, 0.1, 0.6, 0.3, 0.45, 2, 2, 1.32], [33.2, 0.02, 0.53, 0.37, 0.45, 2, 2, 1.28]], { n: 8, lines: false, m: MAT.dielectric });
    });
    // spine: refuelling slipway, satellite dome, antennas; more antennas ahead of the front wheels
    k.detail(() => { k.plate([[-0.42, 2.135, 6.7], [-0.42, 2.145, 8.0], [0.42, 2.145, 8.0], [0.42, 2.135, 6.7]], 0.012, tint(MAT.black, '#3b4043')); k.plate([[-0.16, 2.155, 7.0], [-0.16, 2.155, 7.95], [0.16, 2.155, 7.95], [0.16, 2.155, 7.0]], 0.012, MAT.dark); for (const [z, h] of [[9.0, 0.16], [9.45, 0.2], [10.0, 0.2], [10.4, 0.34]]) k.box([0, -1.78 - h / 2, z], [0.05, h, 0.16], MAT.dielectric); });
    k.loft([[9.0, 0.03, 2.15, 2.05, 2.1], [9.2, 0.26, 2.27, 1.95, 2.05], [9.6, 0.24, 2.24, 1.95, 2.05], [10.1, 0.03, 2.15, 2.05, 2.1]], { n: 10, lines: false, m: MAT.dielectric }); k.blade([0, 2.12, 7.3], 0.3, 0.3, { sweep: 0.2 }); k.blade([0, 1.95, 33.5], 0.44, 0.24, { sweep: 0.1 }); k.blade([0, 2.0, 25.2], 0.36, 0.34, { sweep: 0.6 }); k.blade([0, -1.9, 32.6], 0.3, 0.3, { sweep: 0.6, down: true });
    k.bay('bay1', L, { z0: 15.9, z1: 24.5, x0: -0.95, x1: 0.95, roof: 0.72 });
    k.both((s, S) => {
      const A = `flexA${S}`, B = `flexB${S}`, X = 11.9;
      k.node(A, { pivot: [1.3, 1.2, 17], axis: [0, 0, 1] }); k.node(B, { parent: A, pivot: [X, Y(X), 23], axis: [0, 0, 1] });
      k.in(A, () => {
        k.wing([st(0.9, 0.152, 4), st(1.7, 0.15, 4), st(5, 0.132, 3.8), st(X, 0.105, 3.2)], { parent: A, sub: 2, dev: [{ n: `flapA${S}`, a: 1.8, b: 8.9, h: 0.77, h2: 0.73 }] });
        eng(10.35, 0.05, 13.06, A);
        // beam for missiles and bombs inboard of the engines
        pylon(k, 5.6, 0.95, 12.5, 6.0, 0.8, 0.13); k.loft([[11.5, 0.05, 0.3, 0.1, 0.2, 3, 3, 5.6], [12, 0.2, 0.36, 0.06, 0.2, 4, 4, 5.6], [17.8, 0.2, 0.36, 0.06, 0.2, 4, 4, 5.6], [18.3, 0.05, 0.3, 0.1, 0.2, 3, 3, 5.6]], { n: 9, lines: false, dz: 1.2 });
        for (let i = 0; i < 3; i++) spoil(i, 9.3 + i * 0.86, A);
      });
      k.in(B, () => {
        k.wing([st(X, 0.105, 3.2), st(20, 0.095, 2.2), st(27.4, 0.085, 1.2), { ...st(28.1, 0.06, 1.2), z: LE(28.1) + 0.35, c: C(28.1) - 0.45 }, { ...st(28.22, 0.04, 1.2), z: LE(28.22) + 0.9, c: C(28.22) - 1.5 }], { parent: B, sub: 2, dev: [{ n: `flapB${S}`, a: 12.1, b: 17.1, h: 0.72, h2: 0.7 }] });
        eng(18.15, 0.27, 19.1, B);
        for (let i = 3; i < 7; i++) spoil(i, 12.0 + (i - 3) * 1.24, B, 1.18);
        pod(k, 24.4, 0.2, [[28.2, 0.03], [28.7, 0.24], [29.6, 0.4], [31.4, 0.43], [33.2, 0.33], [34.2, 0.12], [34.6, 0.02]], { n: 12 }); pylon(k, 24.4, 1.1, 29.8, 3.0, 0.6, 0.07);
        lamp(k, [28.2, 1.2, 32.6], s, 0.05); k.detail(() => wicks(k, [18.5, 1.12, 29.9], [27.6, 1.14, 34.5], 7));
        k.leg(`gearT${S}`, { parent: B, top: [22.6, 1.0, 29.3], foot: [22.6, -2.12, 29.25], r: 0.4, w: 0.26, strut: 0.08, fork: true, axis: [0, 0, 1], up: -86, doors: [{ pts: [[22.86, 1.0, 28.8], [22.86, 0.98, 29.8], [22.35, 0.98, 29.8], [22.35, 1.0, 28.8]], open: 95 }] });
      });
      function spoil(i, x, par, w = 0.8) { const f = 0.62, q = (u, d) => [u, Y(u) + 0.31 - 0.018 * (u - 9) - d * 0.09, LE(u) + (f + d * 0.09) * C(u)], n = `spoil${i}${S}`; k.node(n, { parent: par, pivot: q(x, 0), axis: [0.8, 0, 0.6] }); k.in(n, () => k.plate([q(x, 0), q(x + w, 0), q(x + w, 1), q(x, 1)], 0.02)); }
      function eng(x, y, z) {
        for (const e of [-0.68, 0.68]) {
          const cx = x + e;
          // short fan cowl, deeper below than above, with its ring of blow-in doors; long slim core behind it
          k.loft([[z, 0.52, y + 0.53, y - 0.55, y, 2, 2, cx], [z + 0.1, 0.59, y + 0.6, y - 0.63, y, 2, 2, cx], [z + 0.5, 0.65, y + 0.65, y - 0.71, y, 2, 2.1, cx], [z + 1.1, 0.68, y + 0.69, y - 0.77, y - 0.02, 2.1, 2.2, cx], [z + 1.84, 0.69, y + 0.7, y - 0.79, y - 0.03, 2.1, 2.2, cx]], { n: 16, dz: 0.35, lineStep: 0.62, lineOff: 0.62, mouth: { th: 0.05, depth: 0.95, r: 0.49, to: [cx, y - 0.02], cut: 0 } });
          k.detail(() => { k.rings([[1.82, 0.69], [1.72, 0.66], [1.72, 0.54]].map(([d, r]) => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [cx + Math.sin(a) * r, y - 0.035 + Math.cos(a) * r * 1.07, z + d]; })), { m: MAT.dark }); for (let i = 0; i < 9; i++) { const a = -1.35 + (i / 8) * (Math.PI + 1.1) * (e > 0 ? 1 : 1), c = Math.sin(a), d = Math.cos(a); if ((c > 0.55) === (e < 0) && Math.abs(c) > 0.55) continue; k.box([cx + c * 0.672, y - 0.03 + d * (d > 0 ? 0.705 : 0.735), z + 0.78], [0.2, 0.02, 0.24], MAT.dark, { rz: (-a * 180) / Math.PI }); } });
          k.loft([[z + 1.7, 0.56, y + 0.52, y - 0.72, y - 0.1, 2, 2, cx], [z + 3.0, 0.53, y + 0.37, y - 0.7, y - 0.16, 2, 2, cx], [z + 4.4, 0.42, y + 0.17, y - 0.65, y - 0.24, 2, 2, cx], [z + 4.7, 0.39, y + 0.12, y - 0.63, y - 0.25, 2, 2, cx]], { n: 16, dz: 0.4, lines: false });
          k.rev([[4.62, 0.385], [5.35, 0.33], [5.35, 0.305], [4.7, 0.32], [4.2, 0.32]], { at: [cx, y - 0.255, z], m: tint(MAT.titan, '#5d5751', 0.5), seg: 22 }); k.rev([[4.4, 0.2], [5.1, 0.17], [5.9, 0.02]], { at: [cx, y - 0.255, z], m: MAT.burnt, seg: 14 }); k.disc([cx, y - 0.255, z + 4.3], 0.32, MAT.hot, 18, true);
          (k.anchors.exhaust ||= []).push({ p: [cx * s, y - 0.255, z + 5.35], r: 0.3, r0: 0.38, len: 0.6, petals: 0, open: 0.02, node: 'hull' });
        }
        // one swept arm carries the pair: up from the cowls, over the leading edge and back along the top of the wing
        const h = Y(x), zw = LE(x);
        k.loft([[z + 0.7, 0.03, y + 0.42, y - 0.2, y + 0.1, 2, 2, x], [z + 1.3, 0.12, y + 0.6, y - 0.4, y + 0.1, 2.4, 3, x], [z + 2.0, 0.2, y + 0.78, y - 0.4, y + 0.2, 3, 3, x], [z + 3.0, 0.25, y + 1.06, y - 0.1, y + 0.6, 3, 4, x], [z + 4.0, 0.25, h + 0.22, y + 0.62, y + 0.95, 3, 4, x], [zw + 0.5, 0.23, h + 0.5, h - 0.35, h, 3, 4, x], [zw + 1.3, 0.16, h + 0.52, h - 0.2, h, 3, 4, x], [zw + 2.3, 0.02, h + 0.42, h + 0.1, h + 0.2, 3, 4, x]], { n: 14, dz: 0.4, lines: false });
      }
      // tailplane moves as one; narrow elevators
      k.node(`stab${S}`, { pivot: [1, 0.64, 41.2] }); k.in(`stab${S}`, () => { k.wing([{ x: 0.5, y: 0.64, z: 36.72, c: 7.95, t: 0.108 }, { x: 7.3, y: 0.64, z: 42.74, c: 2.52, t: 0.085 }, { x: 7.75, y: 0.64, z: 43.25, c: 1.98, t: 0.065 }, { x: 7.93, y: 0.64, z: 43.8, c: 1.2, t: 0.04 }], { parent: `stab${S}`, sub: 2, dev: [{ n: `elv${S}`, a: 1.1, b: 7.2, h: 0.925, h2: 0.9 }] }); k.detail(() => wicks(k, [4, 0.64, 44.95], [7.2, 0.64, 45.22], 4)); });
      // main trucks: two pairs of wheels in front, two behind
      for (const [i, z, z0, z1] of [[1, 13.0, 10.9, 13.8], [2, 28.3, 26.0, 29.1]]) k.leg(`gear${i}${S}`, { top: [1.05, -0.95, z], foot: [1.22, -2.76, z], r: 0.71, w: 0.42, twin: 0.74, strut: 0.15, axis: [1, 0, 0], up: 88, brace: [0.7, -1.0, z + 1.1], well: [z0, z1, 0.22, 1.44], doors: [{ pts: [[1.5, -1.3, z0], [1.5, -1.3, z - 0.35], [0.24, -1.9, z - 0.35], [0.24, -1.9, z0]], open: 86 }, { pts: [[1.5, -1.3, z - 0.3], [1.5, -1.3, z1], [0.24, -1.9, z1], [0.24, -1.9, z - 0.3]], open: 74 }] });
      // jammer blisters beside the tail and on the fin
      k.loft([[43.5, 0.02, 1.32, 1.18, 1.25, 2, 2, 0.66], [44.1, 0.14, 1.46, 1.06, 1.26, 2, 2, 0.62], [44.6, 0.02, 1.35, 1.17, 1.26, 2, 2, 0.58]], { n: 9, lines: false, m: MAT.dielectric });
      k.loft([[42.0, 0.02, 5.72, 5.62, 5.67, 2, 2, 0.24], [42.5, 0.13, 5.87, 5.47, 5.67, 2, 2, 0.26], [43.2, 0.13, 5.87, 5.47, 5.67, 2, 2, 0.24], [43.8, 0.02, 5.72, 5.62, 5.67, 2, 2, 0.2]], { n: 9, lines: false, m: MAT.dielectric });
    });
    // fin: the short one of the later models, with a narrow rudder
    k.wing([{ x: 0, y: 1.7, z: 36.25, c: 8.0, t: 0.112 }, { x: 0, y: 1.95, z: 36.5, c: 7.75, t: 0.115 }, { x: 0, y: 8.6, z: 42.13, c: 3.23, t: 0.085 }, { x: 0, y: 8.84, z: 42.42, c: 2.9, t: 0.06 }, { x: 0, y: 8.92, z: 42.95, c: 2.2, t: 0.04 }], { span: 'y', sub: 2, dev: [{ n: 'rudder', a: 2.0, b: 8.45, h: 0.89, h2: 0.905 }] });
    // tail turret: radar, sight and the rotary gun
    for (const [y, r] of [[1.6, 0.2], [1.04, 0.19]]) k.loft([[47.6, r, y + r, y - r, y], [48.0, r, y + r, y - r, y], [48.15, r * 0.7, y + r * 0.7, y - r * 0.7, y], [48.2, 0.02, y + 0.02, y - 0.02, y]], { n: 12, lines: false, dz: 0.15, m: MAT.dielectric });
    k.loft([[47.6, 0.3, 0.72, -0.12, 0.3, 3, 3], [47.95, 0.26, 0.62, -0.06, 0.28, 2.6, 2.6], [48.15, 0.16, 0.45, 0.06, 0.25]], { n: 14, lines: false, capB: true, dz: 0.15 });
    k.detail(() => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.rod([Math.sin(a) * 0.05, 0.25 + Math.cos(a) * 0.05, 48.1], [Math.sin(a) * 0.05, 0.25 + Math.cos(a) * 0.05, 48.98], 0.02, 0.02, MAT.burnt, 6); } k.rod([0, 0.25, 48.1], [0, 0.25, 48.45], 0.12, 0.1, MAT.black, 12); });
    k.anchor('gun', { p: [0, 0.25, 48.98] });
    k.detail(() => { for (const s of [-1, 1]) { k.rod([s * 1.2, 0.35, 2.3], [s * 1.46, 0.32, 2.3], 0.02, 0.016, MAT.steel, 6); k.probe([s * 1.46, 0.32, 2.34], 0.3, 0.016); } });
  },
  marks: [
    { k: 'usaf', v: 'S', z: 33.9, h: 0.5, s: 0.5 }, { k: 'usaf', v: 'T', z: 28.1, h: -20.6, s: 0.8, rot: 90 }, { k: 'usaf', v: 'B', z: 28.1, h: 20.6, s: 0.8, rot: 90 },
    { k: 'text', v: 'S', z: 8.6, h: 0.7, t: 'U.S. AIR FORCE', s: 0.46 }, { k: 'text', v: 'S', z: 41.4, h: 5.2, t: 'BW', s: 1.1 }, { k: 'text', v: 'S', z: 41.0, h: 4.0, t: '60-0033', s: 0.42 }, { k: 'band', v: 'S', z: 43.4, h: 8.0, l: 4.2, s: 0.5, ink: '#8b2a2c', a: 0.9 },
    { k: 'stencils', v: 'S', z: 20, h: -0.6, l: 30, n: 60, s: 0.07 }, { k: 'stencils', v: 'T', z: 23, h: 8, l: 5, n: 24, s: 0.07, both: true }, { k: 'stencils', v: 'B', z: 23, h: 8, l: 5, n: 20, s: 0.07, both: true }, { k: 'stencils', v: 'S', z: 41.5, h: 3, l: 5, n: 10, s: 0.06 },
  ],
  schemes: [
    { name: 'Gunship grey', type: 0, a: '#50575c', u: '#50575c', radome: '#474d52', accent: '#50575c', die: '#454b50', under: -9, soft: 0.1, gloss: 0.6, wear: 1.15, ink: '#15181a' },
    { name: 'Strategic green and brown', type: 1, a: '#4c5337', b: '#6d5b41', c: '#3a4434', u: '#e4e6e2', radome: '#1d2022', accent: '#4c5337', die: '#3f4537', scale: 0.11, seed: 11.3, soft: 0.05, under: -0.95, fade: 2.2, gloss: 0.6, wear: 1.05, ink: '#111416' },
    { name: 'Silver and white', type: 0, a: '#b9bec0', u: '#eceeec', radome: '#26292b', accent: '#b9bec0', die: '#8b9092', under: -0.6, fade: 2.2, soft: 0.05, gloss: 0.32, wear: 0.8, ink: '#1b1f28' },
  ],
};
