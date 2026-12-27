// What the display shows in a fight: where to point the gun, when a missile
// will hit, who is near, who is behind, and how well the jet turns just now.
import { DEG, TAU, clamp } from '../lib/util.js';
import { edge } from '../sim/flight.js';
import { GUN } from './assist.js';

const G = '#b4ffc4', W = '#f3fff6', R = '#ff6a4d', Y = '#ffd36b', DIM = 'rgba(180,255,196,.55)', LAB = '"Barlow Condensed",sans-serif';
const m = {}, q = {};

/** The ring to put the nose on: yellow from afar, red in range, white with “Fire” when the rounds will hit. */
export function gunMark(H, p, P) {
  const S = P.sol, s = H.s, t = S.lead; if (!t || p.gun.ammo <= 0) return; H.pr(S.gun, m); if (!(m.z > 0)) return; const near = S.range < GUN, hot = S.fire, r = (hot ? 19 : near ? 17 : 13) * s, c = hot ? W : near ? R : Y, j = H.g.stage.jets.get(t);
  if (near) { H.pr(j ? j.pos : t.pos, q); const dx = m.x - q.x, dy = m.y - q.y, l = Math.hypot(dx, dy); if (q.z > 0 && l > r + 14 * s) H.line([q.x + (dx / l) * 13 * s, q.y + (dy / l) * 13 * s, m.x - (dx / l) * (r + 1), m.y - (dy / l) * (r + 1)], hot ? W : 'rgba(255,106,77,.75)', 1.4); }
  H.ring(m.x, m.y, r, c, hot ? 3.4 : near ? 2.6 : 2); H.ring(m.x, m.y, 1.6, c, 2); H.ring(m.x, m.y, r + 5 * s, c, 2.4, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - S.range / 2600));
  if (hot) H.text('Fire', m.x, m.y + r + 20 * s, { c: H.t % 0.24 < 0.13 ? W : R, s: 18, a: 'center', f: LAB, w: 700 }); else if (near) H.text('In range', m.x, m.y + r + 18 * s, { c, s: 12, a: 'center', f: LAB, w: 700 });
}

/** Why a missile cannot be fired with a good chance now, or that it can. */
export function cue(S, w, d, z) {
  if (w.kind !== 'aam') return d < z.min ? ['Too close', Y] : d < z.max ? ['Shoot', R, 2] : ['Too far', DIM]; if (d < z.min) return ['Too close', Y]; if (d > z.max) return ['Too far', DIM]; if (!S.can) return [w.k === 'ir' ? 'Seeker not on it' : 'No radar lock', DIM]; return S.shot > 1 ? ['Shoot', R, 2] : S.shot ? ['Wait: it can still dodge', Y, 1] : ['Bad angle', Y];
}

/** The bar with the reach of the chosen missile, and four corners closing in on a target that a missile will hit. */
export function reach(H, b, p, P) {
  const s = H.s, k = H.x, f = p.f, w = p.arms?.w, S = P.sol, t = w?.kind === 'aam' ? S.mt ?? (w.k === 'ir' ? p.seek.tgt ?? P.target ?? p.lock : p.lock ?? P.target) : w?.kind === 'agm' || w?.kind === 'gbu' ? p.gtgt : null; if (!t || !(p.arms.n > 0)) return;
  const d = t.pos.distanceTo(p.pos), z = w.kind === 'aam' ? b.zone(w, p, t) : { min: 700, ne: w.max * 500, max: b.net && w.kind === 'agm' ? Math.min(w.max * 700, b.net.sight) : w.kind === 'gbu' ? Math.min(w.max * 900, f.speed * Math.sqrt(Math.max(1, p.pos.y - t.pos.y) / 4.9) * (w.glide ? 2 : w.mp ? 1.5 : 0.95)) : w.max * 700 }, top = Math.max(z.max * 1.25, 3000), h = 118 * s, up = H.w < 560, x = up ? H.w / 2 + H.w * 0.4 : H.w / 2 + (H.small ? Math.min(H.w * 0.295, 320 * s) : Math.min(H.w * 0.27, 250 * s)), y0 = H.h / 2 + (up ? 68 * s + h : h / 2), at = (v) => y0 - h * clamp(v / top), y = at(d), inZ = d < z.max && d > z.min, [say, c, go] = cue(S, w, d, z);
  H.line([x, y0, x, y0 - h], DIM, 1.2); k.fillStyle = 'rgba(180,255,196,.28)'; k.fillRect(x - 4 * s, at(z.max), 8 * s, at(z.min) - at(z.max)); k.fillStyle = 'rgba(255,106,77,.75)'; k.fillRect(x - 4 * s, at(z.ne), 8 * s, Math.max(0, at(z.min) - at(z.ne))); H.line([x - 16 * s, y - 6 * s, x - 7 * s, y, x - 16 * s, y + 6 * s], inZ ? R : W, 2.2); H.text(H.rng(d), x - 21 * s, y, { c: inZ ? R : W, s: 11.5, a: 'right' }); H.text(H.rng(z.max), x + 9 * s, at(z.max), { c: DIM, s: 10 });
  H.text(say, x, y0 + 16 * s, { c: go === 2 && H.t % 0.36 < 0.12 ? W : c, s: go === 2 ? 17 : go ? 13 : 12.5, a: up ? 'right' : 'center', f: LAB, w: go ? 700 : 500 });
  if (go !== 2 || w.kind !== 'aam') { H.shotT = 0; return; } const j = H.g.stage.jets.get(t); H.pr(j ? j.pos : t.pos, m); if (!m.in) return; H.shotT = Math.min(1, (H.shotT ?? 0) + 0.09); const cam = H.g.world.camera.position, r = (clamp((900 / d) * 9, 7, 26) + 9 + 26 * (1 - H.shotT) ** 2) * s, a = 6.5 * s; void cam;
  for (const [i, e] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = m.x + i * r * 0.8, Y1 = m.y + e * r * 0.8; k.beginPath(); k.moveTo(X, Y1); k.lineTo(X + i * a * 1.5, Y1 + e * a * 0.45); k.lineTo(X + i * a * 0.45, Y1 + e * a * 1.5); k.closePath(); k.fillStyle = R; k.fill(); } const few = (P.g.battle.me?.stats?.msl ?? 9) < 3 && P.g.input.map; H.text(few ? `Shoot: ${P.in.touch?.on ? 'Missile button' : P.mode === 'pad' ? 'left bumper' : P.g.keyName('fire')}` : 'Shoot', m.x, m.y - Math.max(r, w.k === 'ir' ? H.seekR : 0) - 13 * s, { c: R, s: 17, a: 'center', f: LAB, w: 700 });
}

