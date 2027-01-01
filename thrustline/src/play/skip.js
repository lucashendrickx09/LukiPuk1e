// Skipping the empty part of a flight: the jet flies to the next goal by itself, or home to
// land, and time runs faster, until there is something to see, somebody to fight, or a hand on the stick.
const W = '#f3fff6', Y = '#ffd36b', LAB = '"Barlow Condensed",sans-serif', { hypot, max, min, exp } = Math;
export const FAST = 6;
/** How near each kind of goal the hand takes over again, and how much way has to be left to make it worth while. */
const STOP = { hit: 11000, photo: 6500, find: 6500, run: 5200, land: 8500, sink: 25000 }, FROM = 15500, WORTH = 5000;
/** Whatever is pressed of these means: I have it. */
const HANDS = ['rollL', 'rollR', 'yawL', 'yawR', 'pitchUp', 'pitchDn', 'thrDn', 'gun', 'fire', 'chase', 'flare', 'chaff', 'nozzle', 'auto', 'sight', 'ride', 'lock'];
const up = (s) => !!s.plane?.alive && !s.plane.out;

export class Skip {
  constructor(g) { this.g = g; this.reset(); }
  reset() { Object.assign(this, { on: false, k: 1, okT: 0, tick: 0, goal: null, moved: 0, at: null }); }
  get M() { return this.g.battle?.mission ?? null; }
  /** The landing at home that flies itself, if there is one. */
  get home() { const a = this.g.carrier.auto; return a?.field ? a : null; }
  /** Is it offered now? */
  get can() { return !this.on && !!this.goal && this.okT > 1.4; }

  /** The next thing worth flying to: { pos, d, stop }, or null if there is none or it is near. */
  next() {
    const A = this.home; if (A) { const o = A.o; return o.d === undefined ? null : { pos: A.B, d: A.phase === 'out' ? A.left ?? o.home : Math.max(0, o.d), stop: 2200, home: 1 }; }
    const g = this.g, M = this.M, p = g.player.p, v = g.goals.v, c = M?.cur; if (!v || !p || M.b.net || M.phase === 'lost' || (M.phase === 'won' && !M.stays())) return null; const kind = M.phase === 'won' ? 'land' : c?.s.k; if (!kind || kind === 'dash') return null;
    let pos = null, d = 1e12; const look = (l, at) => { for (const q of l) { const o = at(q), e = hypot(o.x - p.pos.x, o.z - p.pos.z); if (e < d) { d = e; pos = o; } } return !!pos; }; if (kind === 'run' && v.at > 0) return null;
    look((v.marks ?? []).filter((m) => m.go), (m) => m.pos.pos ?? m.pos) || (c && (look([...(c.op?.slots ?? []), ...c.men].filter(up), (s) => s.plane.pos) || look((c.goal ?? []).filter((u) => !u.dead), (u) => u.pos))); return pos && { pos, d, stop: STOP[kind] ?? FROM };
  }
  /** Can the jet be left to itself at all? */
  free() { const g = this.g, p = g.player.p; return !!p && p.alive && !p.out && !p.f.onGround && !(p.f.nozzle > 20) && !g.watching && !g.carrier.mode && (!g.carrier.auto || !!this.home) && !g.sight.on && !g.extras.riding && !g.goals.taking && !g.battle.over; }
  /** Nobody near who means harm, and nothing in the air that is meant for us. */
  clear() {
    const b = this.g.battle, q = this.g.player.p.pos; for (const p of b.planes) if (p.team === 1 && p.alive && !p.out && !p.slot?.run?.home && p.pos.distanceToSquared(q) < 2.25e8) return false; for (const m of b.shots.missiles) if (m.team === 1 && (m.goal?.slot?.player || m.pos.distanceToSquared(q) < 8.1e7)) return false;
    for (const u of b.units) if (u.team === 1 && !u.dead && !u.hid && u.k.sreach && hypot(u.pos.x - q.x, u.pos.z - q.z) < u.k.sreach * 1.15 + 1500) return false; return true;
  }
  /** Has somebody touched something? */
  hands(dt) {
    const I = this.g.input, t = I.touch; if (HANDS.some((a) => I.held(a) || I.pressed(a)) || (t?.on && hypot(t.x, t.y) > 0.2) || (I.pad && hypot(I.pad.x, I.pad.y) > 0.3)) return true; if (I.held('look') || t?.on || I.pad) return false;
    this.moved = this.moved * exp(-dt * 3) + Math.abs(I.mx) + Math.abs(I.my); if (I.locked) return this.moved > 130; this.at ??= [I.cx, I.cy]; return I.seenMouse && hypot(I.cx - this.at[0], I.cy - this.at[1]) > 0.16;
  }

