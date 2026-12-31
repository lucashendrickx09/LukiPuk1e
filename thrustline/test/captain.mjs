// Carrier command without a browser: part of npm test
import { AIRCRAFT } from '../src/data/aircraft.js';
import { FLEETS, SHIPS, carrierFor } from '../src/data/ships.js';
import { WEAPONS } from '../src/data/weapons.js';
import { DT, MODES } from '../src/sim/battle.js';
import { FITS, SIZE, WINGS, flagOf } from '../src/sim/captain.js';
import { start } from '../dev/captain.mjs';
import { count } from './kit.mjs';
import { page } from './dom.mjs';
import { wrapPi } from '../src/lib/util.js';

const { ok, part, end } = count('captain'), go = (b, t, f) => { const T = b.time + t; while (b.time < T && !b.over) { b.step(DT); if (f?.()) return true; } return false; };

part('What sails');
for (const n in FLEETS) for (const c of FLEETS[n].carriers) {
  ok(`${c} has a wing`, WINGS[c]?.length >= 4 && SIZE[c] > 0); ok(`${c}: everybody fits the deck`, WINGS[c].every((id) => AIRCRAFT[id].cv && carrierFor(AIRCRAFT[id], c) === c || AIRCRAFT[id].vtol)); ok(`${c}: somebody can fight, somebody can sink ships`, WINGS[c].some((id) => FITS[id].air !== undefined) && WINGS[c].some((id) => FITS[id].sea !== undefined)); ok(`${c} is the one that sails when chosen`, flagOf(n, { carrier: c }) === c);
}
for (const [id, f] of Object.entries(FITS)) { ok(`${id}: weapons against ships are`, f.sea === undefined || AIRCRAFT[id].loads[f.sea].it.some(([w]) => WEAPONS[w].sea)); ok(`${id}: weapons against aircraft are`, f.air === undefined || AIRCRAFT[id].loads[f.air].it.some(([w]) => WEAPONS[w].kind === 'aam')); ok(`${id}: nothing nuclear`, Object.values(f).every((l) => !AIRCRAFT[id].loads[l].it.some(([w]) => WEAPONS[w].kt))); }
ok('the mode is on the list', MODES.command.naval && MODES.command.captain);

part('The start');
const b = start({ seed: 2 }), C = b.captain, news = []; b.on((e, d) => news.push([e, d]));
ok('nobody sits in a cockpit', !b.planes.some((p) => p.player) && b.me === C.seat && C.seat.out); ok('own aircraft are all on board', C.flights.every((f) => f.jets.length === 2 && f.jets.every((j) => j.st === 'ready')) && !b.planes.some((p) => p.team === 0)); ok('names differ', new Set(C.flights.map((f) => f.name)).size === C.flights.length); ok('four ships are marked', b.goal.length === 4 && b.goal.every((u) => u.team === 1 && u.goal)); ok('the flight does not end by itself', !go(b, 3, () => b.over));

part('Steering');
const s0 = C.ship.ry, gap = b.fleets[0].ships.map((u) => u.pos.distanceTo(C.ship.pos)), a = C.want + 0.6, at = C.ship.pos.clone(); ok('open water ahead can be steered to', C.course(at.x - Math.sin(a) * 2000, at.z - Math.cos(a) * 2000)); ok('she turns', C.turning); C.order(C.flights[0], { k: 'cap', x: at.x, z: at.z + 9000 }); go(b, 6); ok('nobody takes off while she turns', C.flights[0].jets.every((j) => j.st === 'ready') && C.held === 'turn'); go(b, 28); ok('she has come round', !C.turning && Math.abs(C.ship.ry - s0) > 0.4); ok('the fleet turned with her', b.fleets[0].ships.every((u) => u.dead || Math.abs(u.ry - C.ship.ry) < 0.01)); ok('and keeps its places', b.fleets[0].ships.every((u, i) => Math.abs(u.pos.distanceTo(C.ship.pos) - gap[i]) < 700), b.fleets[0].ships.map((u, i) => Math.round(u.pos.distanceTo(C.ship.pos) - gap[i])).join());
{ const T = b.terrain; let land = null; for (let r = 2000; r < 30000 && !land; r += 1000) for (let k = 0; k < 24 && !land; k++) { const x = C.ship.pos.x + Math.cos(k / 24 * 6.283) * r, z = C.ship.pos.z + Math.sin(k / 24 * 6.283) * r; if (T.base(x, z) > 10 && r < 2500) land = [x, z]; } const w = C.want; if (land) ok('land is refused', !C.course(...land) && C.want === w); }

