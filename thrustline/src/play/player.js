// The human pilot: turns input into stick, throttle, weapons and targets.
import * as THREE from 'three';
import { steer } from '../sim/steer.js';
import { fallPoint, lead } from '../sim/shots.js';
import { stallSpeed } from '../sim/flight.js';
import { radarSees } from '../sim/sensors.js';
import { DEG, approach, clamp, lerp, smooth } from '../lib/util.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, _a = new V3(), _b = new V3(), _c = new V3(), _q = new Q(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), FWD = new V3(0, 0, -1);

/** Rolls a view quaternion back towards an upright horizon, without snapping near the vertical. */
export function level(q, rate) { _a.copy(X).applyQuaternion(q); _b.copy(Y).applyQuaternion(q); _c.copy(FWD).applyQuaternion(q); const k = 1 - _c.y * _c.y; if (k < 0.02) return; q.multiply(_q.setFromAxisAngle(Z, -Math.atan2(_a.y, _b.y) * clamp(rate * k))).normalize(); }

export class Player {
  constructor(game) { this.g = game; this.in = game.input; this.aimQ = new Q(); this.baseQ = new Q(); this.aim = new V3(0, 0, -1); this.flap = 0; this.zoom = 0; this.lookQ = new Q(); this.look = { x: 0, y: 0 }; this.free = false; this.ejectT = 0; this.sol = { gun: new V3(), t: 0, bomb: null }; this.hints = {}; this.sens = 1; this.invert = false; }
  get mode() { const i = this.in; return i.last === 'pad' && i.pad ? 'pad' : i.touch?.on ? 'touch' : i.locked ? 'mouse' : i.wantLock && !i.refused ? 'hold' : 'cursor'; }

  /** Called when the player gets a new aircraft. */
  take(p) { this.p = p; this.thr = p.f.ctl.thr; this.flap = p.f.ctl.flap; this.gearDown = p.f.gearT > 0.5; this.brake = 0; this.aimQ.copy(p.f.quat); level(this.aimQ, 1); this.baseQ.copy(this.aimQ); this.aim.copy(FWD).applyQuaternion(this.aimQ); this.wheel = p.f.onGround ? 1 : 0; this.target = null; this.keyPitch = 0; this.ease = 0; this.start = p.f.gearT > 0.5; if (this.in.touch) this.in.touch.thr = this.thr; if (this.g.carrier) this.g.carrier.auto = null; }
  /** Takes over the levers as an automatic landing left them. */
  sync() { const f = this.p.f; this.thr = f.ctl.thr; this.flap = f.ctl.flap; this.gearDown = f.gearT > 0.5; this.brake = 0; if (this.in.touch) this.in.touch.thr = this.thr; this.aimQ.copy(f.quat); level(this.aimQ, 1); this.baseQ.copy(this.aimQ); this.aim.copy(FWD).applyQuaternion(this.aimQ); }
  /** While the aircraft flies itself, the view drifts back to where it is going. */
  follow(dt) { const f = this.p.f; this.thr = f.ctl.thr; this.flap = f.ctl.flap; this.gearDown = f.gearT > 0.5; this.brake = f.ctl.brake; if (this.in.touch) this.in.touch.thr = this.thr; this.aimQ.slerp(f.quat, 1 - Math.exp(-dt * 2.2)); level(this.aimQ, dt * 3); this.aim.copy(FWD).applyQuaternion(this.aimQ); }

