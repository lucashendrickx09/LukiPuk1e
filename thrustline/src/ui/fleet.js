// The fleet page: which carrier sails, who goes with her and how they sail.
import { AIRCRAFT, nameOf, treeOf } from '../data/aircraft.js';
import { CLASS_MAX, FLEETS, FLEET_MAX, FORMS, SHIPS, carrierFor, costOf } from '../data/ships.js';
import { SILHOUETTES } from '../data/silhouettes.js';
import { WEAPONS } from '../data/weapons.js';
import { stations } from '../sim/navy.js';
import { clamp } from '../lib/util.js';
import { choice, h, num, s } from './dom.js';
import { plan } from './plate.js';

const ROLE = { carrier: 'Carrier', cruiser: 'Cruiser', destroyer: 'Destroyer', frigate: 'Frigate', submarine: 'Submarine', support: 'Support ship' }, WHO = { us: 'United States', ru: 'Russia', eu: 'Europe' }, GUN = { aa30: '30 mm', aa57: '57 mm', aa76: '76 mm' };

/** Side view of a ship, bow to the left. wide: metres across the picture, so that ships can be compared. */
export function shipSide(id, { wide = SHIPS[id].L * 1.03, high = 50, cls = '' } = {}) { return s('svg', { class: `ship ${cls}`, viewBox: `${-wide} ${-high * 2} ${wide * 2} ${high * 2 + 3}`, 'aria-hidden': 'true' }, s('path', { d: SILHOUETTES[id][1], 'fill-rule': 'evenodd' })); }
/** The jets of a country that can use this ship. */
export const flyers = (ship) => treeOf(SHIPS[ship].nation).filter((id) => AIRCRAFT[id].cv && carrierFor(AIRCRAFT[id], ship) === ship);

/** The formation from above, bow up, everything drawn larger than life. */
function formation(F, form) {
  const l = stations({ ...F, form }), r = Math.max(1700, ...l.map(([, x, z]) => Math.max(Math.abs(x), Math.abs(z)))) + 420; return s('svg', { viewBox: `${-r} ${-r} ${r * 2} ${r * 2}`, 'aria-hidden': 'true' }, l.map(([id, x, z], i) => s('path', { class: SHIPS[id].role === 'carrier' ? 'lead' : '', transform: `translate(${x.toFixed(0)} ${z.toFixed(0)}) scale(${i || SHIPS[id].role !== 'carrier' ? 1.7 : 1.5})`, d: SILHOUETTES[id][0] })));
}

