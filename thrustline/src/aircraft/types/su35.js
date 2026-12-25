import { FLANKER, flanker, flankerMarks } from '../flanker.js';

// Su-35S: 21.9 m long, 14.75 m span, 5.9 m tall. No dorsal airbrake, swivelling nozzles.
export default {
  id: 'su35', ...FLANKER, st: { ...FLANKER.st, tip: [[7.36, 0.1, 15.1]] }, top: 3.62, move: { flap: 25, flapRoll: 18, slat: 24, stab: 18, stabRoll: 7, rud: 25 }, brakes: {},
  build: (k) => flanker(k, true),
  marks: flankerMarks('vks', '51'),
  schemes: [
    { name: 'Dark grey', type: 0, a: '#4d565c', u: '#8d9aa1', radome: '#4d565c', accent: '#4d565c', die: '#c3c8c8', under: -0.25, fade: 0.8, soft: 0.1, gloss: 0.45, wear: 0.8, ink: '#d9dee0' },
    { name: 'Splinter blue', type: 3, a: '#6b8ba2', b: '#a7bfca', c: '#48667e', u: '#a7bfca', radome: '#dfe2de', accent: '#6b8ba2', scale: 0.26, seed: 7.7, soft: 0.05, under: -0.2, fade: 0.7, gloss: 0.42, wear: 0.8, ink: '#1c2838' },
    { name: 'Desert trials', type: 1, a: '#b7a27c', b: '#8f8062', c: '#c9bb9a', u: '#9fb4bc', radome: '#d6d6cf', scale: 0.3, seed: 1.9, soft: 0.1, under: -0.2, fade: 0.7, gloss: 0.5, wear: 0.9, ink: '#2b2218' },
  ],
};
