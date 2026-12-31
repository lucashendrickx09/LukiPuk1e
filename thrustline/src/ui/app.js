// The menus: hangar, aircraft chart, flight plan, handbook and settings.
import { AIRCRAFT, NATIONS, fightersOf, nameOf, parentOf, treeOf } from '../data/aircraft.js';
import { CHARTS } from '../data/charts.js';
import { FLEET_MAX, SHIPS, carrierFor, costOf } from '../data/ships.js';
import { WEAPONS } from '../data/weapons.js';
import { WINGS, flagOf } from '../sim/captain.js';
import { MODES } from '../sim/battle.js';
import { JOBS, advise, jobFor, loud } from '../sim/stealth.js';
import { MAPS } from '../world/maps.js';
import { TIMES } from '../world/atmo.js';
import { clamp } from '../lib/util.js';
import { $, choice, h, num, show } from './dom.js';
import { Hangar } from './hangar.js';
import { FULL, route, stateOf } from './route.js';
import { SKILLS } from './save.js';
import { plan, plate, side } from './plate.js';
import { apply, flyAs, settings } from './settings.js';
import { HELP } from '../play/assist.js';
import { handbook } from './handbook.js';
import { logbook } from './logbook.js';
import { fleetPage, shipCard } from './fleet.js';
import { Campaign } from './campaign.js';

/** A Share button that claude.ai brings to life when the page is opened there; everywhere else it stays hidden. */
export const shareable = (id, cls, t = 'Share') => h('claude-share', { hidden: true }, h('button', { id, class: cls }, t));

export const TABS = [['hangar', 'Hangar'], ['chart', 'Aircraft'], ['fleet', 'Fleet'], ['record', 'Logbook'], ['book', 'Handbook'], ['set', 'Settings']], WIDE = ['record', 'book', 'set', 'crew'];
const AGAINST = { us: 'the United States', eu: 'Europe', ru: 'Russia' }, SEAS = Object.keys(MAPS).filter((k) => MAPS[k].sea);
/** Loadouts with nuclear weapons are kept for flights that are about them. */
export const nuclear = (L) => L.it.some(([w]) => WEAPONS[w].kt);

export class App {
  constructor(game, save) { this.g = game; this.save = save; this.hangar = new Hangar(game); this.tab = 'hangar'; this.ship = null; this.id = this.mine; this.sel = this.id; this.sheet = null; this.company = new Campaign(this); game.idle = (dt) => { this.hangar.frame(dt); this.company.tick(); }; this.drags(); addEventListener('resize', () => { this.layout(); if (this.up) this.draw(); }); }
  get d() { return this.save.d; }
  /** The aircraft that flies next: from the carrier if the plan is a naval one. */
  get mine() { const n = this.d.nation; return this.naval ? this.deckJet(n) : this.covert ? this.raider(n) : this.d.jet[n]; }
  get naval() { return !!MODES[this.d.sortie.mode].naval; }
  raidy(id) { return this.covert && this.fits(id); }
  setLoad(id, i) { const r = this.save.air(id); if (this.raidy(id)) r.raid = i + 1; else r.load = i; }
  /** Is a stealth mission planned? */
  get covert() { return !!MODES[this.d.sortie.mode].covert; }
  /** Aircraft for stealth missions: the country's bombers, lent if need be, and whatever in the hangar can hit the ground. */
  raiders(n) { const B = NATIONS[n].bomb; return [...B, ...treeOf(n).filter((id) => !B.includes(id) && this.save.owns(id) && AIRCRAFT[id].loads.some((_, i) => jobFor(id, i)))]; }
  raider(n) { const l = this.raiders(n); return l.includes(this.d.raid[n]) ? this.d.raid[n] : NATIONS[n].bomb[2]; }
  /** Carrier aircraft of a country. Those that are not in the hangar yet are lent for naval missions. */
  deckJets(n) { return treeOf(n).filter((id) => AIRCRAFT[id].cv); }
  deckJet(n) { const l = this.deckJets(n), j = this.d.jet[n]; return l.includes(this.d.deck[n]) ? this.d.deck[n] : l.includes(j) ? j : l.filter((id) => this.save.owns(id)).pop() ?? NATIONS[n].sea[0]; }
  /** Can this aircraft fly what is planned? Otherwise it goes up for a test flight. */
  fits(id) { return this.naval ? !!AIRCRAFT[id].cv : this.covert ? this.raiders(AIRCRAFT[id].nation).includes(id) : this.save.owns(id); }
  /** Why a loadout cannot be taken along, or null. */
  locked(id, i) { const L = AIRCRAFT[id].loads[i], m = this.d.sortie.mode; if (m === 'free' || !this.fits(id)) return null; if (this.covert) return jobFor(id, i) ? null : 'No bombs'; if (nuclear(L)) return 'Not in this mode'; return this.save.owns(id) && L.lvl > this.save.level(id) ? `Level ${L.lvl}` : null; }
  /** The loadout on board; stealth missions remember their own. */
  loadOf(id) { const r = this.save.air(id), i = Math.min(this.raidy(id) ? (r.raid ? r.raid - 1 : advise(id)) : r.load, AIRCRAFT[id].loads.length - 1); return this.locked(id, i) ? Math.max(0, AIRCRAFT[id].loads.findIndex((_, j) => !this.locked(id, j))) : i; }
  why(id, i) { const L = AIRCRAFT[id].loads[i]; return this.covert ? 'This mission needs weapons against ground targets' : nuclear(L) ? 'Nuclear weapons are for stealth strikes and free flight' : `That loadout comes at level ${L.lvl}`; }
  /** Which of the two games is open: the battles, or the campaign with its own company. */
  get camp() { return this.d.page === 'camp'; }
  side(v) { if (v === this.d.page) return; this.d.page = v; this.save.keep(); this.sel = this.id; this.open(v === 'camp' ? 'base' : 'hangar'); $('ui').scrollTop = 0; }
  get narrow() { return innerWidth < 860; }
  get up() { return !$('ui').hidden; }

