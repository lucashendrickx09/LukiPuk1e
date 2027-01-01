// Going home: what the deck crew and the landing officer tell the pilot, the path
// down to the wires, and landings that fly themselves, on a ship or on an airfield.
import * as THREE from 'three';
import { Hoverer, Lander, NOM, appSpeed, glide, lift, spotFor, toShip } from '../sim/deck.js';
import { FieldLander, need } from '../sim/field.js';
import { edgeAt, strip } from '../data/ships.js';
import { DEG, clamp } from '../lib/util.js';
import { level } from './player.js';

const _q = new THREE.Quaternion(), _v = new THREE.Vector3();

export class Carrier {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.auto = null; this.call = null; this.callT = 0; this.hint = null; this.mode = null; this.u = null; this.o = {}; this.waved = false; this.said = 0; this.fade = 0; this.last = null; this.want = null; this.wantT = 0; }

  /** Once per drawn frame: works out what the pilot is doing and what they need to know. */
  update(dt) {
    const g = this.g, b = g.battle, p = g.player.p; this.hint = this.mode = null; this.fade = Math.max(0, this.fade - dt * 1.5); if (this.call && g.hud.t - this.call.at > 2.4) this.call = null; if (!b || !p || !p.alive || p.out) { this.want = null; return; } if ((this.wantT -= dt) <= 0) { this.wantT = 0.25; this.want = b.mode === 'duel' || (b.endless && !b.naval) ? null : need(p, b.mission && !b.net ? b.mission : null); } if (!b.naval) return this.field(p, b); if (!b.ground.list.length) return; const f = p.f, u = (this.u = b.ground.near(p.pos, p.team, 16000)), R = p.rail, K = (a) => g.keyName(a), touch = g.input.touch?.on; this.dist = b.ground.d; if (!u) return;
    if (R && R.kind !== 'trap') { this.mode = 'launch'; this.launch(p, R, f, K, touch); return; }
    if (R) { this.mode = 'stop'; if (R.phase === 'stop') this.hint = p.fill > 0 ? null : 'Throttle back: the crew takes over'; return; }
    if (p.spec.vtol) { if (f.onGround && f.deck) { if (f.nozT > 70 && !(p.fill > 0)) this.hint = f.conv < 0.97 && p.spec.stovl ? 'Doors opening' : touch ? 'Throttle up to rise' : `Hold ${K('thrUp')} to rise, let go to hang in the air`; this.mode = 'deck'; return; } if (f.nozzle > 45 && this.dist < 900) { this.mode = 'hover'; this.plan(p, u); if (p.offT != null && b.time - p.offT < 25 || this.dist < 90 && f.vel.y > -0.5 && b.time - (this.up ?? -99) < 25) this.hint = `${touch ? 'Nozzles' : K('nozzle')}: turn to forward flight`; } return; }
    if (!u.D.land) return; const o = glide(p, u, this.o), a = u.ry + u.D.land.a * DEG, on = -f.fwd.x * Math.sin(a) - f.fwd.z * Math.cos(a); if (f.onGround) { if (f.deck) this.mode = 'deck'; return; }
    if (o.d > 2600 && this.waved) this.waved = false; if (o.d > -80 && o.d < 11000 && on > 0.55 && o.h < 900 && Math.abs(o.lat) < 260 + o.d * 0.55) { this.mode = 'approach'; o.va = appSpeed(f); o.fast = f.ias / o.va - 1; if (o.d < 7000) this.officer(p, f, o, dt); }
  }

  /** On the way to an airfield and on its runway. */
  field(p, b) {
    const g = this.g, f = p.f, L = this.auto, K = (a) => g.keyName(a), touch = g.input.touch?.on; if (L) { this.hint = L.phase === 'out' ? 'Flying home to land' : L.phase === 'in' ? 'Coming in to land' : 'Braking'; return; } if (b.mode === 'duel' || b.endless || !f.onGround || p.fill > 0) return; const h = b.homeOf(p.team);
    if (p.wants(true) && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < 4200 && !g.player.start) this.hint = touch ? 'Throttle down and stop: the ground crew does the rest' : `Hold ${K('thrDn')} to stop: the ground crew does the rest`;
  }

  launch(p, R, f, K, touch) {
    const full = touch ? 'Throttle all the way up' : `Hold ${K('thrUp')} for full throttle`; if (R.phase === 'salute') this.hint = 'The launch officer salutes: here it comes'; else if (R.phase !== 'ready') return; else if (p.spec.vtol) { const st = p.spec.stovl; this.hint = f.nozT < 4 ? (touch ? 'Tap Nozzles once for a short take-off, twice to rise straight up' : `${K('nozzle')} for a short take-off, twice to rise straight up`) : st && f.conv < 0.97 ? 'Lift fan doors opening' : full; } else if (R.kind === 'run' && p.spec.T[1] > p.spec.T[0] * 1.05) this.hint = touch ? 'Throttle all the way up, into reheat' : `Hold ${K('thrUp')} until the reheat lights`; else this.hint = full;
  }

  /** The landing officer: short calls about the worst mistake, and the order to go round. */
  officer(p, f, o, dt) {
    if ((this.callT -= dt) > 0) return; const n = o.gs - NOM, s = (t, bad = 0, gap = 1.9) => { this.callT = gap; this.call = { t, bad, at: this.g.hud.t }; this.g.sound?.say?.(t, 1.2, bad ? 3 : 2, 'deck'); }; const near = o.d < 1900; if (this.auto) return;
    if (f.gear < 0.9 && o.d < 3400) return s('Gear', 1); if (f.hook < 0.8 && o.d < 3000) return s('Hook', 1); if (!near) { if (o.d < 3000 && this.said !== 1) { this.said = 1; s('Three quarters of a mile, call the light', 0, 2.6); } return; }
    if (!this.waved && o.d < 800 && o.d > 90 && (Math.abs(o.line) > 2.3 || n < -1.3 || n > 1.7 || o.fast < -0.12 || o.fast > 0.24)) { this.waved = true; this.said = 0; return s('Wave off, wave off', 1, 3); } if (this.waved || o.d < 70) return;
    if (n < -0.5) return s(n < -0.9 ? 'Power, power' : 'A little power', n < -0.9 ? 1 : 0); if (o.fast < -0.07) return s('You are slow', 1); if (Math.abs(o.line) > 0.75) return s(o.line > 0 ? 'Come left' : 'Right for line-up'); if (n > 0.6) return s('You are high'); if (o.fast > 0.13) return s('You are fast'); if (o.d < 1100 && this.said !== 2) { this.said = 2; s('Looking good, keep it coming', 0, 2.4); }
  }

  /** Everything the small deck plan needs while hovering near the ship. */
  plan(p, u) { const f = p.f, q = toShip(u, f.pos.x, f.pos.z, this.at ??= { x: 0, z: 0 }), s = spotFor(p, u), H = (this.H ??= {}); H.x = q.x; H.z = q.z; H.spot = s; H.off = Math.hypot(q.x - s[0], q.z - s[1]); H.h = f.pos.y + Math.min(...f.wheels.map((w) => w.y)) - lift(u, s[0], s[1], u.D.y); const c = Math.cos(u.ry), n = Math.sin(u.ry), vx = f.vel.x - u.vel.x, vz = f.vel.z - u.vel.z; H.vx = vx * c - vz * n; H.vz = vx * n + vz * c; H.hd = Math.atan2(f.fwd.x, -f.fwd.z) + u.ry; H.over = q.x < (edgeAt(u.D.xr, clamp(q.z, -u.D.L / 2, u.D.L / 2)) || 0) + 2 && q.x > (edgeAt(u.D.xl, clamp(q.z, -u.D.L / 2, u.D.L / 2)) || 0) - 2 && Math.abs(q.z) < u.D.L / 2; }

  /** Middle of the approach path d metres before the aiming point, in the world. */
  gate(u, d, out) { const o = this.o, [x, z] = strip(u.D, (o.aim ?? 70) - d), c = Math.cos(u.ry), n = Math.sin(u.ry); return out.set(u.pos.x + x * c + z * n, u.pos.y + u.D.y + d * Math.tan(NOM * DEG), u.pos.z - x * n + z * c); }

  // ---- landings that fly themselves -----------------------------------------------------------
  toggle() {
    const g = this.g, p = g.player.p, b = g.battle, no = (t) => { g.hud.note(t, 1); g.sound?.ui('deny'); }; if (this.auto) { this.stop('You have control'); return; } if (!b.naval) { if (b.mode === 'duel') return no('No landing in a duel'); if (p.f.onGround) return no('Already on the ground'); if (p.f.hurt.pilot > 0.7) return no('Too badly hurt'); this.auto = new FieldLander(p, b.homeOf(p.team)); this.held = 0; p.trig.gun = p.trig.fire = false; g.hud.note(`Flying home to land. ${g.input.touch?.on ? 'The stick' : `${g.keyName('auto')} or the stick`} takes over`); g.sound?.ui('lock'); return; } const u = b.ground.near(p.pos, p.team, 30000); if (!u) return no('No friendly carrier within 30 km'); if (p.f.onGround) return no('Already on deck'); if (p.spec.vtol ? !u.D.spots.length : !u.D.land || !p.spec.cv) return no(`The ${g.name(p.id)} cannot land on this ship`); if (p.f.hurt.pilot > 0.7) return no('Too badly hurt');
    this.auto = p.spec.vtol ? new Hoverer(p, u) : new Lander(p, u); this.held = 0; g.hud.note(`Automatic landing on. ${g.keyName('auto')} or the stick takes over`); g.sound?.ui('lock');
  }
  stop(why) { if (!this.auto) return; this.auto = null; const g = this.g, P = g.player, f = P.p?.f; if (f) { f.ctl.brake = 0; P.sync(); } if (why) g.hud.note(why); g.sound?.ui('switch'); }
  /** Runs instead of the player's own steering while an automatic landing is under way. */
  steer(p, dt) {
    const I = this.g.input, P = this.g.player, f = p.f, hands = I.held('pitchUp') || I.held('pitchDn') || I.axis('rollL', 'rollR', 'ArrowLeft', 'ArrowRight') || (I.pad && Math.hypot(I.pad.x, I.pad.y) > 0.5) || (I.touch?.on && Math.hypot(I.touch.x, I.touch.y) > 0.6); this.held = hands ? this.held + dt : 0; if (this.held > 0.25) { this.stop('You have control'); return false; }
    if (this.auto.field) { p.trig.gun = p.trig.fire = false; if (I.held('flare')) p.trig.flare = true; if (I.held('chaff')) p.trig.chaff = true; if (this.auto.step(dt) === 'done') { this.auto = null; f.ctl.thr = 0; P.sync(); P.wheel = 1; f.ctl.wheel = 1; return true; } P.follow(dt); return true; }
    if (p.rail || !this.auto.u || this.auto.u.dead) { this.auto = null; P.sync(); return true; } const ph = this.auto.step(dt); if (ph === 'done') { this.auto = null; f.ctl.thr = 0; P.sync(); return true; } P.follow(dt); return true;
  }

  // ---- what the ship reports ----------------------------------------------------------------------
  hear(e, d) {
    const g = this.g, me = g.player.p; if (e === 'lined' && d.p === me) { this.auto = null; this.fade = 1; g.player.take(me); g.cam.fresh = true; return; } if (e !== 'deck' || d.p !== me) return; const t = d.trap;
    if (d.what === 'trap') { g.say(`${t.grade} landing`, `Wire ${t.wire} of ${t.of}${t.high ? `, a little ${t.high}` : ''}${t.line ? `, ${t.line} of the line` : ''}`, 3, t.pts < 45); this.auto = null; this.last = t; } else if (d.what === 'vland') { g.say(`${t.grade} landing`, `${t.off.toFixed(1)} m from the middle of the spot`, 3, t.pts < 45); this.last = t; } else if (d.what === 'bolter') { g.say('No wire', 'Full throttle, go round again', 2.6, true); g.sound?.say?.('Bolter, bolter', 1, 4, 'deck'); if (this.auto) this.auto.up = 9; } else if (d.what === 'free') this.up = g.battle.time; else if (d.what === 'respot') { this.fade = 1; g.player.take(me); g.cam.fresh = true; } else if (d.what === 'away') { this.up = g.battle.time; g.hud.note(`Airborne. ${g.input.touch?.on ? 'Gear' : g.keyName('gear')} brings the gear up`); }
  }
}
export { _q, _v, level };
