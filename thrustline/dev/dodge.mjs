// How often a jet gets away from a missile, by kind of missile and by what its pilot does about it:
//   node dev/dodge.mjs '{"jets":"f16c,f15a,mig29","arms":"r73,r77","n":24,"luck":1}'
// how: none = flies on, turn = hard turn across its path with reheat and decoys, as most people do, cold = the same with the throttle back, break = across its path and into it at the last moment, without decoys, pro = what a computer pilot does
import * as THREE from 'three';
import { AIRCRAFT } from '../src/data/aircraft.js'; import { SIZES } from '../src/data/shapes.js'; import { WEAPONS } from '../src/data/weapons.js';
import { Battle, DT } from '../src/sim/battle.js'; import { Pilot } from '../src/sim/pilot.js'; import { SHAPES } from '../src/sim/plane.js'; import { steer } from '../src/sim/steer.js'; import { Missile } from '../src/sim/shots.js'; import { flat } from './fake.mjs';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0); Object.assign(SHAPES, SIZES);
/** One missile: how far away and from which side it comes (0 = behind, 180 = head on). Returns what became of it. */
export function shot(id, arm, how, o = {}) {
  const ir = WEAPONS[arm].k === 'ir', foe = AIRCRAFT[id].nation === 'ru' ? 'f15a' : 'su27', b = new Battle({ mode: 'duel', terrain: o.terrain ?? flat(), clouds: { at: () => 0 }, player: { id, load: 0 }, nation: AIRCRAFT[id].nation, enemy: AIRCRAFT[foe].nation, foe: { id: foe }, skill: 0.5, seed: 1, first: 99 }), [p, q] = b.planes, a = ((o.angle ?? 0) * Math.PI) / 180, d = o.d ?? (ir ? 3000 : 12000), h = o.h ?? 4000;
  b.phase = 'fight'; b.hold = false; p.pilot = null; q.pilot = null; p.f.set(new V3(0, h, 0), 0, o.v ?? 250); p.f.gear = p.f.gearT = 0; p.luck = o.luck ?? 1; q.f.set(new V3(Math.sin(a) * d, h, Math.cos(a) * d), -a, 260); q.f.gear = q.f.gearT = 0;
  const C = new Pilot(p, b, 0.85), dir = new V3(), to = new V3(); b.control = () => {}; b.step(DT); q.lock = p; const m = new Missile(b, WEAPONS[arm], q, q.pos.clone().addScaledVector(q.f.fwd, 8), p); b.shots.missiles.push(m); let near = 1e9, hit = false, t = 0, side = Math.random() < 0.5 ? 1 : -1, cm = 0, why = null, at = null; b.on((e, x) => { if (e === 'mhit' && x.p === p) hit = true; }); b.rules = () => {};
  while (m.alive && t < 60) {
    t += DT; const R = to.subVectors(m.pos, p.pos), D = R.length(), vc = -m.vel.clone().sub(p.vel).dot(R) / D * 1, eta = vc > 0 ? D / vc : 99; near = Math.min(near, D); R.divideScalar(D || 1); if (m.tgt !== p && !why) { why = m.tgt?.kind === 'decoy' ? m.tgt.type : 'lost'; at = D; }
    q.lock = p; q.f.pos.addScaledVector(q.f.vel, 0); let thr = 1, go = p.f.fwd; const on = eta < (ir ? 4.5 : 8);
    if (how !== 'none' && on) { if (how === 'pro') { C.inT = eta; C.agl = 4000; C.cmT ??= 0; C.p = p; C.defend(m); go = C.dir; thr = C.thr; } else { thr = how === 'cold' ? 0.5 : 1.1; dir.crossVectors(R, UP).normalize().multiplyScalar(side); if (dir.dot(p.f.fwd) < -0.2) { side = -side; dir.negate(); } if (eta < (o.at ?? 2.2)) dir.copy(R); go = dir; if (how !== 'break' && (cm -= DT) <= 0) { cm = 0.45; p.trig[ir ? 'flare' : 'chaff'] = true; } } }
    steer(p.f, go, p.f.ctl); p.f.ctl.thr = thr; b.step(DT); if (hit) break;
  }
  return { hit, near, t, why, at, hp: p.hp / p.maxHp, alive: p.alive };
}
export const SIDES = [0, 40, 90, 140, 180];
/** Share that gets away. */
export function away(id, arm, how, o = {}) { const n = o.n ?? 20; let ok = 0, w = {}; for (let i = 0; i < n; i++) { const r = shot(id, arm, how, { ...o, angle: o.angle ?? SIDES[i % SIDES.length] * (i % 2 ? 1 : -1), d: o.d ?? (WEAPONS[arm].k === 'ir' ? [1800, 3000, 4200][i % 3] : [7000, 12000, 18000][i % 3]) }); if (!r.hit) ok++; const k = r.hit ? 'hit' : r.why ?? 'outturned'; w[k] = (w[k] ?? 0) + 1; } return { ok: ok / n, w }; }
if (import.meta.url === `file://${process.argv[1]}`) {
  const o = JSON.parse(process.argv[2] ?? '{}'), jets = (o.jets ?? 'f16c,f15a,fa18e,mig29,mirage2000,f5e').split(','), arms = (o.arms ?? 'r60m,r73,r27r,r27er,r77').split(','); for (const how of (o.how ?? 'none,turn,cold,pro').split(',')) { console.log(how.padEnd(12), arms.map((a) => a.padStart(8)).join('')); for (const j of jets) { const r = arms.map((a) => away(j, a, how, o)); console.log(`  ${j}`.padEnd(12), r.map((x) => `${Math.round(x.ok * 100)}%`.padStart(8)).join(''), o.v ? JSON.stringify(r.map((x) => x.w)) : ''); } }
}
