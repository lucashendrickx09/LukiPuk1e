// The campaign's pages, part four: the pilots on the books, those who are
// looking for work, and the people on the ground.
import { grade } from '../camp/rules.js';
import { PEOPLE, PILOTS, TRAITS } from '../camp/people.js';
import { REGIONS } from '../camp/regions.js';
import { h } from './dom.js';
import { face, lid } from './faces.js';
import { cash, few, many, meter } from './bits.js';
import { icon } from './icons.js';

/** A picture of what somebody is good at. */
const GIFT = { night: 'moon', steady: 'shield', salvage: 'cash', ground: 'depot', light: 'flare', teacher: 'book', decoys: 'flare', star: 'star', mechanic: 'shop', trade: 'tag', eyes: 'dish', lucky: 'medal', sea: 'deck', hot: 'chase', gun: 'gun', tough: 'plate' };

export const parts = {
  crew() {
    const c = this.co, d = c.d, all = Object.keys(d.pilots).sort((x, y) => d.pilots[y].k - d.pilots[x].k), hire = c.hires(), beds = c.val('rooms'), fly = c.seats({});
    const card = (id, body, st) => { const P = PILOTS[id], k = d.pilots[id]?.k ?? P.k, T = TRAITS[P.q]; return h('li', { class: `person panel ${st ?? ''}`, style: `--lid:${P.lid[0]};--lid2:${P.lid[1]}` }, h('div', { class: 'bust' }, lid(id, 112), h('p', { class: 'grade', title: 'Grows with every mission' }, h('span', {}, 'Grade'), h('b', {}, grade(k)), meter((k * 10) % 1 || 0.02, `Grade ${grade(k)} of 10`, 'rest'))), h('div', { class: 'who' }, h('h3', {}, P.c), h('p', { class: 'note' }, P.n)), h('p', { class: 'trait' }, icon(GIFT[P.q] ?? 'star', 24), h('span', {}, h('b', {}, T.n), T.d)), h('p', { class: 'words' }, P.d), body); };
    return h('div', { class: 'crew', 'data-keep': 'crew' }, h('header', { class: 'panel band2' }, icon('helmet', 40), h('div', {}, h('h2', {}, 'Your pilots'), h('p', {}, `${fly === 1 ? 'One pilot flies' : `Up to ${few(fly)} fly`} with you on a mission. Everybody learns by flying; whoever is tired flies worse.`)), h('p', { class: 'beds' }, icon('rooms', 26), h('b', {}, `${all.length} of ${beds}`), ' beds taken')),
      h('ul', { class: 'people' }, all.map((id) => { const p = d.pilots[id], S = c.state(id); return card(id, h('div', { class: `state ${S.k}` }, h('p', {}, h('b', {}, S.t), h('span', {}, p.jobs ? `${many(p.jobs, 'mission')}, ${p.kills} shot down` : 'Has not flown for us yet')), p.hurt || p.out ? null : meter(1 - p.tired / 100, `${Math.round(100 - p.tired)}% rested`, p.tired > 70 ? 'hot' : 'rest')), S.k); })),
      h('header', { class: 'panel band2' }, icon('plus', 40), h('div', {}, h('h2', {}, 'Looking for work'), h('p', {}, hire.length ? 'A signing fee once, and flying pay after every mission.' : 'Everybody worth having is already here.'))),
      h('ul', { class: 'people' }, hire.map(({ id, cost, open, at, why }) => card(id, h('button', { id: `hire-${id}`, class: `btn wide ${why ? 'locked' : 'main'}`, 'aria-disabled': why ? 'true' : null, onclick: () => { if (why) return this.app.toast(why); this.did(c.hire(id), `${PILOTS[id].c} has signed`); this.app.g.sound?.music?.sting?.('unlock'); } }, open ? ['Hire', h('b', {}, icon('cash', 18), cash(cost))] : [icon('lock', 18), `Once ${REGIONS[at].n} is open`]), open ? '' : 'far'))),
      h('header', { class: 'panel band2' }, icon('shop', 40), h('div', {}, h('h2', {}, 'On the ground'))), h('ul', { class: 'people staff' }, ['ines', 'mats', 'yusra'].map((k) => h('li', { class: 'person panel' }, h('div', { class: 'bust' }, face(k, 96)), h('div', { class: 'who' }, h('h3', {}, PEOPLE[k].n), h('p', { class: 'note' }, PEOPLE[k].r)), h('p', { class: 'words' }, PEOPLE[k].d)))));
  },
};
