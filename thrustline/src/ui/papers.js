// The papers around a flight of the campaign. The Ferrymen are still a freight
// company: a mission is a waybill, and what comes after it is an invoice.
import { nameOf } from '../data/aircraft.js';
import { CHARTS } from '../data/charts.js';
import { PILOTS } from '../camp/people.js';
import { REGIONS } from '../camp/regions.js';
import { money } from '../camp/camp.js';
import { EXTRAS } from '../sim/mission.js';
import { MAPS } from '../world/maps.js';
import { TIMES } from '../world/atmo.js';
import { h, time } from './dom.js';
import { emblem, lid, stars } from './faces.js';
import { plan, side } from './plate.js';

const no = (v) => String(v).padStart(4, '0');
/** The head of every form: emblem, name, what it is and its number. */
export const letterhead = (co, kind, number, right) => h('div', { class: 'formhead' }, emblem(co.d.sign, 46), h('p', {}, h('b', {}, co.d.name), h('span', {}, 'Air freight. Anything, anywhere, at any height.')), h('p', { class: 'formno' }, h('b', {}, kind), h('span', { class: 'fig' }, `No. ${no(number)}`), right ? h('span', { class: 'fig' }, right) : null));
/** A rubber stamp. */
export const stamp = (t, bad) => h('p', { class: `stamp ${bad ? 'bad' : ''}`, 'aria-hidden': 'true' }, t);
/** What has to be done, in the order it has to be done. */
export const mainGoals = (m) => m.steps.map((s) => s.t);
export const extraGoals = (m) => (m.bonus ?? []).map((e) => EXTRAS[e.k].n(e));
export const where = (m) => `${MAPS[m.map].name}, ${TIMES[m.when ?? 'day'].label.toLowerCase()}`;
/** A list with a box in front of every line. ok: true, false or null for open. */
export const ticks = (l, cls = '') => h('ul', { class: `ticks ${cls}` }, l.map(([t, ok, more]) => h('li', { class: ok === true ? 'yes' : ok === false ? 'no' : '' }, h('i', { 'aria-hidden': 'true' }), h('span', {}, t, ok === true ? h('span', { class: 'sr' }, ' (done)') : ok === false ? h('span', { class: 'sr' }, ' (not done)') : null), more ? h('em', { class: 'fig' }, more) : null)));

/** The waybill that lies on the table while the place is being loaded. */
export const loadingBill = (co, m, o) => h('div', { class: 'loading bill card', role: 'status' }, h('div', { class: 'pic' }, h('img', { src: CHARTS[o.map], alt: '' }), h('p', {}, MAPS[o.map].name)), h('div', { class: 'info' }, letterhead(co, 'Waybill', co.d.stats.fly + 1, `Day ${co.d.day}`), h('h2', {}, m.n), h('p', { class: 'brief' }, m.brief), ticks([...mainGoals(m).map((t) => [t, null]), ...extraGoals(m).map((t) => [`Extra: ${t.charAt(0).toLowerCase()}${t.slice(1)}`, null])]), h('div', { class: 'course' }, h('i', { id: 'load-k' }), side(o.player.id)), h('p', { id: 'load-t', class: 'fig' }, 'Getting ready…'), m.tip ? h('p', { class: 'tip' }, m.tip) : null));

