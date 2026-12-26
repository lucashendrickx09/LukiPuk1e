// What a fight looks and sounds like beyond flying and shooting: patches that pop up, the run and
// the support earned so far, the radio with its orders and calls, voices, a camera that rides along
// with a weapon, and a slow second for a close gun kill.
import { CALLS, CALL_MAX, FEATS, ORDERS, RUNS } from '../data/feats.js';
import { TALK } from '../data/talk.js';
import { clamp, lerp, smooth } from '../lib/util.js';
import { patch } from './patch.js';

const G = '#b4ffc4', W = '#f3fff6', R = '#ff6a4d', B = '#8fd0ff', Y = '#ffd36b', DIM = 'rgba(180,255,196,.55)', LAB = '"Barlow Condensed",sans-serif', DARK = 'rgba(4,14,18,.76)';
export const GOLD = '#ffb02e', HEAVY = '#ff8a3c';
const ZONE = { nose: 'Nose', pilot: 'Cockpit', body: 'Fuselage', engine: 'Engine', wingL: 'Left wing', wingR: 'Right wing', tail: 'Tail' };
const pick = (l) => l[(Math.random() * l.length) | 0];

export class Extras {
  constructor(g) { this.g = g; this.used = 0; this.set = {}; this.reset(); }
  reset() { Object.assign(this, { pops: [], line: null, queue: [], quiet: 0, open: false, shutT: 0, row: 0, last: null, ride: null, slowT: 0, part: null, down: null, hot: 0, told: 0, talkT: {}, tipT: 0 }); this.g.slow = 1; }
  get F() { return this.g.battle?.flair; }
  /** Is there anybody to talk to in this flight? */
  get radio() { const F = this.F; return !!F?.on && !this.g.battle.over && !!(F.cfg.calls || F.wing().length); }
  get riding() { return !!this.ride; }

  // ---- the radio -------------------------------------------------------------------------------------
  /** Everything that can be asked for now, in the order of the number keys. */
  entries() {
    const F = this.F, b = this.g.battle, sea = b.naval, l = []; if (F.cfg.wing) for (const k in ORDERS) { if (k === 'ground' && b.mode === 'waves') continue; l.push({ k, order: true, n: (sea && ORDERS[k].sea) || ORDERS[k].n, on: F.order?.k === k, ok: F.wing().length > 0 && (k !== 'ground' || b.units.some((u) => u.team && !u.dead && !u.base)) }); } if (F.cfg.calls) for (const k of F.list()) l.push({ k, n: CALLS[k].n, d: CALLS[k].d, cost: CALLS[k].cost, can: F.can(k), ok: F.calls + 1e-6 >= CALLS[k].cost && F.can(k) }); return l;
  }
  toggle(on = !this.open) { if (on && !this.radio) return; if (on === this.open) return; this.open = on; this.shutT = 9; this.row = 0; if (on) this.told = 9; this.g.sound?.ui(on ? 'radio' : 'select'); this.g.input.modal = on && this.g.input.last === 'pad'; this.onMenu?.(on ? this.entries() : null); }
  choose(i) {
    const e = this.entries()[i], F = this.F, P = this.g.player, p = P.p; if (!e || !p) return; if (!e.order) F.call(e.k); else { let t = null; if (e.k === 'attack') { const w = p.arms?.w; t = w && w.kind !== 'aam' && p.gtgt ? p.gtgt : P.target ?? p.lock ?? p.gtgt ?? P.candidates()[0]?.o ?? null; } F.command(e.k, t); } this.toggle(false);
  }