/** The page on the left: everything that can be chosen. */
export function fleetPage(app) {
  const n = app.d.nation, F = app.save.fleet(n), D = FLEETS[n], used = costOf(F.ships), set = (o) => { app.save.setFleet(n, { ...F, ...o }); app.sailed(); }, add = (id, d) => () => { app.ship = id; set({ ships: { ...F.ships, [id]: clamp((F.ships[id] ?? 0) + d, 0, CLASS_MAX) } }); };
  const jets = flyers(F.carrier).map((id) => nameOf(id, true)), std = JSON.stringify([F.ships, F.form]) === JSON.stringify([Object.fromEntries(D.ships.map((k) => [k, D.std[k] ?? 0])), 'ring']);
  return h('div', { class: 'armada card', 'data-keep': 'armada' }, h('div', { class: 'head' }, h('h2', {}, 'Your fleet'), app.countries((v) => app.nation(v))),
    h('h3', {}, 'Carrier'), choice({ id: 'cv', label: 'Carrier', cls: 'flags', value: F.carrier, set: (v) => { app.ship = v; set({ carrier: v }); }, items: D.carriers.map((v) => ({ v, body: [shipSide(v, { wide: 340 }), h('b', {}, SHIPS[v].short)] })) }), h('p', { class: 'note' }, `Flown from her: ${jets.join(', ')}.`, D.carriers.length > 1 ? ' If you fly something else, the ship it needs sails instead.' : ''),
    h('h3', { class: 'tot' }, 'Escorts', h('span', {}, `${used} of ${FLEET_MAX} points`)), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${(used / FLEET_MAX) * 100}%` })),
    h('ul', { class: 'ships' }, D.ships.map((id) => { const K = SHIPS[id], c = F.ships[id] ?? 0; return h('li', { class: app.ship === id ? 'on' : '' }, h('button', { id: `ship-${id}`, class: 'who', 'aria-pressed': String(app.ship === id), onclick: () => app.look(id) }, shipSide(id, { wide: 262, high: 34 }), h('b', {}, K.short), h('span', {}, `${ROLE[K.role]}, ${K.cost} ${K.cost === 1 ? 'point' : 'points'}`)), h('span', { class: 'step' }, h('button', { id: `less-${id}`, 'aria-label': `One ${K.short} less`, disabled: !c, onclick: add(id, -1) }, '−'), h('output', { 'aria-label': `${c} ${K.short}` }, String(c)), h('button', { id: `more-${id}`, 'aria-label': `One ${K.short} more`, disabled: c >= CLASS_MAX || used + K.cost > FLEET_MAX, onclick: add(id, 1) }, '+'))); })),
    h('h3', {}, 'Formation'), choice({ id: 'form', label: 'Formation', cls: 'forms', value: F.form, set: (v) => { app.ship = null; set({ form: v }); }, items: Object.entries(FORMS).map(([v, f]) => ({ v, body: [formation(F, v), h('b', {}, f.name)] })) }), h('p', { class: 'note' }, FORMS[F.form].text),
    h('p', { class: 'row' }, h('button', { id: 'fleet-all', class: 'btn small', 'aria-pressed': String(!app.ship), onclick: () => app.look(null) }, 'See the whole fleet'), h('button', { id: 'fleet-std', class: 'btn small', disabled: std, onclick: () => { app.ship = null; set({ ships: { ...D.std }, form: 'ring' }); } }, 'Standard fleet')));
}

const most = (f) => Math.max(...Object.values(SHIPS).map(f)), MISS = (K) => (K.asm ? `${K.asm[1]} × ${WEAPONS[K.asm[0]].name}` : 'None');
/** The card on the right: one class of ship, or what the fleet adds up to. */
export function shipCard(app) {
  const id = app.ship; if (!id) return total(app); const K = SHIPS[id], reach = Math.max(K.sreach ?? 0, K.reach ?? 0), jets = K.deck ? flyers(id) : [];
  const fig = [{ n: 'Length', v: `${Math.round(K.L)} m`, k: K.L / most((q) => q.L) }, { n: 'Hits aircraft to', v: reach ? `${(reach / 1000).toFixed(reach < 1e4 ? 1 : 0)} km` : 'Not at all', k: reach / most((q) => q.sreach ?? 0) }, { n: 'Stops missiles', v: K.ciws ? `${K.ciws} ${K.ciws > 1 ? 'mounts' : 'mount'}` : 'No', k: (K.ciws ?? 0) / most((q) => q.ciws ?? 0) }, { n: 'Against ships', v: K.asm ? `${K.asm[1]} missiles` : 'None', k: (K.asm?.[1] ?? 0) / 10 }, { n: 'Toughness', v: num(K.hp), k: K.hp / most((q) => q.hp) }, K.deck ? { n: 'Aircraft types', v: String(jets.length), k: jets.length / 3 } : { n: 'Costs', v: `${K.cost} ${K.cost === 1 ? 'point' : 'points'}`, k: K.cost / 8 }];
  return h('article', { class: 'plate card', 'aria-label': K.name }, h('header', {}, h('div', {}, h('h2', {}, K.name), h('p', {}, `${WHO[K.nation]}, in service ${K.year}`)), h('p', { class: 'role' }, ROLE[K.role])), figs(fig),
    h('figure', { class: 'seaview' }, shipSide(id, { high: Math.max(34, K.L * 0.26) }), h('figcaption', {}, h('b', {}, `${K.L.toFixed(0)} m`), ' long, ', h('b', {}, `${K.W.toFixed(0)} m`), ' wide')),
    h('p', { class: 'about' }, K.text), K.sam || K.asm || K.aa ? h('dl', { class: 'arms' }, K.sam ? [h('dt', {}, 'Against aircraft'), h('dd', {}, `${K.sreach > 2e4 ? 'Long' : K.sreach > 12500 ? 'Medium' : 'Short'}-range missiles, ${K.mag} ready at a time`)] : null, K.aa ? [h('dt', {}, 'Guns'), h('dd', {}, `${GUN[K.aa]}, to ${(K.reach / 1000).toFixed(1)} km`)] : null, K.asm ? [h('dt', {}, 'Against ships'), h('dd', {}, MISS(K))] : null) : null,
    jets.length ? h('section', {}, h('h3', {}, 'Flies from here'), h('div', { class: 'fly' }, jets.map((j) => h('div', {}, plan(j), h('b', {}, nameOf(j, true)), h('span', {}, app.save.owns(j) ? 'In your hangar' : 'On loan'))))) : null);
}
const figs = (l) => h('dl', { class: 'figs' }, l.map((f) => h('div', {}, h('dt', {}, f.n), h('dd', {}, f.v), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round(clamp(f.k) * 100)}%` })))));
function total(app) {
  const n = app.d.nation, F = app.save.fleet(n), all = Object.entries(F.ships).filter(([, c]) => c > 0), sum = (f) => all.reduce((a, [id, c]) => a + (f(SHIPS[id]) ?? 0) * c, f(SHIPS[F.carrier]) ?? 0), far = Math.max(0, ...[F.carrier, ...all.map(([id]) => id)].map((id) => SHIPS[id].sreach ?? 0)), count = all.reduce((a, [, c]) => a + c, 0) + 1, sams = sum((K) => (K.sam ? 1 : 0)), ciws = sum((K) => K.ciws), asm = sum((K) => K.asm?.[1]);
  const weak = !sams ? 'Nothing here can hit an aircraft beyond gun range. Add a destroyer or a cruiser.' : far < 16000 ? 'The missiles of this fleet do not reach far. Aircraft can let go of theirs before anyone can stop them.' : ciws < 6 ? 'Few close-in guns: missiles that slip past the first line will hit.' : asm < 8 ? 'Strong in defence, but with little to throw at other ships. That part is up to you.' : 'A balanced fleet: it can look after itself and hit back.';
  return h('article', { class: 'plate card', 'aria-label': 'The whole fleet' }, h('header', {}, h('div', {}, h('h2', {}, `${count} ${count === 1 ? 'ship' : 'ships'} at sea`), h('p', {}, `${WHO[n]}, led by the ${SHIPS[F.carrier].short}`)), h('p', { class: 'role' }, FORMS[F.form].name)), figs([{ n: 'Hits aircraft to', v: far ? `${(far / 1000).toFixed(0)} km` : 'Guns only', k: far / 30000 }, { n: 'Missile ships', v: String(sams), k: sams / 10 }, { n: 'Close-in guns', v: String(ciws), k: ciws / 16 }, { n: 'Against ships', v: `${asm} missiles`, k: asm / 48 }, { n: 'Toughness', v: num(sum((K) => K.hp)), k: sum((K) => K.hp) / 24000 }, { n: 'Points', v: `${costOf(F.ships)} of ${FLEET_MAX}`, k: costOf(F.ships) / FLEET_MAX }]),
    h('p', { class: 'about' }, weak), h('p', { class: 'about' }, 'Your fleet sails and defends itself. You take off from the carrier, fight, and land on her again to refuel and rearm. The other side brings a fleet of about the same strength.'), h('section', {}, h('h3', {}, 'Used in'), h('p', { class: 'note' }, 'Carrier school, Fleet battle, Fleet defence and Sea strike. Choose one of them in the flight plan.')));
}