  /** Once per drawn frame: view, aim point and one-press actions. */
  frame(dt) {
    const I = this.in, p = this.p, m = this.mode; I.poll(); const zoomed = I.held('zoom'); this.zoom += ((zoomed ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 11)); const z = lerp(1, 0.32, this.zoom), s = 0.0021 * this.sens * z, inv = this.invert ? -1 : 1; let dx = I.mx * s, dy = I.my * s * inv; this.free = I.held('look') || (I.pad && (I.pad.lx || I.pad.ly)) || I.touch?.looking;
    if (this.free) { if (I.pad) { this.look.x = lerp(this.look.x, -I.pad.lx * 2.6, 1 - Math.exp(-dt * 6)); this.look.y = lerp(this.look.y, -I.pad.ly * 1.1, 1 - Math.exp(-dt * 6)); } else if (I.touch?.looking) { this.look.x -= I.touch.dx * 0.008; this.look.y -= I.touch.dy * 0.006; I.touch.dx = I.touch.dy = 0; } else if (m === 'mouse') { this.look.x -= dx * 1.4; this.look.y -= dy * 1.4; } else { this.look.x = -I.cx * 3; this.look.y = -I.cy * 1.2; } this.look.y = clamp(this.look.y, -1.35, 1.35); dx = dy = 0; } else { const k = Math.exp(-dt * 9); this.look.x = Math.abs(this.look.x) > Math.PI ? this.look.x - Math.sign(this.look.x) * Math.PI * 2 : this.look.x; this.look.x *= k; this.look.y *= k; }
    if (!p || p.out || !p.alive) return; const f = p.f;
    // a level frame that follows the nose, used when there is no captured mouse
    _a.copy(FWD).applyQuaternion(this.baseQ); this.baseQ.premultiply(_q.setFromUnitVectors(_a, f.fwd)); level(this.baseQ, dt * 2.6); if (this.g.extras.riding && this.cruise) { this.hands(); this.actions(dt); return; }
    if (m === 'mouse') { this.aimQ.multiply(_q.setFromAxisAngle(Y, -dx)).multiply(_q.setFromAxisAngle(X, -dy)); level(this.aimQ, dt * 2.2); this.aim.copy(FWD).applyQuaternion(this.aimQ); // the aim point may not run away behind the tail
      const a = this.aim.angleTo(f.fwd), top = 1.75; if (a > top) { this.aimQ.slerp(this.baseQ, clamp((a - top) / a)); this.aim.copy(FWD).applyQuaternion(this.aimQ); } } else {
      let x = 0, y = 0; if (m === 'cursor') { this.ease = I.seenMouse ? Math.min(1, (this.ease ?? 0) + dt * 0.7) : 0; x = I.cx * this.ease; y = I.cy * this.ease; if (this.free) x = y = 0; } else if (m === 'touch') { x = I.touch.x; y = I.touch.y; } y *= inv; const r = Math.hypot(x, y), dead = m === 'touch' ? 0.08 : 0.05, k = r < dead ? 0 : ((r - dead) / (1 - dead)) / r, ang = 0.62 * (0.55 + 0.45 * r) * z; this.aimQ.copy(this.baseQ).multiply(_q.setFromAxisAngle(Y, -x * k * ang * 1.15)).multiply(_q.setFromAxisAngle(X, -y * k * ang)); this.aim.copy(FWD).applyQuaternion(this.aimQ); }
    this.actions(dt);
  }

  actions(dt) {
    const I = this.in, p = this.p, f = p.f, g = this.g, b = g.battle, say = (t) => g.hud.note(t); const d = g.extras.open ? 0 : I.digit(); if (d && p.groups[d - 1]) { p.pick(d - 1); g.sound?.ui('select'); } if (I.pressed('next') || I.wheel) { p.next(I.wheel < 0 ? -1 : 1); g.sound?.ui('select'); }
    if (I.pressed('gear') && !(f.onGround && f.speed < 5)) { if (!f.onGround) { this.gearDown = !this.gearDown; f.gearT = this.gearDown ? 1 : 0; const hk = this.hooked(p, b); if (hk) f.hookT = this.gearDown ? 1 : 0; say(`Gear ${hk ? 'and hook ' : ''}${this.gearDown ? 'down' : 'up'}`); g.sound?.gear(); } } if (I.pressed('flap')) { this.flap = this.flap < 0.1 ? 0.5 : this.flap < 0.7 ? 1 : 0; say(['Flaps up', 'Flaps take-off', 'Flaps landing'][Math.round(this.flap * 2)]); g.sound?.ui('switch'); }
    if (I.pressed('radar') && p.spec.radar) { p.radarOn = !p.radarOn; if (!p.radarOn) p.unlock('off'); say(p.radarOn ? 'Radar on' : 'Radar silent'); g.sound?.ui('switch'); } if (I.pressed('tanks') && p.fixed.some((i) => i.w.kind === 'tank')) { p.dropTanks(); say('Tanks away'); } if (I.pressed('nozzle')) { if (p.spec.vtol) this.nozzles(p, say); else if (p.spec.cv && !f.onGround) { f.hookT = f.hookT > 0.5 ? 0 : 1; say(f.hookT ? 'Hook down' : 'Hook up'); g.sound?.ui('switch'); } } if (I.pressed('auto') && b.ground.list.length) g.carrier.toggle();
    if (I.pressed('lock')) this.lock(); if (I.held('eject')) { this.ejectT += dt; if (this.ejectT > 0.9) { this.ejectT = 0; p.eject(); } } else this.ejectT = 0; if (I.pressed('cam')) g.cam.next(); if (I.pressed('padlock')) g.cam.padlock = !g.cam.padlock;
    this.solve(p, b, dt);
  }

