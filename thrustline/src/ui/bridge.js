// The captain's desk in carrier command: who does what, the chart to point at,
// and the ship herself. The same few parts are laid out for every screen.
import { nameOf } from '../data/aircraft.js';
import { $, h, num, show, time } from './dom.js';
import { side } from './plate.js';
import { shipSide } from './fleet.js';
import { BLUE, INK, MAG } from './chart.js';
import { clamp } from '../lib/util.js';

const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], P = 1000, hyp = Math.hypot;
const set = (e, t) => { if (e && e.textContent !== t) e.textContent = t; }, off = (e, v) => { if (e && e.disabled !== v) e.disabled = v; }, hide = (e, v) => { if (e && e.hidden !== v) e.hidden = v; };
const cut = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export class Desk {
  constructor(flight) {
    this.F = flight; this.g = flight.g; this.sel = 0; this.on = false; this.seen = new WeakSet(); this.lines = []; const el = this.g.input?.el, fingers = new Map(); let gap = 0; if (!el) return; // nothing to point at
    el.addEventListener('pointerdown', (e) => { if (!this.live) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; try { el.setPointerCapture(e.pointerId); } catch { /* gone */ } });
    el.addEventListener('pointermove', (e) => { const q = fingers.get(e.pointerId); if (!q || !this.live) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY; if (fingers.size === 1) this.g.bridge.drag(dx, dy); else { const [a, b] = [...fingers.values()], d = hyp(a[0] - b[0], a[1] - b[1]); if (gap > 0) this.g.bridge.pull(gap / Math.max(20, d)); gap = d; } });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, (e) => { fingers.delete(e.pointerId); gap = 0; });
    el.addEventListener('wheel', (e) => { if (this.live) { e.preventDefault(); this.g.bridge.pull(e.deltaY > 0 ? 1.12 : 0.89); } }, { passive: false });
    addEventListener('keydown', (e) => { if (!this.live || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const n = /^Digit(\d)$/.exec(e.code)?.[1], C = this.C; if (e.code === 'Escape') { if (this.big) this.grow(false); else this.F.pause(); } else if (n && +n <= C.flights.length) this.pick(+n - 1); else if (e.code === 'KeyM') this.grow(!this.big); else if (e.code === 'KeyV') this.look(); else return; e.preventDefault(); });
    addEventListener('resize', () => { if (this.on) requestAnimationFrame(() => this.fitView()); });
  }
  get C() { return this.g.battle?.captain; }
  get live() { return this.on && this.F.state === 'fly'; }
  get touchy() { return !!this.g.input.touch?.on; }

  // ---- coming and going ------------------------------------------------------------------------------
  open(first) {
    const I = this.g.input, box = $('bridge'); if (first) { this.sel = 0; this.lines = []; this.aim = null; this.big = false; this.told = 0; } this.on = true; I.on = false; I.down.clear(); I.wantLock = false; I.release(); this.F.touch.show(false); document.body.dataset.bridge = '1'; $('tobridge').hidden = true; box.hidden = false; this.build(); this.fitView(); this.t = this.mt = 0; this.tick(0);
  }
  close() { this.on = false; delete document.body.dataset.bridge; const b = $('bridge'); b.hidden = true; show(b); $('tobridge').hidden = true; }
  /** The captain sits in a cockpit now. */
  flown() { const g = this.g, I = g.input; this.close(); I.on = true; I.hit.clear(); I.wantLock = true; I.seenMouse = false; this.F.touch.show(true); this.F.count(g.player.p.id).sorties++; if (I.last === 'mouse' && !this.touchy) I.grab(); I.el.focus?.(); show($('tobridge'), 'Bridge', h('kbd', {}, this.g.keyName('done'))); g.say(`${this.C.fly.f.name} ${this.C.fly.i + 1}`, `You have control of the ${nameOf(g.player.p.id, true)}`, 2.6); }

  build() {
    const C = this.C, box = $('bridge'), chip = (n, art, name) => h('button', { id: `b-f${n}`, class: 'bu', role: 'radio', 'aria-checked': 'false', onclick: () => this.pick(n) }, art, h('b', {}, name), h('span', {}));
    show(box,
      h('div', { class: 'btop card' }, h('p', { class: 'hull' }, h('b', {}, C.ship.k.short), h('span', { class: 'bar' }, h('i', {})), h('span', { id: 'b-hp' })), h('p', { id: 'b-goal' }), h('p', { id: 'b-time' }), h('button', { id: 'b-view', class: 'btn small', onclick: () => this.look() }, 'View'), h('button', { id: 'b-pause', class: 'btn small', onclick: () => this.F.pause() }, 'Pause')),
      h('div', { class: 'bnews', role: 'status', 'aria-live': 'polite' }),
      h('div', { class: 'bside card' }, h('div', { class: 'bsel', role: 'radiogroup', 'aria-label': 'Who gets the next order' }, C.flights.map((f) => chip(f.n, side(f.id), f.name)), chip(-1, shipSide(C.k), 'The ship')), h('div', { class: 'bact' })),
      h('div', { class: 'bmap card' }, h('p', { class: 'cap' }), h('div', { class: 'sheet2' }, h('canvas', { width: P, height: P, role: 'img', 'aria-label': 'Chart of the fleets. Every order can also be given with the buttons.' }), h('button', { id: 'b-big', class: 'btn small', onclick: () => this.grow(!this.big) }, this.big ? 'Smaller' : 'Larger'))));
    box.classList.toggle('big', !!this.big); const cv = (this.cv = box.querySelector('canvas')); cv.addEventListener('click', (e) => { const r = cv.getBoundingClientRect(); this.tap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, 26 / r.width); }); this.acts();
  }
  /** The buttons for whoever is chosen. */
  acts() {
    const f = this.C.flights[this.sel], b = (id, t, fn, cls = '') => h('button', { id, class: `btn small ${cls}`, onclick: fn }, t), box = $('bridge').querySelector('.bact'), H = this.C;
    if (f) show(box, h('p', { class: 'bwho' }, h('b', {}, `${nameOf(f.id, true)}`), h('span', { id: 'b-ord' })), h('ul', { class: 'pair' }, f.jets.map(() => h('li', {}, h('span', { class: 'bar' }, h('i', {})), h('span', {})))), h('div', { class: 'bkeys' }, H.can(f, 'cap') ? b('b-cap', 'Patrol', () => this.order(f, H.post(f))) : null, H.can(f, 'go') ? b('b-go', 'Intercept', () => { const t = H.threat(); if (t) this.order(f, { k: 'go', t }); }) : null, H.can(f, 'hit') ? b('b-hit', 'Strike', () => { const u = H.prey(); if (u) this.order(f, { k: 'hit', u }); }) : null, b('b-home', 'Come home', () => this.order(f, { k: 'home' })), b('b-watch', 'Watch', () => this.watch(f)), b('b-fly', 'Fly it yourself', () => this.fly(f), 'main')));
    else show(box, h('p', { class: 'bwho' }, h('b', {}, H.ship.k.name), h('span', { id: 'b-ord' })), h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Speed' }, [[0.35, 'Slow'], [0.65, 'Half'], [1, 'Full speed']].map(([v, t]) => h('button', { role: 'radio', 'data-v': v, 'aria-checked': 'false', onclick: () => { H.speed(v); this.tick(1); } }, t))), h('div', { class: 'bkeys' }, b('b-left', 'Turn left', () => this.helm(-1)), b('b-right', 'Turn right', () => this.helm(1)), b('b-fire', 'Fire missiles', () => this.salvo()), b('b-chaff', 'Decoys', () => this.decoys()), b('b-see', 'Watch the ship', () => this.g.bridge.home())));
    for (const e of $('bridge').querySelectorAll('.bu')) e.setAttribute('aria-checked', String(e.id === `b-f${this.sel}`));
  }
  pick(n) { if (this.sel === n) return; this.sel = n; this.acts(); this.tick(1); this.fitView(); }
  grow(v) { this.big = v; $('bridge').classList.toggle('big', v); $('b-big').textContent = v ? 'Smaller' : 'Larger'; this.mt = 0; this.fitView(); }
  look() { this.g.hud.note(this.g.bridge.next()); }
  /** Tells the camera which part of the screen is free. */
  fitView() { const B = this.g.bridge, W = innerWidth, H = innerHeight, s = $('bridge').querySelector('.bside')?.getBoundingClientRect(), m = $('bridge').querySelector('.bmap')?.getBoundingClientRect(), t = $('bridge').querySelector('.btop')?.getBoundingClientRect(); if (!s || !m) return; if (s.width > W * 0.7 || m.width > W * 0.7) { const y = Math.min(s.top, m.top); B.pan = [0, -clamp(1 - (t.bottom + y) / H, 0, 0.8)]; } else B.pan = [-(s.right - (W - m.left)) / W * (this.big ? 0 : 1), 0]; }

  // ---- orders ---------------------------------------------------------------------------------------------
  say(t, bad) { this.g.hud.note(t, bad ? 1 : 0); }
  order(f, o) { const r = this.C.order(f, o); if (r) { this.say(`${f.name}: ${r}`); this.g.sound?.ui('call'); this.told++; } else { this.say(`${f.name} cannot do that`, 1); this.g.sound?.ui('deny'); } this.tick(1); }
  watch(f) { const B = this.g.bridge, l = f.jets.filter((j) => ['up', 'cat'].includes(j.st)), i = l.indexOf(B.jet); if (l.length) B.watch(l[(i + 1) % l.length]); }
  ripe(f) { const B = this.g.bridge, l = f.jets.filter((j) => this.C.mine(j)); return l.includes(B.jet) ? B.jet : l.find((j) => !j.back) ?? l[0]; }
  fly(f) { const j = this.ripe(f); if (j) this.C.take(j); }
  helm(s) { const C = this.C, p = C.ship.pos, a = C.want - s * 0.52; if (!C.course(p.x - Math.sin(a) * 2500, p.z - Math.cos(a) * 2500)) this.shallow(); else { C.sail = null; this.tick(1); } }
  shallow() { this.say('Too shallow there', 1); this.g.sound?.ui('deny'); }
  get mark() { if (this.aim?.dead) this.aim = null; return this.aim ?? this.C.prey(); }
  salvo() { const u = this.mark, n = u ? this.C.fire(u) : 0; if (!n) this.say(u ? 'No ship has a clear shot. Sail closer' : 'Nothing to fire at', 1); this.tick(1); }
  decoys() { const n = this.C.chaff(); if (n > 0) this.say(`${n} ${n === 1 ? 'missile' : 'missiles'} led astray`); else if (n < 0) this.say('Not ready yet', 1); this.tick(1); }

  /** Somebody points at the chart. x, y: 0 to 1, r: how far a finger may miss. */
  tap(x, y, r) {
    const b = this.g.battle, C = this.C, M = this.F.paper(b), X = M.x + (x - 0.5) * M.span, Z = M.z + (y - 0.5) * M.span, R = r * M.span, f = C.flights[this.sel], near = (l) => l.map((q) => [q, hyp(q.pos.x - X, q.pos.z - Z)]).filter((q) => q[1] < R).sort((p, q) => p[1] - q[1])[0]?.[0]; const tr = b.track[0], boat = near(b.fleets[1].ships.filter((u) => !u.dead)), foe = near(b.planes.filter((p) => p.team === 1 && p.alive && !p.out && tr.has(p) && b.time - tr.get(p).t < 5)), own = near(b.planes.filter((p) => p.team === 0 && p.alive && !p.out && p.slot?.jet));
    if (f) { if (foe && C.can(f, 'go')) return this.order(f, { k: 'go', t: foe }); if (boat && C.can(f, 'hit')) return this.order(f, { k: 'hit', u: boat }); if (boat && !foe) return this.say(`${f.name} carries nothing against ships`, 1); if (own && own.slot.jet.f !== f) return this.pick(own.slot.jet.f.n); if (!C.can(f, 'cap')) return this.say(`${f.name} only attacks ships. Point at one`, 1); return this.order(f, { k: 'cap', x: X, z: Z }); }
    if (boat) { this.aim = boat; this.say(`Missiles aimed at the ${boat.k.short}`); return this.tick(1); } if (own) return this.pick(own.slot.jet.f.n); if (!C.course(X, Z)) return this.shallow(); this.say('New course'); this.g.sound?.ui('call'); this.tick(1);
  }

  // ---- words --------------------------------------------------------------------------------------------------
  where(o) { const s = this.C.ship.pos, dx = o.x - s.x, dz = o.z - s.z; return `${this.g.hud.rng(hyp(dx, dz))} ${WAYS[Math.round(((Math.atan2(dx, -dz) * 57.2958 + 360) % 360) / 45) % 8]}`; }
  task(f) { const o = f.order; if (!this.C.alive(f).length) return 'Lost'; return !o ? (f.jets.some((j) => j.st === 'up') ? 'Coming home' : 'No orders') : o.k === 'cap' ? `Patrol, ${this.where(o)}` : o.k === 'hit' ? `Strike on the ${o.u.k.short}` : `After a ${this.g.name(o.t.id)}, ${this.where(o.t.pos)}`; }
  arms(j) { const p = j.s.plane, n = p?.groups?.reduce((a, g) => a + (g.w.kind === 'aam' || g.w.sea ? g.n : 0), 0) ?? 0; return n ? `, ${n} ${n === 1 ? 'missile' : 'missiles'}` : ''; }
  state(j) { const p = j.s.plane, C = this.C; if (j.st === 'lost') return 'Lost'; if (j.st === 'work') return `${j.what}, ${Math.max(1, Math.ceil(j.t))} s`; if (j.st === 'ready') return j.f.order ? (C.held === 'turn' ? 'Waits until the ship sails straight' : 'Next to take off') : j.fit ? `Ready, armed against ${j.fit === 'sea' ? 'ships' : 'aircraft'}` : 'Ready'; if (j.st === 'cat') return 'On the catapult'.replace('catapult', C.ship.D.cats?.length ? 'catapult' : 'take-off run'); if (p.lander) return 'Landing'; if (j.back) return `Coming home, ${this.g.hud.rng(p.pos.distanceTo(C.ship.pos))}`; const m = p.pilot?.mode; return `${m === 'defend' ? 'Under fire' : ['fight', 'gun', 'bvr', 'close', 'pass', 'swing', 'break'].includes(m) ? 'Fighting' : m === 'attack' || m === 'strafe' ? 'Attacking' : j.f.order?.k === 'cap' && hyp(p.pos.x - j.f.order.x, p.pos.z - j.f.order.z) < 7000 ? 'On patrol' : 'On the way'}${this.arms(j)}`; }
  brief(f) { const l = this.C.alive(f); if (!l.length) return 'Lost'; const up = l.filter((j) => j.st === 'up' || j.st === 'cat'), w = l.filter((j) => j.st === 'work'), o = f.order; if (up.length) return o ? { cap: 'Patrol', hit: 'Strike', go: 'Intercept' }[o.k] : 'Coming home'; if (w.length) return `${Math.max(1, Math.ceil(Math.max(...w.map((j) => j.t))))} s`; return o ? 'Launching' : 'Ready'; }

  // ---- all the time ----------------------------------------------------------------------------------------------
  tick(dt) {
    if (this.C && !this.on) hide($('tobridge'), this.touchy || !this.C.fly); if (!this.on || !this.C) return; const g = this.g, b = g.battle, C = this.C, box = $('bridge'); this.news(); if ((this.mt = (this.mt ?? 0) - dt) <= 0) { this.mt = 0.09; this.chart(); } if (dt !== 1 && (this.t = (this.t ?? 0) - dt) > 0) return; this.t = 0.25; const v = clamp(C.ship.hp / C.ship.k.hp), bar = box.querySelector('.hull i'); bar.style.width = `${v * 100}%`; box.querySelector('.hull').classList.toggle('low', v < 0.35); set($('b-hp'), `${Math.ceil(v * 100)}%`); set($('b-goal'), `${b.done} of ${b.need} ${innerWidth < 600 || innerHeight < 521 ? '' : 'ships '}sunk`); set($('b-time'), time(Math.max(0, b.limit - b.time)));
    const chips = box.querySelectorAll('.bu'); C.flights.forEach((f, i) => { const t = this.brief(f), e = chips[i]; set(e.lastChild, t); e.dataset.st = t === 'Lost' ? 'lost' : f.jets.some((j) => j.st === 'up' || j.st === 'cat') ? 'up' : f.order || f.jets.some((j) => j.st === 'work') ? 'busy' : 'ready'; }); set(chips[chips.length - 1].lastChild, C.turning ? 'Turning' : C.ship.halt ? 'Stopped' : `${Math.round(C.ship.now * 1.944)} knots`); chips[chips.length - 1].dataset.st = C.turning ? 'busy' : 'up';
    const f = C.flights[this.sel]; if (f) { set($('b-ord'), this.task(f)); box.querySelectorAll('.pair li').forEach((e, i) => { const j = f.jets[i], p = j.s.plane, k = j.st === 'lost' ? 0 : j.st === 'work' ? 1 - j.t / Math.max(1, j.all) : j.st === 'ready' ? 1 : clamp(p.hp / p.maxHp); e.firstChild.firstChild.style.width = `${k * 100}%`; e.className = j.st === 'work' ? 'work' : k < 0.4 ? 'low' : ''; set(e.lastChild, `${i + 1}. ${this.state(j)}`); }); const up = f.jets.some((j) => j.st === 'up' || j.st === 'cat'), l = C.alive(f).length; off($('b-cap'), !l); off($('b-go'), !l || !C.threat()); off($('b-hit'), !l || !C.prey()); off($('b-home'), !up && !f.order); off($('b-watch'), !up); off($('b-fly'), !this.ripe(f)); }
    else { const u = this.mark, n = C.tubes; set($('b-ord'), C.turning ? 'Turning. Nobody can take off until she sails straight' : C.sail ? `Course set, ${this.where(C.sail)}` : 'Sailing straight on'); for (const e of box.querySelectorAll('.seg button')) e.setAttribute('aria-checked', String(Math.abs(+e.dataset.v - C.pace) < 0.1 || (+e.dataset.v === 1 && C.pace === 1))); set($('b-fire'), n ? `Fire at the ${u?.k.short ?? 'enemy'}: ${n} left` : 'No missiles left'); off($('b-fire'), !n || !u); set($('b-chaff'), `Decoys: ${C.decoys} left`); off($('b-chaff'), C.decoys < 1); }
    const act = this.touchy ? 'Tap' : 'Click'; set(box.querySelector('.cap'), !f ? `${act} the sea to steer the ship there` : !C.alive(f).length ? `${f.name} is lost` : C.can(f, 'cap') && C.can(f, 'hit') ? `${act} a place, a ship or an aircraft for ${f.name}` : C.can(f, 'cap') ? `${act} a place or an aircraft for ${f.name}` : `${act} an enemy ship for ${f.name}`);
  }
  /** Whatever the display would have said in the cockpit comes here. */
  news() {
    const H = this.g.hud, now = H.t, B = H.big; for (const n of H.notes) if (!this.seen.has(n)) { this.seen.add(n); this.lines.push({ t: n.t, bad: n.bad, at: now, till: 7 }); } if (B && !this.seen.has(B) && B.t) { this.seen.add(B); this.lines.push({ t: B.t, sub: B.sub, bad: B.bad, at: now, till: 10 }); } this.lines = this.lines.filter((l) => now - l.at < l.till).slice(-(innerHeight < 520 || innerWidth < 600 ? 2 : 4)); const k = this.lines.map((l) => l.t + l.at).join(); if (k === this.lk) return; this.lk = k; show($('bridge').querySelector('.bnews'), this.lines.map((l) => h('p', { class: l.bad ? 'ill' : '' }, h('b', {}, l.t), l.sub ? ` ${l.sub}` : '')));
  }
  chart() {
    const g = this.g, b = g.battle, C = this.C, w = this.cv.clientWidth || 300, z = clamp(560 / w, 1, 2.1), F = this.F, M = F.paper(b), at = (p) => [((p.x - M.x) / M.span + 0.5) * P, ((p.z - M.z) / M.span + 0.5) * P]; F.sketch(this.cv, z); const x = this.cv.getContext('2d'), k = P / M.span, line = (l, c, wd, dash) => { for (const [col, ww, d] of [['rgba(255,255,255,.8)', wd + 3 * z, []], [c, wd, dash]]) { x.beginPath(); l.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.strokeStyle = col; x.lineWidth = ww; x.setLineDash(d); x.stroke(); x.setLineDash([]); } }, name = (t, X, Y, c, s = 19) => { x.font = `700 ${s * z}px "Barlow Condensed",sans-serif`; X = clamp(X, 40 * z, P - 40 * z); x.lineWidth = 5 * z; x.strokeStyle = 'rgba(255,255,255,.92)'; x.strokeText(t, X, Y); x.fillStyle = c; x.fillText(t, X, Y); };
    const ship = at(C.ship.pos); if (C.sail) line([ship, at(C.sail)], BLUE, 2.4 * z, [4 * z, 6 * z]); if (this.sel < 0) { x.beginPath(); x.arc(...ship, 41000 * k, 0, 7); x.strokeStyle = BLUE; x.lineWidth = 1.6 * z; x.setLineDash([8 * z, 7 * z]); x.stroke(); x.setLineDash([]); const u = this.mark; if (u && C.tubes) this.ring(x, at(u.pos), 27 * z, MAG, 3 * z); }
    const put = [], free = (X, Y, w) => { while (put.some((q) => Math.abs(q[0] - X) < w * z && Math.abs(q[1] - Y) < 18 * z)) Y += 18 * z; put.push([X, Y]); return Y; }; for (const f of C.flights) { const o = f.order, me = f.n === this.sel, l = f.jets.filter((j) => j.st === 'up').map((j) => at(j.s.plane.pos)); const from = l[0] ?? ship; if (o && (me || l.length)) { const to = at(o.k === 'cap' ? o : (o.u ?? o.t).pos); line([from, to], me ? INK : 'rgba(30,90,156,.7)', (me ? 3 : 1.8) * z, [9 * z, 6 * z]); if (o.k === 'cap') { x.beginPath(); x.arc(...to, 4200 * k, 0, 7); x.fillStyle = me ? 'rgba(255,233,143,.55)' : 'rgba(30,90,156,.12)'; x.fill(); x.strokeStyle = me ? INK : BLUE; x.lineWidth = 1.8 * z; x.stroke(); } else this.ring(x, to, 21 * z, me ? INK : BLUE, 2.4 * z); } if (me) for (const q of l) this.ring(x, q, 15 * z, INK, 2 * z); if (l.length) name(f.name, l[0][0], free(l[0][0], l[0][1] - 24 * z, 66), me ? INK : BLUE); }
    if (w > 420) for (const u of b.goal) if (!u.dead) { const [X, Y] = at(u.pos); name(u.k.short, X, free(X, Y + 30 * z, 95), INK, 16); }
  }
  ring(x, [X, Y], r, c, w) { for (const [col, ww] of [['rgba(255,255,255,.85)', w + 3], [c, w]]) { x.beginPath(); x.arc(X, Y, r, 0, 7); x.strokeStyle = col; x.lineWidth = ww; x.stroke(); } }
}
/** What the report says about a battle led from the bridge. */
export const tally = (C) => { const L = C.log, n = (v, a, b) => `${num(v)} ${v === 1 ? a : b}`; return `${cut(n(L.up, 'take-off', 'take-offs'))} and ${n(L.home, 'landing', 'landings')}. Your wing shot down ${n(L.down, 'aircraft', 'aircraft')}, sank ${n(L.sunk, 'ship', 'ships')} and lost ${n(L.lost, 'aircraft', 'aircraft')}.`; };
