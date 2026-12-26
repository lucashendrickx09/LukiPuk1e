// The gunner in the tail of a big bomber: fires short bursts at whoever comes up from behind.
import * as THREE from 'three';
import { GUNS } from '../data/weapons.js';
import { lerp } from '../lib/util.js';
import { lead } from './shots.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), rnd = () => Math.random() * 2 - 1;
const REACH = 1500, CONE = Math.cos((52 * Math.PI) / 180);

export const makeTail = (S) => ({ g: GUNS[S.id], n: S.n, ammo: S.ammo, max: S.ammo, t: 0, look: Math.random(), rest: 0.6, burst: 0, on: false, tgt: null, dir: new V3(0, 0, 1), off: new V3() });

export function tailGun(p, dt) {
  const G = p.tail, b = p.b, f = p.f; if (p.down || p.out || G.dead || G.ammo <= 0 || b.hold || b.peace) { G.on = false; return; }
  if ((G.look -= dt) <= 0) { G.look = 0.3; let best = null, bs = REACH; for (const q of b.planes) { if (q.team === p.team || !q.alive || q.out) continue; _a.subVectors(q.pos, p.pos); const d = _a.length(); if (d < bs && d > 40 && -_a.dot(f.fwd) / d > CONE && !b.terrain.blocked?.(p.pos, q.pos)) { bs = d; best = q; } } if (best !== G.tgt) { G.tgt = best; G.rest = Math.max(G.rest, 0.5); } }
  const t = G.tgt; if (!t?.alive || t.out) { G.on = false; return; } if (G.rest > 0) { G.rest -= dt; G.on = false; return; }
  const k = p.pilot?.k ?? 0.55; if (!G.on) { G.on = true; G.burst = 0.6 + Math.random() * 0.8; G.off.set(rnd(), rnd(), rnd()).multiplyScalar(lerp(0.021, 0.008, k)); }
  if ((G.burst -= dt) <= 0) { G.on = false; G.rest = lerp(1.9, 0.9, k) * (0.7 + Math.random() * 0.6); return; }
  const g = G.g, from = p.at(p.shape.guns[0], _c), s = lead(from, f.vel, t, g.v * 0.88, _a, 1); if (s > 2.3) return; _a.normalize(); if (-_a.dot(f.fwd) < CONE * 0.9) { G.on = false; return; } G.dir.copy(_a);
  const rate = (g.rpm / 60) * G.n, group = Math.max(1, Math.round(rate / 24)); G.t += dt * (rate / group); while (G.t >= 1 && G.ammo > 0) { G.t -= 1; G.ammo = Math.max(0, G.ammo - group); const sp = (g.sp * 1.6) / 1000; _b.copy(_a).add(G.off).add(_c2.set(rnd() * sp, rnd() * sp, rnd() * sp)).normalize(); const B = b.shots.shell(p, from, _b, g, group); B.vel.add(f.vel); p.stats.shots += group; }
}
const _c2 = new V3();