part('Orders');
const f = C.flights[0]; ok('both take off', go(b, 40, () => f.jets.every((j) => j.st === 'up'))); ok('the Tomcat takes no order against ships', C.order(f, { k: 'hit', u: b.goal[0] }) === null && f.order.k === 'cap'); go(b, 45); ok('they stay where they were sent', f.jets.every((j) => j.back || Math.hypot(j.s.plane.pos.x - f.order.x, j.s.plane.pos.z - f.order.z) < 16000));
const g = C.flights[1]; ok('new weapons take time', C.order(g, { k: 'hit', u: b.goal[0] }) === 'changing weapons, then off' && g.jets.every((j) => j.st === 'work')); ok('then they are off, with missiles against ships', go(b, 60, () => g.jets.every((j) => j.st === 'up' || j.st === 'lost')) && g.jets.some((j) => j.s.plane.groups.some((q) => q.w.sea)));
ok('called home, they come home', C.order(f, { k: 'home' }) && f.order === null && f.jets.every((j) => j.st !== 'up' || j.back)); ok('and land', go(b, 330, () => f.jets.every((j) => j.st !== 'up')), f.jets.map((j) => `${j.st} ${j.s.plane.lander?.phase}`).join()); ok('landings are counted', C.log.home + C.log.lost >= 2, JSON.stringify(C.log)); ok('the crew works on them', f.jets.some((j) => ['work', 'ready'].includes(j.st)));

part('In the cockpit');
{ const B = start({ seed: 5 }), K = B.captain, q = K.flights[0], seen = []; B.on((e, d) => { if (e === 'takeover' || e === 'bridge') seen.push(e); }); K.order(q, K.post(q)); go(B, 60, () => q.jets.every((j) => j.st === 'up')); go(B, 14); K.earn(50, 'Test'); const j = q.jets[0], p = K.take(j); ok('the captain takes over', p && B.me === j.s && p.player && !p.pilot && K.fly === j && B.me.score >= 50); ok('one at a time', !K.mine(q.jets[1])); B.control = (r) => { r.f.ctl.thr = 0.8; r.f.ctl.pitch = 0.05; }; go(B, 3); K.leave(); ok('and hands back', B.me === K.seat && !p.player && !!p.pilot && !K.fly && K.seat.score >= 50); go(B, 8); ok('the pilot flies on', p.alive && j.st === 'up' && p.pos.y > 200); ok('the page is told', seen.join() === 'takeover,bridge'); K.take(j); p.hp = 0; B.kill?.(p, null, 'fire'); p.alive = false; go(B, 12); ok('shot down, back on the bridge', !K.fly && B.me === K.seat && !B.over); ok('and a new aircraft comes up', j.st === 'work' || j.st === 'ready', j.st); }

part('Ships’ weapons');
{ const n = C.decoys; ok('decoys are used up', C.chaff() >= 0 && C.decoys === n - 1); ok('not twice at once', C.chaff() === -1 && C.decoys === n - 1); const t = C.tubes, u = b.fleets[1].ships.find((q) => !q.dead); const far = C.fire(u); ok('missiles go only where they can get to', far === 0 || C.reaches(b.fleets[0].ships.find((q) => q.volley), u)); ok('and are counted', C.tubes <= t); }

