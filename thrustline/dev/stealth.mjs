// Flies the stealth missions with a simple test pilot: node dev/stealth.mjs [id:load …] [--map=x] [--n=3] [--k=skill] [--v]
import * as THREE from 'three';
import { AIRCRAFT, NATIONS } from '../src/data/aircraft.js';
import { SIZES } from '../src/data/shapes.js';
import { Battle, DT } from '../src/sim/battle.js';
import { SHAPES } from '../src/sim/plane.js';
import { fallPoint } from '../src/sim/shots.js';
import { forLand, loud } from '../src/sim/stealth.js';
import { steer } from '../src/sim/steer.js';
import { clamp } from '../src/lib/util.js';
import { mapTerrain } from './fake.mjs';

Object.assign(SHAPES, SIZES);
const V3 = THREE.Vector3, dir = new V3(), _a = new V3(), fall = new V3();

/** Holds the planned route high up, or low over the ground, and drops when it can. */
export function helm(b, { low } = {}) {
  const T = b.terrain; return (p, dt) => {
    const f = p.f, c = f.ctl, N = b.net, g = p.groups.find((q) => q.n > 0 && forLand(q.w)), w = g?.w, S = N.route[N.leg]; p.trig.fire = false; let x = S?.x ?? N.T0.x, z = S?.z ?? N.T0.z; const last = N.leg >= N.route.length - 1, dT = Math.hypot(N.T0.x - p.pos.x, N.T0.z - p.pos.z), l0 = f.speed; let hi = !low;
    if (N.phase === 'in' && g && (dT < 16000 || last)) { // the attack
      const u = b.goal.filter((q) => !q.dead).sort((s, t) => (s.shotAt ?? -99) - (t.shotAt ?? -99) || s.pos.distanceTo(p.pos) - t.pos.distanceTo(p.pos))[0]; if (u) { x = u.pos.x; z = u.pos.z; hi = true; p.pick(p.groups.indexOf(g)); p.gtgt = u; const flat = Math.hypot(x - p.pos.x, z - p.pos.z), up = p.pos.y - u.pos.y, ang = _a.set(x - p.pos.x, 0, z - p.pos.z).normalize().dot(dir.copy(f.fwd).setY(0).normalize()); if (p.turnT > 0) { p.turnT -= dt; if (flat < 7000) { x = p.pos.x + f.fwd.x * 9000; z = p.pos.z + f.fwd.z * 9000; } else p.turnT = 0; } else if (flat < 900 && b.time - (u.shotAt ?? -99) > 9) p.turnT = 30;
        else if (w.kind === 'agm') { if (flat < Math.min(N.sight * 0.95, w.max * 620) && ang > 0.97 && b.time - (u.shotAt ?? -99) > 60 && b.time - (p.dropT ?? -9) > 2) { p.trig.fire = true; if (p.release()) { u.shotAt = p.dropT = b.time; } } }
        else if (w.kind === 'gbu') { const r = l0 * Math.sqrt(Math.max(1, up) / 4.9) * (w.glide ? 1.6 : 0.82); if (flat < Math.min(w.max * 900, r) && ang > 0.985 && b.time - (u.shotAt ?? -99) > 45 && b.time - (p.dropT ?? -9) > 1.2) { if (p.release()) u.shotAt = p.dropT = b.time; } }
        else { const t = fallPoint(p, w, T, fall, g.items.find((i) => i.rounds)?.pos), dx = (x - p.pos.x) / flat, dz = (z - p.pos.z) / flat, along = t ? (fall.x - x) * dx + (fall.z - z) * dz : -1e9, lat = t ? Math.abs((fall.x - x) * -dz + (fall.z - z) * dx) : 1e9; if (w.kt) { if (along > -120 && lat < 260 && !p.nuked) { if (p.release()) { p.nuked = b.time; u.shotAt = b.time; } } } else if (along > -260 && along < 650 && lat < 170 && p.fireT <= 0) { if (p.release() && along > 500) u.shotAt = b.time; } }
      } if (p.nuked && b.time - p.nuked < 60) { x = p.pos.x + (p.pos.x - N.T0.x) * 9 + N.S.x * 0.01; z = p.pos.z + (p.pos.z - N.T0.z) * 9 + f.fwd.z * 2000; const k = Math.atan2(N.S.x - N.T0.x, N.S.z - N.T0.z); x = p.pos.x + Math.sin(k) * 9000; z = p.pos.z + Math.cos(k) * 9000; } }
    let dx = x - p.pos.x, dz = z - p.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let px = 0, pz = 0; for (const q of b.planes) { if (!q.team || !q.alive || q.out) continue; const ex = p.pos.x - q.pos.x, ez = p.pos.z - q.pos.z, e = Math.hypot(ex, ez, p.pos.y - q.pos.y), face = 0.4 + 0.6 * Math.max(0, (ex * q.f.fwd.x + ez * q.f.fwd.z) / e), r = N.on ? 0 : 15000; if (e < r) { const k = (1 - e / r) * face * 3; px += (ex / e) * k; pz += (ez / e) * k; } } dx += px; dz += pz; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
    let y = hi ? (low ? 2600 : 8600) : 0, rise = -0.14; for (let s = 1; s < 22; s++) { const h = T.surface(p.pos.x + f.vel.x * s, p.pos.z + f.vel.z * s) + (s < 4 ? 170 : 130) + (p.spec.g[0] < 3.5 ? 70 : 0); rise = Math.max(rise, (h - p.pos.y) / (l0 * s)); } const dy = hi ? Math.max(rise, Math.min(clamp((y - p.pos.y) / 3600 - f.vel.y / 300, -0.22, 0.3), clamp((l0 - Math.min(190, p.spec.vsl * 230)) / 300, -0.05, 0.3))) : Math.min(0.5, rise); dir.set(dx, dy + f.alpha, dz).normalize(); steer(f, dir, c, { level: true, soft: 0.8 }); c.thr = f.mach > p.spec.vsl * 0.97 ? 0.7 : 1; c.brake = 0; p.f.gearT = 0; const M = b.shots.missiles.find((m) => m.tgt === p); if (M && M.pos.distanceTo(p.pos) < 5000) { const now = Math.floor(b.time * 1.4); if (now !== p.cmN) { p.cmN = now; p.trig.flare = M.w.k === 'ir'; p.trig.chaff = M.w.k !== 'ir'; } }
  };
}
export function sortie({ id, load = 0, map = 'ostermark', seed = 1, skill = 0.45, when = 'night', t = 1200, low = AIRCRAFT[id].rcs > 0.5 }) {
  const nation = AIRCRAFT[id].nation, enemy = nation === 'ru' ? 'us' : 'ru', b = new Battle({ mode: 'stealth', terrain: mapTerrain(map), clouds: { at: () => 0 }, nation, enemy, player: { id, load }, skill, seed, when }); b.control = helm(b, { low }); const L = []; let peak = 0; b.on((e, d) => { if (['alarm', 'evade', 'exit', 'sniffed', 'ear'].includes(e)) L.push(`${b.time.toFixed(0)}s ${e}${d.by ? ` ${d.by.name ?? ''} ${d.by.id ?? ''} ${(d.by.pos.distanceTo(b.me.plane.pos) / 1000).toFixed(1)}km` : ''}`); if (e === 'goal') L.push(`${b.time.toFixed(0)}s target ${d.done}/${d.need}`); if (e === 'kill' && d.p === b.me.plane) L.push(`${b.time.toFixed(0)}s shot down by ${d.by?.name ?? d.how} (${d.p.killHow ?? d.how}) hp ${d.p.hp.toFixed(0)} alt ${(d.p.pos.y / 1000).toFixed(1)}`); if (e === 'kill' && d.p !== b.me.plane) L.push(`${b.time.toFixed(0)}s ${d.p.team ? 'enemy' : 'escort'} down`); if (e === 'launch' && d.m?.tgt === b.me.plane) L.push(`${b.time.toFixed(0)}s ${d.m.w.id} from ${(d.m.pos.distanceTo(b.me.plane.pos) / 1000).toFixed(1)}km`); if (e === 'held') L.push(`${b.time.toFixed(0)}s held q=${d.q?.toFixed(2)}`); });
  const n0 = b.me.plane.groups.reduce((a, g) => a + (forLand(g.w) ? g.n : 0), 0), R0 = b.net.route.length, len = b.net.route.reduce((a, w, i) => a + Math.hypot(w.x - (b.net.route[i - 1] ?? b.net.S).x, w.z - (b.net.route[i - 1] ?? b.net.S).z), 0); while (!b.over && b.time < t) { b.step(DT); peak = Math.max(peak, b.net.heat); const s = b.me; if (s.ready) { s.ready = false; b.spawn(s); } }
  return { b, win: b.over?.win === 0, time: b.time, alarms: b.net.alarms, peak, done: b.done, need: b.need, goals: b.goal.length, job: b.job, n0, legs: R0, len, posts: b.net.posts.length, L, dead: b.me.stats.dead, left: b.me.plane?.groups.reduce((a, g) => a + (forLand(g.w) ? g.n : 0), 0) };
}
if (process.argv[1]?.endsWith('dev/stealth.mjs')) {
  const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d, v = process.argv.includes('--v'), list = process.argv.slice(2).filter((a) => !a.startsWith('--')), jobs = list.length ? list : ['b2a:1', 'b2a:5', 'pakda:0', 'neuron:0', 'b1b:2', 'f35a:5']; void NATIONS;
  for (const j of jobs) { const [id, load] = j.split(':'); for (let i = 0; i < +arg('n', 3); i++) { const r = sortie({ id, load: +(load ?? 0), map: arg('map', ['ostermark', 'skarnvik', 'dahrat', 'meridian'][i % 4]), seed: +arg('s', 11) + i, skill: +arg('k', 0.45), t: +arg('t', 1200) }); console.log(`${id}:${load} ${r.b.terrain.id.padEnd(9)} ${r.job.padEnd(7)} ${r.win ? 'WON ' : 'lost'} ${r.time.toFixed(0).padStart(4)}s alarms ${r.alarms} peak ${r.peak.toFixed(2)} targets ${r.done}/${r.need} of ${r.goals} weapons ${r.n0}→${r.left} posts ${r.posts} route ${(r.len / 1000).toFixed(0)}km/${r.legs} lost ${r.dead} esc ${loud(id)}`); if (v) console.log('   ' + r.L.join(' | ')); } }
}
