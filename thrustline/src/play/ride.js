// The camera that follows a weapon: from the rail to the target, with what it is
// homing on, how fast it goes and how long it still needs. Meanwhile the jet flies
// on by itself, and any danger puts the player back in the seat at once.
import * as THREE from 'three';
import { clamp, damp, lerp } from '../lib/util.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), O = new V3();
const W = '#f3fff6', R = '#ff6a4d', YE = '#ffd36b', G = '#b4ffc4', DIM = 'rgba(214,238,226,.72)', LAB = '"Barlow Condensed",sans-serif';
/** A key held for less than this many seconds counts as a tap: the view then stays with the weapon until the next tap. */
const TAP = 0.32;
/** Seconds of flight left at which a missile coming at the player ends the ride. */
const ALARM = 6.5;

/** The player's weapons that are still on their way, oldest first. */
export const flying = (E) => (E.mine = (E.mine ?? []).filter((o) => o.alive));
/** What a weapon is after: the thing it was fired at, unless a decoy has fooled it. */
export const quarry = (o) => { const t = o.tgt?.kind === 'decoy' ? null : o.tgt ?? o.goal; return t?.pos ? t : null; };
/** What is guiding it, in a few plain words, and whether that is good news. */
export function state(o) {
  const w = o.w; if (w.kind === 'bomb') return ['Falling', 1]; if (o.tgt?.kind === 'decoy') return [`Fooled by ${o.tgt.type === 'chaff' ? 'chaff' : 'a flare'}`, 0]; if (!o.tgt && w.kind === 'aam' && !(w.k === 'arh' && !o.act)) return ['Lost its target', 0]; if (w.kind !== 'aam') return [w.sea ? 'Low over the water' : 'On its way', 1]; return [w.k === 'ir' ? 'Homing on the heat' : w.k === 'arh' && o.act ? 'Homing by itself' : 'Guided by your radar', 1];
}

/** Remembers something the player has fired, and offers to go with it. */
export function follow(E, o) {
  if (o.w.kind === 'rocket') return; const g = E.g, P = g.player; E.last = o; flying(E).push(o); const far = o.d0 || 0;
  if (E.set.ride === 'auto' && !E.ride && far > 5000 && !g.warn.missiles.length && !P.as?.behind && !P.near.some((q) => q.t !== o.tgt && q.d < 4500) && !g.sight?.on) E.autoT = 0.55; else if (E.used < 2 && E.tipT < 2 && !g.sight?.on && (o.w.kind !== 'aam' || far > 4500)) { E.tipT++; g.hud.note(E.key('ride', '%k: follow it to the target')); }
}

const begin = (E, o, stay = false) => { const g = E.g; E.ride = { o, w: o.w, t: quarry(o), dead: 0, a: 0, stay, held: 0, pos: o.pos.clone(), dir: o.dir.clone(), v: o.dir.clone(), at: g.hud.t, d: o.d0 || 0 }; E.used++; g.player.steady(); g.sound?.ui('select'); };
export function stop(E, why = '') { if (!E.ride) return; const g = E.g; E.ride = null; E.quietT = 0.25; g.cam.fresh = true; g.player.settle?.(); if (g.sight?.on) g.sight.enter(); if (why) g.hud.note(why, 1); }

/** Hit or miss, found out from the news of the battle. */
export function hear(E, e, d) { const r = E.ride; if (!r) return; if (e === 'mhit' && d.m === r.o) r.res ??= 'Hit'; else if (e === 'kill' && d.p === (r.t ?? 0) && (r.res || r.dead > 0)) r.res = 'Destroyed'; else if (e === 'unitdead' && d.u === (r.t ?? 0)) r.res = 'Destroyed'; else if (e === 'hurt' && d.p === E.g.player.p && d.by && !r.dead) stop(E, 'You are being hit'); }

