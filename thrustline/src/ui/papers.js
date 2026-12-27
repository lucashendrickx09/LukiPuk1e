// What stands around a flight of the campaign: the mission while the place is
// being loaded, and the report when everybody is back.
import { nameOf } from '../data/aircraft.js';
import { CHARTS } from '../data/charts.js';
import { PILOTS } from '../camp/people.js';
import { REGIONS } from '../camp/regions.js';
import { money } from '../camp/camp.js';
import { workOf } from '../camp/work.js';
import { EXTRAS } from '../sim/mission.js';
import { MAPS } from '../world/maps.js';
import { TIMES } from '../world/atmo.js';
import { h, time } from './dom.js';
import { face, lid, stars } from './faces.js';
import { cash, meter, pic, runs } from './bits.js';
import { icon } from './icons.js';
import { side } from './plate.js';
import { postcard } from './postcard.js';

/** What has to be done, in the order it has to be done. */
export const mainGoals = (m) => m.steps.map((s) => s.t);
export const extraGoals = (m) => (m.bonus ?? []).map((e) => EXTRAS[e.k].n(e));
export const where = (m) => `${MAPS[m.map].name}, ${TIMES[m.when ?? 'day'].label.toLowerCase()}`;
/** A list with a box in front of every line. ok: true, false or null for open. */
export const ticks = (l, cls = '') => h('ul', { class: `ticks ${cls}` }, l.map(([t, ok, more]) => h('li', { class: ok === true ? 'yes' : ok === false ? 'no' : '' }, h('i', { 'aria-hidden': 'true' }), h('span', {}, t, ok === true ? h('span', { class: 'sr' }, ' (done)') : ok === false ? h('span', { class: 'sr' }, ' (not done)') : null), more ? h('em', { class: 'fig' }, more) : null)));

/** The mission once more, while the place is being loaded. */
export const loadingBill = (co, m, o) => { const W = workOf(m); return h('div', { class: 'loading bill card', role: 'status' }, h('div', { class: 'cardpic' }, postcard(m, { tall: 190 }), h('p', { class: 'kind' }, icon(W.sign, 20), W.n)), h('div', { class: 'info' }, h('h2', {}, m.n), h('p', { class: 'note' }, `Day ${co.d.day}, ${where(m)}`), h('div', { class: 'order' }, face('ines', 52), h('p', {}, m.brief)), h('ol', { class: 'goals' }, mainGoals(m).map((t, i, l) => h('li', {}, h('i', {}, l.length > 1 ? String(i + 1) : icon('target', 17)), h('span', {}, t)))), h('ul', { class: 'goals also' }, extraGoals(m).map((t) => h('li', {}, h('i', {}, icon('star', 17)), h('span', {}, t)))), h('div', { class: 'course' }, h('i', { id: 'load-k' }), side(o.player.id)), h('p', { id: 'load-t', class: 'note' }, 'Getting ready…'), m.tip ? h('p', { class: 'tip' }, m.tip) : null)); };