  start() { const g = this.g, P = g.player; this.on = true; this.moved = 0; this.at = null; if (!this.home) { P.thr = max(P.thr, 1); P.brake = 0; if (g.input.touch) g.input.touch.thr = P.thr; this.point(); } P.as.latch = false; g.sound?.ui('gate'); if (g.hud.big) g.hud.big.time = min(g.hud.big.time, g.hud.t - g.hud.big.at + 0.25); }
  stop(why = '') { if (!this.on) return; const g = this.g; this.on = false; this.okT = 0; if (!this.home) g.player.settle(); if (why) { g.hud.note(why); g.sound?.ui('support'); } }
  /** Straight there, well above the hills on the way and wherever the nose points while it turns, but not much higher than now. */
  point() {
    const P = this.g.player, T = this.g.battle.terrain, q = P.p.pos, v = P.p.f.vel, t = this.goal.pos, l = hypot(t.x - q.x, t.z - q.z) || 1, x = (t.x - q.x) / l, z = (t.z - q.z) / l, m = hypot(v.x, v.z) || 1, a = v.x / m, b = v.z / m, n = hypot(x + a, z + b) || 1; let top = 0; for (const [i, j] of [[x, z], [a, b], [(x + a) / n, (z + b) / n]]) for (let d = 0; d <= 9000; d += 500) top = max(top, T.surface(q.x + i * d, q.z + j * d) - max(0, d - 3500) * 0.12); P.cruise = { x, z, y: max(min(max(q.y, 1200), 9000), top + 800) };
  }

  /** Once per drawn frame, after the mission has said where it wants to go. */
  update(dt) {
    const g = this.g, I = g.input; if (!this.M && !this.home) { this.k = 1; this.on = false; this.goal = null; this.okT = 0; return; } if ((this.tick -= dt) <= 0) { this.tick = 0.15; const q = this.free() ? this.next() : null, near = q && q.d < q.stop + (this.on ? 0 : q.home ? 1500 : WORTH), ok = q && !near && this.clear(); if (this.on && !ok) this.stop(near ? (q.home ? 'Landing' : 'Nearly there') : q ? 'Look out: company' : ''); this.goal = ok ? q : null; }
    if (this.on) { if (I.pressed('skip') || this.hands(dt)) this.stop(); else if (this.goal && !this.goal.home) this.point(); } else { this.okT = this.goal ? this.okT + dt : 0; if (this.can && I.pressed('skip')) this.start(); }
    this.k += ((this.on ? FAST : 1) - this.k) * (g.still ? 1 : 1 - exp(-dt * (this.on ? 3.2 : 9))); if (!this.on && this.k < 1.04) this.k = 1;
  }

  /** The offer near the bottom, or how far it still is while time runs. */
  draw(H) {
    const s = H.s, q = this.goal, tc = this.g.input.touch?.on, cx = H.w / 2; if (this.on && q) { const y = H.next(H.tall && tc ? 0.3 : 0.19, 24), n = (H.t * 2.4) % 3; H.col = y + 58 * s; H.text('Skipping ahead', cx, y, { c: W, s: 24, a: 'center', f: LAB, w: 700 }); for (let i = 0; i < 3; i++) { H.x.globalAlpha = this.g.still ? 1 : 0.35 + 0.65 * max(0, 1 - Math.abs(n - i - 0.5)); const x = cx + (i - 1) * 15 * s, z = y + 24 * s; H.line([x - 5 * s, z - 6 * s, x + 3 * s, z, x - 5 * s, z + 6 * s], Y, 2.6); } H.x.globalAlpha = 1; H.text(`${H.rng(max(0, q.d - q.stop))} to go. ${tc ? 'Steer' : 'Any control'} to stop`, cx, y + 47 * s, { c: W, s: 15, a: 'center', f: LAB, w: 500 }); return; }
    if (!this.can || tc) return; const pad = this.g.input.last === 'pad' && this.g.input.pad; H.text(`${pad ? 'Hold D-pad up' : this.g.keyName('skip')}: skip ahead, ${H.rng(q.d)} to go`, cx, H.h * 0.825, { c: W, s: 15, a: 'center', f: LAB, w: 700 });
  }
}
