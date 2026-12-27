// Vehicles, guns, missile sites and ships.
import * as THREE from 'three';
import { DEG, clamp, lerp, rng, smooth } from '../lib/util.js';
import { GUNS, WEAPONS } from '../data/weapons.js';
import { SHIPS } from '../data/ships.js';
import { lead } from './shots.js';
import { rcsFrom } from './sensors.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), rnd = () => Math.random() * 2 - 1;
// hp, points, footprint; aa: gun id and reach; sam: missile id, reload
export const KINDS = {
  tank: { name: 'Tank', hp: 260, pts: 90, size: 7, armor: 1, tint: 1 }, apc: { name: 'Armoured carrier', hp: 110, pts: 60, size: 7, tint: 1 }, truck: { name: 'Truck', hp: 40, pts: 30, size: 8, tint: 1 }, fuel: { name: 'Fuel truck', hp: 36, pts: 40, size: 8, boom: 14, tint: 1 },
  flak: { name: 'Anti-aircraft vehicle', hp: 110, pts: 110, size: 7, aa: 'aa23', reach: 2700, burst: 34, sam: 'gman', mag: 2, reload: 45, sreach: 3600, tint: 1 }, gun: { name: 'Anti-aircraft gun', hp: 70, pts: 70, size: 6, aa: 'aa57', reach: 4600, burst: 6 },
  sam: { name: 'Missile launcher', hp: 80, pts: 140, size: 10, sam: 'gsam', mag: 2, reload: 75, sreach: 9500, tint: 1, radar: 1 }, tubes: { name: 'Long-range launcher', hp: 90, pts: 170, size: 12, sam: 'glr', mag: 2, reload: 60, sreach: 17000, tint: 1, radar: 1 },
  radar: { name: 'Radar', hp: 60, pts: 120, size: 10, tint: 1 }, post: { name: 'Command post', hp: 150, pts: 150, size: 16, tint: 1 }, depot: { name: 'Supply depot', hp: 130, pts: 110, size: 13, boom: 26 },
  frigate: { name: 'Frigate', hp: 1100, pts: 420, size: 60, ship: 1, aa: 'aa57', reach: 4800, burst: 8, sam: 'gsea', mag: 2, reload: 60, sreach: 12500, radar: 1 }, cargo: { name: 'Cargo ship', hp: 650, pts: 260, size: 70, ship: 1 }, ferry: { name: 'Ferry', hp: 650, pts: 0, size: 56, ship: 1 }, toll: { name: 'Toll boat', hp: 300, pts: 150, size: 32, ship: 1, aa: 'aa23', reach: 1500, burst: 9 }, tanker: { name: 'Tanker', hp: 650, pts: 280, size: 80, ship: 1, boom: 45 }, rig: { name: 'Drilling platform', hp: 700, pts: 260, size: 40, ship: 1, boom: 40 },
  // hardened targets; hard is how many metres of concrete a weapon has to go through
  strong: { name: 'Hardened shelter', hp: 100, pts: 170, size: 15, hard: 1.2 }, silo: { name: 'Missile silo', hp: 100, pts: 320, size: 9, hard: 2.7 }, citadel: { name: 'Command bunker', hp: 100, pts: 420, size: 13, hard: 5 }, deep: { name: 'Mountain complex', hp: 100, pts: 900, size: 17, hard: 15, upright: 1 },
  watch: { name: 'Early-warning radar', hp: 120, pts: 240, size: 18, reach: 0 }, mast: { name: 'Radio mast', hp: 60, pts: 60, size: 6 },
};
const TINT = [['#6e7458', '#8a7d58', '#7b8068'], ['#5d6a4a', '#7a7048', '#66705a']];

export class Unit {
  constructor(b, type, team, x, z, ry, o = {}) {
    const k = KINDS[type] ?? SHIPS[type]; Object.assign(this, { b, type, team, k, kind: 'unit', ry, dead: false, hp: k.hp, size: k.size, armor: k.armor, pts: k.pts, ship: k.ship, name: k.name, ...o }); const T = b.terrain, y = k.ship ? 0 : T.surface(x, z); this.pos = new V3(x, y, z); this.vel = new V3(); this.up = k.ship || k.upright ? undefined : T.normal(x, z, new V3()); this.tint = k.tint ? TINT[team][b.dry ? 1 : 0] : undefined; this.aimY = k.ship ? 5 : 1.4; this.mag = k.mag ?? 0; this.t = Math.random() * 3; this.rl = 0; this.gt = Math.random() * 2; this.lock = null; this.aim = new V3(0, 1, 0); this.alive = true;
  }
  hurt(d, by, how) { if (this.dead) return; const b = this.b; this.hp -= d; if (by) { this.lastHit = by; by.stats.dmg += d * 0.4; } if (this.hp <= 0) { this.dead = true; this.alive = false; this.lock = null; b.unitDied(this, by ?? this.lastHit, how); } }

