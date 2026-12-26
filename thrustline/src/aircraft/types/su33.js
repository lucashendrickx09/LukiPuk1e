import { FLANKER, flanker, flankerMarks } from '../flanker.js';

// Su-33: 21.19 m long, 14.7 m span, 5.93 m tall; canards, folding wing, hook and a short tail.
export default {
  id: 'su33', ...FLANKER, folds: 128, st: { ...FLANKER.st, w3: [[3.35, -0.57, 13.05]] }, hook: 48, move: { flap: 32, flapRoll: 10, slat: 26, ail: 22, ailDroop: 14, stab: 18, stabRoll: 7, can: 20 }, brakes: { brake: -46 },
  build: (k) => flanker(k, false, true),
  marks: flankerMarks('vks', '78'),
  schemes: [
    { name: 'Navy blues', type: 1, a: '#6f95ad', b: '#4f7189', c: '#9dbdcb', u: '#a9c4d0', radome: '#e0e3df', accent: '#6f95ad', die: '#e0e3df', scale: 0.26, seed: 4.4, soft: 0.09, under: -0.2, fade: 0.7, gloss: 0.45, wear: 1.15, ink: '#1c2838' },
    { name: 'Northern fleet grey', type: 0, a: '#59676f', u: '#93a1a8', radome: '#4b565c', accent: '#59676f', die: '#c3c8c8', under: -0.25, fade: 0.8, soft: 0.1, gloss: 0.45, wear: 1.1, ink: '#d9dee0' },
    { name: 'Splinter sea', type: 3, a: '#5d8197', b: '#9cbac7', c: '#3f5b70', u: '#a9c4d0', radome: '#dfe2de', accent: '#5d8197', scale: 0.24, seed: 2.9, soft: 0.05, under: -0.2, fade: 0.7, gloss: 0.45, wear: 1, ink: '#1c2226' },
  ],
};
