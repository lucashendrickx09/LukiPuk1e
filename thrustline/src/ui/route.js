// The progression tree as an airway chart: every aircraft is a waypoint, and
// the figure on each leg is the research needed to reach the next one.
import { AIRCRAFT, NATIONS, parentOf } from '../data/aircraft.js';
import { h, num, s } from './dom.js';
import { plan } from './plate.js';

export const FULL = { us: 'United States', eu: 'Europe', ru: 'Russia' };
/** The first k (0..1) of a bent leg; ax weighs sideways distance, because the drawing is stretched. */
function part(p, k, ax) { const L = []; let sum = 0; for (let i = 1; i < p.length; i++) { const l = Math.hypot((p[i][0] - p[i - 1][0]) * ax, p[i][1] - p[i - 1][1]); L.push(l); sum += l; } let left = sum * k; const o = [p[0]]; for (let i = 0; i < L.length; i++) { const t = Math.min(1, left / L[i]); o.push([p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]); left -= L[i]; if (left <= 0) break; } return o; }
/** state of an aircraft for the player: own | next | open | far */
export const stateOf = (save, id) => { const n = AIRCRAFT[id].nation; return save.owns(id) ? 'own' : save.d.next[n] === id ? 'next' : save.canStart(id) ? 'open' : 'far'; };

export function route(save, { sel, pick, nations = ['us', 'eu', 'ru'], tall = false }) {
  const band = (n) => {
    const N = NATIONS[n], rows = [N.air, N.multi], legs = [], P = {}; const pos = (id) => P[id]; P[N.start] = tall ? [50, 9] : [11.5, 42]; rows.forEach((l, r) => l.forEach((id, i) => { P[id] = tall ? [25 + r * 50, 34 + i * 25.5] : [37.5 + i * 25, 19 + r * 47]; }));
    for (const id of [...N.air, ...N.multi]) { const a = pos(parentOf(id)), b = pos(id), st = stateOf(save, id), need = save.cost(id), have = save.d.prog[id] ?? 0, k = st === 'own' ? 1 : have / need; const elbow = parentOf(id) === N.start; const path = !elbow ? [a, b] : tall ? [a, [b[0], a[1] + 9], b] : [a, [a[0] + 7.5, b[1]], b]; legs.push({ id, st, path, need, k, mid: elbow ? (tall ? [b[0], (a[1] + 9 + b[1]) / 2] : [(a[0] + 7.5 + b[0]) / 2, b[1]]) : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }); }
    const d = (p) => p.map((q, i) => `${i ? 'L' : 'M'}${q[0]} ${q[1]}`).join('');
    return h('section', { class: `band ${tall ? 'tall' : ''}`, id: `band-${n}`, 'aria-label': FULL[n] }, h('h3', {}, FULL[n]), h('div', { class: 'net' }, s('svg', { class: 'legs', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, legs.map((l) => [s('path', { class: `leg ${l.st}`, d: d(l.path) }), l.k > 0 && l.k < 1 ? s('path', { class: 'leg flown', d: d(part(l.path, l.k, tall ? 0.6 : 3.6)) }) : null])),
      h('span', { class: 'line', style: tall ? 'left:25%;top:16%' : 'left:19.500%;top:19%' }, 'Fighters'), h('span', { class: 'line low', style: tall ? 'left:75%;top:16%' : 'left:19.500%;top:66%' }, 'Multirole'),
      legs.filter((l) => l.st !== 'own').map((l) => h('span', { class: `dist ${l.st}`, style: `left:${l.mid[0]}%;top:${l.mid[1]}%` }, num(l.need - l.k * l.need))),
      Object.entries(P).map(([id, [x, y]]) => { const st = stateOf(save, id), a = AIRCRAFT[id], lv = save.level(id); return h('button', { id: `fix-${id}`, class: `fix ${st}`, style: `left:${x}%;top:${y}%`, 'aria-pressed': String(sel === id), onclick: () => pick(id), 'aria-label': `${a.name}, ${a.year}. ${{ own: `In your hangar, level ${lv}`, next: 'Being researched', open: 'Can be researched', far: `Needs the ${AIRCRAFT[parentOf(id)]?.name} first` }[st]}` }, plan(id, { turn: tall ? 180 : 90 }), h('b', {}, a.name), h('span', {}, st === 'own' ? `${a.year}, level ${lv}` : `${a.year}`)); })));
  };
  return h('div', { class: 'route' }, nations.map(band));
}