  step(dt) {
    if (this.dead) return; const k = this.k, b = this.b; if (k.ship && this.speed && !this.vessel) { this.pos.x += Math.sin(this.ry) * -this.speed * dt; this.pos.z += -Math.cos(this.ry) * this.speed * dt; this.vel.set(Math.sin(this.ry) * -this.speed, 0, -Math.cos(this.ry) * this.speed); this.moved = true; }
    if (!k.aa && !k.sam) return; if (b.peace) return; this.rl -= dt; if (this.mag <= 0 && this.rl <= 0) { this.mag = k.mag; } if ((this.t -= dt) <= 0) { this.t = 0.45; this.look(); } const t = this.tgt; if (!t) return; if (!t.alive || t.out) { this.tgt = this.lock = null; return; }
    const d = _a.subVectors(t.pos, this.pos).length(), alt = t.pos.y - this.pos.y; if (k.sam && this.sr <= 0 && this.mag > 0 && d < k.sreach && d > 900 && this.track > lerp(9, 4.5, b.skill) && b.mayShoot(t, true)) { const w = WEAPONS[k.sam]; if (w.k !== 'ir' || d < b.irRange(w, t, this.pos)) { this.lock = t; this.aim.copy(_a).normalize().add(_b.set(0, k.sam === 'glr' ? 1.6 : 0.35, 0)).normalize(); const p = this.pos.clone().addScaledVector(this.aim, 4).setY(this.pos.y + (k.ship ? 14 : 4)); b.shots.launch(this, w, p, t, null); this.mag--; this.sr = w.k === 'ir' ? lerp(16, 9, b.skill) : lerp(28, 15, b.skill); if (this.mag <= 0) this.rl = k.reload; } } this.sr = (this.sr ?? 2) - dt;
    if (k.aa && d < k.reach && alt > 15) { const g = GUNS[k.aa]; this.gt -= dt; if (this.gt <= 0) { this.gt = 60 / g.rpm * (g.flak ? 1 : 3); if ((this.shot = (this.shot ?? 0) + 1) > k.burst / (g.flak ? 1 : 3)) { this.shot = 0; this.gt = lerp(3.4, 1.6, b.skill) * (0.7 + Math.random() * 0.6); this.off = _b.set(rnd(), rnd(), rnd()).multiplyScalar(lerp(0.034, 0.012, b.skill)).clone(); } const from = _c.copy(this.pos).setY(this.pos.y + (k.ship ? 12 : 3)).clone(), s = lead(from, _z, t, g.v * 0.84, _a, 1), sp = g.sp / 1000; if (s < 5.5) { _a.normalize().add(this.off ?? _z).add(_b.set(rnd() * sp, rnd() * sp, rnd() * sp)).normalize(); this.aim.copy(_a); const B = b.shots.shell(this, from, _a, g, g.flak ? 1 : 3); if (g.flak) B.life = Math.max(0.6, s * (0.96 + Math.random() * 0.08)); b.ev('aagun', { u: this, g }); } } }
  }
  look() { const k = this.k, b = this.b; let best = null, bs = 1e9; if (b.blind && k.radar) { this.tgt = this.lock = null; this.track = 0; return; } const R = Math.max(k.reach ?? 0, k.sreach ?? 0); for (const p of b.planes) { if (p.team === this.team || !p.alive || p.out || p.f.onGround) continue; _a.copy(this.pos).setY(this.pos.y + 6); const d = p.pos.distanceTo(_a); if (d > R) continue; if (k.radar && d > 5000 && d > 30000 * Math.pow(rcsFrom(p, _a) / 5, 0.25)) continue; if (p.pos.y - b.terrain.surface(p.pos.x, p.pos.z) < 45 && d > 3500) continue; if (b.terrain.blocked(_a, p.pos) || (b.net && this.team && !b.net.awake(this, p, d))) continue; const s = d - (p === this.tgt ? 1500 : 0); if (s < bs) { bs = s; best = p; } } if (best !== this.tgt) this.track = 0; else this.track = (this.track ?? 0) + 0.45; this.tgt = best; this.lock = k.radar || k.sam === 'gman' ? best : null; }
}
const _z = new V3();

/** How steep the ground gets anywhere a site of vehicles would stand. */
const rough = (T, x, z) => { let m = 0; for (const [a, b] of RING) { const px = x + a, pz = z + b; m = Math.max(m, Math.hypot(T.base(px + 14, pz) - T.base(px - 14, pz), T.base(px, pz + 14) - T.base(px, pz - 14)) / 28 + (T.base(px, pz) < 4 ? 2 : 0)); } return m; };
const RING = [[0, 0], [45, 0], [-45, 0], [0, 45], [0, -45], [70, 70], [-70, 70], [70, -70], [-70, -70], [105, 0], [-105, 0], [0, 105], [0, -105]];

