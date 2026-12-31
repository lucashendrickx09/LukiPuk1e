// What a mission of the campaign shows while it is flown: the goal and how far it has
// got, the extra goals, markers and gates in the world, signal smoke, the camera, and
// who says what. The mission itself is in sim/mission.js; nothing in here decides anything.
import * as THREE from 'three';
import { nameOf } from '../data/aircraft.js';
import { passing } from '../sim/approach.js';
import { EXTRAS } from '../sim/mission.js';
import { voice } from '../camp/people.js';
import { TAU, clamp, smooth } from '../lib/util.js';

const _a = new THREE.Vector3(), G = '#b4ffc4', W = '#f3fff6', R = '#ff6a4d', B = '#8fd0ff', Y = '#ffd36b', GOLD = '#ffb02e', PALE = '#d8f0ff', DIM = 'rgba(180,255,196,.6)', LAB = '"Barlow Condensed",sans-serif', NUM = '"B612 Mono",monospace';
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, up = (s) => !!s.plane?.alive && !s.plane.out;
/** What to do about each kind of goal, in a few words. k: a key or a button by its name */
const HOW = {
  down: (g, k) => (g.g.player.as.H.chase ? `Fly at the red marks. ${k('chase')} to stay behind one` : 'Fly at the red marks and get behind one'), ace: (g, k) => (g.g.player.as.H.chase ? `${k('chase')} to stay behind the ${nameOf(g.M.cur.a.id, g.g.battle.naval)}` : `Get behind the ${nameOf(g.M.cur.a.id, g.g.battle.naval)} and stay there`), escort: () => 'Stay near them and shoot at whoever comes close', hold: () => 'Shoot down everybody who comes for it', photo: () => 'Fly low and straight over each yellow ring', find: () => 'Fly low past the orange smoke', run: () => 'Stay low and fly through the green frames', dash: () => 'Fly to the yellow mark, or shoot down everybody behind you',
  hit: (g, k) => (/bomb|gbu/.test(g.g.player.p?.arms?.w.kind) ? `Fly to the yellow mark. ${k('sight')} to see where your bombs will fall` : `Point at a yellow mark. ${k('fire')} to fire`), sink: () => 'Point at the ship and fire from far away, two at a time', guard: () => 'Shoot down the ones with the big missiles first', land: (g, k) => (g.g.battle.naval && !g.g.player.help ? 'Fly to the carrier, wheels and hook down, and catch a wire' : g.g.battle.naval ? `Fly to the carrier. ${k('auto')} and the jet lands by itself` : 'Fly to the airfield and touch down on the runway'),
};
/** Goals that keep this in sight until something has been done about them. */
const LONG = ['photo', 'find', 'run', 'hit', 'sink', 'land'];
/** Every way of saying where something is: a unit, a site, or a bare point. */
const spot = (m) => m.pos.pos ?? m.pos;

export class Goals {
  constructor(g) { this.g = g; this.fires = new Map(); this.reset(); }
  reset() { Object.assign(this, { words: [], v: null, tick: 0, was: null, taking: null, dark: 0, shot: null, flash: 0, rows: new Map(), hurt: 1, how: '' }); this.fires.clear(); }
  get M() { return this.g.battle?.mission ?? null; }