/** Once per picture: starts and ends the ride. */
export function watch(E, dt) {
  const g = E.g, I = g.input, P = g.player, p = P.p, live = p?.alive && !p.out && !p.f.onGround, l = flying(E), hit = I.pressed('ride'), on = I.held('ride'), r = E.ride; E.quietT = Math.max(0, (E.quietT ?? 0) - dt); if (E.last && !E.last.alive && !r) E.last = l.at(-1) ?? null;
  if (!r) { if (!live) return; if (E.autoT > 0 && (E.autoT -= dt) <= 0 && E.last?.alive && !g.warn.missiles.length) return begin(E, E.last, true); if ((hit || (on && !E.quietT && E.was !== 'done')) && E.last?.alive && E.last.t > 0.2) begin(E, E.last); if (!on) E.was = ''; return; }
  if (!live) return stop(E); r.a += dt; if (on) r.held += dt; else if (!r.stay) { if (r.held < TAP && r.a < 0.8) r.stay = true; else if (!r.dead) { return stop(E); } }
  if (r.stay && hit && r.a > 0.1) { E.was = 'done'; return stop(E); } if (I.pressed('chase') || (I.pressed('gun') && r.a > 0.5)) return stop(E); const bad = g.warn.missiles.some((m) => { const d = m.pos.distanceTo(p.pos), v = _a.subVectors(m.vel, p.vel).dot(_b.subVectors(p.pos, m.pos)) / d; return v > 40 && d / v < ALARM; }); if (bad) return stop(E, 'Missile warning: back in your jet'); if (P.as?.behind && P.as.behind.pos.distanceTo(p.pos) < 950) return stop(E, 'Enemy behind you: back in your jet');
  if ((I.pressed('next') || I.wheel) && l.length > 1) { const i = l.indexOf(r.o), o = l[(i + 1) % l.length]; Object.assign(r, { o, w: o.w, t: quarry(o), dead: 0, res: null, slow: false, d: o.d0 || 0 }); }
  const s = g.stage.shots.get(r.o); if (r.o.alive) {
    r.pos.copy(s?.at ?? r.o.pos); r.dir.copy(r.o.dir); const t = quarry(r.o); if (t) r.t = t; r.lost = t || r.o.w.kind === 'bomb' ? 0 : (r.lost ?? 0) + dt; if (r.w.kt && (r.o.eta ?? 9) < 1.2) return stop(E); if (r.lost > 2.4) return stop(E, 'It has lost its target');
    if (t) { const d = r.pos.distanceTo(t.pos), v = Math.max(60, -_a.subVectors(r.o.vel, t.vel ?? O).dot(_b.subVectors(r.pos, t.pos)) / Math.max(d, 1)); r.left = d; r.eta = d / v; if (!r.slow && r.eta < 0.5 && r.a > 1 && E.set.slowmo !== false && !g.still) { r.slow = true; E.slowT = Math.max(E.slowT, 0.6); } }
  } else { if (r.w.kt) return stop(E); if (!r.dead) { r.res ??= r.t?.dead || (r.t && r.t.alive === false) ? 'Destroyed' : r.t && r.w.kind !== 'aam' && r.pos.distanceTo(r.t.pos) < 70 + (r.t.size ?? 0) ? 'Hit' : r.w.kind === 'bomb' ? '' : 'Missed'; } r.dead += dt; if (r.dead > 1.7) { const n = l.at(-1); if ((on || r.stay) && n && n !== r.o) begin(E, n, r.stay); else { E.was = 'done'; stop(E); } } }
}

/** The picture: a little behind the weapon, with what it is after held in view, and back from the place where it goes off. */
export function view(E, C, dt) {
  const g = E.g, c = C.c, r = E.ride, L = r.w.L ?? 3, P = g.player, v = r.v, dead = r.dead > 0; C.live = false; C.t += dt; g.stage.camHides = false; c.userData.inside = false; const early = Math.max(0, 1 - r.a * 1.3) ** 2; let far = (L * 1.75 + 3.4) * (1 + 1.6 * early), up = L * 0.34 + 0.9;
  _a.copy(r.dir); if (r.t && !dead) { _b.subVectors(r.t.pos, r.pos); const d = _b.length(); if (d > 4) { _b.divideScalar(d); if (_b.dot(r.dir) > 0.35) _a.lerp(_b, 0.62).normalize(); } } if (dead) { const k = 1 - Math.max(0, 1 - r.dead / 0.6) ** 3, d = 48 + Math.sqrt(r.w.wh ?? 20) * 7; far = lerp(far, d, k); up = lerp(up, d * 0.34, k); } else v.lerp(_a, 1 - Math.exp(-dt * 5.5)).normalize();
  _b.copy(v); if (P.look.x || P.look.y) { _b.applyQuaternion(_q.setFromAxisAngle(Y, P.look.x)); _c.crossVectors(_b, Y).normalize(); _b.applyQuaternion(_q.setFromAxisAngle(_c, clamp(P.look.y, -1.1, 1.1))); }
  C.pos.copy(r.pos).addScaledVector(_b, -far); C.pos.y += up; const gy = g.battle.ground.surface(C.pos.x, C.pos.z, C.pos.y + 3) + 2; if (C.pos.y < gy) C.pos.y = gy; _a.copy(r.pos).addScaledVector(_b, dead ? 0 : 18).sub(C.pos).normalize(); _m.lookAt(O, _a, Math.abs(_a.y) > 0.98 ? _c.copy(Y).applyQuaternion(C.q) : Y); C.q.setFromRotationMatrix(_m); c.quaternion.copy(C.q);
  const a = g.still ? 0 : (g.world.fx.shake * 0.02 + (r.o.burning && !dead ? 0.0022 : 0)) * (g.settings.shake ?? 1), t = C.t; if (a > 1e-5) c.quaternion.multiply(_q.setFromAxisAngle(X, a * Math.sin(t * 71))).multiply(_q.setFromAxisAngle(Y, a * Math.sin(t * 83 + 2)));
  c.position.copy(C.pos); C.rf = damp(C.rf ?? 60, dead ? 56 : 58 + clamp((r.o.vel?.length() ?? 0) / 1100) * 16, 3, dt); const nf = C.rf * (c.aspect < 1 ? 1.18 : 1); if (Math.abs(nf - c.fov) > 0.01 || c.near !== 0.1) { c.fov = nf; c.near = 0.1; c.updateProjectionMatrix(); }
}