  /** While the player looks at something else, the jet goes straight on and keeps clear of the ground. */
  steady() { const f = this.p.f, l = Math.hypot(f.fwd.x, f.fwd.z) || 1; this.cruise = { x: f.fwd.x / l, z: f.fwd.z / l, y: this.p.pos.y }; }
  hands() { const c = this.cruise, q = this.p.pos, T = this.g.battle.ground; let top = 0; for (let d = 0; d <= 6000; d += 750) top = Math.max(top, T.surface(q.x + c.x * d, q.z + c.z * d, 1e5) - d * 0.12); this.aim.set(c.x, clamp((Math.max(c.y, top + 350) - q.y) / 1800, -0.1, 0.55), c.z).normalize(); }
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
    const p = this.p, b = this.g.battle, w = p.arms?.w, L = this.candidates(); if (!L.length) { p.unlock('off'); p.gtgt = null; this.target = null; this.g.hud.note('Nothing near the aim point', 1); this.g.sound?.ui('deny'); return; } const cur = w && w.kind !== 'aam' ? p.gtgt : this.target; let t = L[0].o; if (t === cur && L[1]) t = L[1].o;
    if (t.kind === 'unit') { p.gtgt = t; this.g.sound?.ui('lock'); return; } this.target = t; if (p.spec.radar && p.radarOn && !p.radarOut) { if (!p.lockOn(t)) { p.unlock('off'); this.g.sound?.ui('select'); } } else this.g.sound?.ui('select');
  }

  /** Every simulation step: fly towards the aim point, with keys on top. */
  control(p, dt) {
    if (this.g.carrier.auto && this.g.carrier.steer(p, dt)) { p.look = this.aim; return; }
    const I = this.in, f = p.f, c = f.ctl, up = I.held('thrUp'), dn = I.held('thrDn'); let a = I.pad ? I.pad.thr : 0; if (I.touch?.on) this.thr = I.touch.thr ?? this.thr; const ab = p.spec.T[1] > p.spec.T[0] * 1.05;
    if (up || a > 0.1) { if (this.thr < 1) this.thr = Math.min(1, this.thr + dt * 0.5 * (a > 0.1 ? a : 1)); else { this.hold = (this.hold ?? 0) + dt; if (ab && this.hold > 0.22) this.thr = 1.1; } } else this.hold = 0; if (dn || a < -0.1) { if (this.thr > 1) this.thr = 0.999; else this.thr = Math.max(0, this.thr - dt * 0.55 * (a < -0.1 ? -a : 1)); } c.thr = this.thr; if (I.touch?.on) I.touch.thr = this.thr; if (p.spec.vtol && f.nozT > 60 && !f.exit) { if (!f.aid && !f.onGround && f.ias < 80) f.aid = { vy: 0, vf: 0, vs: 0, yaw: 0 }; if (f.aid) this.hovering(p, up, dn, a); }
    if (I.pressed('brake') && !this.bq) { this.brake = this.brake ? 0 : 1; this.bq = true; this.g.sound?.ui('switch'); } else if (!I.pressed('brake')) this.bq = false; c.brake = this.brake; c.flap = this.flap; f.gearT = this.gearDown ? 1 : 0;
    // on the ground the throttle-down key works the wheel brakes
    if (f.onGround) { if (up || this.thr > 0.12) this.wheel = 0; if (dn && this.thr <= 0.02) this.wheel = 1; } else this.wheel = 0; c.wheel = this.wheel;
    const roll = I.axis('rollL', 'rollR', 'ArrowLeft', 'ArrowRight'), yaw = I.axis('yawL', 'yawR'), pit = (I.held('pitchUp') ? 1 : 0) - (I.held('pitchDn') ? 1 : 0); this.keyPitch = approach(this.keyPitch, pit, dt * 5); const away = this.g.extras.riding;
    if (I.pad && !away) { const y = I.pad.y * (this.invert ? -1 : 1); c.pitch = Math.sign(y) * Math.abs(y) ** 1.4 * (y > 0 ? 1 : 0.7); c.roll = Math.sign(I.pad.x) * Math.abs(I.pad.x) ** 1.4; c.yaw = yaw; } else {
      steer(f, this.aim, c, { level: 1, soft: 1, gain: 3 }); if (f.onGround) { c.roll = 0; const L = _a.copy(this.aim).applyQuaternion(_q.copy(f.quat).conjugate()); c.yaw = clamp(Math.atan2(L.x, -L.z) * 2.2, -1, 1); this.vr = clamp(stallSpeed(f, this.flap) * 0.98, 56, 96); c.pitch = f.ias > this.vr ? clamp(L.y * 2.2, -0.2, 0.55) : 0; }
      if (roll) { c.roll = roll; if (!pit) c.pitch *= 0.35; } if (yaw) c.yaw = yaw; if (this.keyPitch) { c.pitch = this.keyPitch > 0 ? this.keyPitch : this.keyPitch * 0.8; } }
    c.over = I.held('brake') && c.pitch > 0.9 && p.spec.tvc; const T = p.trig; T.gun = I.held('gun') && !away; if (I.held('fire') && !away) { if (p.arms && (p.arms.w.kind === 'rocket' || p.arms.w.kind === 'bomb') ? true : !this.fq) { T.fire = true; this.fq = true; } } else { this.fq = false; T.fire = false; } if (I.held('flare')) { T.flare = true; if (I.touch?.on) T.chaff = true; } if (I.held('chaff')) T.chaff = true;
    p.look = this.aim; const t = this.target; if (t && (!t.alive || t.out)) this.target = null; if (this.target && !p.lock && p.spec.radar && p.radarOn && !p.radarOut && (this.rt = (this.rt ?? 0) - dt) < 0) { this.rt = 0.35; if (radarSees(p, this.target, this.g.battle.terrain)) p.lockOn(this.target); } p.aimAt = this.target; p.soft = this.target && this.g.battle.tracked(p.team, this.target) ? this.target : null; p.tgtOf = this.target; if (p.gtgt?.dead) p.gtgt = null;
  }

  /** Gun lead point and bomb fall line for the HUD. */
  solve(p, b) {
    const s = this.sol, f = p.f, t = this.target ?? p.lock ?? this.nearest(p, b), g = p.gun.g; s.lead = null; if (t && t.alive) { const d = p.pos.distanceTo(t.pos); s.dist = d; if (d < 2600) { const tm = lead(p.pos, f.vel, t, g.v * (1 - Math.min(0.3, d * 0.0001)), s.gun, 1); s.lead = t; s.t = tm; s.gun.add(p.pos); s.range = d; } } s.fall = null; const w = p.arms?.w; if (w && p.arms.n > 0 && (w.kind === 'bomb' || w.kind === 'rocket') && !f.onGround) { const tt = fallPoint(p, w, b.terrain, (s.fallP ??= new V3()), p.arms.items.find((i) => i.rounds)?.pos); if (tt) { s.fall = s.fallP; s.fallT = tt; } }
  }
  nearest(p, b) { let best = null, bs = 1; for (const [t] of b.track[p.team]) { if (!t.alive || t.out) continue; _a.subVectors(t.pos, p.pos); const d = _a.length(); if (d > 2400) continue; const a = _a.angleTo(f0(p)); if (a < 0.6 && a + d / 4000 < bs) { bs = a + d / 4000; best = t; } } return best; }
}
const f0 = (p) => p.f.fwd;
export { smooth, DEG };