  /** The first words, once everything is loaded. */
  begin() { const S = this.M?.spec; if (!S) return; this.v = this.M.view(); this.g.say(S.title ?? S.n ?? '', S.covert ? 'Follow the route and stay out of the circles on your scope' : '', 2.7); }
  get pad() { const I = this.g.input; return I.last === 'pad' && !!I.pad; }
  /** What to do now, with the key or button that belongs to it. */
  advice(k) { const on = this.g.input.touch?.on, pad = this.pad, key = (a) => (on ? { chase: 'Tap Chase', sight: 'Tap Bombs', fire: `Tap ${{ bomb: 'Bomb', gbu: 'Bomb', rocket: 'Rockets' }[this.g.player.p?.arms?.w.kind] ?? 'Missile'}`, auto: 'Tap Land it' }[a] : pad ? { chase: 'Hold A', sight: 'Tap Y', fire: 'Press the left shoulder button', auto: `Press ${this.g.keyName(a)}` }[a] : `${a === 'chase' ? 'Hold' : 'Press'} ${this.g.keyName(a)}`); return HOW[k]?.(this, key) ?? ''; }
  /** The name behind a voice; 'wing' is whoever of the wing is still there. */
  who(k) { return k === 'wing' ? this.g.battle.slots.find((s) => s.wing && s.mate && up(s))?.name : voice(k); }

  hear(e, d) {
    const M = this.M, g = this.g, H = g.hud, S = g.sound; if (!M) return;
    if (e === 'radio') { const who = this.who(d.who); if (who) g.extras.tell(who, d.t, { foe: d.foe, rank: 3, loud: true, must: true }); }
    else if (e === 'step') { this.how = this.advice(d.s.k); this.words = [[d.s.t, M.cur?.way ? passing(M.cur.way, g.focus?.pos ?? g.battle.homeOf(0)) : this.how, 4]]; this.flash = 1; this.was = null; this.hurt = 1; }
    else if (e === 'stepdone') { this.was = d.s.t; S?.ui('done'); }
    else if (e === 'won') { this.words.length = 0; g.say('Mission complete', d.stay ? `Land at home for the extra goal, or ${g.input.touch?.on ? 'end it here' : `${this.pad ? 'hold D-pad down' : `press ${g.keyName('done')}`} to end it here`}` : '', 5); S?.music?.sting('win'); }
    else if (e === 'lost') { this.words.length = 0; this.taking = null; g.say('Mission failed', d.why, 5, true); S?.music?.sting('lose'); }
    else if (e === 'extra') { H.note(`${d.ok ? 'Extra goal reached' : 'Extra goal lost'}: ${d.n.charAt(0).toLowerCase()}${d.n.slice(1)}`, d.ok ? 0 : 1); S?.ui(d.ok ? 'support' : 'deny'); }
    else if (e === 'photo') { this.shot = { at: H.t, n: d.n, of: d.of }; S?.ui('shutter'); H.note(`${d.q.n}: ${d.n < d.of ? `got it, ${d.of - d.n} to go` : 'got it, and that was the last one'}`); }
    else if (e === 'found') { if (d.ok) S?.ui('done'); else { H.note('Only a smoke pot. Try the next one', 1); S?.ui('deny'); } }
    else if (e === 'gate') { if (d.ok) S?.ui('gate'); else { H.note(d.low ? 'Beside the gate' : 'Too high for that gate', 1); S?.ui('deny'); } }
    else if (e === 'takeover') { this.dark = 1; g.say(`You are ${d.from} now`, nameOf(d.s.id, g.battle.naval), 2.6); S?.ui('call'); }
    else if (e === 'loot') { const q = d.o, c = `${q.cash.toLocaleString('en-US')} cr`; if (d.what === 'here') { H.note(`Extra target: ${q.n.charAt(0).toLowerCase()}${q.n.slice(1)}, worth ${c}`); S?.ui('support'); } else if (d.what === 'got') { H.points.push({ why: q.n, pts: 0, cash: c, at: H.t }); S?.ui('feat'); } else if (M.phase === 'on') H.note(`${q.n} got away`, 1); }
    else if (e === 'retire') g.extras.talk(d.s.name, 'retire', { rank: 2 });
    else if (e === 'escaped') { if (d.s.mate) H.note(`${d.s.name} is safely home`); else if (d.s.goalOf && d.s.run?.flee && !d.s.left) H.note('One of them got away', 1); }
    else if (e === 'kill' && d.p.slot?.vip && !d.p.slot.run?.home) H.note(`${d.p.name} is down`, 1);
  }