  // ---- voices ------------------------------------------------------------------------------------------------
  /** One line on the radio. who: a name; o: {foe, rank 1 to 3, loud: read out as well, by: the pilot, for the marker} */
  tell(who, t, { foe = false, rank = 1, loud = false, must = false } = {}) {
    if (!t || (this.set.chatter === false && !must)) return; const L = { who, t, foe, rank, loud, must, time: 1.7 + t.length * 0.052 }, Q = this.queue, i = Q.findLastIndex((q) => q.must);
    if (must) { if (this.line?.must || i >= 0) { if (Q.length < 12) Q.splice(i + 1, 0, L); } else this.start(L); return; } if (this.line?.must || i >= 0) { if (rank > 2 && Q.length < 6) Q.push(L); return; }
    if (this.line && rank <= this.line.rank) { if (Q.length < 2) Q.push(L); return; } this.start(L);
  }
  /** Is there still something of the story to be said? */
  get busy() { return !!this.line?.must || this.queue.some((q) => q.must); }
  start(L) { L.at = this.g.hud.t; this.line = L; this.g.sound?.ui('static'); if (L.loud) this.g.sound?.say(L.t, 8, 1, L.who); }
  /** A line from a list, at most once every so often. */
  talk(who, k, { every = 0, n = '', chance = 1, ...o } = {}) { const now = this.g.hud.t; if (!TALK[k] || now < (this.talkT[k] ?? -1) || Math.random() > chance) return; if (every) this.talkT[k] = now + every; let t = pick(TALK[k]); if (t === this.was) t = pick(TALK[k]); this.was = t; this.tell(who, t.replace('{n}', n), o); }

