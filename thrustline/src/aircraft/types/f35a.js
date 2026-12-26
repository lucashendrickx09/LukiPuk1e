import { LIGHTNING, lightning } from '../lightning.js';

// F-35A: 15.7 m long, 10.7 m span, 4.38 m tall.
export default {
  id: 'f35a', ...LIGHTNING, st: { ...LIGHTNING.st, b1: [[0.52, -0.68, 8.08]], b2: [[0.94, -0.66, 8.08]] },
  build: (k) => lightning(k, false),
  marks: [
    { k: 'usaf', v: 'T', z: 10.45, h: -4.2, s: 0.32 }, { k: 'usaf', v: 'B', z: 10.45, h: 4.2, s: 0.32 }, { k: 'usaf', v: 'S', z: 6.6, h: -0.2, s: 0.22 }, { k: 'text', v: 'S', z: 13.45, h: 1.78, t: 'HL', s: 0.5 }, { k: 'text', v: 'S', z: 13.2, h: 1.35, t: 'AF 13-5071', s: 0.14 }, { k: 'tri', v: 'S', z: 2.9, h: 0.22, s: 0.08 }, { k: 'stencils', v: 'S', z: 7, h: 0, l: 8, n: 12, s: 0.035 },
  ],
  schemes: [
    { name: 'Radar-absorbent grey', type: 0, a: '#6d7479', u: '#6d7479', radome: '#666d72', accent: '#7b8388', die: '#7b8388', gloss: 0.42, wear: 0.4, low: true, ink: '#454b4f' },
    { name: 'Splinter aggressor', type: 3, a: '#59636b', b: '#3f484f', c: '#7b8890', u: '#8b959b', radome: '#59636b', accent: '#59636b', scale: 0.32, seed: 4.6, under: -0.35, fade: 0.4, gloss: 0.42, wear: 0.4, low: true, ink: '#aab1b5' },
  ],
};