const cr = (v) => `${v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
/** What came of a pilot's day. */
function crewLine(co, x) {
  const P = PILOTS[x.id], fate = x.fate === 'walked' ? 'Shot down. Walked home before supper' : x.fate === 'hurt' ? `Shot down. In hospital for ${x.days} days` : x.fate === 'out' ? `Shot down and missing. Somebody should go and look within ${x.days} days` : x.tired >= 100 ? 'Asleep in the canteen. Needs a day off' : x.tired > 70 ? 'Tired' : null; return h('li', { class: x.down ? 'down' : '' }, lid(x.id, 38), h('p', {}, h('b', {}, P.c), h('span', {}, [x.kills ? `${x.kills} shot down` : null, x.g > x.g0 ? `now grade ${x.g}` : null, fate].filter(Boolean).join('. ') || 'Back on the ground')));
}
/** The invoice for a flight. act: { base, again, next } what the buttons do. */
export function invoice(co, m, inv, act, { left = false } = {}) {
  const R = REGIONS[inv.r], won = inv.win, seal = won ? (inv.stars > 2 ? 'Paid in full' : 'Delivered') : left ? 'Turned back' : 'Not delivered', hurt = inv.craft.filter((c) => !c.loan), gone = hurt.filter((c) => c.lost);
  const sum = h('table', { class: 'why' }, h('tbody', {}, inv.lines.map((l) => h('tr', {}, h('th', { scope: 'row' }, l.t, l.q ? h('small', {}, ` ${l.q}`) : null), h('td', { class: l.v < 0 ? 'out' : '' }, cr(l.v)))), inv.lines.length ? null : h('tr', {}, h('th', { scope: 'row' }, 'Nothing to charge for'), h('td', {}, '0')), h('tr', { class: 'sum' }, h('th', { scope: 'row' }, 'Total'), h('td', { class: inv.total < 0 ? 'out' : '' }, `${cr(inv.total)} cr`))));
  const gains = inv.gain.map((g) => (g.k === 'pilot' ? h('div', {}, lid(g.id, 72), h('p', {}, h('b', {}, `${PILOTS[g.id].n} joins you`), `“${PILOTS[g.id].c}” on the radio. ${PILOTS[g.id].d}`)) : g.k === 'back' ? h('div', {}, lid(g.id, 72), h('p', {}, h('b', {}, `${PILOTS[g.id].c} is home`), 'Hungry, muddy and in a remarkably good mood.')) : h('div', {}, plan(g.id, { turn: 90 }), h('p', {}, h('b', {}, nameOf(g.id)), g.k === 'craft' ? 'stands in your hangar now. Mats has questions about the previous owner.' : 'came home on a lorry, in pieces. Mats can make it fly again.')))), news = inv.news.length ? h('ul', { class: 'news' }, inv.news.map((t) => h('li', {}, t))) : null;
  const opens = inv.open ? h('div', { class: 'opens' }, h('img', { src: CHARTS[REGIONS[inv.open].map], alt: '' }), h('p', {}, h('b', {}, `The way to ${REGIONS[inv.open].n} is open`), R.after)) : inv.end ? h('div', { class: 'opens' }, h('img', { src: CHARTS[R.map], alt: '' }), h('p', {}, h('b', {}, 'The strait belongs to nobody again'), R.after)) : null;
  return h('div', { class: 'log invoice card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'log-t' }, letterhead(co, 'Invoice', co.d.stats.fly, `Day ${inv.day}`),
    h('div', { class: 'body' }, h('div', { class: 'verdict' }, h('div', {}, h('h2', { id: 'log-t' }, m.n), h('p', { class: 'note' }, `${won ? `Delivered to ${m.client ? m.client.charAt(0).toLowerCase() + m.client.slice(1).replace(/^(The) /, (x) => x.toLowerCase()) : R.n}` : inv.why || (left ? 'You flew home early' : 'It did not work out')}. ${time(inv.time)} in the air.`)), stars(inv.stars, 34), stamp(seal, !won)),
      opens, gains.length ? h('div', { class: 'reward' }, gains) : null,
      h('div', { class: 'two' }, h('section', {}, h('h3', {}, won ? 'Charged to the Cordon and others' : 'What it cost'), sum, inv.extra.length ? ticks(inv.extra.map((e) => [e.n, won ? e.ok : false])) : null),
        h('section', {}, inv.crew.length ? [h('h3', {}, 'The wing'), h('ul', { class: 'crewlist' }, inv.crew.map((x) => crewLine(co, x)))] : null, hurt.length ? [h('h3', {}, 'The aircraft'), h('ul', { class: 'jets' }, hurt.map((c) => h('li', { class: c.lost ? 'down' : '' }, side(c.id), h('b', {}, nameOf(c.id)), h('span', { class: 'bar', role: 'img', 'aria-label': `${Math.round(c.hp * 100)}%` }, h('i', { style: `width:${c.hp * 100}%` })), h('span', { class: 'fig' }, c.lost ? 'Wreck' : `${Math.round(c.hp * 100)}%`))))] : null, gone.length ? h('p', { class: 'note' }, 'Wrecks come home on a lorry. Mats can rebuild them, or Yusra sells them for parts.') : null, news))),
    h('div', { class: 'end' }, h('p', { class: 'till' }, 'In the till ', h('b', { class: 'fig' }, money(inv.cash))), act.again ? h('button', { id: 'again', class: 'btn', onclick: act.again }, 'Plan it again') : null, act.next ? h('button', { id: 'next', class: 'btn', onclick: act.next }, 'Next waybill') : null, h('button', { id: 'home', class: 'btn main', onclick: act.base }, 'Back to the base')));
}