  // ---- news from the battle -------------------------------------------------------------------------------------
  hear(e, d) {
    const g = this.g, b = g.battle, S = g.sound, me = g.player.p; if (!b?.flair?.on) return; const F = b.flair, C = b.mission ? 'Ines' : b.naval ? 'Ship' : 'Control', type = (id) => g.name(id);
    if (e === 'feat') { const f = FEATS[d.id]; this.pops.push({ id: d.id, n: f.n, pts: d.pts, sub: d.who ?? (d.id === 'long' ? `${(d.d / 1000).toFixed(1)} km` : d.id === 'close' ? `${Math.round(d.d)} m` : d.id === 'dodge' ? `by ${Math.round(d.d)} m` : ''), at: -1 }); if (this.pops.length > 6) this.pops.splice(1, 1); }
    else if (e === 'support') { this.hot = 1; const cheap = Math.min(...F.list().map((k) => CALLS[k].cost)); if (d.n >= cheap && this.told < 2) { this.told++; g.hud.note(this.key('radio', 'Support earned: %k opens the radio')); } S?.ui('support'); }
    else if (e === 'kill') this.killed(d, F, me); else if (e === 'hurt') { if (d.by && d.by === me && d.p !== me && d.how !== 'nuke') this.part = { t: ZONE[d.zone] ?? '', p: d.p, at: g.hud.t }; else if (d.p.slot?.wing && d.d > 25 && d.p.alive) this.talk(d.p.name, 'hurt', { every: 25, chance: 0.5 }); }
    else if (e === 'launch' && d.p.team === 1 && d.m.goal?.slot?.wing) this.talk(d.m.goal.name, 'under', { every: 22, chance: 0.5 }); else if (e === 'launch' && d.p.team === 1 && d.m.goal?.slot?.vip) this.talk(d.m.goal.name, 'vip', { every: 20, chance: 0.7, rank: 2 });
    else if (e === 'ace') { const s = d.s, A = s.ace, o = { foe: true, rank: 3, loud: true }; if (d.what === 'left') return; if (d.what === 'in') { if (b.mission) g.goals.words = [[s.name, type(s.id), 3.4]]; else g.say(s.name, `Wanted ace in a ${type(s.id)}. ${A.bounty} points to whoever brings them down`, 4.2, true); S?.ui('ace'); this.tell(s.name, A.in, o); } else if (d.what === 'win') this.tell(s.name, A.win, o); else { this.tell(s.name, A.out, o); if (d.what === 'lost') g.hud.note(d.by ? `${s.name} was shot down by ${d.by.name}` : `${s.name} is down`); } }
    else if (e === 'op') { if (!b.mission) this.raid(d, C, type); else if (d.what === 'start') S?.ui('raid'); }
    else if (e === 'dropped') { if (d.p.team === 0) this.tell(d.p.name, pick(TALK.bombs), { rank: 2 }); }
    else if (e === 'order') { if (d.no) { g.hud.note(d.no, 1); S?.ui('deny'); } else if (d.off) this.talk(d.by?.name ?? '', 'off', { rank: 2 }); else if (d.done) { if (d.by) this.talk(d.by.name, 'done', { rank: 2 }); } else this.talk(d.by.name, d.k === 'ground' && b.naval ? 'sea' : d.k, { rank: 2, loud: true }); }
    else if (e === 'call') { S?.ui('call'); this.talk(C, d.k, { rank: 3, loud: true }); if (d.k === 'strike' || d.k === 'atom') { const m = d.l?.[0]; if (m) this.follow(m); g.hud.note(d.k === 'atom' ? `Nuclear missile on its way to ${d.site?.name ?? 'their base'}` : `Missiles on their way to the ${d.u.name}`); } else if (d.k === 'sweep') g.hud.note(d.n ? `${d.n} enemy aircraft on your scope` : 'No enemy aircraft in the air'); }
    else if (e === 'wave' && b.mode === 'waves') { if (d.done) g.say(`Wave ${d.n} beaten`, 'Weapons and decoys filled up', 2.6); else { g.say(`Wave ${d.n}`, d.ace ? `${d.count} coming, and ${d.ace.name} is with them` : `${d.count} coming, ${type(d.id)} among them`, 3, true); S?.ui('raid'); } }
    else if ((e === 'launch' || e === 'bomb') && d.p === me) this.follow(d.m ?? d.o); else if (e === 'over') this.toggle(false);
  }
  /** Something of the player's to look after. */
  follow(o) { if (o.w.kind === 'rocket') return; this.last = o; if (this.used < 2 && this.tipT < 2 && (o.w.kind !== 'aam' || o.d0 > 9000)) { this.tipT++; this.g.hud.note(this.key('ride', 'Hold %k to ride along')); } }
  /** A hint with the key or button that belongs to it. */
  key(a, t) { const I = this.g.input, on = I.touch?.on, pad = I.last === 'pad' && I.pad; return t.replace('%k', on ? { radio: 'Radio', ride: 'Follow' }[a] : pad ? { radio: 'Back', ride: 'Y' }[a] : this.g.keyName(a)); }
  killed(d, F, me) {
    const g = this.g, H = g.hud, S = g.sound, p = d.p, w = p.slot?.wing, by = d.by; if (by && by === me && p !== me && p.team !== me.team) {
      this.down = { at: H.t, n: F.run }; S?.ui('kill', F.run); const near = me.alive && me.pos.distanceTo(p.pos) < 900 && d.how !== 'ground' && p.killHow === 'gun'; if (near && !g.still && this.set.slowmo !== false) this.slowT = 0.62; const l = F.wing(); if (l.length) { const who = pick(l).name; if (F.run >= 3 && F.run % 2) this.talk(who, 'run', { every: 14, n: `${F.run}`, rank: 1 }); else this.talk(who, 'nice', { every: 16, chance: 0.6 }); }
      const f = [...g.battle.planes].find((q) => q.slot?.owes === g.battle.time); if (f) this.talk(f.name, 'saved', { rank: 2 });
    } else if (w && !p.player) this.talk(p.name, 'down', { rank: 2 }); else if (by?.slot?.wing && p.team === 1) this.talk(by.name, 'kill', { every: 7, n: g.name(p.id) });
  }
  raid({ op, what }, C, type) {
    const g = this.g, S = g.sound, n = op.n > 1 ? `${op.n} × ${type(op.id)}` : `a ${type(op.id)}`, at = op.site.name, atom = op.kind === 'atom'; if (what === 'start') {
      if (op.team) { g.say(atom ? 'Nuclear bomber' : 'Raid inbound', atom ? `A ${type(op.id)} is on its way to ${at}. Stop it` : `${n} on the way to ${at}`, 4.6, true); S?.ui('raid'); this.talk(C, atom ? 'atomIn' : 'raid', { n, rank: 3, loud: true }); }
      else { g.say(atom ? 'Our nuclear bomber' : 'Bombers on the way', `${n[0].toUpperCase()}${n.slice(1)} for ${at}. ${atom ? 'See it through, then stay well away' : 'Keep the fighters off them'}`, 4.6); S?.ui('call'); this.talk(C, atom ? 'atomOut' : 'escort', { rank: 3, loud: true }); } return; }
    if (what === 'through') { g.hud.note(atom ? 'The nuclear bomber got through' : `The raid got through: ${op.drop} of ${op.n} dropped`, 1); this.talk(C, 'through', { rank: 3 }); } else if (what === 'stopped') { g.say(atom ? 'Bomber stopped' : 'Raid stopped', '', 2.4); this.talk(C, 'stopped', { rank: 3 }); } else if (what === 'done') { g.say('Target hit', `${op.drop} of ${op.n} reached ${at}`, 2.6); this.talk(C, 'delivered', { rank: 3 }); } else { g.hud.note('Our bombers did not make it', 1); this.talk(C, 'lost', { rank: 3 }); }
  }

