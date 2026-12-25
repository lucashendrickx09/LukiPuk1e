// Turns "point the nose over there" into stick and rudder. The mouse-aim
// controls and the computer pilots both fly through this.
import * as THREE from 'three';
import { DEG, clamp, lerp, smooth } from '../lib/util.js';
import { G0 } from './flight.js';

const _l = new THREE.Vector3(), _q = new THREE.Quaternion();

/**
 * f: Flight, dir: unit vector to point at. o.g caps the pull, o.soft makes it
 * gentler, o.level prefers wings level near the target.
 */
export function steer(f, dir, c = f.ctl, o = {}) {
  _l.copy(dir).applyQuaternion(_q.copy(f.quat).conjugate()); const x = _l.x, y = _l.y, z = -_l.z, off = Math.acos(clamp(z, -1, 1)), nM = Math.max(1.5, f.nMax ?? 7), V = Math.max(f.speed, 60);
  const qMax = Math.max(0.12, Math.min((nM * G0) / V, 1.6)), eP = Math.atan2(y, Math.max(z, 0.05)), eY = Math.atan2(x, Math.max(z, 0.05)), K = o.gain ?? 2.6;
  const big = smooth(3.5 * DEG, (o.level ? 20 : 13) * DEG, off), roll0 = f.bank;
  // small corrections: bank a little, push or pull, add rudder
  const bank = clamp(eY * Math.max(4, V * 0.08), -1.15, 1.15), small = { p: (eP * K) / qMax + Math.abs(Math.sin(roll0)) * 0.05, r: ((bank - roll0) * 2.6) / Math.max(1, f.rollMax ?? 3), y: eY * 12 };
  // large ones: put the target on the lift line and pull, leaning a little upright so gravity does not drag the nose down
  const nw = Math.min(o.g ?? nM, Math.min(1, (off * K) / qMax) * nM), h = Math.hypot(x, y) || 1; let be = Math.atan2((x / h) * nw + f.right.y, (y / h) * nw + f.up.y); if (o.floor != null && f.pos.y < o.floor && Math.abs(roll0 + be) > 1.75) be = clamp(be, -1.4 - roll0, 1.4 - roll0); const al = Math.max(0, Math.cos(be)), large = { p: Math.min(1, (off * K) / qMax) * (Math.abs(be) < 1.2 ? Math.pow(al, 0.7) : 0.04), r: (be * 3) / Math.max(1, f.rollMax ?? 3), y: 0 };
  let p = lerp(small.p, large.p, big), r = lerp(small.r, large.r, big); if (off > 2.9) r = 0.4;
  p -= (f.w.x / qMax) * 0.16 * (1 - big); r += (f.w.z / Math.max(1, f.rollMax ?? 3)) * 0.12;
  const cap = o.g ? clamp((o.g - 1) / Math.max(0.5, nM - 1)) : 1, s = o.soft ?? 1; c.pitch = clamp(p * s, -0.75, cap); c.roll = clamp(r * s, -1, 1); c.yaw = clamp(lerp(small.y, 0, big), -1, 1); return off;
}
