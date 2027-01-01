// An ordinary person at the controls, to see how hard the fighting is for people:
// the real Player and camera, a mouse and a few keys, but late eyes and shaky hands.
//   node dev/human.mjs '{"mode":"duel","jet":"f5e","foe":"mig23ml","skill":0.45,"n":8,"help":2,"who":"new"}'
import * as THREE from 'three';
import { Battle, DT } from '../src/sim/battle.js';
import { FieldLander, need } from '../src/sim/field.js';
import { Player } from '../src/play/player.js';
import { Sight } from '../src/play/sight.js';
import { Skip } from '../src/play/skip.js';
import { Cam } from '../src/play/cam.js';
import { warnings } from '../src/play/warn.js';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { tailCos } from '../src/sim/sensors.js';
import { DEG, clamp, rng } from '../src/lib/util.js';
import { fakeTerrain } from './fake.mjs';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _q = new THREE.Quaternion();
/** react: seconds until something seen is acted on; gain: how briskly the hand follows; top: fastest turn of the view in rad/s; slip: share of every movement that goes wrong; shake: radians. */
export const PEOPLE = {
  new: { react: 0.42, gain: 2.5, top: 2, slip: 0.28, shake: 0.011, near: 0.045, flare: 0.45, lock: 0.25, wits: 2 },
  usual: { react: 0.3, gain: 3.6, top: 3.2, slip: 0.18, shake: 0.007, near: 0.032, flare: 0.75, lock: 0.6, wits: 1.2 },
};

class Hands {
  constructor() { this.down = new Set(); this.hit = new Set(); this.mx = this.my = this.cx = this.cy = this.wheel = 0; this.locked = true; this.touch = this.pad = null; this.last = 'mouse'; this.seenMouse = true; }
  poll() {} held(a) { return this.down.has(a); } pressed(a) { return this.hit.has(a); } digit() { return 0; }
  axis(n, p) { return (this.held(p) ? 1 : 0) - (this.held(n) ? 1 : 0); } flush() { this.hit.clear(); this.mx = this.my = this.wheel = 0; }
  tap(a) { this.hit.add(a); } hold(a, on) { if (on) this.down.add(a); else this.down.delete(a); }
}

/** The parts of the game that player, camera and warnings look at, without a picture. */
export function table(b, set = {}) {
  const g = { battle: b, input: new Hands(), settings: set, still: true, extras: { riding: false, open: false, ride: null }, carrier: { auto: null, steer: () => false, toggle() {}, mode: null }, hud: { notes: [], note(t) { this.notes.push(t); }, score() {}, say() {}, t: 0 }, keyName: (a) => a, world: { camera: new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 1e5), fx: { shake: 0 } }, stage: { jets: new Map() }, warn: { list: [], missiles: [], locked: false, say: null, t: 0 }, say() {} };
  g.player = new Player(g); g.sight = new Sight(g); g.cam = new Cam(g); g.goals = { v: null, taking: null }; g.skip = new Skip(g); g.player.help = set.help ?? 0; b.control = (p, dt) => g.player.control(p, dt); return g;
}

/** What people do with an empty aircraft: once nobody is close they press the key that flies home and lands, and take off again. */
export function trips(b, g) {
  const T = { n: 0, L: null, t: 0, at: 0 }, own = b.control; b.on((e, d) => { if (e === 'lined' && d.p === g.player.p) { T.L = null; T.n++; T.t += b.time - T.at; g.player.take(d.p); g.cam.fresh = true; } });
  b.control = (p, dt) => { const M = b.mission && !b.net ? b.mission : null; if (T.L && T.L.p !== p) T.L = null; if (!T.L && !p.f.onGround && !p.rail && !b.naval && b.mode !== 'duel' && need(p, M) && !b.planes.some((q) => q.team !== p.team && q.alive && !q.out && q.pos.distanceTo(p.pos) < (p.gun.ammo > 40 && p.hp > p.maxHp * 0.45 ? 7000 : 3000))) { T.L = new FieldLander(p, b.homeOf(p.team)); T.at = b.time; } if (T.L) { if (T.L.step(dt) !== 'done') { g.player.follow(dt); p.trig.gun = p.trig.fire = false; } else { p.f.ctl.thr = 0; p.f.ctl.wheel = 1; } return; } own(p, dt); }; return T;
}

