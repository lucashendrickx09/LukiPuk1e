// The human pilot: turns input into stick, throttle, weapons and targets.
import * as THREE from 'three';
import { steer } from '../sim/steer.js';
import { aimGun, fallPoint } from '../sim/shots.js';
import { offSpeed } from '../sim/flight.js';
import { outlook } from '../sim/foresee.js';
import { radarSees } from '../sim/sensors.js';
import { DEG, approach, clamp, lerp, smooth } from '../lib/util.js';
import { Assist } from './assist.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, _a = new V3(), _b = new V3(), _c = new V3(), _q = new Q(), _r = new Q(), STICK = {}, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), FWD = new V3(0, 0, -1);

/** Rolls a view quaternion back towards an upright horizon, without snapping near the vertical. */
export function level(q, rate) { _a.copy(X).applyQuaternion(q); _b.copy(Y).applyQuaternion(q); _c.copy(FWD).applyQuaternion(q); const k = 1 - _c.y * _c.y; if (k < 0.02) return; q.multiply(_q.setFromAxisAngle(Z, -Math.atan2(_a.y, _b.y) * clamp(rate * k))).normalize(); }

export class Player {
  constructor(game) { this.g = game; this.in = game.input; this.aimQ = new Q(); this.baseQ = new Q(); this.aim = new V3(0, 0, -1); this.flap = 0; this.zoom = 0; this.lookQ = new Q(); this.look = { x: 0, y: 0 }; this.free = false; this.ejectT = 0; this.sol = { gun: new V3(), dir: new V3(0, 0, -1), t: 0, bomb: null, fire: false, off: 9 }; this.as = new Assist(this); this.hints = {}; this.sens = 1; this.invert = false; }
  get mode() { const i = this.in; return i.last === 'pad' && i.pad ? 'pad' : i.touch?.on ? 'touch' : i.locked ? 'mouse' : i.wantLock && !i.refused ? 'hold' : 'cursor'; }

  /** How much help there is in a fight: 0 manual, 1 hybrid, 2 assisted. */
  get help() { return this.as.level; } set help(n) { this.as.level = n; if (this.p) this.outfit(this.p); }
  outfit(p) { const H = this.as.H; p.pad = H.pad; p.tol = H.tol; p.luck = H.luck; }
  /** The enemies nearby, closest first, and whether the jet could fly after one of them now. */
  get near() { return this.as.near; } canChase() { return !!this.p && this.as.can(); }

  /** Called when the player gets a new aircraft. */
  take(p) { this.p = p; this.outfit(p); this.as.reset(); this.thr = p.f.ctl.thr; this.flap = p.f.ctl.flap; this.gearDown = p.f.gearT > 0.5; this.brake = 0; this.aimQ.copy(p.f.quat); level(this.aimQ, 1); this.baseQ.copy(this.aimQ); this.aim.copy(FWD).applyQuaternion(this.aimQ); this.wheel = p.f.onGround ? 1 : 0; this.target = null; this.keyPitch = 0; this.ease = 0; this.start = p.f.gearT > 0.5; if (this.in.touch) this.in.touch.thr = this.thr; if (this.g.carrier) this.g.carrier.auto = null; }
  /** Takes over the levers as an automatic landing left them. */
  sync() { const f = this.p.f; this.thr = f.ctl.thr; this.flap = f.ctl.flap; this.gearDown = f.gearT > 0.5; this.brake = 0; if (this.in.touch) this.in.touch.thr = this.thr; this.aimQ.copy(f.quat); level(this.aimQ, 1); this.baseQ.copy(this.aimQ); this.aim.copy(FWD).applyQuaternion(this.aimQ); }
  /** While the aircraft flies itself, the view drifts back to where it is going. */
  follow(dt) { const f = this.p.f; this.thr = f.ctl.thr; this.flap = f.ctl.flap; this.gearDown = f.gearT > 0.5; this.brake = f.ctl.brake; if (this.in.touch) this.in.touch.thr = this.thr; this.aimQ.slerp(f.quat, 1 - Math.exp(-dt * 2.2)); level(this.aimQ, dt * 3); this.aim.copy(FWD).applyQuaternion(this.aimQ); }

  /** Turns a view some of the way towards a direction, and keeps it upright. */
  look1(d, q, k) { _a.copy(FWD).applyQuaternion(q); _q.setFromUnitVectors(_a, d); _r.identity().slerp(_q, k); q.premultiply(_r).normalize(); level(q, k); }
  /** The view after the jet has flown by itself: from here on the hand has it again. */
  regrip() { this.baseQ.copy(this.aimQ); level(this.baseQ, 1); }

