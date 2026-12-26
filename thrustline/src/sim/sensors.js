// What can be seen, by eye, radar and infrared. Everyone plays by these rules.
import * as THREE from 'three';
import { DEG, clamp, lerp, smooth } from '../lib/util.js';

const _d = new THREE.Vector3(), _e = new THREE.Vector3();

/** Cosine between a jet's tail direction and the line to a viewer: 1 from behind, -1 head on. */
export const tailCos = (t, from) => { _d.subVectors(from, t.pos); const l = _d.length() || 1; return -_d.dot(t.f.fwd) / l; };

/** Radar size seen from a point, square metres. */
export function rcsFrom(t, from) {
  const s = t.spec.rcs, c = tailCos(t, from), side = 1 - c * c, big = s < 1; _d.subVectors(from, t.pos).normalize(); const plan = Math.abs(_d.dot(t.f.up));
  let r = s * (1 + side * (big ? 5 : 2.4) + Math.max(0, c) * (big ? 3 : 0.8) + plan * plan * (big ? 9 : 2.5)); r += t.extRcs; if (t.bayOpen > 0.05) r += 0.8 * t.bayOpen; return r;
}

/** Heat seen from a point; 1 is a cold-power fighter engine from behind. */
export function heatFrom(t, from) {
  const c = tailCos(t, from), f = t.f, asp = c > 0 ? lerp(0.42, 1, c * c) : lerp(0.42, 0.13, c * c), dry = 0.3 + 0.7 * f.spool, ab = f.ab * (c > -0.3 ? 2.6 : 0.8);
  return t.spec.hot * (dry * asp + ab * Math.max(asp, 0.35)) + 0.1 * smooth(1.1, 2.4, f.mach) + (t.fire > 0 ? 1.5 : 0) + 0.03;
}

/** Can radar p.spec.radar follow target t? Returns 0 when not, else signal margin. */
export function radarSees(p, t, terrain, gimbal = null) {
  const R = p.spec.radar; if (!R || p.radarOut || !p.radarOn) return 0; _d.subVectors(t.pos, p.pos); const d = _d.length(); if (d > R.rng * 1900) return 0; _d.divideScalar(d);
  if (_d.dot(p.f.fwd) < Math.cos((gimbal ?? R.gim) * DEG)) return 0;
  let max = R.rng * 1000 * (p.ups?.radar ?? 1) * Math.pow(rcsFrom(t, p.pos) / 5, 0.25); const agl = t.pos.y - (terrain ? terrain.surface(t.pos.x, t.pos.z) : 0), down = p.pos.y > t.pos.y + d * 0.02, clutter = down || agl < 350;
  if (R.pd) { if (clutter && agl < 5000) { const vr = Math.abs(_d.dot(t.f.vel)); if (vr < 42) max *= 0.08; else max *= lerp(0.55, 1, smooth(42, 95, vr)); } } else if (clutter) max *= lerp(0.16, 0.5, smooth(300, 4000, agl));
  max *= (t.jam ?? 1) * (p.cue ?? 1); if (d > max) return 0; if (terrain && terrain.blocked(p.pos, t.pos)) return 0; return max / d;
}

/** Infrared seeker or search-and-track: range in metres at which it can hold the target. */
export function irRange(rngKm, t, from, clouds) {
  let r = rngKm * 1000 * Math.sqrt(heatFrom(t, from)); const h = Math.max(from.y, t.pos.y); r *= lerp(0.8, 1.35, smooth(1000, 10000, h));
  if (clouds) for (let i = 1; i < 5; i++) { _e.lerpVectors(from, t.pos, i / 5); const c = clouds.at(_e.x, _e.y, _e.z); if (c > 0.2) r *= 1 - 0.8 * clamp(c); } return r;
}

/** Seen with the naked eye, or by a missile-warning camera. */
export function eyeRange(t, from) { const s = Math.sqrt(t.spec.span * t.spec.len) / 14; const c = Math.abs(tailCos(t, from)); return 9000 * s * lerp(1.15, 0.7, c); }

const mapT = (s, d) => (s ? s.t : d);
export const seenAge = (track, t, now) => now - mapT(track.get(t), -1e9);
