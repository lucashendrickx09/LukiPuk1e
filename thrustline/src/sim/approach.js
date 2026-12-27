// The way bombers come in. It is picked so that whoever goes up to meet them does
// so from the side, at about 45 degrees to their course, and nose to nose only
// now and then. Many ways are drawn and flown through on paper; the best one is taken.
import { clamp } from '../lib/util.js';

const { sin, cos, atan2, hypot, abs, PI } = Math, DEG = PI / 180;
/** How often they still come straight at you. */
export const NOSE = 0.14;

/** A bearing as a direction on the map: 0 is north, 90 degrees is east. */
const way = (a) => [sin(a), -cos(a)];
/** Where something is after t seconds at v along a row of points. */
function along(P, s) { for (let i = 1; i < P.length; i++) { const l = hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); if (s <= l || i === P.length - 1) { const k = s / (l || 1); return [P[i - 1].x + (P[i].x - P[i - 1].x) * k, P[i - 1].z + (P[i].z - P[i - 1].z) * k, (P[i].x - P[i - 1].x) / (l || 1), (P[i].z - P[i - 1].z) / (l || 1)]; } s -= l; } return [P[0].x, P[0].z, 0, 1]; }
/**
 * Flies straight at them from a place, and says how it goes. P: their way, v: their speed, me: { x, z, v, wait }.
 * nose: degrees between their course and the way to me when they are `at` metres away, 0 is head-on, 180 is from behind;
 * t: seconds until then, left: seconds they still have to the end of their way.
 */
export function meeting(P, v, me, at = 7000) {
  let x = me.x, z = me.z, len = 0; for (let i = 1; i < P.length; i++) len += hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); const T = len / v; let far = null; for (let t = 0; t < T; t++) { const [bx, bz, ux, uz] = along(P, v * t), dx = x - bx, dz = z - bz, d = hypot(dx, dz) || 1, nose = Math.acos(clamp((dx * ux + dz * uz) / d, -1, 1)) / DEG; far ??= { d, nose }; if (d < at) return { nose, t, left: T - t, far }; if (t >= (me.wait ?? 0)) { x -= (dx / d) * me.v; z -= (dz / d) * me.v; } } return null;
}
/**
 * A way in: { P: [start, bend?, target], nose, side: -1 they come from the left, 1 from the right, 0 from ahead }.
 * site: what they are after; from: bearing of their side of the map as seen from there; v: their speed; secs: how long they need;
 * me: who goes to meet them; head: straight at me is wanted this time; run: metres of straight flight before the target.
 */
export function wayIn(R, { site, from, v, secs, me, head = R() < NOSE, run = 10000, edge = 56000 }) {
  let best = null, bs = 1e9; const L = v * secs; for (let i = 0; i < 90; i++) {
    const bend = head ? 0 : (R() < 0.5 ? -1 : 1) * (R() < 0.25 ? 0 : 25 + R() * 65) * DEG, a = from + (R() - 0.5) * (head ? 50 : 130) * DEG, r = bend ? run + R() * 7000 : 0, [ax, az] = way(a), [cx, cz] = way(a + bend), W = { x: site.x + ax * r, z: site.z + az * r }, S = { x: W.x + cx * (L - r), z: W.z + cz * (L - r) }, P = bend ? [S, W, { x: site.x, z: site.z }] : [S, { x: site.x, z: site.z }], m = meeting(P, v, me); if (!m) continue;
    const want = head ? 0 : 52, s = abs(m.nose - want) * (m.nose < want ? 1.6 : 1) + Math.max(0, 80 - m.left) * 1.2 + Math.max(0, 16 - m.t) * 4 + Math.max(0, Math.max(abs(S.x), abs(S.z)) - edge) / 60 + R() * 14; if (s < bs) { bs = s; best = { P, ...m }; } }
  if (!best) { const [x, z] = way(from); best = { P: [{ x: site.x + x * L, z: site.z + z * L }, { x: site.x, z: site.z }], nose: 0, t: 0, left: secs }; } const [S, N] = best.P, dx = N.x - S.x, dz = N.z - S.z; best.hd = atan2(dx, -dz); best.head = head; return best;
}
/** The same way for one of a formation: w metres to the side of the leader, back metres behind. */
export function lane({ P }, w = 0, back = 0) {
  const n = P.length, dir = (i) => { const p = P[Math.max(0, i)], q = P[Math.min(n - 1, i + 1)], l = hypot(q.x - p.x, q.z - p.z) || 1; return [(q.x - p.x) / l, (q.z - p.z) / l]; };
  return P.map((q, i) => { const [ax, az] = dir(Math.min(i, n - 2)), [bx, bz] = dir(Math.max(0, i - 1)), k = i === 0 ? [ax, az] : i === n - 1 ? [bx, bz] : [(ax + bx) / 2, (az + bz) / 2], f = i === n - 1 ? 0.5 : 1, m = i ? 0 : back, turn = i && i < n - 1 ? Math.acos(clamp(ax * bx + az * bz, -1, 1)) : 0; return { x: q.x - k[1] * w * f - k[0] * m, z: q.z + k[0] * w * f - k[1] * m, r: clamp(3600 * Math.tan(turn / 2), 700, 3800) }; });
}
/** How they pass, as somebody at me sees it: -1 they cross from left to right, 1 from right to left, 0 they come straight on. */
export function crossing(S, hd, me) { const dx = S.x - me.x, dz = S.z - me.z, l = hypot(dx, dz) || 1, [ux, uz] = way(hd), side = (-dz * ux + dx * uz) / l, on = (dx * ux + dz * uz) / l; return on < 0 && abs(side) < 0.3 ? 0 : side > 0 ? -1 : 1; }
/** The same in words. W: a way in, me: somewhere to look from */
export const passing = (W, me) => (W ? PASS[crossing(W.P[0], W.hd, me)] : '');
const PASS = { '-1': 'They cross from left to right', 1: 'They cross from right to left', 0: 'They come straight at you' };