  /** Once per drawn frame: view, aim point and one-press actions. */
  frame(dt) {
    const I = this.in, p = this.p, m = this.mode; I.poll(); const zoomed = I.held('zoom'); this.zoom += ((zoomed ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 11)); const z = lerp(1, 0.32, this.zoom), s = 0.0021 * this.sens * z, inv = this.invert ? -1 : 1; let dx = I.mx * s, dy = I.my * s * inv; const ride = this.g.extras.riding; this.free = I.held('look') || (ride && m === 'mouse') || (I.pad && (I.pad.lx || I.pad.ly)) || I.touch?.looking;
    if (this.free) { if (I.pad) { this.look.x = lerp(this.look.x, -I.pad.lx * 2.6, 1 - Math.exp(-dt * 6)); this.look.y = lerp(this.look.y, -I.pad.ly * 1.1, 1 - Math.exp(-dt * 6)); } else if (I.touch?.looking) { this.look.x -= I.touch.dx * 0.008; this.look.y -= I.touch.dy * 0.006; I.touch.dx = I.touch.dy = 0; } else if (m === 'mouse') { this.look.x -= dx * 1.4; this.look.y -= dy * 1.4; this.idleT = ride && !dx && !dy ? (this.idleT ?? 0) + dt : 0; if (this.idleT > 1.2) { const k = Math.exp(-dt * 2); this.look.x *= k; this.look.y *= k; } } else { this.look.x = -I.cx * 3; this.look.y = -I.cy * 1.2; } this.look.y = clamp(this.look.y, -1.35, 1.35); dx = dy = 0; } else { const k = Math.exp(-dt * 9); this.look.x = Math.abs(this.look.x) > Math.PI ? this.look.x - Math.sign(this.look.x) * Math.PI * 2 : this.look.x; this.look.x *= k; this.look.y *= k; }
    if (!p || p.out || !p.alive) return; const f = p.f;
    // a level frame that follows the nose, used when there is no captured mouse
    _a.copy(FWD).applyQuaternion(this.baseQ); this.baseQ.premultiply(_q.setFromUnitVectors(_a, f.fwd)); level(this.baseQ, dt * 2.6); if (this.g.skip?.on) { this.aimQ.slerp(f.quat, 1 - Math.exp(-dt * 4)); level(this.aimQ, dt * 5); this.hands(); this.actions(dt); return; } if (this.g.extras.riding && this.cruise) { this.hands(); this.actions(dt); return; } if (I.pressed('sight')) this.g.sight.toggle(); if (this.g.sight.on) { this.as.update(dt); this.g.sight.hands(dt); this.actions(dt); return; }
    if (m === 'mouse') { this.aimQ.multiply(_q.setFromAxisAngle(Y, -dx)).multiply(_q.setFromAxisAngle(X, -dy)); level(this.aimQ, dt * 2.2); this.aim.copy(FWD).applyQuaternion(this.aimQ); // the aim point may not run away behind the tail
      const a = this.aim.angleTo(f.fwd), top = 1.75; if (a > top) { this.aimQ.slerp(this.baseQ, clamp((a - top) / a)); this.aim.copy(FWD).applyQuaternion(this.aimQ); } } else {
      let x = 0, y = 0; if (m === 'cursor') { this.ease = I.seenMouse ? Math.min(1, (this.ease ?? 0) + dt * 0.7) : 0; x = I.cx * this.ease; y = I.cy * this.ease; if (this.free) x = y = 0; } else if (m === 'touch') { x = I.touch.x; y = I.touch.y; } y *= inv; const r = Math.hypot(x, y), dead = m === 'touch' ? 0.08 : 0.05, k = r < dead ? 0 : ((r - dead) / (1 - dead)) / r, ang = 0.62 * (0.55 + 0.45 * r) * z; this.aimQ.copy(this.baseQ).multiply(_q.setFromAxisAngle(Y, -x * k * ang * 1.15)).multiply(_q.setFromAxisAngle(X, -y * k * ang)); this.aim.copy(FWD).applyQuaternion(this.aimQ); }
    const A = this.as; A.update(dt); if (I.pressed('chase')) { if (!A.H.chase) this.g.hud.note(`${A.H.n}: you fly after it yourself`); else if (I.touch?.on) A.latch = !A.chasing; } if (A.latch && !A.can()) A.latch = false; A.key(I.touch?.on ? A.latch : I.held('chase'), dt); if (m === 'mouse' && !A.chasing) A.carry(dt); A.lift(dt); this.actions(dt);
  }

