import { MAT, tint } from '../kit.js';
import { lamp, pod, pylon, wicks } from '../parts.js';

// B-52H: 48.5 m long, 56.4 m span, 12.4 m tall; eight turbofans in four pods. y = 0 is the middle of the fuselage side.
const LE = (x) => 10.9 + 0.751 * x, C = (x) => 9.4 - 0.1986 * x, Y = (x) => 1.32 - 0.004 * x; // wing: leading edge, chord, height
const st = (x, t, tw) => ({ x, y: Y(x), z: LE(x), c: C(x), t, tw });
export default {
  id: 'b52h', cg: [0, 0, 21.2], tally: [6.2, 0.3], top: 9.3, r: 1.8, wing: [12.1, 21.5], tip: [28.1, 1.2, 34.6], glass: '#26323a', glassA: 0.4, smoke: 0.8, flex: [-1.1, 1.7],
  move: { flap: 32, stab: 9, stabRoll: 0, rud: 18, spoil: 48 }, pods: [[10.4, -0.4, 20.4], [18.3, -0.42, 26.3]],
  hull: [[0, -1.75, 2.4], [0, -1.8, 21], [0, 0.2, 48.2], [28.1, 1.2, 33.5], [-28.1, 1.2, 33.5]],
  st: { b1: [[0, -0.52, 20.5]], w1: [[5.6, -0.12, 15.9]] },
  build(k) {
    const L = k.loft([[0, 0.02, -0.42, -0.46, -0.44], [0.13, 0.36, -0.08, -0.86, -0.47], [0.45, 0.67, 0.17, -1.22, -0.5], [1.0, 0.96, 0.43, -1.48, -0.45, 2.1, 2.2], [1.7, 1.18, 0.65, -1.62, -0.35, 2.2, 2.4], [2.5, 1.32, 0.88, -1.69, -0.2, 2.3, 2.6], [2.95, 1.37, 1.24, -1.71, -0.12, 2.3, 2.8], [3.5, 1.42, 1.63, -1.73, -0.05, 2.4, 3], [4.3, 1.46, 1.8, -1.74, 0, 2.7, 3.4], [6.5, 1.48, 1.87, -1.75, 0.02, 3.3, 3.8], [12, 1.48, 1.87, -1.75, 0.04, 3.6, 4], [30, 1.48, 1.87, -1.75, 0.04, 3.6, 4], [34, 1.41, 1.87, -1.55, 0.12, 3.3, 3.6], [38.5, 1.24, 1.86, -1.12, 0.3, 3, 3.2], [43, 1.02, 1.78, -0.6, 0.5, 2.8, 3], [46.5, 0.84, 1.56, -0.18, 0.62, 2.8, 3], [47.6, 0.76, 1.42, -0.04, 0.66, 2.8, 3]], { n: 24, dz: 0.55, nose: 1.95, capB: true, crease: 34, cut: { z0: 2.52, z1: 5.0, sill: [[2.52, 0.9], [3.1, 1.02], [4.0, 1.1], [5.0, 1.12]], floor: -0.1, wall: 0.06, half: 1.25 }, lineStep: 1.7, lineOff: 3.2, longS: [0.24, 0.5, 0.76], longT: [-0.6, 0, 0.6] });
    // flight deck: two windscreens, two side windows and a brow window each side
    k.glazing(L, { z0: 2.52, z1: 5.0, sill: [[2.52, 0.9], [3.1, 1.02], [4.0, 1.1], [5.0, 1.12]], solid: [[2.52, 3.62, -0.035, 0.035], [3.62, 5.0, -0.62, 0.62], [4.78, 5.0, -1, 1]], posts: [[3.36, 0.09, 0.35], [4.12, 0.08], [2.56, 0.1]] });
    k.aside(-0.56, () => k.cockpit({ z: 4.05, y: 1.0, w: 0.4, floor: -1.0, panelZ: -0.72, screens: 4, head: 0.34, coaming: 0.06, hud: false }));
    k.aside(0.56, () => k.cockpit({ z: 4.05, y: 1.0, w: 0.4, floor: -1.0, panelZ: -0.72, screens: 4, head: 0.34, coaming: 0.06, hud: false, second: true }));
    k.detail(() => { k.box([0, 0.62, 3.5], [0.3, 0.5, 0.9], MAT.black); for (const x of [-0.12, -0.04, 0.04, 0.12]) k.rod([x, 0.86, 3.6], [x, 0.97, 3.62], 0.012, 0.016, MAT.steel, 5); k.box([0, 1.0, 3.2], [1.7, 0.07, 0.3], tint(MAT.black, '#1c1f21')); });
    // low-light and infrared turrets under the nose, jammer blisters round it
    k.both((s) => {
      k.loft([[1.25, 0.05, -1.34, -1.46, -1.4, 2, 2, 0.52], [1.4, 0.27, -1.2, -1.72, -1.45, 2, 2, 0.52], [1.75, 0.34, -1.2, -1.84, -1.5, 2, 2, 0.52], [2.2, 0.33, -1.3, -1.86, -1.55, 2, 2, 0.52], [3.4, 0.2, -1.6, -1.8, -1.7, 2, 2, 0.52]], { n: 11, lines: false, capF: true, dz: 0.3 }); k.ball([0.52, -1.5, 1.38], 0.17, MAT.lens, 12, [1, 1, 0.5]);
      k.loft([[1.5, 0.02, -0.2, -0.5, -0.35, 2, 2, 1.12], [2.0, 0.2, -0.05, -0.65, -0.35, 2, 2, 1.22], [3.1, 0.18, -0.05, -0.65, -0.35, 2, 2, 1.32], [3.8, 0.02, -0.25, -0.45, -0.35, 2, 2, 1.36]], { n: 9, lines: false, dz: 0.4, m: MAT.dielectric });
    });
    // spine: refuelling slipway, satellite dome, antennas
    k.detail(() => { k.plate([[-0.42, 1.878, 6.0], [-0.42, 1.888, 7.4], [0.42, 1.888, 7.4], [0.42, 1.878, 6.0]], 0.012, tint(MAT.black, '#3b4043')); k.plate([[-0.16, 1.9, 6.4], [-0.16, 1.9, 7.35], [0.16, 1.9, 7.35], [0.16, 1.9, 6.4]], 0.012, MAT.dark); });
    k.loft([[9.2, 0.03, 1.9, 1.8, 1.85], [9.7, 0.3, 2.12, 1.7, 1.8], [10.6, 0.3, 2.12, 1.7, 1.8], [11.6, 0.03, 1.9, 1.8, 1.85]], { n: 10, lines: false, m: MAT.dielectric }); k.blade([0, 1.86, 8.2], 0.36, 0.34, { sweep: 0.6 }); k.blade([0, 1.86, 25.2], 0.36, 0.34, { sweep: 0.6 }); k.blade([0, -1.74, 9.4], 0.3, 0.3, { sweep: 0.6, down: true });
    k.bay('bay1', L, { z0: 16.2, z1: 24.8, x0: -0.95, x1: 0.95, roof: 0.72 });
    k.both((s, S) => {
      const A = `flexA${S}`, B = `flexB${S}`, X = 11.9;
      k.node(A, { pivot: [1.3, 1.2, 17], axis: [0, 0, 1] }); k.node(B, { parent: A, pivot: [X, Y(X), 23], axis: [0, 0, 1] });
      k.in(A, () => {
        k.wing([st(0.9, 0.14, 5), st(5, 0.125, 4.6), st(X, 0.105, 3.6)], { parent: A, sub: 2, dev: [{ n: `flapA${S}`, a: 1.7, b: 8.9, h: 0.74, h2: 0.7 }] });
        eng(10.4, -0.42, 13.95, A);
        // beam for missiles and bombs inboard of the engines
        pylon(k, 5.6, 1.0, 12.6, 6.4, 0.86, 0.13); k.loft([[12.3, 0.05, 0.3, 0.1, 0.2, 3, 3, 5.6], [12.8, 0.2, 0.36, 0.06, 0.2, 4, 4, 5.6], [18.6, 0.2, 0.36, 0.06, 0.2, 4, 4, 5.6], [19.1, 0.05, 0.3, 0.1, 0.2, 3, 3, 5.6]], { n: 9, lines: false, dz: 1.2 });
        for (let i = 0; i < 3; i++) spoil(i, 9.3 + i * 0.86, A);
      });
      k.in(B, () => {
        k.wing([st(X, 0.105, 3.6), st(20, 0.095, 2.4), st(27.6, 0.085, 1.2), { ...st(28.1, 0.05, 1.2), z: LE(28.1) + 0.5, c: C(28.1) - 0.9 }], { parent: B, sub: 2, dev: [{ n: `flapB${S}`, a: 12.1, b: 17.1, h: 0.7, h2: 0.68 }] });
        eng(18.3, -0.42, 19.85, B);
        for (let i = 3; i < 7; i++) spoil(i, 12.0 + (i - 3) * 1.24, B, 1.18);
        pod(k, 24.4, 0.22, [[29.0, 0.03], [29.5, 0.24], [30.4, 0.4], [32.2, 0.43], [34.0, 0.33], [35.0, 0.12], [35.4, 0.02]], { n: 12 }); pylon(k, 24.4, 1.12, 30.6, 3.2, 0.6, 0.07);
        lamp(k, [28.12, 1.2, 33.4], s, 0.05); k.detail(() => wicks(k, [18.5, 1.05, 30.5], [27.6, 1.05, 36.1], 7));
        k.leg(`gearT${S}`, { parent: B, top: [22.6, 1.0, 29.4], foot: [22.6, -2.02, 29.35], r: 0.4, w: 0.26, strut: 0.08, fork: true, axis: [0, 0, 1], up: -86, doors: [{ pts: [[22.86, 1.0, 28.9], [22.86, 0.98, 29.9], [22.35, 0.98, 29.9], [22.35, 1.0, 28.9]], open: 95 }] });
      });
      function spoil(i, x, par, w = 0.8) { const f = 0.62, q = (u, d) => [u, Y(u) + 0.36 - 0.016 * (u - 9) - d * 0.09, LE(u) + (f + d * 0.09) * C(u)], n = `spoil${i}${S}`; k.node(n, { parent: par, pivot: q(x, 0), axis: [0.8, 0, 0.6] }); k.in(n, () => k.plate([q(x, 0), q(x + w, 0), q(x + w, 1), q(x, 1)], 0.02)); }
      function eng(x, y, z) {
        for (const e of [-0.77, 0.77]) {
          const cx = x + e;
          k.loft([[z, 0.66, y + 0.66, y - 0.68, y, 2, 2, cx], [z + 0.25, 0.755, y + 0.755, y - 0.78, y, 2, 2, cx], [z + 1.2, 0.79, y + 0.79, y - 0.83, y, 2, 2, cx], [z + 2.0, 0.73, y + 0.74, y - 0.77, y, 2, 2, cx], [z + 2.25, 0.68, y + 0.69, y - 0.72, y, 2, 2, cx]], { n: 14, dz: 0.4, lineStep: 1.1, lineOff: 0.9, mouth: { th: 0.05, depth: 0.95, r: 0.55, to: [cx, y], cut: 0 } });
          k.detail(() => k.rings([[2.22, 0.69], [2.1, 0.66], [2.1, 0.56]].map(([d, r]) => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [cx + Math.sin(a) * r, y + Math.cos(a) * r, z + d]; })), { m: MAT.dark }));
          k.loft([[z + 1.9, 0.57, y + 0.57, y - 0.62, y, 2, 2, cx], [z + 3.4, 0.55, y + 0.55, y - 0.6, y, 2, 2, cx], [z + 4.7, 0.43, y + 0.43, y - 0.45, y, 2, 2, cx], [z + 5.0, 0.4, y + 0.4, y - 0.41, y, 2, 2, cx]], { n: 14, dz: 0.4, lines: false });
          k.rev([[4.95, 0.405], [5.5, 0.36], [5.5, 0.335], [4.9, 0.345], [4.4, 0.34]], { at: [cx, y, z], m: tint(MAT.titan, '#5d5751', 0.5), seg: 22 }); k.rev([[4.6, 0.2], [5.1, 0.17], [5.75, 0.02]], { at: [cx, y, z], m: MAT.burnt, seg: 14 }); k.disc([cx, y, z + 4.5], 0.34, MAT.hot, 18, true);
          (k.anchors.exhaust ||= []).push({ p: [cx * s, y, z + 5.5], r: 0.33, r0: 0.4, len: 0.5, petals: 0, open: 0.02, node: 'hull' });
        }
        // shared pylon, sweeping up and back to the wing
        const zw = LE(x), P = (q, w) => [[x - w, ...q], [x + w, ...q]]; void P;
        k.loft([[z + 0.9, 0.05, y + 0.62, y - 0.2, y + 0.2, 3, 3, x], [z + 2.4, 0.3, y + 0.82, y - 0.4, y + 0.2, 3, 3, x], [zw - 0.3, 0.26, Y(x) + 0.1, y - 0.3, y + 0.5, 4, 4, x], [zw + 2.2, 0.2, Y(x) + 0.05, y + 0.45, y + 0.9, 4, 4, x], [zw + 4.4, 0.05, Y(x) - 0.02, Y(x) - 0.35, Y(x) - 0.2, 4, 4, x]], { n: 12, dz: 0.5, lines: false });
      }
      // tailplane moves as one; narrow elevators
      k.node(`stab${S}`, { pivot: [1, 1.05, 42.2] }); k.in(`stab${S}`, () => { k.wing([{ x: 0.75, y: 1.0, z: 39.1, c: 6.95, t: 0.1 }, { x: 7.7, y: 1.02, z: 45.3, c: 2.95, t: 0.085 }, { x: 7.93, y: 1.02, z: 45.8, c: 2.2, t: 0.05 }], { parent: `stab${S}`, sub: 2, dev: [{ n: `elv${S}`, a: 1.3, b: 7.4, h: 0.88, h2: 0.86 }] }); k.detail(() => wicks(k, [4, 1.02, 47.1], [7.6, 1.02, 48.25], 4)); });
      // main trucks: two pairs of wheels in front, two behind
      for (const [i, z, z0, z1] of [[1, 13.55, 11.2, 14.3], [2, 28.85, 26.5, 29.6]]) k.leg(`gear${i}${S}`, { top: [1.05, -0.85, z], foot: [1.22, -2.4, z], r: 0.71, w: 0.42, twin: 0.74, strut: 0.15, axis: [1, 0, 0], up: 88, brace: [0.7, -0.9, z + 1.1], well: [z0, z1, 0.22, 1.44], doors: [{ pts: [[1.44, -1.3, z0], [1.44, -1.3, z - 0.35], [0.24, -1.765, z - 0.35], [0.24, -1.765, z0]], open: 86 }, { pts: [[1.44, -1.3, z - 0.3], [1.44, -1.3, z1], [0.24, -1.765, z1], [0.24, -1.765, z - 0.3]], open: 74 }] });
      k.loft([[41.2, 0.02, 0.62, 0.42, 0.52, 2, 2, 1.05], [41.9, 0.2, 0.78, 0.26, 0.52, 2, 2, 1.08], [44.4, 0.2, 0.8, 0.3, 0.55, 2, 2, 0.94], [45.4, 0.02, 0.65, 0.45, 0.55, 2, 2, 0.88]], { n: 9, lines: false, m: MAT.dielectric });
    });
    // fin: the short one of the later models, with a narrow rudder
    k.loft([[36.2, 0.05, 1.92, 1.7, 1.8], [38.2, 0.26, 2.2, 1.6, 1.8, 2.4, 3], [42, 0.34, 2.3, 1.5, 1.8, 2.4, 3], [46.4, 0.2, 2.1, 1.3, 1.6, 2.4, 3]], { n: 12, dz: 0.6, lines: false });
    k.wing([{ x: 0, y: 1.6, z: 37.7, c: 8.6, t: 0.085 }, { x: 0, y: 8.75, z: 42.8, c: 4.75, t: 0.08 }, { x: 0, y: 9.28, z: 43.4, c: 3.9, t: 0.05 }], { span: 'y', sub: 2, dev: [{ n: 'rudder', a: 2.3, b: 8.3, h: 0.9, h2: 0.86 }] });
    k.loft([[43.4, 0.03, 9.3, 9.14, 9.22], [44, 0.13, 9.38, 9.08, 9.23], [47.3, 0.12, 9.36, 9.08, 9.22], [47.8, 0.03, 9.28, 9.16, 9.22]], { n: 9, lines: false, m: MAT.dielectric });
    // tail turret: radar, sight and the rotary gun
    k.loft([[47.5, 0.72, 1.34, 0.0, 0.66, 2.8, 3], [48.0, 0.56, 1.24, 0.12, 0.66, 2.4, 2.6], [48.3, 0.36, 1.06, 0.28, 0.66]], { n: 16, lines: false, capB: true, dz: 0.2 }); k.ball([0, 1.05, 48.1], 0.3, MAT.dielectric, 14, [1, 0.9, 1.1]);
    k.detail(() => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.rod([Math.sin(a) * 0.05, 0.5 + Math.cos(a) * 0.05, 48.2], [Math.sin(a) * 0.05, 0.5 + Math.cos(a) * 0.05, 49.0], 0.02, 0.02, MAT.burnt, 6); } k.rod([0, 0.5, 48.2], [0, 0.5, 48.6], 0.12, 0.1, MAT.black, 12); });
    k.anchor('gun', { p: [0, 0.5, 49.0] });
    k.detail(() => { for (const s of [-1, 1]) { k.rod([s * 1.32, 0.25, 2.5], [s * 1.52, 0.22, 2.5], 0.02, 0.016, MAT.steel, 6); k.probe([s * 1.52, 0.22, 2.54], 0.3, 0.016); } k.tube([[0, 2.24, 40], [0, 2.1, 30], [0, 1.95, 26]], 0.006, MAT.black, 4); });
  },
  marks: [
    { k: 'usaf', v: 'S', z: 37.2, h: 0.62, s: 0.5 }, { k: 'usaf', v: 'T', z: 28.9, h: -19.3, s: 0.8 }, { k: 'usaf', v: 'B', z: 28.9, h: 19.3, s: 0.8 },
    { k: 'text', v: 'S', z: 9.3, h: 0.75, t: 'U.S. AIR FORCE', s: 0.46 }, { k: 'text', v: 'S', z: 43.9, h: 5.7, t: 'BW', s: 1.1 }, { k: 'text', v: 'S', z: 43.6, h: 4.5, t: '60-0033', s: 0.42 }, { k: 'band', v: 'S', z: 45.0, h: 8.1, l: 4.2, s: 0.5, ink: '#8b2a2c', a: 0.9 },
    { k: 'stencils', v: 'S', z: 20, h: -0.6, l: 30, n: 60, s: 0.07 }, { k: 'stencils', v: 'T', z: 24, h: 8, l: 5, n: 24, s: 0.07, both: true }, { k: 'stencils', v: 'B', z: 24, h: 8, l: 5, n: 20, s: 0.07, both: true }, { k: 'stencils', v: 'S', z: 43, h: 3, l: 5, n: 10, s: 0.06 },
  ],
  schemes: [
    { name: 'Gunship grey', type: 0, a: '#50575c', u: '#50575c', radome: '#474d52', accent: '#50575c', die: '#454b50', under: -9, soft: 0.1, gloss: 0.6, wear: 1.15, ink: '#15181a' },
    { name: 'Strategic green and brown', type: 1, a: '#4c5337', b: '#6d5b41', c: '#3a4434', u: '#e4e6e2', radome: '#1d2022', accent: '#4c5337', die: '#3f4537', scale: 0.11, seed: 11.3, soft: 0.05, under: -0.95, fade: 2.2, gloss: 0.6, wear: 1.05, ink: '#111416' },
    { name: 'Silver and white', type: 0, a: '#b9bec0', u: '#eceeec', radome: '#26292b', accent: '#b9bec0', die: '#8b9092', under: -0.6, fade: 2.2, soft: 0.05, gloss: 0.32, wear: 0.8, ink: '#1b1f28' },
  ],
};