/** Drawn over the picture: two dark bands with the weapon below and its target above. */
export function draw(E, H) {
  const g = E.g, r = E.ride, s = H.s, k = H.x, cx = H.w / 2, o = r.o, t = r.t, tc = g.input.touch?.on, p = g.player.p, dead = r.dead > 0, bar = Math.min(H.h * 0.09, 52 * s), top = g.safeTop ?? 0, nm = !t ? '' : t.kind === 'plane' ? t.slot?.ace ? t.name : g.name(t.id) : t.name ?? '', slim = H.w < 620; k.fillStyle = 'rgba(0,0,0,.74)'; k.fillRect(0, 0, H.w, bar + top); k.fillRect(0, H.h - bar, H.w, bar);
  const y = H.h - bar / 2, met = H.u === 'metric', gap = (slim ? 78 : 150) * s; H.text(r.w.name, cx, y, { c: W, s: 17, a: 'center', f: LAB, w: 700 }); if (!dead) { H.text(`${H.spd(o.vel.length())} ${met ? 'km/h' : 'kt'}`, cx - gap, y, { c: G, s: 14, a: 'right' }); if (t) H.text(slim ? H.rng(r.left ?? 0) : `${H.rng(r.left ?? 0)}   ${Math.max(0, r.eta ?? 0).toFixed(r.eta < 10 ? 1 : 0)} s`, cx + gap, y, { c: YE, s: 14 }); else if (r.w.kind === 'bomb') H.text(`${H.alt(Math.max(0, o.pos.y - g.battle.terrain.surface(o.pos.x, o.pos.z)))} ${met ? 'm' : 'ft'} up`, cx + gap, y, { c: YE, s: 14 }); }
  const [say, ok] = state(o), y1 = top + bar / 2; if (!dead) { H.text(nm ? `${nm}` : say, cx, y1 - (nm ? 8 * s : 0), { c: W, s: 16, a: 'center', f: LAB, w: 700 }); if (nm) H.text(say, cx, y1 + 10 * s, { c: ok ? G : YE, s: 13, a: 'center', f: LAB, w: 500 }); }
  if (r.d > 500 && t && !dead) { const w = Math.min(H.w * 0.5, 380 * s), v = clamp(1 - (r.left ?? r.d) / r.d); k.fillStyle = 'rgba(255,255,255,.18)'; k.fillRect(cx - w / 2, H.h - bar - 3 * s, w, 3 * s); k.fillStyle = YE; k.fillRect(cx - w / 2, H.h - bar - 3 * s, w * v, 3 * s); }
  if (tc) { if (!slim) H.text(`Your jet flies on: ${H.alt(p.pos.y)} ${met ? 'm' : 'ft'}, ${H.spd(p.f.ias)} ${met ? 'km/h' : 'kt'}`, 18 * s, y1, { c: DIM, s: 13, f: LAB, w: 500 }); } else if (!slim) { H.text(`Your jet flies on: ${H.alt(p.pos.y)} ${met ? 'm' : 'ft'}, ${H.spd(p.f.ias)} ${met ? 'km/h' : 'kt'}`, 18 * s, y1, { c: DIM, s: 13, f: LAB, w: 500 }); H.text(`${E.key('ride', '%k')}: back to your jet${flying(E).length > 1 && !tc ? `     ${g.keyName('next')}: next weapon` : ''}`, H.w - 18 * s, y1, { c: DIM, s: 13, a: 'right', f: LAB, w: 500 }); } else H.text(`${E.key('ride', '%k')}: back`, H.w - 12 * s, y1, { c: DIM, s: 12, a: 'right', f: LAB, w: 500 });
  if (dead && r.res) H.text(r.res, cx, H.h * 0.165 + top, { c: r.res === 'Missed' ? YE : W, s: 34, a: 'center', f: LAB, w: 700, halo: 5 }); if (!t || dead || !(r.left > 45)) return; const m = (E.o ??= {}); H.pr(t.pos, m); if (!m.in) return; const z = clamp((t.kind === 'plane' ? 11000 : (t.size ?? 10) * 900) / r.left, 9, 46) * s, c = ok ? R : YE; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) H.line([m.x + i * z, m.y + j * z * 0.55, m.x + i * z, m.y + j * z, m.x + i * z * 0.55, m.y + j * z], c, 1.8);
}