  actions(dt) {
    const I = this.in, p = this.p, f = p.f, g = this.g, b = g.battle, say = (t) => g.hud.note(t); const d = g.extras.open ? 0 : I.digit(); if (d && p.groups[d - 1]) { p.pick(d - 1); this.as.ownT = b.time + 12; g.sound?.ui('select'); } if (!g.extras.riding && (I.pressed('next') || I.wheel)) { p.next(I.wheel < 0 ? -1 : 1); this.as.ownT = b.time + 12; g.sound?.ui('select'); }
    this.as.wheels(dt); if (I.pressed('gear') && !f.onGround && b.time - this.as.wAt > 2.5) { this.as.byKey |= 1; this.wheels(!this.gearDown); } if (I.pressed('flap')) { this.as.byKey |= 2; this.flap = this.flap < 0.1 ? 0.5 : this.flap < 0.7 ? 1 : 0; say(['Flaps up', 'Flaps take-off', 'Flaps landing'][Math.round(this.flap * 2)]); g.sound?.ui('switch'); }
    if (I.pressed('radar') && p.spec.radar) { p.radarOn = !p.radarOn; if (!p.radarOn) p.unlock('off'); say(p.radarOn ? 'Radar on' : 'Radar silent'); g.sound?.ui('switch'); } if (I.pressed('tanks') && p.fixed.some((i) => i.w.kind === 'tank')) { p.dropTanks(); say('Tanks away'); } if (I.pressed('nozzle')) { if (p.spec.vtol) this.nozzles(p, say); else if (p.spec.cv && !f.onGround) { f.hookT = f.hookT > 0.5 ? 0 : 1; say(f.hookT ? 'Hook down' : 'Hook up'); g.sound?.ui('switch'); } } if (I.pressed('auto') && (!b.naval || b.ground.list.length)) { if (this.help || g.carrier.auto) g.carrier.toggle(); else say('Manual: you land it yourself'); }
    if (I.pressed('lock') && !g.sight.on && !g.extras.riding) this.lock(); if (I.held('eject')) { this.ejectT += dt; if (this.ejectT > 0.9) { this.ejectT = 0; p.eject(); } } else this.ejectT = 0; if (I.pressed('cam')) g.cam.next(); if (I.pressed('padlock')) g.cam.padlock = !g.cam.padlock;
    this.solve(p, b, dt);
  }

  /** Wheels out or in, and the hook with them near a deck. */
  wheels(down) { const p = this.p, f = p.f, g = this.g, hk = this.hooked(p, p.b); this.gearDown = down; f.gearT = down ? 1 : 0; if (hk) f.hookT = f.gearT; g.hud.note(`Gear ${hk ? 'and hook ' : ''}${down ? 'down' : 'up'}`); g.sound?.gear(); }
  /** While the player looks at something else, the jet goes straight on and keeps clear of the ground. */
  steady() { const f = this.p.f, l = Math.hypot(f.fwd.x, f.fwd.z) || 1; this.cruise = { x: f.fwd.x / l, z: f.fwd.z / l, y: this.p.pos.y }; }
  hands() {
    const c = this.cruise, q = this.p.pos, T = this.g.battle.ground, o = this.g.extras.ride?.o, t = this.p.lock; if (t?.alive && o?.alive && o.w.kind === 'aam' && o.w.k !== 'ir' && !o.act) { const x = t.pos.x - q.x, z = t.pos.z - q.z, l = Math.hypot(x, z) || 1; c.x = x / l; c.z = z / l; } /* a missile guided by the jet's radar needs the nose near its target */ let top = 0; for (let d = 0; d <= 6000; d += 750) top = Math.max(top, T.surface(q.x + c.x * d, q.z + c.z * d, 1e5) - d * 0.12); this.aim.set(c.x, clamp((Math.max(c.y, top + 350) - q.y) / 1800, -0.1, 0.55), c.z).normalize(); }
  settle() { const f = this.p?.f; if (!f) return; this.cruise = null; this.aimQ.copy(f.quat); level(this.aimQ, 1); this.baseQ.copy(this.aimQ); this.aim.copy(FWD).applyQuaternion(this.aimQ); }

