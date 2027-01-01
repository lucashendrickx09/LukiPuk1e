// What the aircraft warns its pilot about: radars that look, missiles on their
// way, the ground, a stall. No pictures in here; the display and the voice use it.
import * as THREE from 'three';
import { radarSees } from '../sim/sensors.js';
import { AIRCRAFT } from '../data/aircraft.js';

const _a = new THREE.Vector3(), short = (id) => AIRCRAFT[id].short ?? AIRCRAFT[id].name.split(' ')[0];

/** Fills g.warn, ten times a second. */
export function warnings(g, dt) {
    const W = g.warn, p = g.player.p, b = g.battle; W.t -= dt; if (W.t > 0) return; W.t = 0.1; W.list = []; W.missiles = []; W.locked = false; W.say = null; if (!p || !p.alive || p.out) return; const add = (pos, s, n) => { W.list.push({ a: Math.atan2(pos.x - p.pos.x, -(pos.z - p.pos.z)), s, n }); if (s > 1) W.locked = true; };
    for (const e of b.planes) if (e.team !== p.team && e.alive && !e.out && e.spec.radar && e.radarOn && !e.radarOut) { const shot = b.shots.missiles.some((m) => m.own === e && m.tgt === p && m.w.k !== 'ir'); if (shot || e.lock === p) add(e.pos, shot ? 3 : 2, short(e.id)); else if (radarSees(e, p, b.terrain)) add(e.pos, 1, short(e.id)); } for (const u of b.units) if (u.team !== p.team && !u.dead && u.k.sam && u.k.radar) { const d = u.pos.distanceTo(p.pos), shot = b.shots.missiles.some((m) => m.own === u && m.tgt === p); if (shot) add(u.pos, 3, 'SAM'); else if (u.lock === p || u.tgt === p) add(u.pos, 2, 'SAM'); else if (d < u.k.sreach * 1.6 && !b.peace && !b.terrain.blocked(u.pos, p.pos)) add(u.pos, 1, 'SAM'); }
    for (const m of b.shots.missiles) if (m.tgt === p) { const d = m.pos.distanceTo(p.pos), seen = m.w.k !== 'ir' || d < (p.spec.maws ? 9000 : 3800); if (seen) W.missiles.push(m); } W.missiles.sort((x, y) => x.pos.distanceToSquared(p.pos) - y.pos.distanceToSquared(p.pos)); W.eta = 99; W.heat = false; for (const m of W.missiles) { _a.subVectors(p.pos, m.pos); const d = _a.length() || 1, vc = (_a.dot(m.vel) - _a.dot(p.vel)) / d; if (vc > 40 && d / vc < W.eta) { W.eta = d / vc; W.heat = m.w.k === 'ir'; } }
    const f = p.f; if (!f.onGround && f.gear < 0.5) { _a.copy(p.pos).addScaledVector(f.vel, 3.4); const T = b.ground; let hit = false; for (let k = 1; k <= 4; k++) { _a.copy(p.pos).addScaledVector(f.vel, 0.9 * k); if (_a.y < T.surface(_a.x, _a.z, p.pos.y) + 12) { hit = true; break; } } if (hit) W.say = 'Pull up'; } if (!W.say && f.stall > 0.55 && f.speed < 140 && !f.onGround && !(p.spec.vtol && f.nozzle > 30)) W.say = 'Stall'; const mid = b.mid, out = Math.max(Math.abs(p.pos.x - mid.x), Math.abs(p.pos.z - mid.z)); if (out > 58000 && b.mode !== 'free') W.say = `Turn back: ${Math.ceil(45 - (p.away ?? 0))}`;
}