  /** Goes on in a wingman's aircraft: the picture goes dark, and comes back from another seat. */
  take(s) { if (s && !this.taking && this.M?.phase === 'on') this.taking = { s, t: 0 }; }
  update(dt) {
    const M = this.M, g = this.g, H = g.hud, me = g.battle?.me; if (!M) { this.dark = 0; return; } if ((this.tick -= dt) <= 0) { this.tick = 0.1; this.v = M.view(); } this.flash = Math.max(0, this.flash - dt * 0.8); const f = this.v?.boss; if (f) this.hurt = Math.max(f.v, Math.min(this.hurt, 1) - dt * 0.22);
    if (this.words.length && (!H.big || H.t - H.big.at > H.big.time)) { const [t, sub, time] = this.words.shift(); g.say(t, sub, time); g.sound?.ui('goal'); }
    const T = this.taking; if (T) { T.t += dt; this.dark = smooth(0, 0.28, T.t); if (T.t > 0.34) { this.taking = null; if (!M.takeOver(T.s)) M.takeOver(M.heirs()[0]); } } else { this.dark = Math.max(0, this.dark - dt * 1.5); if (me?.out && me.ready && (M.askT ?? 0) > 5.5) this.take(M.heirs()[0]); }
    this.smoke();
  }
  /** Orange signal smoke over the places somebody may be waiting at. */
  smoke() { const want = this.M.smoke ?? [], fx = this.g.world.fx; for (const q of want) if (!this.fires.has(q.x)) this.fires.set(q.x, fx.fire({ x: q.x, y: q.y, z: q.z }, 27, 1e9, { smokeOnly: true, col: [1, 0.36, 0.05] })); for (const [x, f] of this.fires) if (!want.some((q) => q.x === x)) { f.t = Math.min(f.t, 3); this.fires.delete(x); } }

  // ---- drawn over the picture ---------------------------------------------------------------------------
  draw(H, b, p, live) { const M = this.M, v = this.v; if (!M || !v) return; if (live) { if (v.gates) this.gates(H, v, b, M); this.marks(H, v, b, p, M); this.lure(H, p, M); if (v.hint) H.text(v.hint === 'Lower' ? 'Too high: go lower' : v.hint, H.w / 2, H.h * 0.66, { c: H.t % 0.6 < 0.36 ? Y : W, s: 17, a: 'center', f: LAB, w: 700 }); } if (this.g.input.touch?.on || H.small) this.brief(H, M, v); else { this.foot = 24 * H.s + (this.g.safeTop ?? 0); if (!this.g.extras.open) this.panel(H, M, v); } if (v.boss) this.foe(H, v.boss); if (live) this.g.skip?.draw(H); this.finder(H, v, p, live); }