  /** The hook goes down with the wheels when a friendly deck with wires is near. */
  hooked(p, b) { if (!p.spec.cv || p.spec.vtol || !b.ground.list.length) return false; const u = b.ground.near(p.pos, p.team, 16000); return !!u?.D.land; }

  /** Nozzle key. On the ground: aft, short take-off, vertical. In the air: hover and back again. */
  nozzles(p, say) {
    const f = p.f, st = p.spec.stovl, one = st ? 'Nozzle' : 'Nozzles'; this.g.sound?.ui('switch');
    if (f.onGround) { if (f.nozT < 4) { f.nozT = 50; say(st ? 'Short take-off: doors opening, then full throttle' : 'Short take-off: full throttle'); } else if (f.nozT < 70) { f.nozT = 90; f.aid = { vy: 0, vf: 0, vs: 0, yaw: 0 }; say(`Vertical take-off: hold ${this.g.keyName('thrUp')} to rise`); } else { f.nozT = 0; f.aid = null; say(`${one} aft`); } return; }
    if (f.nozT > 4 && !f.exit) { f.exit = true; this.thr = 1; if (this.g.input.touch?.on) this.g.input.touch.thr = 1; say(`${one} turning aft: forward flight`); return; }
    if (f.ias > (st ? 140 : 260)) { say(`Slow below ${st ? 500 : 900} km/h first`, 1); this.g.sound?.ui('deny'); return; }
    f.exit = false; f.nozT = 90; if (st || f.ias < 95) { f.aid = { vy: 0, vf: 0, vs: 0, yaw: 0 }; this.gearDown = true; f.gearT = 1; } say(st ? 'Converting to hover: doors opening, gear down' : f.aid ? 'Nozzles down: hover, gear down' : 'Nozzles down');
  }

  /** In the hover the levers set speeds: throttle keys climb and sink, the aim point turns and creeps, roll keys slide sideways. */
  hovering(p, up, dn, a) {
    const f = p.f, I = this.in, A = f.aid, h = (f.agl ?? 99) + (f.wheels[0]?.y ?? -2), rise = I.touch?.on ? (I.touch.thr > 0.7 ? 1 : I.touch.thr < 0.3 ? -1 : 0) : up || a > 0.1 ? 1 : dn || a < -0.1 ? -1 : 0;
    A.vy = rise > 0 ? 6 : rise < 0 ? -lerp(1.7, 6, smooth(5, 70, h)) : 0; const el = Math.asin(clamp(this.aim.y, -1, 1)), hd = Math.atan2(f.fwd.x, -f.fwd.z); let br = Math.atan2(this.aim.x, -this.aim.z) - hd; br = Math.atan2(Math.sin(br), Math.cos(br));
    const pit = (I.held('pitchUp') ? 1 : 0) - (I.held('pitchDn') ? 1 : 0), roll = I.axis('rollL', 'rollR', 'ArrowLeft', 'ArrowRight'), yaw = I.axis('yawL', 'yawR'); let vf = el < -0.075 ? smooth(0.075, 0.5, -el) * 38 : el > 0.14 ? -smooth(0.14, 0.5, el) * 9 : 0, vs = roll * 9; if (pit) vf = pit < 0 ? 18 : -8; if (I.pad) { vf = -I.pad.y * (I.pad.y < 0 ? 30 : 9) * (this.invert ? -1 : 1); vs = I.pad.x * 9; }
    A.vf = vf; A.vs = vs; A.yaw = yaw || (Math.abs(br) > 0.03 && Math.cos(el) > 0.35 && !I.pad ? clamp(br * 1.5, -1, 1) : 0);
  }

