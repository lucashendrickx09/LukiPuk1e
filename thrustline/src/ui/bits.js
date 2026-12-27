// Small parts that several pages of the campaign use: pictures of aircraft,
// level marks, meters, and numbers that run up to their new value.
import { CARDS } from '../data/cards.js';
import { clamp } from '../lib/util.js';
import { nameOf } from '../data/aircraft.js';
import { h } from './dom.js';
import { icon } from './icons.js';

/** The name of an aircraft where there is little room: A-10A, not A-10A Thunderbolt II. */
export const short = (id) => { const n = nameOf(id).replace('Eurofighter ', '').replace(' FRS.1', ''), a = n.split(' ')[0]; return n.length > 13 && /\d/.test(a) ? a : n; };
export const cash = (v) => Math.round(v).toLocaleString('en-US').replace('-', '−'), days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`, few = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] ?? String(n), low = (t) => t.charAt(0).toLowerCase() + t.slice(1), many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const pips = (n, of, label, cls = '') => h('span', { class: `pips ${cls}`, role: 'img', 'aria-label': label ?? `Level ${n} of ${of}` }, Array.from({ length: of }, (_, i) => h('i', { class: i < n ? 'on' : '' })));
export const meter = (k, label, cls = '') => h('span', { class: `bar ${cls}`, role: 'img', 'aria-label': label }, h('i', { style: `width:${(clamp(k) * 100).toFixed(1)}%` }));
/** A picture of an aircraft with its nose to the left; right: the other way round. */
export const pic = (id, cls = '', right = false) => h('img', { class: `jetpic ${right ? 'turned' : ''} ${cls}`, src: CARDS[id], alt: '', width: 320, height: 150, draggable: 'false' });
/** A sign with a few words. */
export const tag = (k, text, cls = '', px = 18) => h('span', { class: `tag ${cls}` }, icon(k, px), text);

const last = new Map();
/** A number that runs from what it was the last time (or from a) to what it is now. */
export function runs(key, v, still, a = last.get(key)) {
  const e = h('b', { class: 'runs' }, cash(v)); last.set(key, v); if (a === undefined || a === v || still || typeof requestAnimationFrame !== 'function') return e; let t0 = 0; const T = clamp(Math.abs(v - a) / 4000, 0.45, 1.1) * 1000, step = (t) => { if (!e.isConnected) return; t0 ||= t; const k = clamp((t - t0) / T); e.textContent = cash(a + (v - a) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); return e;
}
export const forget = (key) => last.delete(key);

/** Finds a place for every name tag: as near to its building as possible and never on top of another. Where a name does not fit only its sign stays; with nowhere to go it returns null. tags: [{ X, Y where it belongs, W its width, in: is that in the picture?, d: in front of the camera?, old: where it was }] */
export function settle(tags, box) {
  const all = tags.map((_, i) => i); let best = place(tags, box, all); /* whoever lost their name gets to choose first, if that is better for everybody */ for (const i of all.filter((k) => tags[k].in && (best.out[k]?.w ?? 0) < tags[k].W).slice(0, 3)) { const o = place(tags, box, [i, ...all.filter((k) => k !== i)]); if (o.sum < best.sum - 1) best = o; } return best.out;
}
function place(tags, { x0, x1, y0, y1, tall, mid, side = false, sign = 40 }, order) {
  const top = y0 + tall + 4, low = Math.max(top, y1 - 40), put = [], out = tags.map(() => null), free = (x, y, w) => put.every((q) => Math.abs(q.x - x) >= (q.w + w) / 2 + 5 || Math.abs(q.y - y) >= tall + 7); let sum = 0;
  for (const k of order) { const n = tags[k];
    let best = null; const y = clamp(n.Y - 14, top, low), at = (dx, dy, w, cost) => { if (best && cost >= best.cost) return; const X = clamp(n.X + dx, x0 + w / 2 + 6, x1 - w / 2 - 6), Y = clamp(y + dy, top, low); if (free(X, Y, w)) best = { x: X, y: Y, w, dx, dy, cost }; };
    if (n.in) { /* it stays where it is until somewhere else is clearly better */ if (n.old && n.old.dx !== undefined) at(n.old.dx, n.old.dy, n.old.w, n.old.cost - 28); const keep = best; for (const w of n.W > sign ? [n.W, sign] : [n.W]) for (let up = 0, k = w < n.W ? 100 : 0; up <= y - top + 6; up += 7) for (const dx of [0, -22, 22, -46, 46, -74, 74]) at(dx, -up, w, k + up + Math.abs(dx) * 1.5); if (best) sum += best.cost; if (best && best === keep) best.cost = n.old.cost; }
    if (!best && (n.in || side)) { const l = n.X < mid === n.d > 0, X = l ? x0 + sign / 2 + 6 : x1 - sign / 2 - 6; for (let i = 0; i < 60 && !best; i++) { const Y = y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 10; if (Y >= top && Y <= low && free(X, Y, sign)) best = { x: X, y: Y, w: sign, cost: 0 }; } if (n.in) sum += best ? 170 : 240; } else if (!best && n.in) sum += 240;
    if (best) put.push(best); out[k] = best;
  }
  return { out, sum };
}