  /** Breaks a line of text to a width. */
  wrap(H, t, w, sz, wt = 700) { const key = `${t}|${w | 0}|${sz}`; let r = this.rows.get(key); if (r) return r; const k = H.x; k.font = `${wt} ${sz * H.s}px ${LAB}`; r = []; let q = ''; for (const x of t.split(' ')) { const n = q ? `${q} ${x}` : x; if (q && k.measureText(n).width > w) { r.push(q); q = x; } else q = n; } if (q) r.push(q); if (this.rows.size > 60) this.rows.clear(); this.rows.set(key, r); return r; }
  bar(H, x, y, w, v, c) { const k = H.x, s = H.s; k.fillStyle = 'rgba(4,12,16,.55)'; k.fillRect(x, y - 3.5 * s, w, 7 * s); k.fillStyle = v < 0.35 ? R : c; k.fillRect(x, y - 3.5 * s, w * clamp(v), 7 * s); }
  tick2(H, x, y, ok) { const s = H.s; if (ok === true) H.line([x - 4 * s, y, x - 1 * s, y + 3.5 * s, x + 5 * s, y - 4.5 * s], G, 2.2); else if (ok === false) { H.line([x - 3.5 * s, y - 3.5 * s, x + 3.5 * s, y + 3.5 * s], R, 2); H.line([x - 3.5 * s, y + 3.5 * s, x + 3.5 * s, y - 3.5 * s], R, 2); } else H.ring(x, y, 3.6 * s, DIM, 1.6); }
  /** Whoever has a name gets a wide bar at the top, with notches where they have something in store. */
  foe(H, f) {
    const k = H.x, s = H.s, tc = this.g.input.touch?.on, tall = H.tall && tc, small = tc || H.small, cx = tall ? (H.w - 118) / 2 : H.w / 2, w = small ? Math.min(tall ? H.w - 150 : H.w * 0.36, 280 * s) : Math.min(380 * s, H.w * 0.36), x = cx - w / 2, y = this.foot, z = y + (small ? 13 : 17) * s, h = (small ? 7 : 9) * s; H.text(f.n, x, y, { c: GOLD, s: small ? 14.5 : 18, f: LAB, w: 700 }); H.text(nameOf(f.id, this.g.battle.naval), x + w, y, { c: W, s: small ? 12.5 : 14, a: 'right', f: LAB, w: 500 });
    k.fillStyle = 'rgba(4,12,16,.62)'; k.fillRect(x - 1.5 * s, z - 1.5 * s, w + 3 * s, h + 3 * s); k.fillStyle = 'rgba(243,255,246,.85)'; k.fillRect(x, z, w * clamp(this.hurt), h); k.fillStyle = GOLD; k.fillRect(x, z, w * clamp(f.v), h); k.fillStyle = 'rgba(4,12,16,.9)'; for (const m of f.at ?? []) k.fillRect(x + w * m - 1.2 * s, z - 1.5 * s, 2.4 * s, h + 3 * s);
  }
  /** Something on the side: what it is and what it pays, over the thing itself or at the edge. */
  lure(H, p, M) {
    const L = M.prize, q = L?.pos; if (!q) return; const s = H.s, o = (this.o4 ??= {}), d = q.distanceTo(p.pos), pay = `${L.o.cash.toLocaleString('en-US')} cr`; if (L.u && d > 16000) return; H.pr(_a.set(q.x, q.y + (L.u ? 20 : 0), q.z), o); if (!o.in) { H.edge(o, W, `${L.o.n} ${H.rng(d)}`, 1.5); return; } const y = o.y - (clamp((900 / d) * 9, 7, 26) + 15) * s;
    const [X, Y1] = H.spot(o.x, y - 7 * s, 2 * o.y - y + 9 * s, Math.max(84, L.o.n.length * 7.4) * s, 32 * s, true); H.text(L.o.n, X, Y1 - 8 * s, { c: W, s: 14, a: 'center', f: LAB, w: 700 }); H.text(pay, X, Y1 + 7 * s, { c: Y, s: 13.5, a: 'center', f: LAB, w: 700 });
  }
  /** What there is to say about the goal in one line of figures. */
  count(v) { const l = []; if (v.n !== undefined && v.of > 1) l.push(`${v.n} of ${v.of}`); if (v.note) l.push(v.note); if (v.far != null) l.push(`${this.g.hud.rng(v.far)} to go`); if (v.sub) l.push(v.sub); return l; }