part('The desk');
page(['bridge', 'tobridge', 'chart']); globalThis.Path2D = class {}; const { Desk, tally } = await import('../src/ui/bridge.js');
{ const B = start({ seed: 9 }), K = B.captain, notes = [], hud = { t: 0, notes, big: null, note: (t, bad) => notes.push({ t, bad }), rng: (d) => `${Math.round(d / 1000)} km` }, g = { battle: B, hud, still: true, input: { touch: null, down: new Set(), hit: new Set(), release() {} }, bridge: { pan: [0, 0], jet: null, next: () => 'View', home() {}, watch(j) { this.jet = j; return true; }, get on() { return !K.fly; } }, name: (i) => i, keyName: (a) => a, sound: null, player: {} }, paused = [], F = { g, state: 'fly', touch: { show() {} }, pause: () => paused.push(1), paper: (q) => ({ im: null, span: 66000, x: q.mid.x, z: q.mid.z }), sketch() {} }, D = new Desk(F), el = (id) => document.getElementById(id), box = el('bridge'); D.open(true); const step = (t) => { go(B, t); hud.t += t; D.t = D.mt = 0; D.tick(0.1); };
  step(0.5); ok('a button for every flight and the ship', box.querySelectorAll('.bu').length === K.flights.length + 1); ok('nobody up: nothing to watch or fly', el('b-watch').disabled && el('b-fly').disabled && el('b-home').disabled); ok('the Tomcats have no strike button', !el('b-hit') && !!el('b-cap')); el('b-cap').click(); ok('Patrol gives the order', K.flights[0].order?.k === 'cap'); step(12); ok('now it can be flown', !el('b-fly').disabled, D.state(K.flights[0].jets[0])); el('b-watch').click(); ok('and watched', g.bridge.jet?.f === K.flights[0]);
  el('b-f2').click(); ok('another flight, other buttons', D.sel === 2 && el('b-hit') && el('b-f2').getAttribute('aria-checked') === 'true'); el('b-hit').click(); ok('Strike picks a marked ship', K.flights[2].order?.u?.goal); el('b-f-1').click(); const w0 = K.want; el('b-left').click(); ok('Turn left turns left', wrapPi(K.want - w0) > 0.3, [w0, K.want]); el('b-right').click(); el('b-right').click(); ok('Turn right turns right', wrapPi(K.want - w0) < -0.3, [w0, K.want]); el('b-chaff').click(); ok('decoys go off', K.decoys === 2); const seg = box.querySelectorAll('.seg button'); seg[0].click(); ok('slow', K.pace < 0.5); seg[2].click(); ok('and full speed', K.pace === 1);
  const at = (p) => [(p.x - B.mid.x) / 66000 + 0.5, (p.z - B.mid.z) / 66000 + 0.5]; D.pick(1); D.tap(...at(B.goal[1].pos), 0.004); ok('pointing at a ship orders a strike', K.flights[1].order?.k === 'hit'); D.tap(...at({ x: K.ship.pos.x + 3000, z: K.ship.pos.z + 9000 }), 0.01); ok('pointing at the sea orders a patrol', K.flights[1].order.k === 'cap' && Math.abs(K.flights[1].order.z - K.ship.pos.z - 9000) < 60); D.pick(-1); D.tap(...at(B.goal[2].pos), 0.004); ok('with the ship chosen it aims the missiles', B.goal.includes(D.mark)); step(30); hud.note('Ridge is taking off'); step(0.2); ok('news is shown', D.lines.length > 0 && box.querySelector('.bnews').kids.length > 0); for (let i = 0; i < 8; i++) { step(6); for (const f of K.flights) for (const j of f.jets) { const t = D.state(j); if (!t || /undefined|NaN/.test(t)) ok('every state has words', false, t); } if (/undefined|NaN/.test(box.words)) ok('no gaps in the words', false, box.words); } el('b-pause').click(); ok('Pause pauses', paused.length === 1); D.close(); ok('and it goes away', box.hidden && !D.on); ok('the report has words', /take-off/.test(tally(K)) && !/undefined|NaN/.test(tally(K)), tally(K)); }

part('How it ends');
{ const B = start({ seed: 3 }); for (const u of B.goal) { u.hp = 0; u.dead = true; B.done++; } go(B, 8); ok('all marked ships sunk: won', B.over?.win === 0); }
{ const B = start({ seed: 3 }); B.fleets[0].flag.dead = true; go(B, 8); ok('own carrier sunk: lost', B.over?.win === 1); }
{ const B = start({ seed: 3 }); B.limit = 5; go(B, 8); ok('time up without a result: a draw', B.over?.win === -1); }
end();
