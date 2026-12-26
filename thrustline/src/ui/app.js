// The menus: hangar, aircraft chart, flight plan, handbook and settings.
import { AIRCRAFT, NATIONS, fightersOf, parentOf, treeOf } from '../data/aircraft.js';
import { CHARTS } from '../data/charts.js';
import { MODES } from '../sim/battle.js';
import { MAPS } from '../world/maps.js';
import { TIMES } from '../world/atmo.js';
import { clamp } from '../lib/util.js';
import { $, choice, h, num, show } from './dom.js';
import { Hangar } from './hangar.js';
import { FULL, route, stateOf } from './route.js';
import { SKILLS } from './save.js';
import { plan, plate, side } from './plate.js';
import { settings } from './settings.js';
import { handbook } from './handbook.js';

/** A Share button that claude.ai brings to life when the page is opened there; everywhere else it stays hidden. */
export const shareable = (id, cls, t = 'Share') => h('claude-share', { hidden: true }, h('button', { id, class: cls }, t));

export const TABS = [['hangar', 'Hangar'], ['chart', 'Aircraft'], ['book', 'Handbook'], ['set', 'Settings']];
const AGAINST = { us: 'the United States', eu: 'Europe', ru: 'Russia' };

export class App {
  constructor(game, save) { this.g = game; this.save = save; this.hangar = new Hangar(game); this.tab = 'hangar'; this.id = this.mine; this.sel = this.id; this.sheet = null; this.ready3d = false; game.idle = (dt) => this.hangar.frame(dt); this.drags(); addEventListener('resize', () => { this.layout(); if (this.up) this.draw(); }); }
  get d() { return this.save.d; }
  get mine() { return this.d.jet[this.d.nation]; }
  get narrow() { return innerWidth < 860; }
  get up() { return !$('ui').hidden; }

  // ---- the frame of the menus ---------------------------------------------------------------
  open(tab = this.tab) { this.cloud?.take(); this.tab = tab; $('ui').hidden = false; document.body.dataset.mode = 'menu'; this.draw(); this.layout(); if (!this.hangar.on && !this.loadingScene) this.scene(); }
  close() { $('ui').hidden = true; this.shut(); }

  draw() {
    const ui = $('ui'), t = this.tab; ui.dataset.tab = document.body.dataset.tab = t; show($('bar'), h('p', { class: 'mark' }, 'Thrustline'), h('nav', { 'aria-label': 'Pages' }, TABS.map(([k, n]) => h('button', { id: `tab-${k}`, class: 'tab', 'aria-current': t === k ? 'page' : null, onclick: () => { this.sel = this.id; this.go(k); } }, n))), this.narrow ? null : shareable('share', 'tab'), this.purse());
    const L = $('left'), R = $('right'), F = $('foot'), wide = t === 'book' || t === 'set'; R.hidden = wide || (t === 'chart' && this.narrow && !this.sel); F.hidden = wide;
    if (t === 'hangar') show(L, this.roster()); else if (t === 'chart') show(L, this.tree()); else if (t === 'book') show(L, handbook(this)); else show(L, settings(this));
    if (!wide) { show(R, this.card()); show(F, this.strip()); } L.className = t; this.layout(); const on = L.querySelector('.strips [aria-checked=true]'), box = on?.parentNode; if (box && box.scrollWidth > box.clientWidth + 2) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }
  go(tab) { this.tab = tab; this.draw(); $('ui').scrollTop = 0; if (tab === 'chart') { const b = $(`band-${this.d.nation}`), w = b?.closest('.sheet'); if (w && w.scrollHeight > w.clientHeight) w.scrollTop = Math.max(0, b.offsetTop - w.clientHeight * 0.3); } }