  /** The slip of paper at the upper left: the goal, then the two extra goals. */
  panel(H, M, v) {
    const k = H.x, s = H.s, x = 20 * s, y0 = 38 * s, w = 286 * s, L = x + 14 * s, rows = [], add = (h, f) => rows.push([h * s, f]), done = !v.title && this.was, t = v.title || this.was || '', c = v.good || done ? G : v.bad ? R : W, l = this.wrap(H, t, w - (M.list?.length > 1 ? 62 : 28) * s, 17.5); if (!t) return;
    l.forEach((q, i) => add(i ? 19 : 22, (y) => { H.text(q, L, y, { c, s: 17.5, f: LAB, w: 700 }); if (!i && done) this.tick2(H, x + w - 18 * s, y, true); else if (!i && M.cur && M.list.length > 1) H.text(`${M.i + 1}/${M.list.length}`, x + w - 12 * s, y, { c: DIM, s: 12, a: 'right' }); }));
    if (this.how && M.cur && !v.n && v.title && LONG.includes(M.cur.s.k)) this.wrap(H, this.how, w - 28 * s, 14, 500).forEach((q) => add(17, (y) => H.text(q, L, y, { c: 'rgba(243,255,246,.82)', s: 14, f: LAB, w: 500 })));
    const n = this.count(v); if (n.length) add(19, (y) => { H.text(n[0], L, y, { c: Y, s: 14.5, f: LAB, w: 700 }); if (n[1]) { k.font = `700 ${14.5 * s}px ${LAB}`; H.text(n.slice(1).join('   '), L + k.measureText(n[0]).width + 12 * s, y, { c: DIM, s: 13.5, f: LAB, w: 500 }); } });
    if (v.bar) add(19, (y) => { const [f, nm] = v.bar; H.text(nm, L, y, { c: v.bar[2] || M.cur?.vip ? B : '#ffb02e', s: 13.5, f: LAB, w: 700 }); k.font = `700 ${13.5 * s}px ${LAB}`; const a = Math.min(k.measureText(nm).width + 10 * s, w * 0.6); this.bar(H, L + a, y, x + w - 12 * s - L - a, f, v.bar[2] || M.cur?.vip ? B : '#ffb02e'); });
    if (v.alarm) add(19, (y) => H.text(v.alarm, L, y, { c: H.t % 0.4 < 0.2 ? W : R, s: 14.5, f: LAB, w: 700 })); if (v.limit != null) add(19, (y) => H.text(`${clock(v.limit)} left`, L, y, { c: v.limit < 25 ? (H.t % 0.6 < 0.3 ? W : R) : W, s: 14.5, f: LAB, w: 700 })); else if (v.left != null) add(19, (y) => H.text(`Hold out for ${clock(v.left)}`, L, y, { c: W, s: 14.5, f: LAB, w: 700 }));
    if (!v.bad) { add(9, null); for (const e of M.extra) add(17.5, (y) => { const E = EXTRAS[e.k], of = E.of?.(M, e); this.tick2(H, L + 4 * s, y, e.ok); H.text(E.n(e), L + 16 * s, y, { c: e.ok === false ? 'rgba(243,255,246,.42)' : e.ok ? G : W, s: 13.5, f: LAB, w: 500 }); if (of && e.ok === null) H.text(`${of[0]}/${of[1]}`, x + w - 12 * s, y, { c: DIM, s: 11.5, a: 'right' }); }); }
    if (v.good && M.stays()) add(20, (y) => H.text(this.pad ? 'Hold D-pad down to end the mission here' : `${this.g.keyName('done')} ends the mission here`, L, y, { c: Y, s: 13.5, f: LAB, w: 700 }));
    const h = rows.reduce((a, r) => a + r[0], 0) + 12 * s; k.fillStyle = 'rgba(4,12,16,.44)'; k.fillRect(x, y0, w, h); k.fillStyle = this.flash > 0 ? `rgba(255,255,255,${0.5 + this.flash * 0.5})` : v.good ? G : v.bad ? R : Y; k.fillRect(x, y0, (2.5 + this.flash * 5) * s, h); let y = y0 + 6 * s; for (const [r, f] of rows) { f?.(y + r / 2); y += r; } this.low = y0 + h;
  }
  /** The same in two or three lines at the top, for small screens. */
  brief(H, M, v) {
    const s = H.s, tall = H.tall && this.g.input.touch?.on, cx = tall ? (H.w - 118) / 2 : H.w / 2, w = tall ? H.w - 134 : Math.min(H.w * 0.5, 420 * s), t = v.title || this.was || ''; let y = 18 * s + (this.g.safeTop ?? 0); this.foot = y; if (!t) return; for (const q of this.wrap(H, t, w, 16)) { H.text(q, cx, y, { c: v.good || !v.title ? G : v.bad ? R : W, s: 16, a: 'center', f: LAB, w: 700 }); y += 16 * s; }
    const n = this.count(v); if (v.alarm) n.unshift(v.alarm); if (v.limit != null) n.push(`${clock(v.limit)} left`); else if (v.left != null) n.push(`hold out ${clock(v.left)}`); if (n.length) { H.text(n.join('   '), cx, y, { c: v.alarm || (v.limit != null && v.limit < 25) ? R : Y, s: 14, a: 'center', f: LAB, w: 700 }); y += 14 * s; } if (v.bar) { const c = v.bar[2] || M.cur?.vip ? B : '#ffb02e'; this.bar(H, cx - 55 * s, y, 110 * s, v.bar[0], c); H.text(v.bar[1], cx, y + 13 * s, { c, s: 12, a: 'center', f: LAB, w: 500 }); y += 26 * s; } this.foot = y + 4 * s;
  }