  // ---- every frame ------------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.g, I = g.input, H = g.hud, b = g.battle; if (this.slowT > 0) { this.slowT -= dt; g.slow = this.slowT <= 0 ? 1 : lerp(1, 0.26, smooth(0, 0.2, this.slowT)); } else g.slow = 1; this.hot = Math.max(0, this.hot - dt * 0.7);
    if (this.line && H.t - this.line.at > this.line.time) { this.line = null; this.quiet = 0.5; } else if (!this.line && (this.quiet -= dt) <= 0 && this.queue.length) this.start(this.queue.shift());
    for (const q of this.pops.slice(0, H.small ? 1 : 2)) if (q.at < 0 && H.t > (this.popT ?? 0)) { q.at = H.t; this.popT = H.t + 0.28; g.sound?.ui('feat'); } this.pops = this.pops.filter((q) => q.at < 0 || H.t - q.at < 2.7);
    if (I.pressed('radio')) this.toggle(); if (this.open) { const p = g.player.p, M = I.menu; if (!this.radio || !p?.alive || p.out || (this.shutT -= dt) <= 0) this.toggle(false); else { const n = I.digit(), l = this.entries(); if (n) this.choose(n - 1); else if (M) { if (M.d) { this.row = (this.row + M.d + l.length) % l.length; this.shutT = 9; g.sound?.ui('select'); } if (M.ok) this.choose(this.row); else if (M.no) this.toggle(false); } } }
    this.watch(dt, b);
  }
  /** Riding along: starts with the key, stays a moment on the spot where the weapon hit. */
  watch(dt, b) {
    const g = this.g, I = g.input, L = this.last, p = g.player.p, live = p?.alive && !p.out, on = I.held('ride') && live && !p.f.onGround; let r = this.ride; const end = () => { this.ride = null; g.cam.fresh = true; g.player.settle?.(); };
    if (L && !L.alive && !r) this.last = null; if (!r) { if (on && L?.alive && L.t > 0.25) { this.ride = { o: L, w: L.w, dead: 0, pos: L.pos.clone(), dir: L.dir.clone(), at: g.hud.t }; this.used++; g.player.steady(); } return; }
    if (!live) return end(); const s = g.stage.shots.get(r.o); if (r.o.alive && s) { r.pos.copy(s.at ?? r.o.pos); r.dir.copy(r.o.dir); if (!on) return end(); if (r.w.kt && (r.o.eta ?? 9) < 1.2) return end(); } else { if (r.w.kt) return end(); r.dead += dt; if (r.dead > 1.5 || (!on && r.dead > 0.25)) { if (on && this.last?.alive && this.last !== r.o) this.ride = { o: this.last, w: this.last.w, dead: 0, pos: this.last.pos.clone(), dir: this.last.dir.clone(), at: g.hud.t }; else end(); } } void b;
  }

  // ---- drawn over the picture ------------------------------------------------------------------------------------------
  draw(H, b, p, live) {
    const F = b.flair; if (!F?.on) return; if (live && !this.ride) this.support(H, F, p); if (this.ride) this.rider(H, b); this.hits(H, live); this.badges(H); this.speech(H); if (this.open && !this.g.input.touch?.on) this.panel(H, F);
  }
  /** How long the run is, and how much help has been earned. */
  support(H, F, p) {
    const k = H.x, s = H.s, tc = this.g.input.touch?.on, up = tc && H.tall, r = (H.small ? 50 : 78) * s, x = up ? 32 * s + r * 2 : tc ? 16 * s : 20 * s, top = this.g.safeTop ?? 0; let y = up ? 142 * s + top : tc ? 118 * s + top : H.h - 22 * s - r * 2 - 22 * s; void p; if (F.cfg.calls) {
      const c = F.calls, w = 9 * s, g = 3.4 * s, hot = this.hot; let X = x; for (let i = 0; i < CALL_MAX; i++) { const v = clamp(c - i), full = v > 0.999; k.beginPath(); k.moveTo(X + 2.6 * s, y - 5 * s); k.lineTo(X + w + 2.6 * s, y - 5 * s); k.lineTo(X + w, y + 5 * s); k.lineTo(X, y + 5 * s); k.closePath(); k.fillStyle = 'rgba(4,12,16,.5)'; k.fill(); if (v > 0.02) { k.save(); k.clip(); k.fillStyle = full ? (hot > 0 && i === Math.floor(c + 1e-6) - 1 ? '#fff' : Y) : 'rgba(255,211,107,.45)'; k.fillRect(X, y - 5 * s, (w + 2.6 * s) * v, 10 * s); k.restore(); } X += w + g + ((i + 1) % 3 ? 0 : 3.5 * s); }
      if (!tc) { const any = F.list().some((q) => c + 1e-6 >= CALLS[q].cost && F.can(q)); H.text(`${this.key('radio', '%k')}  Radio`, X + 5 * s, y, { c: any ? W : DIM, s: 12, f: LAB, w: any ? 700 : 500 }); } y += (tc ? 17 : -18) * s; } else if (!tc && F.wing().length) { H.text(`${this.key('radio', '%k')}  Radio`, x, y, { c: DIM, s: 12, f: LAB, w: 500 }); y -= 18 * s; }
    if (F.run >= 2) { const f = F.factor, nx = RUNS.find(([n]) => n > F.run); H.text(`Run of ${F.run}`, x, y, { c: f > 1 ? Y : W, s: 14, f: LAB, w: 700 }); k.font = `700 ${14 * s}px ${LAB}`; const w = k.measureText(`Run of ${F.run}`).width; H.text(f > 1 ? `points × ${f}` : nx ? `× ${nx[1]} at ${nx[0]}` : '', x + w + 8 * s, y, { c: f > 1 ? Y : DIM, s: 12, f: LAB, w: 500 }); }
    const O = F.order; if (O && F.wing().length) H.text(`Wing: ${((this.g.battle.naval && ORDERS[O.k].sea) || ORDERS[O.k].n).toLowerCase()}`, x, y + (F.run >= 2 ? (tc ? 16 : -17) * s : 0), { c: B, s: 12.5, f: LAB, w: 500 });
  }
  /** Where the hits go, and a ring that opens around a kill. */
  hits(H, live) {
    const k = H.x, s = H.s, n = H.o3, q = this.part, D = this.down; if (!n || !(n.z > 0) || !live || this.ride) return; if (q && H.t - q.at < 1.1) { k.globalAlpha = clamp((1.1 - (H.t - q.at)) * 2.4); H.text(q.t, n.x + 17 * s, n.y + 15 * s, { c: W, s: 12.5, f: LAB, w: 700 }); if (q.p.alive && !q.p.out) { const v = clamp(q.p.hp / q.p.maxHp), w = 44 * s; k.fillStyle = 'rgba(4,12,16,.5)'; k.fillRect(n.x + 17 * s, n.y + 24 * s, w, 3.4 * s); k.fillStyle = v < 0.35 ? R : Y; k.fillRect(n.x + 17 * s, n.y + 24 * s, w * v, 3.4 * s); } k.globalAlpha = 1; }
    if (D) { const a = (H.t - D.at) / 0.55; if (a >= 1) this.down = null; else { const e = 1 - (1 - a) ** 3; k.globalAlpha = 1 - a * a; H.ring(n.x, n.y, (9 + 25 * e) * s, R, (4 - 3 * a) * s); for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(t), z = Math.sin(t), r0 = (7 + 21 * e) * s, r1 = r0 + 9 * s * (1 - a * 0.6); H.line([n.x + c * r0, n.y + z * r0, n.x + c * r1, n.y + z * r1], W, 2.6); } k.globalAlpha = 1; } }
  }
  /** Patches, freshly sewn on: they drop in with a little weight and fade away. */
  badges(H) {
    const k = H.x, s = H.s, tc = this.g.input.touch?.on, up = tc && H.tall, sz = (up ? 50 : H.small ? 54 : 74) * s, x0 = up ? H.w / 2 - 40 * s : H.w / 2 + Math.min(H.w * 0.24, H.small ? 214 * s : 276 * s), y = up ? H.h * 0.4 : H.small ? H.h * 0.3 : H.h * 0.25; let x = x0; for (const q of this.pops) { if (q.at < 0) continue; const a = H.t - q.at, z = this.g.still ? 1 : a < 0.13 ? lerp(1.9, 0.92, a / 0.13) : a < 0.24 ? lerp(0.92, 1, (a - 0.13) / 0.11) : 1, o = clamp(a * 11) * clamp((2.7 - a) * 2.6), im = patch(q.id, sz * H.d[0]); k.globalAlpha = o; k.save(); k.translate(x, y); k.rotate(this.g.still ? 0 : (1 - clamp(a / 0.16)) * -0.16); k.drawImage(im, (-sz * z) / 2, (-sz * z) / 2, sz * z, sz * z); k.restore(); const t = y + sz * 0.5 + 10 * s; H.text(q.n, x, t, { c: W, s: 17, a: 'center', f: LAB, w: 700 }); H.text([q.pts ? H.worth(q.pts) : '', q.sub].filter(Boolean).join('   '), x, t + 17 * s, { c: Y, s: 12.5, a: 'center', f: LAB, w: 500 }); k.globalAlpha = 1; x += 142 * s; if (H.small) break; }
  }
  /** The line being said, with the speaker's name in the colour of their side. */
  speech(H) {
    const L = this.line; if (!L) return; const k = H.x, s = H.s, a = H.t - L.at, tc = this.g.input.touch?.on, up = tc && H.tall, o = clamp(a * 9) * clamp((L.time - a) * 4), c = L.foe ? GOLD : B, sz = tc ? 14 : 16.5; k.globalAlpha = o; k.font = `700 ${sz * s}px ${LAB}`; const nw = k.measureText(`${L.who}  `).width; k.font = `500 ${sz * s}px ${LAB}`; const tw = k.measureText(L.t).width;
    if (!tc) { const y = H.h - 78 * s, x = H.w / 2 - (nw + tw) / 2; k.fillStyle = 'rgba(4,12,16,.38)'; k.fillRect(x - 11 * s, y - 13 * s, nw + tw + 22 * s, 26 * s); H.text(L.who, x, y, { c, s: sz, f: LAB, w: 700 }); H.text(L.t, x + nw, y, { c: W, s: sz, f: LAB, w: 500 }); }
    else { const x = up ? 132 * s : 16 * s, w = up ? H.w - x - 118 : Math.min(H.w * 0.33, 330 * s), y0 = (up ? 198 : 174) * s + (this.g.safeTop ?? 0), rows = []; let q = ''; for (const t of L.t.split(' ')) { const n = q ? `${q} ${t}` : t; if (k.measureText(n).width > w && q) { rows.push(q); q = t; } else q = n; } rows.push(q); H.text(L.who, x, y0, { c, s: sz - 1, f: LAB, w: 700 }); rows.forEach((t, i) => H.text(t, x, y0 + (i + 1) * 15 * s, { c: W, s: sz, f: LAB, w: 500 })); } k.globalAlpha = 1;
  }
  /** The radio on a big screen: orders above, calls below, chosen with the number keys. */
  panel(H, F) {
    const k = H.x, s = H.s, l = this.entries(), pad = this.g.input.last === 'pad' && this.g.input.pad, x = 20 * s, y0 = 38 * s, rh = 20.5 * s, w = 292 * s, n = l.length, split = l.findIndex((e) => !e.order), h = 34 * s + n * rh + (split > 0 ? 10 * s : 0) + 26 * s; k.fillStyle = DARK; k.fillRect(x, y0, w, h); k.fillStyle = G; k.fillRect(x, y0, 2.5 * s, h); H.text('Radio', x + 14 * s, y0 + 18 * s, { c: W, s: 17, f: LAB, w: 700 }); H.text(`${Math.floor(F.calls + 1e-6)} support`, x + w - 12 * s, y0 + 18 * s, { c: Y, s: 13, a: 'right', f: LAB, w: 700 }); let y = y0 + 44 * s; l.forEach((e, i) => {
      if (i === split && split > 0) { H.line([x + 14 * s, y - 6 * s, x + w - 12 * s, y - 6 * s], 'rgba(180,255,196,.25)', 1); y += 10 * s; } if (pad && i === this.row) { k.fillStyle = 'rgba(180,255,196,.2)'; k.fillRect(x + 6 * s, y - rh / 2, w - 12 * s, rh); } const c = e.on ? B : e.ok ? W : 'rgba(180,255,196,.4)'; if (!pad) H.text(`${i + 1}`, x + 16 * s, y, { c: e.ok ? Y : DIM, s: 13, w: 700 }); H.text(e.n, x + 36 * s, y, { c, s: 15.5, f: LAB, w: e.on || e.ok ? 700 : 500 }); if (e.on) H.text('on', x + w - 12 * s, y, { c: B, s: 13, a: 'right', f: LAB, w: 500 }); else if (e.cost) { if (e.can === false) H.text('no target', x + w - 12 * s, y, { c: DIM, s: 12, a: 'right', f: LAB, w: 500 }); else for (let j = 0; j < e.cost; j++) { k.fillStyle = e.ok ? Y : F.calls + 1e-6 > j ? 'rgba(255,211,107,.6)' : 'rgba(180,255,196,.22)'; k.fillRect(x + w - (18 + (e.cost - 1 - j) * 9) * s, y - 4 * s, 6 * s, 8 * s); } } y += rh; }); H.text(pad ? 'Up and down to choose, A to call, B to close' : `Press a number. ${this.g.keyName('radio')} closes`, x + 14 * s, y + 8 * s, { c: DIM, s: 12, f: LAB, w: 500 });
  }
  /** What is being ridden, and how far it still has to go. */
  rider(H, b) {
    const r = this.ride, s = H.s, k = H.x, cx = H.w / 2, m = r.o, t = m.tgt?.kind === 'decoy' ? null : m.tgt ?? m.goal, tc = this.g.input.touch?.on; k.fillStyle = '#000'; const bar = Math.min(H.h * 0.07, 46 * s); k.globalAlpha = 0.72; k.fillRect(0, 0, H.w, bar); k.fillRect(0, H.h - bar, H.w, bar); k.globalAlpha = 1; const d = t?.pos && !r.dead ? m.pos.distanceTo(t.pos) : 0; H.text(r.w.name, cx, H.h - bar / 2, { c: W, s: 16, a: 'center', f: LAB, w: 700 }); if (d) H.text(`${H.rng(d)} to go`, cx + 120 * s, H.h - bar / 2, { c: Y, s: 14, f: LAB, w: 500 }); if (!tc && this.used < 3) H.text(`Let go of ${this.key('ride', '%k')} to return`, cx - 120 * s, H.h - bar / 2, { c: DIM, s: 13, a: 'right', f: LAB, w: 500 });
    if (t?.pos && !r.dead && d > 60) { const o = (this.o ??= {}); H.pr(t.pos, o); if (o.in) { const z = clamp(9000 / d, 8, 40) * s; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) H.line([o.x + i * z, o.y + j * z * 0.6, o.x + i * z, o.y + j * z, o.x + i * z * 0.6, o.y + j * z], R, 1.6); } } if (this.g.warn.missiles.length) H.text('Missile behind you: let go', cx, H.h * 0.2, { c: H.t % 0.3 < 0.15 ? '#fff' : R, s: 24, a: 'center', f: LAB, w: 700 }); void b;
  }
}
export const isHeavy = (t) => !!t.slot?.op && !!t.slot.run;