  // ---- the frame of the menus ---------------------------------------------------------------
  open(tab = this.tab) { this.cloud?.take(); this.tab = this.camp ? this.company.tab(tab) : TABS.some(([k]) => k === tab) ? tab : 'hangar'; $('ui').hidden = false; document.body.dataset.mode = 'menu'; this.draw(); this.layout(); if (!this.hangar.on && !this.loadingScene) this.scene(); else if (this.camp && this.hangar.on && this.want().key === this.shown) this.dress(); }
  close() { $('ui').hidden = true; this.shut(); }

  draw() {
    const ui = $('ui'), t = this.tab, C = this.camp, own = C && !['book', 'set'].includes(t); ui.dataset.tab = document.body.dataset.tab = t; ui.dataset.now = ''; document.body.dataset.game = C ? 'camp' : 'war'; if (C) this.company.dye(); if (C) show($('bar'), this.company.bar()); else show($('bar'), h('div', { class: 'mark' }, h('p', {}, 'Thrustline'), h('div', { class: 'sides', role: 'group', 'aria-label': 'Which game' }, [['war', 'Battles'], ['camp', 'Campaign']].map(([k, n]) => h('button', { id: `side-${k}`, 'aria-pressed': String((k === 'camp') === C), onclick: () => this.side(k) }, n)))), h('nav', { 'aria-label': 'Pages' }, TABS.map(([k, n]) => h('button', { id: `tab-${k}`, class: 'tab', 'aria-current': t === k ? 'page' : null, onclick: () => { this.sel = this.id; this.go(k); } }, n))), this.narrow ? null : shareable('share', 'tab'), this.purse());
    const L = $('left'), R = $('right'), F = $('foot'), wide = WIDE.includes(t); R.hidden = wide || (t === 'chart' && this.narrow && !this.sel); F.hidden = wide; /* what is hidden must not leave its buttons behind */ if (wide) for (const e of [R, F]) e.replaceChildren();
    if (own) { L.className = t; this.company.draw(L, R, F); } else {
    if (t === 'hangar') show(L, this.roster()); else if (t === 'chart') show(L, this.tree()); else if (t === 'fleet') show(L, fleetPage(this)); else if (t === 'record') show(L, logbook(this)); else if (t === 'book') show(L, handbook(this)); else show(L, settings(this));
    if (!wide) { show(R, t === 'fleet' ? shipCard(this) : this.card()); show(F, this.strip()); } L.className = t; } this.layout(); for (const on of ui.querySelectorAll('.strips [aria-checked=true], .regions [aria-pressed=true], .film [aria-checked=true], .film [aria-pressed=true]')) { const box = on.closest('.strips,.regions,.film'); if (box && box.scrollWidth > box.clientWidth + 2) { const a = on.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.left < b.left + 40 || a.right > b.right - 40) box.scrollLeft += (a.left + a.right - b.left - b.right) / 2; } } if (!wide && this.hangar.on && this.want().key !== this.shown) this.scene();
  }
  go(tab) { this.tab = tab; if (tab === 'fleet') this.ship = null; if (this.camp && !['book', 'set'].includes(tab) && this.hangar.on && this.want().key === this.shown) this.company.dress(); if (!this.camp && this.hangar.on && this.want().key === this.shown && !WIDE.includes(tab)) this.dress(); this.draw(); $('ui').scrollTop = 0; if (tab === 'chart') { const b = $(`band-${this.d.nation}`), w = b?.closest('.sheet'); if (w && w.scrollHeight > w.clientHeight) w.scrollTop = Math.max(0, b.offsetTop - w.clientHeight * 0.3); } }

  /** What the points are going towards, for the current country. */
  purse() { const n = this.d.nation, id = this.d.next[n]; if (!id) return h('p', { class: 'purse' }, `${NATIONS[n].short}: every aircraft is in your hangar`); const p = this.d.prog[id] ?? 0, c = this.save.cost(id); return h('button', { class: 'purse', id: 'purse', onclick: () => { this.sel = id; this.go('chart'); } }, h('span', {}, 'Next: ', h('b', {}, AIRCRAFT[id].name)), h('span', { class: 'fig' }, `${num(p)} / ${num(c)}`), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${(p / c) * 100}%` }))); }

  countries(set) { return choice({ id: 'nation', label: 'Country', cls: 'seg nations', value: this.d.nation, items: ['us', 'eu', 'ru'].map((v) => ({ v, t: NATIONS[v].short })), set }); }

  /** Changes sides. */
  nation(v) { this.d.nation = v; if (this.d.sortie.enemy === v) this.d.sortie.enemy = v === 'ru' ? 'us' : 'ru'; this.ship = null; this.pick(this.mine); }
  roster() {
    const n = this.d.nation, sea = this.naval, list = sea ? this.deckJets(n) : this.covert ? this.raiders(n) : treeOf(n).filter((i) => this.save.owns(i)); return h('div', { class: 'roster' }, this.countries((v) => this.nation(v)),
      h('div', { class: 'strips', role: 'radiogroup', 'aria-label': 'Your aircraft', 'data-keep': 'strips' }, list.map((id) => h('button', { id: `strip-${id}`, class: 'strip', role: 'radio', 'aria-checked': String(id === this.id), onclick: () => this.pick(id) }, side(id), h('b', {}, nameOf(id, sea)), !this.save.owns(id) ? h('span', { class: 'loan' }, 'On loan') : h('span', { class: 'pips', role: 'img', 'aria-label': `Level ${this.save.level(id)}` }, [1, 2, 3, 4, 5].map((l) => h('i', { class: l <= this.save.level(id) ? 'on' : '' })))))));
  }
  /** Makes a jet the one that flies next. */
  pick(id) { const n = AIRCRAFT[id].nation; this.id = this.sel = id; if (this.naval && AIRCRAFT[id].cv) { this.d.deck[n] = id; this.d.nation = n; } else if (this.covert && this.fits(id)) { this.d.raid[n] = id; this.d.nation = n; } else if (this.save.owns(id)) { this.d.jet[n] = id; this.d.nation = n; } this.save.keep(); if (this.want().key === this.shown) this.dress(); this.draw(); }
  /** The ships shown behind the menus: with the deck this aircraft needs, unless the fleet itself is being looked at. */
  fleetNow() { const F = this.save.fleet(this.d.nation); return this.tab === 'fleet' ? F : MODES[this.d.sortie.mode].captain ? { ...F, carrier: flagOf(this.d.nation, F) } : { ...F, carrier: carrierFor(AIRCRAFT[this.sel], F.carrier) }; }
  dress() { if (!this.hangar.on) return; /* still loading: scene() does it at the end */ if (this.camp) return this.company.dress(); const id = this.sel, r = this.save.air(id), H = this.hangar; if (H.sea) { H.sail(this.fleetNow(), this.tab === 'fleet' ? this.ship ?? 'fleet' : null); if (this.tab === 'fleet') return; } H.set({ id, scheme: r.scheme, load: this.loadOf(id), tally: r.kills }); }
  /** Looks at one class of ship, or at the whole fleet again. */
  look(id) { this.ship = id; this.dress(); this.draw(); }
  sailed() { this.dress(); this.draw(); }

  tree() { const small = this.narrow; return h('div', { class: 'sheet card', 'data-keep': 'tree' }, h('div', { class: 'head' }, h('h2', {}, 'From 1975 to today'), h('p', {}, 'Points you score flying for a country carry you along its route. The figure on each leg is what is left to fly.')), small ? this.countries((v) => { this.d.nation = v; this.id = this.sel = this.d.jet[v]; this.save.keep(); this.dress(); this.draw(); }) : null, route(this.save, { sel: this.sel, tall: small, nations: small ? [this.d.nation] : undefined, pick: (id) => { this.sel = id; if (this.save.owns(id)) { this.id = id; this.d.jet[AIRCRAFT[id].nation] = id; } this.d.nation = AIRCRAFT[id].nation; if (this.d.sortie.enemy === this.d.nation) this.d.sortie.enemy = this.d.nation === 'ru' ? 'us' : 'ru'; this.save.keep(); this.dress(); this.draw(); if (small) $('right').scrollIntoView({ block: 'start', behavior: this.g.still ? 'auto' : 'smooth' }); } })); }

  card() {
    const id = this.sel, own = this.save.owns(id), any = !own || this.d.sortie.mode === 'free', st = stateOf(this.save, id), a = AIRCRAFT[id], n = a.nation; let body = null; if (this.naval && a.cv && !own && this.tab === 'hangar') body = h('p', { class: 'about' }, 'Lent to you for naval missions, with every loadout that is not nuclear.'); else if (this.covert && this.fits(id) && this.tab === 'hangar') body = this.job(id); else
    if (st === 'next') { const p = this.d.prog[id] ?? 0, c = this.save.cost(id); body = h('section', { class: 'level' }, h('h3', {}, 'On course'), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${(p / c) * 100}%` })), h('p', {}, `${num(c - p)} more points flying for ${n === 'us' ? 'the United States' : FULL[n]} put it in your hangar.`)); }
    else if (st === 'open') body = h('section', { class: 'level' }, h('button', { id: 'course', class: 'btn wide', onclick: () => { const got = this.save.course(n, id); this.save.keep(); if (got.length) this.toast(`${AIRCRAFT[got[0]].name} is in your hangar`); this.draw(); } }, 'Set course for this one'), h('p', {}, `Your points for ${FULL[n]} will go here: ${num(this.save.cost(id) - (this.d.prog[id] ?? 0))} to go.`));
    else if (st === 'far') body = h('p', { class: 'about' }, `You need the ${AIRCRAFT[parentOf(id)].name} first. You can still take this one up for a test flight.`);
    return plate(this.save, id, { any, body, name: nameOf(id, this.naval && this.tab === 'hangar'), load: this.loadOf(id), lock: (i) => this.locked(id, i), onLoad: (i, lock) => { if (lock) return this.toast(this.why(id, i)); this.setLoad(id, i); this.save.keep(); this.dress(); this.draw(); }, onPaint: (i, lock) => { if (lock) return this.toast(`That paint comes at level ${this.save.paintLevel(i, id)}`); this.save.air(id).scheme = i; this.save.keep(); this.dress(); this.draw(); } });
  }

  /** What the loadout on board makes of the next stealth mission. */
  job(id) { const J = JOBS[jobFor(id, this.loadOf(id))] ?? JOBS.blind; return h('section', { class: 'job' }, h('h3', {}, `Target: ${J.name.toLowerCase()}`), h('p', {}, J.what), h('p', { class: 'note' }, `${this.save.owns(id) ? 'Every loadout is open for this mission.' : 'Lent to you for this mission, with every loadout.'} ${loud(id) ? `Too big to hide, so ${loud(id)} fighters fly with you.` : 'Nobody flies with you.'}`)); }

  /** The bar at the bottom: what is planned, and the button that starts it. */
  strip() {
    const S = this.d.sortie, own = this.fits(this.sel), first = !this.d.total.battles && !this.d.seen.lesson; if (this.tab === 'fleet' && !this.naval) return h('div', { class: 'go card' }, h('p', { class: 'note ask' }, 'Your fleet sails in the naval missions.'), h('button', { id: 'plan', class: 'btn main', onclick: () => this.plan() }, 'Choose a mission')); const text = own ? [MODES[S.mode].name, MAPS[S.map].name, TIMES[S.when].label.toLowerCase(), ...(S.mode === 'free' || S.mode === 'school' ? [] : [`against ${AGAINST[S.enemy]}`, SKILLS[S.skill].n.toLowerCase()])] : ['Test flight', MAPS[S.map].name, TIMES[S.when].label.toLowerCase()];
    return h('div', { class: 'go card' }, h('button', { id: 'plan', class: 'plan', onclick: () => { this.plan(); document.querySelector('.flightplan .modes [aria-checked=true]')?.scrollIntoView({ block: 'nearest' }); } }, h('img', { src: CHARTS[S.map], alt: '' }), h('span', {}, h('b', {}, text[0]), h('span', {}, text.slice(1).join(', '))), h('em', {}, 'Change')), first ? h('button', { id: 'school', class: 'btn', onclick: () => this.fly({ lesson: true }) }, 'First lesson') : null, h('button', { id: 'fly', class: 'btn main', onclick: () => this.fly() }, own ? (MODES[S.mode].captain ? 'Take command' : 'Fly') : 'Test flight'));
  }

  // ---- flight plan -----------------------------------------------------------------------------
  /** Changes one thing in the plan and puts right whatever no longer goes with it. */
  put(k, v) { const S = this.d.sortie, sort = () => (this.naval ? 1 : this.covert ? 2 : 0), was = sort(); S[k] = v; if (k === 'mode' && this.covert && was !== 2) S.when = 'night'; if (this.naval && !MAPS[S.map].sea) S.map = SEAS[0]; if (k === 'enemy') S.foe = null; if (S.enemy === this.d.nation && S.mode !== 'duel') S.enemy = this.d.nation === 'ru' ? 'us' : 'ru'; if (sort() !== was) { this.id = this.sel = this.mine; if (this.tab === 'chart') this.tab = 'hangar'; } this.save.keep(); if (this.want().key === this.shown) this.dress(); this.draw(); }
  plan() {
    const S = this.d.sortie, put = (k) => (v) => { this.put(k, v); this.plan(); }, foes = fightersOf(S.enemy), A = AIRCRAFT[this.sel], naval = this.naval, F = this.save.fleet(this.d.nation), M = MODES[S.mode], calm = S.mode === 'free' || S.mode === 'school'; const foe = S.foe && foes.includes(S.foe) ? S.foe : this.rival(S.enemy, AIRCRAFT[this.id].rank), modes = (sea) => choice({ id: 'mode', label: sea ? 'At sea' : 'Over land', cls: 'modes', value: S.mode, set: put('mode'), items: Object.entries(MODES).filter(([, m]) => !!m.naval === sea && !m.camp).map(([v, m]) => ({ v, body: [h('b', {}, m.name), h('span', {}, m.blurb)] })) });
    const ship = naval && A.cv ? (M.captain ? flagOf(this.d.nation, F) : carrierFor(A, F.carrier)) : null, cat = ship && ['cvn', 'cdg'].includes(ship), launch = S.launch === 'vertical' && !A.vtol ? 'deck' : S.launch, n = Object.values(F.ships).reduce((a, c) => a + c, 0), size = ['battle', 'strike', 'fleet', 'guard', 'hunt'].includes(S.mode);
    this.pop(h('div', { class: 'flightplan card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fp-t' }, h('div', { class: 'head' }, h('h2', { id: 'fp-t' }, 'Flight plan'), h('button', { id: 'fp-x', class: 'btn small', onclick: () => this.shut() }, 'Done')), h('div', { class: 'body', 'data-keep': 'fp' },
      h('h3', {}, 'Over land'), modes(false), h('h3', {}, 'At sea'), modes(true),
      ship ? h('div', { class: 'shipline' }, h('p', {}, h('b', {}, M.captain ? `You command the ${SHIPS[ship].short}` : `${nameOf(this.sel, true)}, from the ${SHIPS[ship].short}`), h('span', {}, `${M.captain ? `${WINGS[ship].length * 2} aircraft on board: ${[...new Set(WINGS[ship])].map((i) => nameOf(i, true)).join(', ')}` : this.save.owns(this.sel) ? 'Yours' : 'On loan for this mission'}. ${n} ${n === 1 ? 'ship sails' : 'ships sail'} with her, ${costOf(F.ships)} of ${FLEET_MAX} points.`)), h('button', { id: 'fp-fleet', class: 'btn small', onclick: () => { this.shut(); this.go('fleet'); } }, 'Change the fleet')) : null,
      this.covert && this.fits(this.sel) ? h('div', { class: 'shipline' }, h('p', {}, h('b', {}, `${nameOf(this.sel)}: ${AIRCRAFT[this.sel].loads[this.loadOf(this.sel)].n}`), h('span', {}, `The weapons decide the target. ${(JOBS[jobFor(this.sel, this.loadOf(this.sel))] ?? JOBS.blind).what}`)), h('button', { id: 'fp-load', class: 'btn small', onclick: () => { this.shut(); this.go('hangar'); } }, 'Change aircraft or weapons')) : null,
      h('h3', {}, 'Where'), choice({ id: 'map', label: 'Where', cls: 'maps', value: S.map, set: put('map'), items: Object.entries(MAPS).map(([v, m]) => ({ v, off: naval && !m.sea, title: naval && !m.sea ? 'There is no open sea here' : null, body: [h('img', { src: CHARTS[v], alt: '' }), h('b', {}, m.name), h('span', {}, m.blurb)] })) }),
      h('div', { class: 'cols' }, h('div', {}, h('h3', {}, 'When'), choice({ id: 'when', label: 'When', value: S.when, set: put('when'), items: Object.entries(TIMES).map(([v, t]) => ({ v, t: t.label })) })),
        M.captain ? null : naval ? h('div', {}, h('h3', {}, 'Start'), choice({ id: 'launch', label: 'Start', value: launch, set: put('launch'), items: [{ v: 'deck', t: cat ? 'From the catapult' : 'Along the deck' }, A.vtol ? { v: 'vertical', t: 'Straight up' } : null, { v: 'air', t: 'In the air' }].filter(Boolean) }), A.vtol && launch === 'vertical' ? h('p', { class: 'note' }, 'She can lift only so much straight up. If she is too heavy, fuel is drained first.') : null)
          : S.mode === 'duel' || this.covert ? null : h('div', {}, h('h3', {}, 'Start'), choice({ id: 'start', label: 'Start', value: S.start, set: put('start'), items: [{ v: 'air', t: 'In the air' }, { v: 'runway', t: 'On the runway' }] })),
        S.mode === 'free' ? null : h('div', {}, h('h3', {}, 'Against'), choice({ id: 'enemy', label: 'Against', value: S.enemy, set: put('enemy'), items: ['us', 'eu', 'ru'].map((v) => ({ v, t: NATIONS[v].short, off: v === this.d.nation && S.mode !== 'duel' })) })),
        calm ? null : h('div', {}, h('h3', {}, 'Opponents'), choice({ id: 'skill', label: 'Opponents', value: S.skill, set: put('skill'), items: SKILLS.map((k) => ({ v: k.v, t: k.n })) }), h('p', { class: 'note' }, `${SKILLS[S.skill].d}. Points count ${SKILLS[S.skill].pay === 1 ? 'in full' : `× ${SKILLS[S.skill].pay}`}.`)),
        h('div', {}, h('h3', {}, 'Assists'), choice({ id: 'fp-help', label: 'Assists', value: this.d.set.help, set: (v) => { flyAs(this, v); this.plan(); }, items: HELP.map((q, v) => ({ v, t: q.n })) }), h('p', { class: 'note' }, `${HELP[this.d.set.help].d}.`)),
        size ? h('div', {}, h('h3', {}, naval ? 'How many aircraft' : 'Aircraft on each side'), choice({ id: 'size', label: naval ? 'How many aircraft' : 'Aircraft on each side', value: S.size, set: put('size'), items: [4, 6, 8, 10, 12].map((v) => ({ v, t: String(v) })) })) : null,
        S.mode === 'duel' ? h('div', {}, h('h3', {}, 'Weapons'), choice({ id: 'guns', label: 'Weapons', value: S.guns, set: put('guns'), items: [{ v: false, t: 'Everything' }, { v: true, t: 'Guns only' }] })) : null),
      S.mode === 'duel' ? [h('h3', {}, 'Opponent flies'), choice({ id: 'foe', label: 'Opponent flies', cls: 'foes', value: foe, set: put('foe'), items: foes.map((v) => ({ v, body: [plan(v), h('span', {}, AIRCRAFT[v].name)] })) })] : null), h('div', { class: 'end' }, h('button', { id: 'fp-fly', class: 'btn main', onclick: () => { this.shut(); this.fly(); } }, this.fits(this.sel) ? (M.captain ? 'Take command' : `Fly the ${nameOf(this.sel, naval)}`) : 'Test flight')))); void M;
  }
  rival(n, rank) { const N = NATIONS[n]; return rank ? N.air[rank - 1] : N.start; }

  // ---- sheets over the page ----------------------------------------------------------------------
  pop(node, onclose) { const w = $('sheet'), was = w.hidden; if (was) this.from = document.activeElement?.id; w.hidden = false; show(w, node); this.sheet = onclose ?? (() => {}); if (was) (node.querySelector('[aria-checked="true"],.main,button') ?? node).focus?.({ preventScroll: true }); }
  shut() { const w = $('sheet'); if (w.hidden) return; w.hidden = true; show(w); const f = this.sheet; this.sheet = null; f?.(); if (this.from) $(this.from)?.focus({ preventScroll: true }); }
  toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(this.tt); this.tt = setTimeout(() => { e.hidden = true; }, 2600); }

  // ---- the 3D scene behind the menus ----------------------------------------------------------------
  /** What it should show now: the flight line of a place, or the fleet at sea. */
  want() { if (this.camp) return this.company.want(); const S = this.d.sortie, sea = this.tab === 'fleet' || (this.naval && !!AIRCRAFT[this.sel].cv), map = sea && !MAPS[S.map].sea ? SEAS[0] : S.map; if (WIDE.includes(this.tab) && this.shown) return { key: this.shown }; return { sea, map, key: [map, S.when, sea ? this.d.nation : ''].join('/') }; }
  async scene() {
    let W = this.want(); if (!W.map) { const t = this.tab; this.tab = 'hangar'; W = this.want(); this.tab = t; } const S = this.d.sortie, id = this.sel, r = this.save.air(id), my = (this.sceneN = (this.sceneN ?? 0) + 1); this.loadingScene = true; this.shown = W.key; document.body.dataset.scene = 'wait'; $('backdrop').style.backgroundImage = `url(${CHARTS[W.map]})`; const say = (f, t) => { $('wait').textContent = t ? `${t}…` : ''; $('wait').style.setProperty('--k', f); };
    const own = this.camp ? this.company.view() : null; try { const ok = await this.hangar.open(own ? { map: W.map, when: W.when, grow: this.company.field, ...(own.jet ? { ...own.jet, mates: own.mates } : { yard: own, over: own.over }) } : { map: W.map, when: S.when, id, scheme: r.scheme, load: this.loadOf(id), tally: r.kills, sea: W.sea ? { nation: this.d.nation, fleet: this.fleetNow(), look: this.tab === 'fleet' ? this.ship ?? 'fleet' : null } : null }, say); if (ok) { this.layout(); this.hangar.place(0, true); document.body.dataset.scene = 'on'; } } finally { if (my === this.sceneN) this.loadingScene = false; } if (my !== this.sceneN) return; if (this.up && this.want().key !== this.shown) this.scene(); else this.dress();
  }
  /** Tells the camera which part of the screen is not covered. */
  layout() {
    if (this.camp) return this.frame(); const w = innerWidth, H = innerHeight, box = (id) => { const e = $(id); return e.hidden ? null : e.getBoundingClientRect(); }; let x0 = 0, x1 = w, y0 = 0, y1 = H; if (this.up && ['hangar', 'fleet'].includes(this.tab)) { const fl = this.tab === 'fleet', b = box('bar'), r = box('right'), f = box('foot'), s0 = document.querySelector(fl ? '.armada' : '.strips')?.getBoundingClientRect(); y0 = b?.bottom ?? 0; if (this.narrow && H > w) { y1 = s0 ? s0.top : H * 0.5; } else { if (r) x1 = r.left; if (f) y1 = f.top; if (s0 && s0.width > s0.height * 1.6) y1 = Math.min(y1, s0.top); else if (s0 && !this.narrow) x0 = Math.min(s0.right, w * (fl ? 0.36 : 0.24)); } } this.hangar.free = { x: (x0 + x1) / 2 / w, y: (y0 + y1) / 2 / H, w: clamp((x1 - x0) / w, 0.2, 1), h: clamp((y1 - y0) / H, 0.2, 1) };
  }
  /** The same for the campaign: its pages mark what stands at an edge (data-edge: l, r, t or b). On a tall screen everything wide counts as top or bottom. */
  frame() {
    const w = innerWidth, H = innerHeight, tall = this.narrow && !(H <= 520 && w >= 600), top = $('ui').scrollTop; let x0 = 0, x1 = w, y0 = this.up ? $('bar').getBoundingClientRect().bottom : 0, y1 = H; if (this.up) for (const e of $('ui').querySelectorAll('[data-edge]')) { const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue; let k = e.dataset.edge; if (k === 'tt') { if (!tall) continue; k = 't'; } if (k === 'a') k = tall ? 'l' : 't'; const a = r.top + top, b = r.bottom + top; if (tall && (k === 'l' || k === 'r')) { if (r.width < w * 0.6) continue; k = a > H * 0.25 ? 'b' : 't'; } if (!tall && k === 'b' && e.closest('[data-edge=l]')) continue; if (k === 'l') x0 = Math.max(x0, r.right); else if (k === 'r') x1 = Math.min(x1, r.left); else if (k === 't') y0 = Math.max(y0, b); else y1 = Math.min(y1, a); } if (x1 - x0 < w * 0.25) { x0 = 0; x1 = w; } if (y1 - y0 < H * 0.15) { y0 = Math.min(y0, H * 0.3); y1 = Math.max(y1, y0 + H * 0.3); } this.hangar.free = { x: (x0 + x1) / 2 / w, y: (y0 + y1) / 2 / H, w: clamp((x1 - x0) / w, 0.2, 1), h: clamp((y1 - y0) / H, 0.2, 1) };
  }
  drags() {
    const el = $('hud'), P = new Map(); let gap = 0; const ok = () => this.up && this.hangar.on; el.addEventListener('pointerdown', (e) => { if (!ok()) return; P.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ } gap = 0; }); el.addEventListener('pointermove', (e) => { const q = P.get(e.pointerId); if (!q || !ok()) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) this.hangar.drag(dx, dy); else { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.hangar.wheel((gap - d) * 4); gap = d; } }); const off = (e) => { P.delete(e.pointerId); gap = 0; }; el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('wheel', (e) => { if (ok()) { e.preventDefault(); this.hangar.wheel(e.deltaY); } }, { passive: false });
  }

  // ---- starting a flight -----------------------------------------------------------------------------
  /** The options for a battle from the current plan. */
  orders({ lesson } = {}) {
    const S = this.d.sortie, id = this.sel, A = AIRCRAFT[id], mode = lesson || !this.fits(id) ? 'free' : S.mode, naval = !!MODES[mode].naval, r = this.save.air(id), load = this.loadOf(id), n = A.nation, foe = S.foe && AIRCRAFT[S.foe].nation === S.enemy ? S.foe : this.rival(S.enemy, AIRCRAFT[id].rank), start = lesson || MODES[mode].covert ? 'air' : naval ? (S.launch === 'vertical' && !A.vtol ? 'deck' : S.launch) : S.start;
    return { mode, map: naval && !MAPS[S.map].sea ? SEAS[0] : S.map, when: S.when, nation: n, enemy: S.enemy === n && mode !== 'duel' ? (n === 'ru' ? 'us' : 'ru') : S.enemy, player: { id, load: lesson ? 0 : load, scheme: r.scheme, ups: this.save.ups(id) }, size: S.size, skill: SKILLS[S.skill].k, level: S.skill, seed: (Math.random() * 1e9) | 0, foe: { id: foe }, guns: mode === 'duel' && S.guns, start, tally: r.kills, lesson, foes: lesson ? 1 : 3, fleet: naval ? this.save.fleet(n) : null };
  }
  fly(o) { this.flight.launch(this.orders(o)); }
}