/** Arrows to the enemies that are near but not in the picture, and a loud word when one sits behind. */
export function around(H, b, p, P) {
  const A = P.as, s = H.s, S = H.g.stage; let n = 0; for (const { t, d } of A.near) { if (t === P.target || t === p.lock || t === A.behind || n > 2 || !t.alive || t.slot?.ace) continue; const j = S.jets.get(t); H.pr(j ? j.pos : t.pos, m); if (m.in) continue; n++; H.edge(m, 'rgba(255,106,77,.8)', H.rng(d), 1.22); }
  const e = A.behind; if (e?.alive && !e.out) { const d = e.pos.distanceTo(p.pos), bl = H.t % (d < 900 ? 0.26 : 0.5) < (d < 900 ? 0.13 : 0.25), cx = H.w / 2, y = H.h / 2 + Math.min(H.w, H.h) * 0.27, c = bl ? W : R; H.warned = (H.warned ?? 0) + (H.was6 !== e ? 1 : 0); H.was6 = e; for (const i of [0, 1]) H.line([cx - 13 * s, y + i * 8 * s, cx, y + (8 + i * 8) * s, cx + 13 * s, y + i * 8 * s], c, 3); H.text(`Behind you ${H.rng(d)}`, cx, H.next(0.2, 22), { c, s: 22, a: 'center', f: LAB, w: 700 }); if (H.warned < 4 && !A.chasing) H.text('Turn hard, and keep turning', cx, H.next(0.2, 14), { c: W, s: 14, a: 'center', f: LAB, w: 500 }); } else H.was6 = null;
  if (A.H.auto && !A.chasing && (A.used ?? 0) < 2 && P.target && P.canChase() && P.target.pos.distanceTo(p.pos) < 7000 && H.t > (H.chaseT ?? 0)) { H.chaseT = H.t + 24; H.note(`${P.in.touch?.on ? 'Tap Chase' : P.mode === 'pad' ? 'Hold A' : `Hold ${P.g.keyName('chase')}`} and your jet flies after the target`); }
}

/** How well the jet turns at this speed, for as long as there is somebody to turn with. */
export function turning(p, P) { const t = P.target, f = p.f; if (!t?.alive || f.onGround || t.pos.distanceToSquared(p.pos) > 2.1e7) return null; const e = edge(f); return e > 1.4 ? ['Too fast to turn', Y, 'Too fast'] : e > 0.74 ? ['Best turning speed', G, 'Good speed'] : ['Slow: nose down', e < 0.55 ? R : Y, 'Too slow']; }

/** What is being looked after without the player, for the list beside the figures. */
export function hands(A, f) { const l = []; if (f.onGround) return l; if (A.dodge) l.push('Dodging the missile'); else if (A.chasing) l.push('Flying after the target'); if (A.saved > 0) l.push('Pulling up'); else if (A.thr !== null && !A.chasing) l.push('Automatic speed'); return l; }
export { DEG };