  /** What the points are going towards, for the current country. */
  purse() { const n = this.d.nation, id = this.d.next[n]; if (!id) return h('p', { class: 'purse' }, `${NATIONS[n].short}: every aircraft is in your hangar`); const p = this.d.prog[id] ?? 0, c = this.save.cost(id); return h('button', { class: 'purse', id: 'purse', onclick: () => { this.sel = id; this.go('chart'); } }, h('span', {}, 'Next: ', h('b', {}, AIRCRAFT[id].name)), h('span', { class: 'fig' }, `${num(p)} / ${num(c)}`), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${(p / c) * 100}%` }))); }

  countries(set) { return choice({ id: 'nation', label: 'Country', cls: 'seg nations', value: this.d.nation, items: ['us', 'eu', 'ru'].map((v) => ({ v, t: NATIONS[v].short })), set }); }

  roster() {
    const n = this.d.nation, list = treeOf(n).filter((i) => this.save.owns(i)); return h('div', { class: 'roster' }, this.countries((v) => { this.d.nation = v; if (this.d.sortie.enemy === v) this.d.sortie.enemy = v === 'ru' ? 'us' : 'ru'; this.pick(this.d.jet[v]); }),
      h('div', { class: 'strips', role: 'radiogroup', 'aria-label': 'Your aircraft', 'data-keep': 'strips' }, list.map((id) => h('button', { id: `strip-${id}`, class: 'strip', role: 'radio', 'aria-checked': String(id === this.id), onclick: () => this.pick(id) }, side(id), h('b', {}, AIRCRAFT[id].name), h('span', { class: 'pips', role: 'img', 'aria-label': `Level ${this.save.level(id)}` }, [1, 2, 3, 4, 5].map((l) => h('i', { class: l <= this.save.level(id) ? 'on' : '' })))))));
  }
  /** Makes a jet the one that flies next. */
  pick(id) { this.id = this.sel = id; if (this.save.owns(id)) { this.d.jet[AIRCRAFT[id].nation] = id; this.d.nation = AIRCRAFT[id].nation; } this.save.keep(); this.dress(); this.draw(); }
  dress() { const r = this.save.air(this.sel); this.hangar.set({ id: this.sel, scheme: r.scheme, load: r.load, tally: r.kills }); }

  tree() { const small = this.narrow; return h('div', { class: 'sheet card', 'data-keep': 'tree' }, h('div', { class: 'head' }, h('h2', {}, 'From 1975 to today'), h('p', {}, 'Points you score flying for a country carry you along its route. The figure on each leg is what is left to fly.')), small ? this.countries((v) => { this.d.nation = v; this.id = this.sel = this.d.jet[v]; this.save.keep(); this.dress(); this.draw(); }) : null, route(this.save, { sel: this.sel, tall: small, nations: small ? [this.d.nation] : undefined, pick: (id) => { this.sel = id; if (this.save.owns(id)) { this.id = id; this.d.jet[AIRCRAFT[id].nation] = id; } this.d.nation = AIRCRAFT[id].nation; if (this.d.sortie.enemy === this.d.nation) this.d.sortie.enemy = this.d.nation === 'ru' ? 'us' : 'ru'; this.save.keep(); this.dress(); this.draw(); if (small) $('right').scrollIntoView({ block: 'start', behavior: this.g.still ? 'auto' : 'smooth' }); } })); }

  card() {
    const id = this.sel, own = this.save.owns(id), any = !own || this.d.sortie.mode === 'free', st = stateOf(this.save, id), a = AIRCRAFT[id], n = a.nation; let body = null;
    if (st === 'next') { const p = this.d.prog[id] ?? 0, c = this.save.cost(id); body = h('section', { class: 'level' }, h('h3', {}, 'On course'), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${(p / c) * 100}%` })), h('p', {}, `${num(c - p)} more points flying for ${n === 'us' ? 'the United States' : FULL[n]} put it in your hangar.`)); }
    else if (st === 'open') body = h('section', { class: 'level' }, h('button', { id: 'course', class: 'btn wide', onclick: () => { const got = this.save.course(n, id); this.save.keep(); if (got.length) this.toast(`${AIRCRAFT[got[0]].name} is in your hangar`); this.draw(); } }, 'Set course for this one'), h('p', {}, `Your points for ${FULL[n]} will go here: ${num(this.save.cost(id) - (this.d.prog[id] ?? 0))} to go.`));
    else if (st === 'far') body = h('p', { class: 'about' }, `You need the ${AIRCRAFT[parentOf(id)].name} first. You can still take this one up for a test flight.`);
    return plate(this.save, id, { any, body, onLoad: (i, lock) => { if (lock) return this.toast(`That loadout comes at level ${a.loads[i].lvl}`); this.save.air(id).load = i; this.save.keep(); this.dress(); this.draw(); }, onPaint: (i, lock) => { if (lock) return this.toast(`That paint comes at level ${this.save.paintLevel(i, id)}`); this.save.air(id).scheme = i; this.save.keep(); this.dress(); this.draw(); } });
  }

  /** The bar at the bottom: what is planned, and the button that starts it. */
  strip() {
    const S = this.d.sortie, own = this.save.owns(this.sel), first = !this.d.total.battles && !this.d.seen.lesson; const text = own ? [MODES[S.mode].name, MAPS[S.map].name, TIMES[S.when].label.toLowerCase(), ...(S.mode === 'free' ? [] : [`against ${AGAINST[S.enemy]}`, SKILLS[S.skill].n.toLowerCase()])] : ['Test flight', MAPS[S.map].name, TIMES[S.when].label.toLowerCase()];
    return h('div', { class: 'go card' }, h('button', { id: 'plan', class: 'plan', onclick: () => this.plan() }, h('img', { src: CHARTS[S.map], alt: '' }), h('span', {}, h('b', {}, text[0]), h('span', {}, text.slice(1).join(', '))), h('em', {}, 'Change')), first ? h('button', { id: 'school', class: 'btn', onclick: () => this.fly({ lesson: true }) }, 'First lesson') : null, h('button', { id: 'fly', class: 'btn main', onclick: () => this.fly() }, own ? 'Fly' : 'Test flight'));
  }

  // ---- flight plan -----------------------------------------------------------------------------
  plan() {
    const S = this.d.sortie, put = (k) => (v) => { S[k] = v; this.save.keep(); if (k === 'map' || k === 'when') this.scene(); if (k === 'enemy') S.foe = null; this.draw(); this.plan(); }, foes = fightersOf(S.enemy), rank = AIRCRAFT[this.id].rank; const foe = S.foe && foes.includes(S.foe) ? S.foe : this.rival(S.enemy, rank);
    this.pop(h('div', { class: 'flightplan card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fp-t' }, h('div', { class: 'head' }, h('h2', { id: 'fp-t' }, 'Flight plan'), h('button', { id: 'fp-x', class: 'btn small', onclick: () => this.shut() }, 'Done')), h('div', { class: 'body', 'data-keep': 'fp' },
      choice({ id: 'mode', label: 'Kind of flight', cls: 'modes', value: S.mode, set: put('mode'), items: Object.entries(MODES).map(([v, m]) => ({ v, body: [h('b', {}, m.name), h('span', {}, m.blurb)] })) }),
      h('h3', {}, 'Where'), choice({ id: 'map', label: 'Where', cls: 'maps', value: S.map, set: put('map'), items: Object.entries(MAPS).map(([v, m]) => ({ v, body: [h('img', { src: CHARTS[v], alt: '' }), h('b', {}, m.name), h('span', {}, m.blurb)] })) }),
      h('div', { class: 'cols' }, h('div', {}, h('h3', {}, 'When'), choice({ id: 'when', label: 'When', value: S.when, set: put('when'), items: Object.entries(TIMES).map(([v, t]) => ({ v, t: t.label })) })),
        S.mode === 'free' ? null : h('div', {}, h('h3', {}, 'Against'), choice({ id: 'enemy', label: 'Against', value: S.enemy, set: put('enemy'), items: ['us', 'eu', 'ru'].map((v) => ({ v, t: NATIONS[v].short, off: v === this.d.nation && S.mode !== 'duel' })) })),
        S.mode === 'free' ? null : h('div', {}, h('h3', {}, 'Opponents'), choice({ id: 'skill', label: 'Opponents', value: S.skill, set: put('skill'), items: SKILLS.map((k) => ({ v: k.v, t: k.n })) }), h('p', { class: 'note' }, `${SKILLS[S.skill].d}. Points count ${SKILLS[S.skill].pay === 1 ? 'in full' : `× ${SKILLS[S.skill].pay}`}.`)),
        S.mode === 'battle' || S.mode === 'strike' ? h('div', {}, h('h3', {}, 'Aircraft on each side'), choice({ id: 'size', label: 'Aircraft on each side', value: S.size, set: put('size'), items: [4, 6, 8, 10, 12].map((v) => ({ v, t: String(v) })) })) : null,
        S.mode === 'duel' ? null : h('div', {}, h('h3', {}, 'Start'), choice({ id: 'start', label: 'Start', value: S.start, set: put('start'), items: [{ v: 'air', t: 'In the air' }, { v: 'runway', t: 'On the runway' }] })),
        S.mode === 'duel' ? h('div', {}, h('h3', {}, 'Weapons'), choice({ id: 'guns', label: 'Weapons', value: S.guns, set: put('guns'), items: [{ v: false, t: 'Everything' }, { v: true, t: 'Guns only' }] })) : null),
      S.mode === 'duel' ? [h('h3', {}, 'Opponent flies'), choice({ id: 'foe', label: 'Opponent flies', cls: 'foes', value: foe, set: put('foe'), items: foes.map((v) => ({ v, body: [plan(v), h('span', {}, AIRCRAFT[v].name)] })) })] : null), h('div', { class: 'end' }, h('button', { id: 'fp-fly', class: 'btn main', onclick: () => { this.shut(); this.fly(); } }, this.save.owns(this.sel) ? `Fly the ${AIRCRAFT[this.sel].name}` : 'Test flight'))));
  }
  rival(n, rank) { const N = NATIONS[n]; return rank ? N.air[rank - 1] : N.start; }

  // ---- sheets over the page ----------------------------------------------------------------------
  pop(node, onclose) { const w = $('sheet'), was = w.hidden; if (was) this.from = document.activeElement?.id; w.hidden = false; show(w, node); this.sheet = onclose ?? (() => {}); if (was) (node.querySelector('[aria-checked="true"],.main,button') ?? node).focus?.({ preventScroll: true }); }
  shut() { const w = $('sheet'); if (w.hidden) return; w.hidden = true; show(w); const f = this.sheet; this.sheet = null; f?.(); if (this.from) $(this.from)?.focus({ preventScroll: true }); }
  toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(this.tt); this.tt = setTimeout(() => { e.hidden = true; }, 2600); }

  // ---- the 3D flight line --------------------------------------------------------------------------
  async scene() {
    const S = this.d.sortie, r = this.save.air(this.sel), my = (this.sceneN = (this.sceneN ?? 0) + 1); this.loadingScene = true; document.body.dataset.scene = 'wait'; $('backdrop').style.backgroundImage = `url(${CHARTS[S.map]})`; const say = (f, t) => { $('wait').textContent = t ? `${t}…` : ''; $('wait').style.setProperty('--k', f); };
    try { const ok = await this.hangar.open({ map: S.map, when: S.when, id: this.sel, scheme: r.scheme, load: r.load, tally: r.kills }, say); if (ok) { this.layout(); this.hangar.place(0, true); document.body.dataset.scene = 'on'; } } finally { if (my === this.sceneN) this.loadingScene = false; } if (my !== this.sceneN) return; if (this.sel !== this.hangar.p?.id) this.dress();
  }
  /** Tells the camera which part of the screen is not covered. */
  layout() {
    const w = innerWidth, H = innerHeight, box = (id) => { const e = $(id); return e.hidden ? null : e.getBoundingClientRect(); }; let x0 = 0, x1 = w, y0 = 0, y1 = H; if (this.up && this.tab === 'hangar') { const b = box('bar'), r = box('right'), f = box('foot'), s0 = document.querySelector('.strips')?.getBoundingClientRect(); y0 = b?.bottom ?? 0; if (this.narrow && H > w) { y1 = s0 ? s0.top : H * 0.5; } else { if (r) x1 = r.left; if (f) y1 = f.top; if (s0 && !this.narrow) x0 = Math.min(s0.right, w * 0.24); } } this.hangar.free = { x: (x0 + x1) / 2 / w, y: (y0 + y1) / 2 / H, w: clamp((x1 - x0) / w, 0.2, 1), h: clamp((y1 - y0) / H, 0.2, 1) };
  }
  drags() {
    const el = $('hud'), P = new Map(); let gap = 0; const ok = () => this.up && this.hangar.on; el.addEventListener('pointerdown', (e) => { if (!ok()) return; P.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ } gap = 0; }); el.addEventListener('pointermove', (e) => { const q = P.get(e.pointerId); if (!q || !ok()) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) this.hangar.drag(dx, dy); else { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.hangar.wheel((gap - d) * 4); gap = d; } }); const off = (e) => { P.delete(e.pointerId); gap = 0; }; el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('wheel', (e) => { if (ok()) { e.preventDefault(); this.hangar.wheel(e.deltaY); } }, { passive: false });
  }

  // ---- starting a flight -----------------------------------------------------------------------------
  /** The options for a battle from the current plan. */
  orders({ lesson } = {}) {
    const S = this.d.sortie, id = this.sel, own = this.save.owns(id), mode = lesson || !own ? 'free' : S.mode, r = this.save.air(id), L = AIRCRAFT[id].loads, load = mode === 'free' || L[r.load].lvl <= this.save.level(id) ? r.load : 0, n = AIRCRAFT[id].nation, foe = S.foe && AIRCRAFT[S.foe].nation === S.enemy ? S.foe : this.rival(S.enemy, AIRCRAFT[id].rank), start = lesson ? 'air' : S.start;
    return { mode, map: S.map, when: S.when, nation: n, enemy: S.enemy === n && mode !== 'duel' ? (n === 'ru' ? 'us' : 'ru') : S.enemy, player: { id, load: lesson ? 0 : load, scheme: r.scheme, ups: this.save.ups(id) }, size: S.size, skill: SKILLS[S.skill].k, level: S.skill, seed: (Math.random() * 1e9) | 0, foe: { id: foe }, guns: mode === 'duel' && S.guns, start, tally: r.kills, lesson, foes: lesson ? 1 : 3 };
  }
  fly(o) { this.flight.launch(this.orders(o)); }
}