  /** Where to go, what to look after, and arrows to whatever is out of sight. */
  marks(H, v, b, p, M) {
    const s = H.s, o = (this.o ??= {}), c = M.cur, away = (q) => Math.hypot(q.x - p.pos.x, q.z - p.pos.z); let near = null, nd = 1e12; for (const m of v.marks) if (m.go && away(spot(m)) < nd) { nd = away(spot(m)); near = m; }
    for (const m of v.marks) {
      const q = spot(m), y = Math.max(0, q.y ?? b.terrain.surface(q.x, q.z)), d = Math.hypot(away(q), y - p.pos.y), col = m.ward ? B : Y; if (m.r && d < 8000) this.circle(H, b, q, m.r); H.pr(_a.set(q.x, y + (m.ward ? 80 : 40), q.z), o); if (!o.in) { if (m === near || m.ward) H.edge(o, col, `${m.label} ${H.rng(d)}`, m.ward ? 1.3 : 1); continue; } if (m.quiet || (m.ward && d < 1800)) continue;
      if (m.ward) H.ring(o.x, o.y, 7 * s, col, 1.8); else H.line([o.x, o.y - 8 * s, o.x + 8 * s, o.y, o.x, o.y + 8 * s, o.x - 8 * s, o.y], col, m === near ? 2.2 : 1.5, true); const at = H.spot(o.x, o.y - 26 * s, m === near ? o.y + 26 * s : null, Math.max(60, m.label.length * 7) * s, 28 * s, m === near); if (at) { H.text(m.label, at[0], at[1] - 7 * s, { c: col, s: 13.5, a: 'center', f: LAB, w: 700 }); H.text(H.rng(d), at[0], at[1] + 6 * s, { c: col, s: 11, a: 'center' }); }
    }
    if (!c) return; const hunted = this.g.player.target ?? p.lock; const show = (l, at, col, label, far) => { let best = null, bd = 1e12, seen = false; for (const t of l) { const q = at(t); H.pr(q, o); if (o.in) { seen = true; break; } const d = q.distanceToSquared(p.pos); if (d < bd) { bd = d; best = q; } } if (!seen && best) { H.pr(best, o); H.edge(o, col, `${label} ${H.rng(Math.sqrt(bd))}`, far); } };
    if (c.men?.length && !c.s.quiet && !c.op && !hunted) show(c.men.filter(up), (t) => t.plane.pos, R, 'Enemy', 1.15); if (c.goal && !near && !p.gtgt) show(c.goal.filter((u) => !u.dead), (u) => u.pos, Y, 'Target', 1); if (c.vip) show(c.vip.filter((t) => up(t) && !t.run.home).slice(0, 1), (t) => t.plane.pos, B, c.s.name ?? 'Our people', 1.3);
  }
  /** A ring laid over the ground, as far as the camera reaches. */
  circle(H, b, q, r) { const o = (this.o2 ??= {}), k = H.x; k.globalAlpha = 0.55; let l = null; for (let i = 0; i <= 36; i++) { const a = (i / 36) * TAU, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; H.pr(_a.set(x, b.terrain.surface(x, z) + 8, z), o); if (o.z > 1) { if (l && i % 2) H.line([l[0], l[1], o.x, o.y], Y, 1.5); l = [o.x, o.y]; } else l = null; } k.globalAlpha = 1; }

