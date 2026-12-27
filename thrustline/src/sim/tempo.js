// How a mission keeps moving: nobody starts far from the first goal, whoever comes
// up turns up where it can be seen, and attackers do not set off from the other end
// of the map. Only sums over places: mission.js asks, this answers.
import { clamp, wrapPi } from '../lib/util.js';

const { hypot, sin, cos, atan2 } = Math;
/** Metres from which there is something to do about a goal on the ground, and the seconds a flight may last until then. */
const REACH = { hit: 6500, photo: 3500, find: 3500 }, LEAD = 14;
/** Seconds an attack on something on the ground is under way, and how far off fighters appear. */
export const RUN_IN = 110, FAR = 14500, BOSS = 12500, SPOT = 9500, GUEST = 13000;

/** What an aircraft covers in a second on the way somewhere. */
export const cruise = (sp) => clamp(sp.vsl * 262, 165, 290);
/** b pulled towards a until it is no more than d away. */
export function pull(a, b, d) { const x = b.x - a.x, z = b.z - a.z, l = hypot(x, z); return l <= d ? b : { ...b, x: a.x + (x * d) / l, z: a.z + (z * d) / l }; }
/** Where a flight begins: at a, or on the way from there to the nearest of the places in l, as close as makes sense for the kind of goal k. sea: ships are attacked from further out */
export function opening(a, l, k, sp, sea = false) {
  if (!REACH[k] || !l?.length) return a; const q = l.reduce((m, p) => (hypot(p.x - a.x, p.z - a.z) < hypot(m.x - a.x, m.z - a.z) ? p : m)); return { ...pull(q, a, REACH[k] + (sea ? 3000 : 0) + cruise(sp) * LEAD), y: a.y };
}
/** A place d metres off, roughly towards their side of the map (at H), but never behind the player's back. me: { pos, f }, or null while nobody is up */
export function ahead(R, p, H, d, me = null, wide = 0.95) {
  let a = atan2(H.x - p.x, H.z - p.z) + (R() - 0.5) * 0.9; if (me) { const n = atan2(me.f.fwd.x, me.f.fwd.z); a = n + clamp(wrapPi(a - n), -wide, wide); } return { x: p.x + sin(a) * d, z: p.z + cos(a) * d };
}
/** Where somebody comes from who is after v, an aircraft on its way: from in front and to one side if it flies towards them, across its way if it flies home. side: -1 left, 1 right */
export function flank(R, v, H, side, d = GUEST) {
  const p = v.pos, u = v.vel, out = u.x * (H.x - p.x) + u.z * (H.z - p.z) > 0, a = atan2(u.x, u.z) + side * (out ? 0.4 + 0.45 * R() : 1.25 + 0.4 * R()), r = d + 1500 * R(); return { x: p.x + sin(a) * r, z: p.z + cos(a) * r };
}