/** Can the person see this point now? */
function shown(c, pos, edge = 0.94) { _a.copy(pos).sub(c.position).applyQuaternion(_q.copy(c.quaternion).conjugate()); const z = -_a.z; if (z <= 0) return false; const f = 1 / Math.tan((c.fov * DEG) / 2); return Math.abs((_a.x * f) / z / c.aspect) < edge && Math.abs((_a.y * f) / z) < edge; }

export class Person {
  constructor(g, who = 'usual', seed = 1) { this.g = g; this.o = PEOPLE[who]; this.R = rng(seed * 7919 + 13); this.seen = []; this.t = 0; this.mark = null; this.jit = { x: 0, y: 0 }; this.vel = { x: 0, y: 0 }; this.want = new V3(0, 0, -1); this.lost = 0; this.fireAt = null; this.dodge = new Map(); this.lockT = 1; this.scopeT = 0; this.miss = { x: 0, y: 0 }; }
  n() { return (this.R() + this.R() + this.R() - 1.5) / 0.75; } // about normal, sd 0.67

  /** What the picture and the display show now. */
  look() {
    const g = this.g, b = g.battle, P = g.player, p = P.p, c = g.world.camera, S = P.sol, l = [], arrows = []; for (const [t, s] of b.track[0]) { if (!t.alive || t.out || b.time - s.t > 3) continue; const d = t.pos.distanceTo(p.pos); if (d < 12000 && shown(c, t.pos)) l.push({ t, d, pos: t.pos.clone(), vel: t.vel }); else if (t === P.target || (P.near ?? []).some((q) => q.t === t)) arrows.push({ t, d, pos: t.pos.clone() }); }
    const shoot = P.sol.shot === 2 && P.sol.can;
    return { at: this.t, l, arrows, gun: S.lead && shown(c, S.gun) ? S.gun.clone() : null, range: S.range, who: S.lead, fire: !!S.fire, shoot, warn: g.warn.missiles.map((m) => m), eta: g.warn.eta ?? 99, say: g.warn.say, behind: g.warn.behind ?? null, chase: P.canChase?.() ?? false };
  }