  /** The way through the low ground as a row of frames; the next one is the brightest. */
  gates(H, v, b, M) {
    const s = H.s, k = H.x, q4 = (this.q4 ??= [{}, {}, {}, {}]), h = M.cur?.h ?? 260, w = 330; for (let i = Math.min(v.at + 3, v.gates.length - 1); i >= v.at; i--) { const q = v.gates[i], nx = -q.dz, nz = q.dx, y0 = q.g + 12, y1 = q.g + h * 1.3, first = i === v.at; let ok = true; [[-1, y0], [1, y0], [1, y1], [-1, y1]].forEach(([j, y], n) => { H.pr(_a.set(q.x + nx * w * j, y, q.z + nz * w * j), q4[n]); if (q4[n].z <= 1) ok = false; }); if (!ok) continue; k.globalAlpha = first ? 1 : 0.62 - (i - v.at) * 0.15; H.line(q4.flatMap((t) => [t.x, t.y]), first ? G : PALE, first ? 2.4 : 1.3, true); if (first) { const [, , c, d] = q4, mx = (d.x + c.x) / 2, my = (d.y + c.y) / 2, L = 7 * s; H.line([mx - L, my - 14 * s, mx, my - 6 * s, mx + L, my - 14 * s], G, 2.2); H.text(H.rng(Math.hypot(q.x - this.g.player.p.pos.x, q.z - this.g.player.p.pos.z)), mx, my - 24 * s, { c: G, s: 11.5, a: 'center' }); } k.globalAlpha = 1; }
  }
  /** The view through the camera: corners close in on a place to be photographed, and a short flash when it is done. */
  finder(H, v, p, live) {
    const k = H.x, s = H.s, S = this.shot, a = S ? H.t - S.at : 9, cx = H.w / 2, cy = H.h / 2, box = (r, c, w) => { const L = r * 0.34; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) H.line([cx + i * (r * 1.4 - L), cy + j * r, cx + i * r * 1.4, cy + j * r, cx + i * r * 1.4, cy + j * (r - L)], c, w); };
    if (a < 0.9) { if (!this.g.still && a < 0.16) { k.fillStyle = `rgba(255,255,255,${0.5 * (1 - a / 0.16)})`; k.fillRect(0, 0, H.w, H.h); } k.globalAlpha = clamp((0.9 - a) * 2.5); box(H.h * 0.24, W, 3); H.text(`${S.n} / ${S.of}`, cx + H.h * 0.24 * 1.4, cy + H.h * 0.24 + 16 * s, { c: W, s: 14, a: 'right', f: NUM, w: 700 }); k.globalAlpha = 1; return; }
    if (!live || this.M.cur?.s.k !== 'photo') return; let d = 1e9; for (const m of v.marks) if (m.r) { const q = spot(m); d = Math.min(d, Math.hypot(q.x - p.pos.x, q.z - p.pos.z) / m.r); } if (d < 3.4) { const t = clamp((3.4 - d) / 2.4); k.globalAlpha = t * 0.7; box(H.h * (0.36 - 0.12 * t), v.hint ? Y : W, 1.8); k.globalAlpha = 1; }
  }
}