  /** The ring of things the lock key can pick, best first. */
  candidates() {
    const p = this.p, b = this.g.battle, w = p.arms?.w, ground = w && w.kind !== 'aam', out = [], tr = b.track[p.team]; const see = (o, pos, lim) => { _a.subVectors(pos, p.pos); const d = _a.length(), a = Math.acos(clamp(_a.dot(this.aim) / d, -1, 1)); if (a < lim) out.push({ o, a, d, s: a * 60 + d / 9000 }); };
    if (ground) { for (const u of b.units) if (!u.dead && u.team !== p.team && p.pos.distanceTo(u.pos) < 26000 && (!w.sea || u.ship)) see(u, u.pos, 0.3); } else for (const [t] of tr) if (t.alive && !t.out) see(t, t.pos, 0.42); return out.sort((x, y) => x.s - y.s);
  }
  lock() {
    const p = this.p, b = this.g.battle, w = p.arms?.w, L = this.candidates(); if (!L.length) { p.unlock('off'); p.gtgt = null; this.target = null; this.as.byHand = false; this.g.hud.note('Nothing near the aim point', 1); this.g.sound?.ui('deny'); return; } const cur = w && w.kind !== 'aam' ? p.gtgt : this.target; let t = L[0].o; if (t === cur && L[1]) t = L[1].o;
    if (t.kind === 'unit') { p.gtgt = t; this.g.sound?.ui('lock'); return; } this.target = t; this.as.byHand = true; if (p.spec.radar && p.radarOn && !p.radarOut) { if (!p.lockOn(t)) { p.unlock('off'); this.g.sound?.ui('select'); } } else this.g.sound?.ui('select');
  }

  /** Every simulation step: fly towards the aim point, with keys on top. */
  control(p, dt) {
    const A = this.as; if (this.g.carrier.auto && this.g.carrier.steer(p, dt)) { p.look = this.aim; return; }
    const I = this.in, f = p.f, c = f.ctl, up = I.held('thrUp'), dn = I.held('thrDn'); let a = I.pad ? I.pad.thr : 0; if (I.touch?.on) this.thr = I.touch.thr ?? this.thr; const ab = p.spec.T[1] > p.spec.T[0] * 1.05;
    if (up || dn || Math.abs(a) > 0.1) A.handT = 0; if (up || a > 0.1) { if (this.thr < 1) this.thr = Math.min(1, this.thr + dt * 0.5 * (a > 0.1 ? a : 1)); else { this.hold = (this.hold ?? 0) + dt; if (ab && this.hold > 0.22) this.thr = 1.1; } } else this.hold = 0; if (dn || a < -0.1) { if (this.thr > 1) this.thr = 0.999; else this.thr = Math.max(0, this.thr - dt * 0.55 * (a < -0.1 ? -a : 1)); } c.thr = this.thr; if (I.touch?.on) I.touch.thr = this.thr; if (p.spec.vtol && f.nozT > 60 && !f.exit) { if (!f.aid && !f.onGround && f.ias < 80) f.aid = { vy: 0, vf: 0, vs: 0, yaw: 0 }; if (f.aid) this.hovering(p, up, dn, a); }
    if (I.pressed('brake') && !this.bq) { this.brake = this.brake ? 0 : 1; this.bq = true; this.g.sound?.ui('switch'); } else if (!I.pressed('brake')) this.bq = false; c.brake = this.brake; c.flap = this.flap; f.gearT = this.gearDown ? 1 : 0;
    // on the ground the throttle-down key works the wheel brakes
    if (f.onGround) { if (up || this.thr > 0.12) this.wheel = 0; if (dn && this.thr <= 0.02) this.wheel = 1; } else this.wheel = 0; c.wheel = this.wheel;
    const roll = I.axis('rollL', 'rollR', 'ArrowLeft', 'ArrowRight'), yaw = I.axis('yawL', 'yawR'), pit = (I.held('pitchUp') ? 1 : 0) - (I.held('pitchDn') ? 1 : 0); this.keyPitch = approach(this.keyPitch, pit, dt * 5); const sight = this.g.sight.on, away = this.g.extras.riding || sight || !!this.g.skip?.on, to = away ? this.aim : A.point(p, dt); if (away) { A.thr = null; A.w = 0; p.guide = null; }
    if (I.pad && !away && !A.chasing) { const y = I.pad.y * (this.invert ? -1 : 1); c.pitch = Math.sign(y) * Math.abs(y) ** 1.4 * (y > 0 ? 1 : 0.7); c.roll = Math.sign(I.pad.x) * Math.abs(I.pad.x) ** 1.4; c.yaw = yaw; const k = A.saved > 0 ? 1 : A.w * 0.8 * (1 - 0.55 * Math.min(1, Math.hypot(I.pad.x, I.pad.y))); if (k > 0 && !f.onGround) { steer(f, to, STICK, { level: 1, gain: 3 }); c.pitch = lerp(c.pitch, STICK.pitch, k); c.roll = lerp(c.roll, STICK.roll, k); c.yaw = lerp(c.yaw, STICK.yaw, k); } } else {
      steer(f, to, c, { level: 1, soft: 1, gain: 3, g: away ? undefined : A.cap }); if (f.onGround) { c.roll = 0; const L = _a.copy(this.aim).applyQuaternion(_q.copy(f.quat).conjugate()); c.yaw = clamp(Math.atan2(L.x, -L.z) * 2.2, -1, 1); this.vr = offSpeed(f, this.flap); c.pitch = f.ias > this.vr ? clamp(L.y * 2.2, -0.2, 0.55) : 0; }
      if (sight) this.keyPitch = 0; else if (roll) { c.roll = roll; if (!pit) c.pitch *= 0.35; } if (yaw && !sight) c.yaw = yaw; if (this.keyPitch) { c.pitch = this.keyPitch > 0 ? this.keyPitch : this.keyPitch * 0.8; } }
    if (!away) c.pitch = A.floor(c.pitch);
    c.over = I.held('brake') && c.pitch > 0.9 && p.spec.tvc; if (A.thr !== null && !f.onGround) { c.thr = A.thr; if (!this.brake) c.brake = A.brk; } const T = p.trig; T.gun = (I.held('gun') || (A.trigger && this.sol.fire)) && !away; A.decoys(p, T); if (sight) T.fire = this.g.sight.trigger(I.held('fire') || I.held('gun')); else if (I.held('fire') && !away) { if (p.arms && (p.arms.w.kind === 'rocket' || p.arms.w.kind === 'bomb') ? true : !this.fq) { T.fire = true; this.fq = true; } } else { this.fq = false; T.fire = false; } if (I.held('flare')) { T.flare = true; if (I.touch?.on) T.chaff = true; } if (I.held('chaff')) T.chaff = true;
    p.look = this.aim; const t = this.target; if (t && (!t.alive || t.out)) { this.target = null; A.byHand = false; A.pickT = 0; } if (this.target && !p.lock && p.spec.radar && p.radarOn && !p.radarOut && (this.rt = (this.rt ?? 0) - dt) < 0) { this.rt = 0.35; if (radarSees(p, this.target, this.g.battle.terrain)) p.lockOn(this.target); } p.aimAt = this.target; p.soft = this.target && this.g.battle.tracked(p.team, this.target) ? this.target : null; p.tgtOf = this.target; if (p.gtgt?.dead) p.gtgt = null;
  }

