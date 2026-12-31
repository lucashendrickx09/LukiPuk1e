// The campaign's pages, part one: the frame around them, the base with its
// buildings, and how a company is founded. The missions are in missions.js, the
// hangar and the market in garage.js, the pilots in crewroom.js, the books in
// papers.js. The rules are in src/camp; this only shows them.
import { AIRCRAFT } from '../data/aircraft.js';
import { COLOURS, COLOUR_NAMES, EMBLEM, inkOn } from '../data/emblems.js';
import { BUILD, DIFF as LEVELS, NAME } from '../camp/rules.js';
import { PEOPLE, PILOTS } from '../camp/people.js';
import { OPENING, REGIONS } from '../camp/regions.js';
import { letter } from '../camp/days.js';
import { money } from '../camp/camp.js';
import { kindOf, WORK } from '../camp/work.js';
import { shapeOf } from '../sim/plane.js';
import { clamp } from '../lib/util.js';
import { $, choice, h, num, show } from './dom.js';
import { emblem, face } from './faces.js';
import { cash, forget, low, meter, pips, runs, settle } from './bits.js';
import { icon } from './icons.js';
import { HELP } from '../play/assist.js';
import { flyAs } from './settings.js';
import * as crewroom from './crewroom.js';
import * as garage from './garage.js';
import * as missions from './missions.js';

export const PAGES = [['base', 'Base', 'back'], ['jobs', 'Missions', 'target'], ['planes', 'Hangar', 'jet'], ['crew', 'Pilots', 'helmet'], ['market', 'Market', 'tag']];
const ABOUT = [['book', 'Handbook', 'book'], ['set', 'Settings', 'gear']], HOURS = ['day', 'evening', 'dawn'];
/** Where each building leads: a page, and what the button says. */
const LEADS = { hangar: ['planes', 'To the hangar'], brief: ['jobs', 'To the missions'], shop: ['planes', 'Improve an aircraft'], arms: ['planes', 'Choose weapons'], rooms: ['crew', 'To the pilots'], tower: ['jobs', 'To the missions'] };

export class Campaign {
  constructor(app) { Object.assign(this, { app, reg: null, mid: null, line: null, lineFor: '', k: null, buy: null, bld: null, page: 0, form: null, reply: null, sure: null, said: 0, saidFor: '', part: 'up' }); }
  get co() { return this.app.save.camp; }
  /** The page to show when somebody asks for this one. */
  tab(t) { return this.tabs.some(([k]) => k === t) ? t : 'base'; }
  get tabs() { return this.co ? [...PAGES, ...ABOUT] : [['base', 'New company', 'back'], ...ABOUT]; }
  /** Colours of the company for the buttons and lines of the page. */
  dye() { const c = COLOURS[(this.co?.d.sign ?? this.form)?.c ?? 0], st = document.body.style; st.setProperty('--co', c); st.setProperty('--on', inkOn(c)); }