  step(dt) {
    const g = this.g, I = g.input, o = this.o, R = this.R, P = g.player, p = P.p, b = g.battle; this.t += dt; if (!p?.alive || p.out) { I.down.clear(); this.seen.length = 0; this.mark = null; return; }
    this.seen.push(this.look()); while (this.seen.length > 2 && this.seen[1].at <= this.t - o.react) this.seen.shift(); const S = this.seen[0], q = P.aimQ, f = p.f;
    // which one to go for: the one already chosen, else whatever is closest to the middle of the picture
    let m = this.mark && S.l.find((e) => e.t === this.mark.t); if (!m && S.l.length && (!this.mark || this.t - this.mark.at > 1.2)) { m = [...S.l].sort((x, y) => x.d * (1 + _a.subVectors(x.pos, p.pos).angleTo(P.aim)) - y.d * (1 + _a.subVectors(y.pos, p.pos).angleTo(P.aim)))[0]; }
    if (m) { this.mark = { t: m.t, pos: m.pos, vel: m.vel.clone(), at: this.t, d: m.d }; } else if (this.mark && (!this.mark.t.alive || this.mark.t.out)) this.mark = null;
    const gun = S.gun && S.who === this.mark?.t && S.range < 1500; if (gun) this.want.subVectors(S.gun, p.pos).normalize(); else if (m) { this.want.copy(m.pos).addScaledVector(m.vel, o.react * 0.7).sub(p.pos).normalize(); } else if (S.arrows.length) { const e = S.arrows.find((x) => x.t === this.mark?.t) ?? S.arrows.sort((x, y) => x.d - y.d)[0]; this.want.subVectors(e.pos, p.pos).normalize(); this.mark = { t: e.t, pos: e.pos, vel: e.t.vel.clone(), at: this.t, d: e.d }; } else if (this.mark && this.t - this.mark.at < 2.5) { this.want.copy(this.mark.pos).addScaledVector(this.mark.vel, this.t - this.mark.at).sub(p.pos).normalize(); } else if ((this.scopeT -= dt) <= 0) { // nothing in sight: a glance at the scope, and a turn that way
      this.scopeT = o.wits * (0.8 + R() * 0.8); let bd = 1e9, e = null; for (const [t, s] of b.track[0]) if (t.alive && !t.out && b.time - s.t < 3) { const d = t.pos.distanceTo(p.pos); if (d < bd) { bd = d; e = t; } } if (e) { _a.subVectors(e.pos, p.pos); const a = Math.atan2(_a.x, _a.z) + this.n() * 0.22, y = clamp(_a.y / _a.length() + this.n() * 0.15, -0.35, 0.35); this.want.set(Math.sin(a), y, Math.cos(a)).normalize(); } else { const q = this.idle?.() ?? b.mid; this.want.set(q.x - p.pos.x, 0, q.z - p.pos.z).normalize(); this.want.y = clamp(((q.high ?? 0) - p.pos.y) / 4000, -0.2, 0.2) * (q.high ? 1 : 0); this.want.normalize(); } this.mark = null; }
    if (S.say === 'Pull up' || p.pos.y - b.terrain.surface(p.pos.x, p.pos.z) < 260) { this.up = this.t + 1.1; } if (this.t < (this.up ?? 0)) { this.want.copy(f.vel).normalize(); this.want.y = Math.max(this.want.y, 0) + 0.7; this.want.normalize(); }
    if (o.flare && P.help && S.eta < 2 && S.warn[0]?.alive) { const m = S.warn[0]; this.brave ??= new Map(); if (!this.brave.has(m)) this.brave.set(m, R() < o.flare); if (this.brave.get(m)) this.want.subVectors(m.pos, p.pos).normalize(); } // the display says: break now
    // the hand: towards where the eye wants the ring, late, with slips and a tremor
    _a.copy(this.want).applyQuaternion(_q.copy(q).conjugate()); let ex = Math.atan2(_a.x, -_a.z), ey = Math.asin(clamp(_a.y, -1, 1)); if (_a.z > 0.2 && Math.abs(_a.x) < 0.3) ex = Math.sign(ex || 1) * 2; const k = Math.min(1, dt * 7); this.jit.x += this.n() * o.shake * 0.9 * Math.sqrt(k) - this.jit.x * k; this.jit.y += this.n() * o.shake * 0.9 * Math.sqrt(k) - this.jit.y * k; if ((this.slipT = (this.slipT ?? 0) - dt) < 0) { this.slipT = 0.25 + R() * 0.3; this.miss.x = this.n() * o.slip; this.miss.y = this.n() * o.slip; }
    let vx = (ex + this.jit.x) * o.gain * (1 + this.miss.x) + ey * this.miss.y * o.gain * 0.5, vy = (ey + this.jit.y) * o.gain * (1 + this.miss.y) + ex * this.miss.x * o.gain * 0.5; const v = Math.hypot(vx, vy); if (v > o.top) { vx *= o.top / v; vy *= o.top / v; } const h = Math.min(1, dt * 12); this.vel.x += (vx - this.vel.x) * h; this.vel.y += (vy - this.vel.y) * h; const s = 0.0021 * P.sens; I.mx += (this.vel.x * dt) / s; I.my -= (this.vel.y * dt) / s;
    // keys: power up at the start, the trigger when the ring sits on the mark, missiles when the display says so
    I.hold('thrUp', this.t < 1.6 || P.thr < 0.5); const ring = S.gun ? _a.subVectors(S.gun, p.pos).angleTo(P.aim) : 9, on = S.fire || (S.gun && S.range < 1050 && ring < o.near && _a.angleTo(f.fwd) < o.near * 2.2); if (on) this.hot = this.t + 0.25; I.hold('gun', this.t < (this.hot ?? 0) && !b.hold);
    if ((this.lockT -= dt) <= 0) { this.lockT = 2 + R(); if (m && !P.target && R() < o.lock) I.tap('lock'); } if (S.shoot && !b.hold) { this.fireAt ??= this.t + 0.3 + R() * 0.7; if (this.t > this.fireAt) { I.hold('fire', true); this.fireAt = null; this.let = this.t + 0.12; this.wait = this.t + 3.5 + R() * 3; } } else this.fireAt = null; if (this.fireAt && this.t < (this.wait ?? 0)) this.fireAt = this.wait; if (this.t > (this.let ?? 0)) I.hold('fire', false);
    if (this.useChase) I.hold('chase', S.chase && this.t > (this.chaseAt ??= 0));
    for (const w of S.warn) if (!this.dodge.has(w)) this.dodge.set(w, R() < o.flare ? this.t + 0.4 + R() * 0.9 : 1e9); let fl = false; for (const [w, at] of this.dodge) { if (!w.alive && !b.shots.missiles.includes(w)) { this.dodge.delete(w); continue; } if (this.t > at && this.t < at + 2.4 && (this.t - at) % 0.6 < 0.1) fl = true; } if (fl) I.tap(this.R() < 0.6 ? 'flare' : 'chaff'); I.hold('flare', fl);
  }
}