  /** Gun lead point and bomb fall line for the HUD. */
  solve(p, b, dt = 0.02) {
    const s = this.sol, f = p.f, t = this.target ?? p.lock ?? this.nearest(p, b), g = p.gun.g; s.lead = null; if (!t) s.fire = false; if (t && t.alive) { const d = p.pos.distanceTo(t.pos); s.dist = d; if (d < 2600) { s.t = aimGun(p.pos, f.vel, t, g, s.dir, this.as.has === t ? this.as.acc : undefined); s.lead = t; s.gun.copy(s.dir).multiplyScalar(d).add(p.pos); s.range = d; } } s.fall = null; const w = p.arms?.w, aam = w?.kind === 'aam' && p.arms.n > 0 && !f.onGround; if (!aam) { s.mt = null; s.shot = 0; this.lookT = 0; } else if ((this.lookT = (this.lookT ?? 0) - dt) <= 0) { this.lookT = 0.2; const m = (s.mt = w.k === 'ir' ? p.seek.tgt ?? this.target ?? p.lock : p.lock ?? this.target); s.can = !!m && (w.k === 'ir' ? p.seek.ok : !!p.lock || (w.k === 'arh' && !!p.soft)); s.shot = m?.alive && m.f ? outlook(b, p, w, m) : 0; } if (w && p.arms.n > 0 && (w.kind === 'bomb' || w.kind === 'rocket') && !f.onGround) { const tt = fallPoint(p, w, b.terrain, (s.fallP ??= new V3()), p.arms.items.find((i) => i.rounds)?.pos); if (tt) { s.fall = s.fallP; s.fallT = tt; (s.from ??= new V3()).copy(p.pos); } }
  }
  nearest(p, b) { let best = null, bs = 1; for (const [t] of b.track[p.team]) { if (!t.alive || t.out) continue; _a.subVectors(t.pos, p.pos); const d = _a.length(); if (d > 2400) continue; const a = _a.angleTo(f0(p)); if (a < 0.6 && a + d / 4000 < bs) { bs = a + d / 4000; best = t; } } return best; }
}
const f0 = (p) => p.f.fwd;
export { smooth, DEG };
