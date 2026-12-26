// The logbook: what has been flown so far, the best of it, and every patch there is to earn.
import { AIRCRAFT } from '../data/aircraft.js';
import { FEATS } from '../data/feats.js';
import { sewn } from '../play/patch.js';
import { h, num } from './dom.js';
import { side } from './plate.js';

const hours = (t) => (t < 3600 ? `${Math.round(t / 60)} min` : `${(t / 3600).toFixed(1)} h`);
const rows = (l) => h('table', { class: 'why' }, h('tbody', {}, l.filter(Boolean).map(([a, b]) => h('tr', {}, h('th', { scope: 'row' }, a), h('td', {}, b)))));

/** Patches in a row, the way a pilot would lay them on a table. got: {id: how often}, first: those never earned before. */
export function patches(got, first = [], css = 64) { return h('div', { class: 'patches' }, Object.entries(got).sort((a, b) => first.includes(b[0]) - first.includes(a[0]) || FEATS[b[0]].pts - FEATS[a[0]].pts).map(([id, n]) => h('figure', {}, sewn(id, css), h('figcaption', {}, FEATS[id].n, n > 1 ? h('small', {}, ` × ${n}`) : null, first.includes(id) ? h('em', {}, 'New') : null)))); }

export function logbook(app) {
  const d = app.d, t = d.total, ids = Object.keys(FEATS), got = ids.filter((k) => d.feats[k]), page = (n, cls, ...c) => h('section', { class: `card leaf ${cls}` }, h('h2', {}, n), c); const best = Object.entries(d.air).filter(([, a]) => a.sorties).sort((a, b) => b[1].xp - a[1].xp).slice(0, 5);
  return h('div', { class: 'book logbook', 'data-keep': 'log' },
    page('Your record', '', rows([['Battles', num(t.battles)], ['Won', t.battles ? `${num(t.wins)} (${Math.round((t.wins / t.battles) * 100)}%)` : '0'], ['Aircraft shot down', num(t.kills)], ['Ships and ground targets', num(t.ground)], ['Aircraft lost', num(t.deaths)], ['In the air', hours(t.time)]])),
    page('Best so far', '', rows([['Aircraft in a row', num(t.run ?? 0)], ['Waves beaten', num(t.wave ?? 0)], ['Longest shot', t.far ? `${(t.far / 1000).toFixed(1)} km` : 'none yet'], ['Wanted aces brought down', num(d.feats.bounty ?? 0)], ['Deck landings', t.traps ? `${num(t.traps)}, ${num(t.perfect ?? 0)} perfect` : '0'], ['Stealth missions done', t.raids ? `${num(t.raids)}, ${num(t.ghost ?? 0)} never seen` : '0']])),
    best.length ? page('Most flown', 'flown', best.map(([id, a]) => h('div', {}, side(id), h('b', {}, AIRCRAFT[id].name), h('span', {}, `level ${app.save.level(id)}, ${num(a.sorties)} ${a.sorties === 1 ? 'flight' : 'flights'}, ${num(a.kills)} shot down`)))) : null,
    page('Patches', 'all', h('p', { class: 'note' }, got.length ? `${got.length} of ${ids.length} sewn on. They are worth points in the air, and yours to keep.` : 'Fly well and you earn these. They are worth points in the air, and yours to keep.'), h('div', { class: 'sewn' }, ids.map((id) => { const F = FEATS[id], n = d.feats[id] ?? 0; return h('figure', { class: n ? '' : 'not' }, sewn(id, 72, !n), h('figcaption', {}, h('b', {}, F.n, n > 1 ? h('small', {}, ` × ${num(n)}`) : null), h('span', {}, F.d))); }))));
}