  // ---- called by the app ------------------------------------------------------------------------------
  draw(L, R, F) {
    this.dye(); const c = this.co, now = (k) => { $('ui').dataset.now = k; }; if (!c) { this.found(L, R, F); return now(R.hidden ? 'tale' : 'found'); } c.ticked = null; const P = { base: () => [this.desk(), this.site(), this.dock()], jobs: () => [this.map(), this.brief(), this.seats()], planes: () => [this.nameplate(), this.craftCard(), this.rack()], crew: () => [this.crew()], market: () => [this.stall(), this.offer(), this.shelf()] }[this.app.tab]?.() ?? []; show(L, P[0]); show(R, P[1]); show(F, P[2]); R.hidden = !P[1]; F.hidden = !P[2]; if (this.app.tab === 'base' && P[1]) now('site');
  }
  /** After a flight: the briefing of mission f, or the base. */
  back(f) { const a = this.app; this.line = null; this.lineFor = ''; this.reply = null; this.k = this.co?.d.line?.lead ?? this.k; if (f) { this.mid = f; const m = this.co.mission(f); this.reg = m && m.r !== this.co.d.open ? m.r : null; } else { this.mid = null; this.reg = null; } a.open(f ? 'jobs' : 'base'); $('ui').scrollTop = 0; if (!f) this.good(); }
  /** What the 3D view behind the pages should show. */
  want() {
    const c = this.co, R = !c ? REGIONS[0] : this.app.tab === 'jobs' ? REGIONS[this.region] : c.region, map = R.map; /* the hour changes only with a new place, so that a click never means waiting */ if (!this.at || this.at.map !== map || !this.app.hangar.on) this.at = { map, when: HOURS[(c?.d.stats.fly ?? 0) % 3] }; return { map, when: this.at.when, key: `camp/${map}/${this.at.when}` };
  }
  view() {
    const c = this.co, t = this.app.tab, spare = (q) => c.d.craft.filter((x) => x !== q && c.fit(x)).slice(0, 4).map((x) => ({ id: x.id, scheme: c.paint(x), tally: x.kills })); if (c && t === 'planes') { const q = this.craft(); if (q && !q.wreck) return { jet: this.jet(q), mates: spare(q) }; } if (c && t === 'market') { const o = this.deal(); return { jet: { id: o.id, scheme: 0, load: 0, tally: 0 }, mates: spare(null) }; }
    return { list: this.parked(), look: !c ? 'jets' : t === 'base' ? this.bld : null, over: c && t === 'jobs' ? this.points() : null };
  }
  /** What stands on the airfield, and whose sign hangs over the door. Before there is a company it follows the form. */
  get field() { const f = this.form; return this.co?.field ?? (f ? { sign: { e: f.e, c: f.c, t: f.name.trim() || 'The Ferrymen' } } : {}); }
  jet(q) { return { id: q.id, scheme: this.co.paint(q), load: this.co.loadFor(q, 'air'), tally: q.kills }; }
  /** The aircraft that stand outside: everything that is not a heap of parts. */
  parked() { const c = this.co, F = this.form; if (!c) return ['mig23ml', 'f5e', 'miragef1'].map((id, i) => ({ id, scheme: F ? { own: 1, e: F.e, c: F.c, n: [2, 1, 3][i], t: F.name || 'The Ferrymen' } : 0, tally: 0 })); return c.d.craft.filter((q) => !q.wreck && !q.build).sort((x, y) => shapeOf(x.id).span - shapeOf(y.id).span).map((q) => ({ id: q.id, scheme: c.paint(q), tally: q.kills })); }
  dress() { const H = this.app.hangar; if (!H.on) return; const v = this.view(); H.build(this.field); if (v.jet) { const was = !!H.yard; H.set(v.jet); if (was) H.friends(v.mates, H.job); } else H.field(v.list, v.look); H.over(v.over ?? null); }
  /** Moves the names of the buildings, or the signs on the map, along with the camera. */
  tick() {
    const box = $('pins'); if (!box) return; const H = this.app.hangar, map = box.dataset.of === 'map', ok = H.on && !H.fresh && (map ? H.high && H.sky > 0.9 : !!H.yard && !H.high && H.sky === 0); box.classList.toggle('on', ok); if (!ok) return; const F = H.free, w = innerWidth, hh = innerHeight, x0 = (F.x - F.w / 2) * w, x1 = (F.x + F.w / 2) * w, y0 = (F.y - F.h / 2) * hh, y1 = (F.y + F.h / 2) * hh; if (map) return this.chart(H, x0, x1, y0, y1);
    const at = w * 1e4 + hh, side = H.tall && !H.yard.look, l = H.names().map((n) => ({ ...n, e: $(`pin-${n.k}`) })).filter((n) => n.e).map((n) => { const e = n.e; if (e.at !== at || !e.w) { e.classList.remove('edge'); Object.assign(e, { at, w: e.offsetWidth, h: e.offsetHeight, old: null }); } return { ...n, X: n.x * w, Y: n.y * hh, W: e.w, old: e.old, here: n.k === this.bld, in: n.d > 5 && n.x * w > x0 + 16 && n.x * w < x1 - 16 && n.y * hh > y0 - 30 && n.y * hh < y1 }; }).sort((a, b) => b.here - a.here || b.Y - a.Y), tall = Math.max(30, l[0]?.e.h ?? 44);
    settle(l, { x0, x1, y0, y1, tall, mid: w / 2, side }).forEach((q, i) => {
      const { e, X, Y } = l[i]; e.old = q; e.classList.toggle('off', !q); if (!q) return; e.classList.toggle('edge', q.w < e.w); e.style.transform = `translate(${(q.x - q.w / 2).toFixed(1)}px,${(q.y - tall).toFixed(1)}px)`; e.style.zIndex = Math.round(clamp(Y, 0, 2000)); e.style.setProperty('--h', `${l[i].in ? Math.max(0, Y - q.y).toFixed(0) : 0}px`); e.style.setProperty('--x', `${(X - q.x + q.w / 2).toFixed(0)}px`);
    });
  }
  /** Something was done: say so, keep the 3D view in step, draw again. */
  did(ok, t) { const c = this.co; if (ok && t) this.app.toast(t); const done = c?.ticked; if (done?.length) { c.ticked = null; this.app.toast(`${done[done.length - 1].t}: done. ${money(done.reduce((a, x) => a + x.v, 0))} from Ines`); this.app.g.sound?.ui?.('done'); } this.app.dress(); this.app.draw(); return ok; }
  good() { const done = this.co?.ticked; if (done?.length) { this.app.toast(`Done: ${low(done.map((x) => x.t).join(', '))}`); this.co.ticked = null; } }

