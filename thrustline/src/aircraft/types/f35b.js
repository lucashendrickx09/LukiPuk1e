import { LIGHTNING, lightning } from '../lightning.js';

// F-35B: 15.6 m long, 10.7 m span. A fan behind the pilot and a nozzle that turns down let it stand still in the air.
export default {
  id: 'f35b', ...LIGHTNING, stovl: 1,
  build: (k) => lightning(k, true),
  marks: [
    { k: 'usaf', v: 'T', z: 10.45, h: -4.2, s: 0.32, rot: 90 }, { k: 'usaf', v: 'B', z: 10.45, h: 4.2, s: 0.32, rot: 90 }, { k: 'usaf', v: 'S', z: 6.75, h: -0.2, s: 0.22 }, { k: 'text', v: 'S', z: 13.45, h: 1.78, t: 'VK', s: 0.5 }, { k: 'text', v: 'S', z: 11.1, h: -0.18, t: 'MARINES', s: 0.2 }, { k: 'text', v: 'S', z: 1.7, h: 0.0, t: '07', s: 0.26 }, { k: 'tri', v: 'S', z: 2.9, h: 0.22, s: 0.08 }, { k: 'stencils', v: 'S', z: 7, h: 0, l: 8, n: 12, s: 0.035 },
  ],
  schemes: [
    { name: 'Radar-absorbent grey', type: 0, a: '#6d7479', u: '#6d7479', radome: '#666d72', accent: '#7b8388', die: '#7b8388', gloss: 0.42, wear: 0.5, low: true, ink: '#454b4f' },
    { name: 'Deck crew’s darling', type: 0, a: '#6d7479', u: '#6d7479', radome: '#666d72', accent: '#a3352c', die: '#a3352c', gloss: 0.42, wear: 0.5, ink: '#e3e2da', marks: [{ k: 'poly', v: 'S', z: 13.72, h: 1.95, pts: [[-0.9, -0.5], [0.95, -0.5], [0.95, 0.35], [-0.35, 0.35]], ink: '#a3352c' }, { k: 'band', v: 'S', z: 13.85, h: 2.22, l: 1.6, s: 0.07, ink: '#d7b13a' }] },
    { name: 'Sea splinter', type: 3, a: '#59636b', b: '#40515c', c: '#7f929d', u: '#8b959b', radome: '#59636b', accent: '#59636b', scale: 0.32, seed: 8.6, under: -0.35, fade: 0.4, gloss: 0.42, wear: 0.5, low: true, ink: '#aab1b5' },
  ],
};