/** Flies one battle and counts what matters to the person who plays it. */
export function sit(o) {
  const jet = o.jet ?? 'f5e', n = AIRCRAFT[jet].nation, b = new Battle({ mode: o.mode ?? 'duel', terrain: o.terrain ?? fakeTerrain(), clouds: { at: () => 0 }, player: { id: jet, load: o.load ?? 0, ups: o.ups }, nation: n, enemy: n === 'ru' ? 'us' : 'ru', foe: { id: o.foe ?? 'mig23ml' }, skill: o.skill ?? 0.45, level: o.level, size: o.size ?? 8, start: 'air', guns: o.guns, first: 99, seed: o.seed ?? 1, help: o.help ?? 0, ...(o.more ?? {}) }), g = table(b, { help: o.help ?? 0, ...(o.set ?? {}) }), who = new Person(g, o.who, o.seed ?? 1); who.useChase = !!o.chase;
  const r = { t: 0, kills: 0, gun: 0, deaths: 0, first: null, shots: 0, hits: 0, msl: 0, mhit: 0, near: 0, view: 0, tail: 0, onTail: 0, grey: 0, hurt: 0, won: 0, lost: 0, how: {}, foe: {}, aim: 0, aimN: 0 }; let alive = 0; b.on((e, d) => { const me = g.player.p; if (e === 'kill') { if (d.p === me) { r.deaths++; const h = d.by ? d.p.killHow : d.how; r.how[h] = (r.how[h] ?? 0) + 1; } else if (d.p.team) { const h = d.by === me ? `me ${d.p.killHow}` : d.by ? 'friend' : d.how; r.foe[h] = (r.foe[h] ?? 0) + 1; } if (d.by === me && d.p !== me) { r.kills++; if (d.p.killHow === 'gun') r.gun++; r.first ??= b.time; } } else if (e === 'launch' && d.p === me) r.msl++; else if (e === 'mhit' && d.m.own === me) r.mhit++; else if (e === 'round') { g.player.take(d.p); } else if (e === 'score') { if (d.win === 0) r.won++; else if (d.win === 1) r.lost++; } });
  g.player.take(b.me.plane); g.focus = b.me.plane; g.cam.fresh = true; o.hook?.(b, g); let stats = null; const add = () => { if (stats) { r.shots += stats.shots; r.hits += stats.hits; } }; const T = o.t ?? 240; stats = b.me.plane.stats;
  while (b.time < T && !b.over) {
    if (b.me.ready && b.mode !== 'duel') { b.me.ready = false; const p = b.spawn(b.me); g.player.take(p); } const p = g.player.p; g.focus = p; who.step(DT); g.player.frame(DT); b.step(DT); warnings(g, DT); g.input.flush(); g.hud.t += DT; g.cam.update(DT); if (!p.alive || p.out || b.hold) continue; alive += DT; if (p.gl > 0.35) r.grey += DT;
    let c = null, cd = 5000; for (const q of b.planes) if (q.team && q.alive && !q.out) { const d = q.pos.distanceTo(p.pos); if (d < cd) { cd = d; c = q; } if (d < 1500 && tailCos(p, q.pos) > 0.5 && _a.subVectors(p.pos, q.pos).normalize().dot(q.f.fwd) > 0.85) r.tail += DT; if (d < 1500 && tailCos(q, p.pos) > 0.5 && _b.subVectors(q.pos, p.pos).normalize().dot(p.f.fwd) > 0.85) r.onTail += DT; } if (c) { r.near += DT; if (shown(g.world.camera, c.pos, 1)) r.view += DT; } }
  add(); r.t = b.time; r.alive = alive; r.b = b; r.g = g; r.hp = g.player.p.hp; return r;
}