/** What came of a pilot's day. */
function crewLine(co, x) {
  const P = PILOTS[x.id], fate = x.fate === 'walked' ? 'Shot down. Walked home before supper' : x.fate === 'hurt' ? `Shot down. In hospital for ${x.days} days` : x.fate === 'out' ? `Shot down and missing. Somebody should go and look within ${x.days} days` : x.tired >= 100 ? 'Asleep in the canteen. Needs a day off' : x.tired > 70 ? 'Tired' : null; return h('li', { class: x.down ? 'down' : '' }, lid(x.id, 42), h('p', {}, h('b', {}, P.c), h('span', {}, [x.kills ? `${x.kills} shot down` : null, x.g > x.g0 ? `now grade ${x.g}` : null, fate].filter(Boolean).join('. ') || 'Back on the ground')), x.g > x.g0 ? icon('up', 20, 'rise') : null);
}
/** The report after a flight. act: { base, again, next } what the buttons do. */
export function invoice(co, m, inv, act, { left = false, still = false } = {}) {
  const R = REGIONS[inv.r], won = inv.win, W = workOf(m), hurt = inv.craft.filter((c) => !c.loan), gone = hurt.filter((c) => c.lost), head = won ? 'Mission complete' : left ? 'You turned back' : 'Mission failed', gift = (pc, t, d) => h('div', { class: 'gift' }, pc, h('p', {}, h('b', {}, t), d));
  const gifts = [...inv.gain.map((g) => (g.k === 'pilot' ? gift(lid(g.id, 72), `${PILOTS[g.id].n} joins you`, `“${PILOTS[g.id].c}” on the radio. ${PILOTS[g.id].d}`) : g.k === 'back' ? gift(lid(g.id, 72), `${PILOTS[g.id].c} is home`, 'Hungry, muddy and in a remarkably good mood.') : gift(pic(g.id), nameOf(g.id), g.k === 'craft' ? 'It stands in your hangar now. Mats has questions about the previous owner.' : 'It came home on a lorry, in pieces. Mats can make it fly again.'))), inv.gift ? gift(h('i', { class: 'mark2 big' }, icon(inv.gift.sign, 40)), 'Special reward', `${inv.gift.t}.`) : null].filter(Boolean);
  const opens = inv.open ? h('div', { class: 'opens' }, h('img', { src: CHARTS[REGIONS[inv.open].map], alt: '' }), h('p', {}, h('b', {}, `The way to ${REGIONS[inv.open].n} is open`), R.after)) : inv.end ? h('div', { class: 'opens' }, h('img', { src: CHARTS[R.map], alt: '' }), h('p', {}, h('b', {}, 'The strait belongs to nobody again'), R.after)) : null;
  const jobs = h('ul', { class: 'goals done' }, mainGoals(m).map((t) => h('li', { class: won ? 'yes' : 'no' }, h('i', {}, icon(won ? 'check' : 'cross', 17)), h('span', {}, t, h('span', { class: 'sr' }, won ? ' (done)' : ' (not done)')))), inv.extra.map((e) => { const ok = won && e.ok; return h('li', { class: `more ${ok ? 'yes' : 'no'}` }, h('i', {}, icon('star', 17)), h('span', {}, e.n, h('span', { class: 'sr' }, ok ? ' (done)' : ' (not done)'))); }));
  const sum = h('table', { class: 'why' }, h('tbody', {}, inv.lines.map((l) => h('tr', {}, h('th', { scope: 'row' }, l.t, l.q ? h('small', {}, ` ${l.q}`) : null), h('td', { class: l.v < 0 ? 'out' : 'in' }, `${l.v < 0 ? '' : '+'}${cash(l.v)}`))), inv.more ? h('tr', {}, h('th', { scope: 'row' }, 'Special reward'), h('td', { class: 'in' }, `+${cash(inv.more)}`)) : null, inv.lines.length ? null : h('tr', {}, h('th', { scope: 'row' }, 'Nothing to charge for'), h('td', {}, '0'))));
  return h('div', { class: `log report card ${won ? 'won' : 'lost'}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'log-t' }, h('div', { class: 'cardpic' }, postcard(m, { w: 480, tall: 112 }), h('div', { class: 'verdict' }, h('p', { class: 'kind' }, icon(W.sign, 20), m.n), h('h2', { id: 'log-t' }, head), h('p', {}, `${won ? '' : inv.why ? `${inv.why}. ` : ''}${time(inv.time)} in the air`)), stars(inv.stars, 56, 'big')),
    h('div', { class: 'body' }, opens, gifts.length ? h('div', { class: 'gifts' }, gifts) : null,
      h('div', { class: 'two' }, h('section', {}, h('h3', {}, 'Your job'), jobs, h('h3', {}, 'Money'), sum), h('section', {}, inv.crew.length ? [h('h3', {}, 'Pilots'), h('ul', { class: 'crewlist' }, inv.crew.map((x) => crewLine(co, x)))] : null, hurt.length ? [h('h3', {}, 'Aircraft'), h('ul', { class: 'jets' }, hurt.map((c) => h('li', { class: c.lost ? 'down' : '' }, pic(c.id), h('p', {}, h('b', {}, nameOf(c.id)), c.lost ? h('span', {}, 'Wreck') : [meter(c.hp, `${Math.round(c.hp * 100)}%`, c.hp < 0.55 ? 'hot' : 'rest'), h('span', {}, `${Math.round(c.hp * 100)}%`)]))))] : null, gone.length ? h('p', { class: 'note' }, 'Wrecks come home on a lorry. Mats can rebuild them, or you sell them for parts.') : null, inv.news.length ? h('ul', { class: 'news' }, inv.news.map((t) => h('li', {}, t))) : null))),
    h('div', { class: 'end' }, h('p', { class: `total ${inv.total < 0 ? 'out' : ''}` }, icon('cash', 34), runs('report', inv.total, still, 0), h('span', {}, 'You have ', h('strong', {}, money(inv.cash)))), act.again ? h('button', { id: 'again', class: 'btn', onclick: act.again }, 'Try again') : null, act.next ? h('button', { id: 'next', class: 'btn', onclick: act.next }, 'Next mission') : null, h('button', { id: 'home', class: 'btn main', onclick: act.base }, 'Back to the base')));
}
