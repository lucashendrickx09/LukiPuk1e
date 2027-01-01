// The aircraft card, set out like an airport approach plate: boxed figures on
// top, a plan view with everything it carries, then loadouts, paint and level.
import { AIRCRAFT, NATIONS, parentOf } from '../data/aircraft.js';
import { GUNS, kindName } from '../data/weapons.js';
import { OUTLINES } from '../data/outlines.js';
import { TYPES } from '../aircraft/index.js';
import { rig, shapeOf } from '../sim/plane.js';
import { clamp } from '../lib/util.js';
import { h, num, s } from './dom.js';
import { contents, stepsOf } from './save.js';

const U = 20; // outline units per metre
/** Top view of a jet. turn: degrees, 0 is nose up. */
export function plan(id, { turn = 0, size = 0, cls = '' } = {}) { const S = shapeOf(id), a = Math.max(S.len, S.span) * U * 0.5 * 1.06, c = ((S.z0 + S.z1) / 2) * U; return s('svg', { class: `jet ${cls}`, viewBox: `${-a} ${-a} ${a * 2} ${a * 2}`, 'aria-hidden': 'true', ...(size ? { width: size, height: size } : {}) }, s('g', { transform: `rotate(${turn}) translate(0 ${-c})` }, s('path', { d: OUTLINES[id][0], 'fill-rule': 'evenodd' }), s('path', { class: 'glass', d: OUTLINES[id][1] }))); }
/** Side view, nose to the left. */
export function side(id, cls = '') { const S = shapeOf(id), x0 = S.z0 * U - 12, w = S.len * U + 24; return s('svg', { class: `jet ${cls}`, viewBox: `${x0} ${-S.top * U - 14} ${w} ${(S.top + 1.6) * U + 20}`, 'aria-hidden': 'true' }, s('path', { d: OUTLINES[id][2], 'fill-rule': 'evenodd' })); }

/** Small plan shape of a store, nose towards negative y. */
function store(w, x, z) { const L = (w.L ?? 3) * U, r = Math.max(((w.d ?? 0.2) * U) / 2, 1.9), y = z * U - L / 2, X = x * U; if (w.kind === 'aam' || w.kind === 'agm') return s('path', { class: 'store', d: `M${X - r} ${y + L}V${y + r * 3}L${X} ${y}L${X + r} ${y + r * 3}V${y + L}zM${X - r * 3.4} ${y + L}L${X - r} ${y + L - r * 5}V${y + L}zM${X + r * 3.4} ${y + L}L${X + r} ${y + L - r * 5}V${y + L}z` }); if (w.kind === 'rocket') return s('rect', { class: 'store', x: X - r, y, width: r * 2, height: L, rx: r * 0.5 }); return s('ellipse', { class: 'store', cx: X, cy: z * U, rx: r, ry: L / 2 }); }

function rose(r) { const t = []; for (let a = 0; a < 360; a += 10) { const c = Math.cos(a * Math.PI / 180), q = Math.sin(a * Math.PI / 180), k = a % 30 ? 0.965 : 0.93; t.push(`M${(c * r).toFixed(1)} ${(q * r).toFixed(1)}L${(c * r * k).toFixed(1)} ${(q * r * k).toFixed(1)}`); } return s('g', { class: 'rose' }, s('circle', { r }), s('path', { d: t.join('') }), ['0', '9', '18', '27'].map((v, i) => { const a = (i * Math.PI) / 2; return s('text', { x: Math.sin(a) * r * 0.85, y: -Math.cos(a) * r * 0.85 }, v); })); }

/** Best turn in degrees a second, from the same figures the flight model uses. */
export function turnRate(id) { const a = AIRCRAFT[id], W = (a.m + a.fuel * 0.5) * 9.81, cl = a.cla * Math.min(a.amax, 34) * 0.01745 * 0.86, n = a.g[0], v = Math.max(Math.sqrt((2 * n * W) / (1.225 * a.S * cl)), 120); return (9.81 * Math.sqrt(n * n - 1)) / v * 57.3; }
const push = (a) => (a.T[1] * a.n) / ((a.m + a.fuel * 0.6) * 9.81);
const best = (f) => Math.max(...Object.values(AIRCRAFT).map(f));
let top; const tops = () => (top ??= { v: best((a) => a.valt), t: best((a) => turnRate(a.id)), p: best(push), r: best((a) => a.radar?.rng ?? 0), roll: best((a) => a.roll) });

export function figures(id) { const a = AIRCRAFT[id], T = tops(), t = turnRate(id), p = push(a); return [
  { n: 'Top speed', v: `Mach ${a.valt.toFixed(1)}`, k: a.valt / T.v }, { n: 'Best turn', v: `${t.toFixed(0)}°/s`, k: t / T.t }, { n: 'Roll', v: `${a.roll}°/s`, k: a.roll / T.roll },
  { n: 'Thrust/weight', v: p.toFixed(2), k: p / T.p }, { n: 'Radar', v: a.radar ? `${a.radar.rng} km` : 'None', k: (a.radar?.rng ?? 0) / T.r }, { n: 'Hard to detect', v: a.rcs < 0.1 ? 'Very' : a.rcs < 1 ? 'Yes' : a.rcs < 5 ? 'Somewhat' : 'No', k: clamp(1 - (Math.log10(a.rcs) + 2.4) / 3.8, 0.04, 1) },
]; }