  // ---- along the top -------------------------------------------------------------------------------------
  /** Who we are, how we stand, and the way to the other pages. */
  bar() {
    const a = this.app, c = this.co, t = a.tab, tool = (id, n, k, go, on) => h('button', { id, class: 'tool', 'aria-label': n, title: n, 'aria-current': on ? 'page' : null, onclick: go }, icon(k, 24)), tools = h('div', { class: 'tools' }, ABOUT.map(([k, n, s]) => tool(`tab-${k}`, n, s, () => a.go(k), t === k)), tool('side-war', 'Leave the campaign for the battles', 'swap', () => a.side('war')));
    const home = (n) => h('button', { id: 'tab-base', class: 'home', 'aria-label': n, title: n, onclick: () => { if (c) this.bld = null; a.go('base'); } }, icon('back', 26), c ? emblem(c.d.sign, 38) : null); if (!c) return [t === 'base' ? h('div', { class: 'coplate' }, h('p', {}, h('b', {}, 'Thrustline'), h('span', {}, 'The campaign'))) : home('Back to the new company'), tools]; const d = c.d, r = c.rep, next = NAME[r + 1], k = next ? (c.stars - NAME[r][0]) / (next[0] - NAME[r][0]) : 1, hot = d.press >= 70;
    const plate = h('div', { class: 'coplate' }, emblem(d.sign, 50), h('p', {}, h('b', {}, d.name), h('span', {}, c.title)), h('p', { class: 'fame', title: next ? `At ${next[0]} stars people will say: ${next[1].toLowerCase()}` : 'Everybody knows you' }, icon('star', 17), h('span', {}, next ? `${num(c.stars)} of ${next[0]}` : num(c.stars)), meter(k, `${c.stars} stars`)));
    return [t === 'base' ? plate : [home('Back to the base'), h('nav', { 'aria-label': 'Pages' }, PAGES.slice(1).map(([p, n, s]) => h('button', { id: `tab-${p}`, class: 'tab', 'aria-current': t === p ? 'page' : null, 'aria-label': n, onclick: () => a.go(p) }, icon(s, 24), h('span', {}, n))))],
      h('div', { class: 'funds' }, h('button', { id: 'threat', class: `chip threat ${hot ? 'hot' : ''}`, onclick: () => a.toast(d.raid ? 'They are on their way to the airfield right now' : `At 100% the Cordon attacks the airfield. ${hot ? 'That is close: fly' : 'Flying'} missions ${hot ? 'to bring' : 'keeps'} it down`) }, icon('siren', 22), h('span', {}, 'Threat ', h('b', {}, `${Math.round(d.press)}%`)), meter(d.press / 100, `${Math.round(d.press)} of 100`, 'hot')), h('p', { class: 'chip day' }, icon('day', 20), h('span', {}, 'Day ', h('b', {}, String(d.day)))), h('button', { id: 'purse', class: 'chip purse cash', 'aria-label': `${money(d.cash)}. Open the books`, title: 'Open the books', onclick: () => this.ledger() }, icon('cash', 24), runs('cash', d.cash, a.g.still))), tools];
  }
  /** Where the money came from and where it went. */
  ledger() {
    const c = this.co, l = [...c.d.log].reverse(), st = c.d.stats, box = (v, t) => h('p', {}, h('b', {}, v), h('span', {}, t)); this.app.pop(h('div', { class: 'log ledger card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'led-t' }, h('div', { class: 'head' }, emblem(c.d.sign, 46), h('h2', { id: 'led-t' }, 'The books'), h('p', { class: 'sum' }, icon('cash', 24), money(c.d.cash))), h('div', { class: 'body', 'data-keep': 'ledger' }, h('div', { class: 'tallies' }, box(cash(st.earned), 'earned'), box(cash(st.spent), 'spent'), box(`${st.won} of ${st.fly}`, 'missions won'), box(num(st.kills), 'aircraft shot down by you'), box(num(st.ground), 'ground targets by you'), box(num(st.lost), 'aircraft lost')),
      l.length ? h('table', { class: 'why' }, h('tbody', {}, l.map(([d, t, v]) => h('tr', {}, h('td', { class: 'd' }, `Day ${d}`), h('th', { scope: 'row' }, t), h('td', { class: v < 0 ? 'out' : 'in' }, `${v < 0 ? '−' : '+'}${cash(Math.abs(v))}`))))) : h('p', { class: 'note' }, 'Nothing has been bought, sold or shot down yet.')), h('div', { class: 'end' }, h('button', { id: 'led-x', class: 'btn main', onclick: () => this.app.shut() }, 'Close'))));
  }