/** Several runs as one row of figures. */
export function sum(l) { const s = (k) => l.reduce((a, r) => a + r[k], 0), T = s('alive') / 60, near = Math.max(1, s('near')), first = l.map((r) => r.first).filter((x) => x != null).sort((x, y) => x - y); return { kills: s('kills'), byGun: s('gun'), deaths: s('deaths'), rounds: `${s('won')}:${s('lost')}`, killsPerMin: +(s('kills') / T).toFixed(2), deathsPerMin: +(s('deaths') / T).toFixed(2), gunHits: `${Math.round((100 * s('hits')) / Math.max(1, s('shots')))}% of ${Math.round(s('shots') / l.length)}`, missiles: `${s('mhit')}/${s('msl')}`, inView: `${Math.round((100 * s('view')) / near)}%`, onTail: `${Math.round((100 * s('onTail')) / near)}%`, tailed: `${Math.round((100 * s('tail')) / near)}%`, grey: `${Math.round((100 * s('grey')) / (T * 60))}%`, first: first.length ? Math.round(first[first.length >> 1]) : null, ...Object.fromEntries(['how', 'foe'].map((n) => [n, l.reduce((a, r) => { for (const k in r[n]) a[k] = (a[k] ?? 0) + r[n][k]; return a; }, {})])) }; }

if (process.argv[1].endsWith('dev/human.mjs')) { const o = JSON.parse(process.argv[2] ?? '{}'), l = [], t0 = Date.now(); for (let i = 0; i < (o.n ?? 6); i++) { let a = (o.seed ?? 1) + i; const rr = rng(a * 101 + 7); Math.random = rr; l.push(sit({ ...o, seed: a })); if (Date.now() - t0 > (o.max ?? 50) * 1000) break; } console.log(`${o.mode ?? 'duel'} ${o.jet ?? 'f5e'} v ${o.foe ?? 'mig23ml'} k${o.skill ?? 0.45} ${o.who ?? 'usual'} help${o.help ?? 0}${o.chase ? ' chase' : ''} x${l.length}`.padEnd(52), JSON.stringify(sum(l)), `${((Date.now() - t0) / 1000).toFixed(0)} s`); }