/** A dry, level place near (x,z): the first good one, or else the best of many. */
export function flatSpot(T, x, z, r, R, max = 0.09, wet = false) {
  let best = null, low = 9;
  for (let i = 0; i < 320; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * r * (0.4 + i / 150), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (wet) { if (T.base(px, pz) < -14 && T.base(px + 500, pz) < -8 && T.base(px - 500, pz) < -8 && T.base(px, pz + 500) < -8 && T.base(px, pz - 500) < -8) return [px, pz]; continue; }
    if (T.base(px, pz) < 5 || T.towns?.some((t) => Math.hypot(t.x - px, t.z - pz) < t.r * 0.8) || T.bases.some((b) => Math.hypot(b.x - px, b.z - pz) < 2600)) continue;
    const s = rough(T, px, pz); if (s < max * 1.3) return [px, pz]; if (s < low) { low = s; best = [px, pz]; }
  }
  return best;
}

/** How steep and how low the ground is where one vehicle would stand. */
const poor = (T, x, z) => { const h = T.base(x, z); return Math.max(Math.abs(T.base(x + 14, z) - T.base(x - 14, z)), Math.abs(T.base(x, z + 14) - T.base(x, z - 14))) / 28 + (h < 4 ? 5 : 0); };

const SITES = {
  column: (add, R) => { const l = ['tank', 'tank', 'apc', 'tank', 'apc', 'truck', 'flak'], a = R() * 6.28; l.forEach((t, i) => add(t, Math.sin(a) * (i - 3) * 34 + R.range(-5, 5), Math.cos(a) * (i - 3) * 34 + R.range(-5, 5), -a + Math.PI + R.range(-0.15, 0.15))); },
  depot: (add, R) => { add('depot', 0, 0, R() * 6); add('depot', 48, 14, R() * 6); add('depot', 10, 52, R() * 6); add('fuel', -38, 22, 1); add('fuel', -44, 6, 1.2); add('truck', 60, -28, 2); add('gun', -70, -60, 0); add('gun', 88, 70, 0); },
  battery: (add, R, b) => { add('radar', 0, 0, 0); add('sam', 95, 35, R() * 6); if (b.rank > 1) add('sam', -90, 40, R() * 6); add('truck', 25, -40, 1); add('flak', -20, 95, 3); },
  ear: (add, R) => { add('radar', 0, 0, R() * 6); add('truck', 26, 14, R() * 6); add('gun', -44, 38, 0); },
  camp: (add, R) => { add('post', 0, 0, R() * 6); add('apc', 40, 20, 1); add('apc', 46, 5, 1.1); add('truck', -36, 22, 2); add('truck', -40, 6, 2.1); add('fuel', -20, -44, 0); add('flak', 70, -50, 1); },
  armor: (add, R) => { for (let i = 0; i < 6; i++) add('tank', ((i % 3) - 1) * 42 + R.range(-6, 6), (i > 2 ? 40 : 0) + R.range(-6, 6), R.range(-0.4, 0.4)); add('flak', 0, 90, 0); add('truck', 60, 95, 0.3); },
};
export function placeSite(b, kind, team, x, z, r, R) { const s = flatSpot(b.terrain, x, z, r, R); if (!s) return null; b.terrain.cut?.(s[0], s[1], 210); const list = []; SITES[kind]((t, dx, dz, ry) => { let k = 1; while (k > 0.45 && poor(b.terrain, s[0] + dx * k, s[1] + dz * k) > 0.16) k -= 0.09; const u = new Unit(b, t, team, s[0] + dx * k, s[1] + dz * k, ry); if (u.pos.y > 2) list.push(u); }, R, b); b.units.push(...list); const site = { kind, team, x: s[0], z: s[1], units: list, name: { column: 'Armoured column', depot: 'Supply depot', battery: 'Missile battery', camp: 'Command post', armor: 'Tank company', ear: 'Radar station' }[kind] }; b.sites.push(site); return site; }
const BERTH = [[0, 0], [380, 160], [-260, 420], [140, -480], [-500, -190], [560, -360], [-120, 860], [760, 420]];
export function placeFleet(b, team, x, z, r, R, ships = ['cargo', 'tanker', 'frigate']) { const s = flatSpot(b.terrain, x, z, r, R, 0, true); if (!s) return null; const a = R() * 6.28, list = []; ships.forEach((t, i) => { const [dx, dz] = BERTH[i % BERTH.length]; list.push(new Unit(b, t, team, s[0] + dx, s[1] + dz, a, { speed: 6 })); }); b.units.push(...list); const site = { kind: 'fleet', team, x: s[0], z: s[1], units: list, name: 'Convoy' }; b.sites.push(site); return site; }
export function defendBase(b, team, R) { const h = b.terrain.bases[team], c = Math.cos(h.heading), s = Math.sin(h.heading); for (const [t, u, v] of [['tubes', -420, 600], ['tubes', -420, -500], ['radar', -520, 40], ['flak', 330, 1500], ['flak', 330, -1520], ['flak', -260, 0], ['gun', -330, 1300], ['gun', -330, -1250]]) { const un = new Unit(b, t, team, h.x + u * c + v * s, h.z + u * s - v * c, R() * 6.28, { base: true }); b.units.push(un); } }
export { clamp, smooth };