export function swatch(sc) { return h('span', { class: 'swatch', 'aria-hidden': 'true' }, [sc.a, sc.b ?? sc.a, sc.c ?? sc.b ?? sc.a, sc.u].map((c) => h('i', { style: `background:${c}` }))); }

/** opts: {any: every loadout may be chosen, onLoad(i), onPaint(i), load, paint, body: extra nodes under the plan} */
export function plate(save, id, o = {}) {
  const a = AIRCRAFT[id], own = save.owns(id), lv = save.level(id), rec = save.air(id), li = Math.min(o.load ?? rec.load, a.loads.length - 1), S = shapeOf(id), R = rig(id, li, S), r = (Math.max(S.len, S.span) / 2) * U * 1.28, cz = ((S.z0 + S.z1) / 2) * U, any = o.any, g = GUNS[a.gun.id];
  const items = [...R.groups.flatMap((q) => q.items), ...R.fixed];
  return h('article', { class: 'plate card', 'aria-label': o.name ?? a.name }, h('header', {}, h('div', {}, h('h2', {}, o.name ?? a.name), h('p', {}, `${a.maker}${a.from ? `, ${a.from}` : ''}, in service ${a.year}`)), h('p', { class: 'role' }, a.role)),
    h('dl', { class: 'figs' }, figures(id).map((f) => h('div', {}, h('dt', {}, f.n), h('dd', {}, f.v), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round(clamp(f.k) * 100)}%` }))))),
    h('figure', { class: 'planview' }, s('svg', { viewBox: `${-r * 1.55} ${-r * 1.04} ${r * 3.1} ${r * 2.08}`, role: 'img', 'aria-label': `${a.name} from above with ${R.name}` }, rose(r), s('g', { transform: `translate(0 ${-cz})` }, s('path', { class: 'body', d: OUTLINES[id][0], 'fill-rule': 'evenodd' }), s('path', { class: 'glass', d: OUTLINES[id][1] }), items.map((i) => store(i.w, i.pos.x, i.pos.z)))), h('figcaption', {}, h('b', {}, `${a.span.toFixed(1)} m`), ' span', h('br'), h('b', {}, `${a.len.toFixed(1)} m`), ' long', h('br'), h('b', {}, `${num(a.m)} kg`), ' empty'), h('p', { class: 'gun' }, h('b', {}, `${a.gun.n > 1 ? `${a.gun.n} × ` : ''}${g.name}`), h('br'), `${num(a.gun.ammo)} rounds`, h('br'), `${a.cm[0]} flares${a.cm[1] ? `, ${a.cm[1]} chaff` : ''}`)),
    h('section', {}, h('h3', {}, 'Loadout'), h('div', { class: 'loads', role: 'radiogroup', 'aria-label': 'Loadout' }, a.loads.map((L, i) => { const why = o.lock ? o.lock(i) : !any && L.lvl > lv ? `Level ${L.lvl}` : null, lock = !!why, c = contents(rig(id, i, S)); return h('button', { id: `load-${i}`, role: 'radio', 'aria-checked': String(i === li), 'aria-disabled': lock ? 'true' : null, class: lock ? 'locked' : '', onclick: () => o.onLoad?.(i, lock) }, h('b', {}, L.n), lock ? h('em', {}, why) : null, h('span', {}, c.map((q, k) => [k ? ', ' : '', h('span', { class: 'nb', title: kindName(q.w) }, `${q.n} × ${q.w.name}`)]))); }))),
    h('section', { class: 'paints' }, h('h3', {}, 'Paint'), h('div', { class: 'row', role: 'radiogroup', 'aria-label': 'Paint' }, TYPES[id].schemes.map((sc, i) => { const need = save.paintLevel(i, id), lock = !any && need > lv; return h('button', { id: `paint-${i}`, role: 'radio', 'aria-checked': String(i === (o.paint ?? rec.scheme)), 'aria-disabled': lock ? 'true' : null, class: `paint ${lock ? 'locked' : ''}`, onclick: () => o.onPaint?.(i, lock) }, swatch(sc), h('span', {}, sc.name, lock ? h('em', {}, `Level ${need}`) : null)); }))),
    own ? level(save, id) : null, h('p', { class: 'about' }, a.text), own && rec.sorties ? h('p', { class: 'record' }, `Your record: ${num(rec.kills)} aircraft and ${num(rec.ground)} ground targets in ${num(rec.sorties)} ${rec.sorties === 1 ? 'sortie' : 'sorties'}.`) : null, o.body);
}
export function level(save, id) { const l = save.level(id), x = save.air(id).xp, N = stepsOf(id), a = N[l - 1], b = N[l]; return h('section', { class: 'level' }, h('h3', {}, `Level ${l}`), l < 5 ? [h('span', { class: 'bar', role: 'img', 'aria-label': `${num(x - a)} of ${num(b - a)} points` }, h('i', { style: `width:${clamp((x - a) / (b - a)) * 100}%` })), h('p', {}, `${num(b - x)} points to level ${l + 1}: ${save.news(id, l, l + 1).join(', ').toLowerCase().replace(/loadout: /g, '').replace(/^./, (c) => c.toUpperCase())}.`)] : h('p', {}, 'Fully worked up. Everything is unlocked.')); }
export { NATIONS, parentOf };