  // ---- founding the company --------------------------------------------------------------------------------
  found(L, R, F) {
    const O = OPENING, p = this.page, a = this.app; if (p < O.length) { show(L, h('div', { class: 'tale panel', role: 'group', 'aria-label': 'How it began', 'data-edge': 'b' }, p ? null : h('h2', {}, 'The Ferrymen'), h('p', { id: 'tale-t' }, O[p]), h('div', { class: 'row' }, h('span', { class: 'dots', role: 'img', 'aria-label': `${p + 1} of ${O.length}` }, O.map((_, i) => h('i', { class: i === p ? 'on' : '' }))), h('button', { id: 'tale-skip', class: 'btn', onclick: () => { this.page = O.length; this.blank(); a.dress(); a.draw(); } }, 'Skip'), h('button', { id: 'tale-next', class: 'btn main', onclick: () => { this.page++; if (this.page === O.length) this.blank(); a.dress(); a.draw(); ($('tale-next') ?? $('co-name'))?.focus({ preventScroll: true }); } }, p < O.length - 1 ? 'Go on' : 'Start the company')))); show(R); show(F); R.hidden = F.hidden = true; L.classList.add('intro'); return; }
    if (!this.form) this.blank(); const f = this.form, set = (k) => (v) => { f[k] = v; a.dress(); a.draw(); }, go = () => { const c = a.save.found({ name: f.name.trim() || 'The Ferrymen', e: f.e, c: f.c, diff: f.diff }); clearTimeout(this.nt); forget('cash'); Object.assign(this, { form: null, page: 0, bld: null, line: null, lineFor: '', mid: null, reg: null, k: null, buy: null, reply: null, sure: null, said: 0, saidFor: '' }); c.say('Good morning, Chief. Two aircraft are photographing our harbour, and nobody has asked us. That is your first mission: open the missions and press Fly.', 'ines'); c.keep(); a.open('base'); $('ui').scrollTop = 0; a.toast(`${c.d.name} is open for business`); };
    show(L, h('div', { class: 'view3d' })); R.hidden = false; F.hidden = true; show(F);
    /* no real form: the frame the game runs in may not send any */ show(R, h('div', { class: 'panel register', role: 'form', 'aria-labelledby': 'reg-t', 'data-edge': 'r', 'data-keep': 'reg' }, h('header', {}, emblem({ e: f.e, c: f.c }, 84), h('div', {}, h('h2', { id: 'reg-t' }, 'Your company'), h('p', { class: 'note' }, 'The name and the emblem go on the hangar, the flag and every aircraft.'))),
      h('label', { for: 'co-name' }, h('h3', {}, 'Name')), h('input', { id: 'co-name', type: 'text', maxlength: 24, value: f.name, placeholder: 'The Ferrymen', autocomplete: 'off', spellcheck: 'false', oninput: (e) => { f.name = e.target.value; clearTimeout(this.nt); this.nt = setTimeout(() => a.dress(), 700); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } } }),
      h('h3', {}, 'Emblem'), choice({ id: 'co-e', label: 'Emblem', cls: 'signs', value: f.e, set: set('e'), items: EMBLEM.map((e, i) => ({ v: i, title: e.n, body: [emblem({ e: i, c: f.c }, 58)] })) }),
      h('h3', {}, 'Colour'), choice({ id: 'co-c', label: 'Colour', cls: 'signs dyes', value: f.c, set: set('c'), items: COLOURS.map((c, i) => ({ v: i, title: COLOUR_NAMES[i], body: [h('span', { class: 'sr' }, COLOUR_NAMES[i]), h('i', { style: `background:${c}` })] })) }),
      h('h3', {}, 'How hard should it be?'), choice({ id: 'co-d', label: 'How hard should it be?', cls: 'loads hard', value: f.diff, set: set('diff'), items: LEVELS.map((q, i) => ({ v: i, body: [h('b', {}, q.n), h('span', {}, q.d)] })) }),
      h('h3', {}, 'How much should the jet do for you?'), choice({ id: 'co-h', label: 'How much should the jet do for you?', cls: 'loads hard', value: a.d.set.help, set: (v) => { flyAs(a, v); a.draw(); }, items: HELP.map((q, i) => ({ v: i, body: [h('b', {}, q.n), h('span', {}, q.d)] })) }), h('p', { class: 'note' }, 'You can change both later, before any mission.'),
      h('div', { class: 'act' }, h('button', { id: 'co-go', class: 'btn main wide', onclick: go }, 'Open for business'))));
  }
  blank() { this.form = { name: 'The Ferrymen', e: 0, c: 0, diff: 1 }; }

  // ---- the base --------------------------------------------------------------------------------------------------
  /** Everything somebody has to say today, one after the other: { who, t: [texts], a: answers, go: [id, text, what] } */
  talk() {
    const c = this.co, d = c.d, out = []; if (this.reply) return [{ who: this.reply.who, t: [this.reply.t] }]; for (const n of d.news.slice(-7)) { const who = PEOPLE[n.k] || PILOTS[n.k] ? n.k : 'ines', l = out[out.length - 1]; if (l && l.who === who && l.t.length < 2 && l.t.join('').length + n.t.length < 190) l.t.push(n.t); else out.push({ who, t: [n.t] }); }
    if (!d.stats.fly && !d.raid) out.push({ who: 'ines', t: ['Never flown before? There is an instructor in the yard. Ten minutes over the bay, nobody shoots back, and it costs nothing.'], go: ['camp-school', 'Take a flying lesson', () => this.lesson()] }); const E = d.ev && letter(d.ev.id); if (E) out.push({ who: E.who, t: [E.t(c)], a: E.a }); return out;
  }
  /** Left: whoever has something to say, and what Ines wants done. */
  desk() {
    const c = this.co, d = c.d, T = c.tasks(), say = this.talk(), key = `${d.day}/${say.length}/${this.reply ? 1 : 0}/${d.news.length}`; if (this.saidFor !== key) { this.saidFor = key; this.said = 0; } const i = Math.min(this.said, say.length - 1), M = say[i], who = (k) => PEOPLE[k]?.n ?? (PILOTS[k] ? PILOTS[k].c : k), job = (k) => PEOPLE[k]?.r ?? (PILOTS[k] ? PILOTS[k].n : ''), next = () => { this.said++; this.app.draw(); $('say-next')?.focus({ preventScroll: true }); };
    return [h('div', { id: 'pins', 'data-of': 'base', role: 'group', 'aria-label': 'Buildings' }, Object.entries(BUILD).map(([k, B]) => { const up = !c.whyNoBuild(k), l = c.lv(k); return h('button', { id: `pin-${k}`, class: `pin off ${this.bld === k ? 'here' : ''}`, 'aria-pressed': String(this.bld === k), 'aria-label': `${B.n}, level ${l}${up ? ', can be enlarged' : ''}`, onclick: () => this.look(k) }, h('i', { class: 'mark2' }, icon(k, 22)), h('span', {}, h('b', {}, B.n), pips(l, 5)), up ? h('em', { title: 'Can be enlarged' }, icon('up', 15)) : null); })),
      d.raid ? h('section', { class: 'alarm panel', role: 'alert', 'data-edge': 'a' }, h('div', { class: 'tape', 'aria-hidden': 'true' }), h('h2', {}, icon('siren', 34), 'They have found us'), h('p', {}, 'Bombers on the radar, three minutes out, with fighters above them. If nobody goes up, two aircraft will be hit on the ground and money will be gone.'), h('div', { class: 'row' }, h('button', { id: 'raid-no', class: 'btn', onclick: () => { c.duck(); this.did(true); } }, 'Stay in the shelter'), h('button', { id: 'raid-go', class: 'btn main', onclick: () => { this.mid = 'raid'; this.reg = null; this.app.go('jobs'); } }, 'Everybody up'))) : null,
      h('div', { class: 'desk', 'data-edge': 'l' }, M && !d.raid && this.said < say.length ? h('section', { class: 'says panel', 'aria-label': who(M.who), 'data-edge': 'b' }, h('div', { class: 'who' }, face(M.who, 76), h('p', {}, h('b', {}, who(M.who)), h('span', {}, job(M.who)))), h('div', { class: 'words' }, M.t.map((t) => h('p', {}, t))),
        M.a ? h('div', { class: 'answers' }, M.a.map((q, j) => { const no = q.no?.(c); return h('button', { id: `ans-${j}`, 'aria-disabled': no ? 'true' : null, class: no ? 'locked' : '', onclick: () => { if (no) return this.app.toast(no); const w = M.who, t = c.answer(j); if (t) { this.reply = { who: w, t }; this.did(true); } } }, h('b', {}, q.t), h('span', {}, no ?? q.d(c))); })) : null,
        M.a && say.length < 2 ? null : h('div', { class: 'row' }, h('span', { class: 'dots', role: 'img', 'aria-label': `${i + 1} of ${say.length}` }, say.length > 1 ? say.map((_, j) => h('i', { class: j === i ? 'on' : '' })) : null), M.go ? h('button', { id: M.go[0], class: 'btn small', onclick: M.go[2] }, M.go[1]) : null, M.a ? null : h('button', { id: 'say-next', class: 'btn small', onclick: () => { if (this.reply && i === say.length - 1) { this.reply = null; this.saidFor = ''; this.app.draw(); } else next(); } }, i < say.length - 1 ? 'Next' : 'Thank you'))) : null,
        T.length ? h('button', { id: 'list-open', class: 'btn small listed', onclick: () => this.wishes() }, icon('list', 20), h('span', {}, 'Ines’s list')) : null, T.length ? h('section', { class: 'wishes panel' }, h('h3', {}, 'Ines’s list'), this.todo(T)) : null)];
  }
  todo(T) { return h('ul', {}, T.map((t) => h('li', {}, h('p', {}, h('b', {}, t.t), h('span', {}, t.d), t.have ? h('span', { class: 'far2' }, meter(t.have[0] / t.have[1], `${t.have[0]} of ${t.have[1]}`), `${t.have[0]} of ${t.have[1]}`) : null), h('em', {}, `+${cash(t.v)}`)))); }
  wishes() { this.app.pop(h('div', { class: 'log small card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'wish-t' }, h('div', { class: 'head' }, face('ines', 46), h('h2', { id: 'wish-t' }, 'Ines’s list')), h('div', { class: 'body wishes' }, this.todo(this.co.tasks())), h('div', { class: 'end' }, h('button', { id: 'wish-x', class: 'btn main', onclick: () => this.app.shut() }, 'Close')))); }
  look(k) { this.bld = this.bld === k ? null : k; this.app.dress(); this.app.draw(); }
  /** Right: the building that is being looked at, and what the next step brings. */
  site() {
    const k = this.bld, c = this.co, B = BUILD[k]; if (!B) return null; const l = c.lv(k), why = c.whyNoBuild(k), top = l > 4, now = B.rows(l), then = top ? null : B.rows(l + 1), later = !top && B.at[l - 1] > c.d.open, all = Object.keys(BUILD), step = (n) => { this.bld = null; this.look(all[(all.indexOf(k) + n + all.length) % all.length]); $(n > 0 ? 'site-next' : 'site-prev')?.focus({ preventScroll: true }); }, off = c.d.flags.off && !top;
    return h('article', { class: 'panel site', id: `site-${k}`, 'aria-label': B.n, 'data-edge': 'r', 'data-keep': 'site' }, h('header', {}, h('i', { class: 'mark2 big' }, icon(k, 40)), h('div', {}, h('h2', {}, B.n), h('p', { class: 'lvl' }, `Level ${l} of 5`, pips(l, 5))), h('button', { id: 'site-x', class: 'tool', 'aria-label': 'Close', onclick: () => this.look(k) }, icon('cross', 22))), h('p', {}, B.d),
      h('table', { class: 'rows' }, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, 'Now'), then ? h('th', { scope: 'col' }, `Level ${l + 1}`) : null)), h('tbody', {}, now.map(([n, v], i) => h('tr', {}, h('th', { scope: 'row' }, n), h('td', {}, String(v)), then ? h('td', { class: String(then[i][1]) !== String(v) ? 'up' : '' }, String(then[i][1])) : null)))),
      top ? h('p', { class: 'full' }, icon('check', 22), 'As good as it gets') : h('div', { class: 'step2' }, h('button', { id: `build-${k}`, class: `btn main wide ${why ? 'locked' : ''}`, 'aria-disabled': why ? 'true' : null, onclick: () => { if (why) return this.app.toast(why); this.did(c.build(k), `${B.n}: level ${l + 1}`); this.app.g.sound?.ui?.('done'); } }, icon(later ? 'lock' : 'up', 22), h('span', {}, later ? why : 'Enlarge'), later ? null : h('b', {}, icon('cash', 20), cash(c.cost(k)))), why && !later ? h('p', { class: 'note bad' }, why) : off ? h('p', { class: 'note' }, 'Captured building material saves you 20% this time.') : null),
      h('footer', {}, h('button', { id: 'site-prev', class: 'tool', 'aria-label': 'The building before', onclick: () => step(-1) }, icon('back', 22)), h('button', { id: `go-${k}`, class: 'btn', onclick: () => { if (k === 'shop') this.part = 'up'; if (k === 'arms') this.part = 'arm'; this.app.go(LEADS[k][0]); } }, LEADS[k][1]), h('button', { id: 'site-next', class: 'tool', 'aria-label': 'The next building', onclick: () => step(1) }, icon('next', 22))));
  }
  /** Bottom: where to go from here. */
  dock() {
    const c = this.co, d = c.d, a = this.app, next = c.story().find((q) => q.state === 'open')?.m ?? c.jobs()[0], hurt = d.craft.filter((q) => !q.wreck && !q.build && q.hp < 0.55).length + d.craft.filter((q) => q.wreck && !q.build).length, new2 = c.hires().filter((q) => !q.why).length, B = d.bargain; const go = (id, n, k, sub, on, cls = '', badge = null) => h('button', { id, class: `dk ${cls}`, onclick: on }, icon(k, 34), h('span', {}, h('b', {}, n), h('small', {}, sub)), badge ? h('em', {}, badge) : null);
    return h('nav', { class: 'dock', 'aria-label': 'Where to go', 'data-edge': 'b' }, go('to-jobs', 'Missions', d.raid ? 'siren' : next ? WORK[kindOf(next)].sign : 'target', d.raid ? 'They are here' : next ? next.n : 'Look at the map', () => { this.mid = d.raid ? 'raid' : next?.id ?? null; this.reg = null; a.go('jobs'); }, 'lead'), go('tab-planes', 'Hangar', 'jet', `${d.craft.length} of ${c.val('hangar')}`, () => a.go('planes'), '', hurt ? String(hurt) : null), go('tab-crew', 'Pilots', 'helmet', `${Object.keys(d.pilots).length} of ${c.val('rooms')}`, () => a.go('crew'), '', new2 ? '+' : null), go('tab-market', 'Market', 'tag', B ? 'Something used' : 'Aircraft', () => a.go('market'), '', B ? '!' : null),
      h('button', { id: 'next-day', class: 'dk rest', disabled: !!d.raid, onclick: () => { this.reply = null; c.wait(); this.did(true, `Day ${c.d.day}`); } }, icon('moon', 30), h('span', {}, h('b', {}, 'End the day'), h('small', {}, 'Rest and repair'))));
  }
  lesson() { const a = this.app, c = this.co, q = c.craft('c0') ?? c.d.craft[0]; a.flight.launch({ mode: 'free', map: c.region.map, when: 'day', nation: AIRCRAFT[q.id].nation, enemy: 'ru', player: { id: q.id, load: 0, scheme: c.paint(q), ups: c.ups(q) }, size: 4, skill: 0.3, level: 0, seed: 7, foe: { id: 'f5e' }, start: 'air', tally: q.kills, lesson: true, foes: 1, grow: c.field, test: 'base' }); }

  /** The region whose map is open. */
  get region() { return this.reg ?? this.co.d.open; }
}
Object.assign(Campaign.prototype, { ...missions.parts, ...garage.parts, ...crewroom.parts });
