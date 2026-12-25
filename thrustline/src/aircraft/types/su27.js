import { FLANKER, flanker, flankerMarks } from '../flanker.js';

// Su-27S: 21.9 m long with probe, 14.7 m span, 5.93 m tall.
export default {
  id: 'su27', ...FLANKER, move: { flap: 25, flapRoll: 18, slat: 24, stab: 18, stabRoll: 7 }, brakes: { brake: -46 },
  build: (k) => flanker(k, false),
  marks: flankerMarks('vvs', '14'),
  schemes: [
    { name: 'Three blues', type: 1, a: '#8fb1c4', b: '#5f86a4', c: '#a9c6d2', u: '#a9c6d2', radome: '#e0e3df', accent: '#8fb1c4', die: '#e0e3df', scale: 0.27, seed: 6.7, soft: 0.1, under: -0.2, fade: 0.7, gloss: 0.45, wear: 1.1, ink: '#1c2838' },
    { name: 'Dark navy', type: 0, a: '#3b4b5e', u: '#8fa6b4', radome: '#23282d', accent: '#3b4b5e', die: '#23282d', under: -0.25, fade: 0.7, soft: 0.1, gloss: 0.42, wear: 1, ink: '#d9dee0' },
    { name: 'Splinter', type: 3, a: '#8a979e', b: '#5a6b77', c: '#aab8be', u: '#aab8be', radome: '#dfe2de', accent: '#8a979e', scale: 0.24, seed: 3.2, soft: 0.05, under: -0.2, fade: 0.7, gloss: 0.45, wear: 1, ink: '#1c2226' },
  ],
};
