// Something on the side that is worth money: a lone aircraft, a lorry or a boat of the
// Cordon that turns up once during a mission. It counts for no goal, the wing leaves it
// alone unless told otherwise, and whatever flies does not wait.
import { AIRCRAFT } from '../data/aircraft.js';
import { placeFleet } from './ground.js';

const { hypot, max, min } = Math, up = (s) => !!s.plane?.alive && !s.plane.out;
/** Goals that leave nobody time for it, seconds before it may turn up, and seconds until it turns up even in the middle of a fight. */
const BUSY = ['raid', 'ace', 'dash', 'run', 'covert', 'land', 'wait'], SOON = 16, LATE = 48;

export class Prize {
  /** o: { k: 'air' | 'heavy' | 'ground' | 'sea', id: aircraft, n: name, cash, step: from which goal on, say, got, gone, bill } */
  constructor(M, o) { Object.assign(this, { M, o, st: 'wait', t: 0, away: 0, s: null, u: null }); }
  get flies() { return this.o.k === 'air' || this.o.k === 'heavy'; }
  get pos() { return this.st !== 'here' ? null : this.s ? this.s.plane.pos : this.u.pos; }

  /** A lorry or a boat stands there from the start, short of the first target and to one side of it; nobody mentions it until later. */
  place() {
    const { M, o } = this, b = M.b, R = b.R; if (this.flies) return; const c = M.list.find((q) => q.sites?.length), S = c?.sites[0]; if (!S) { this.st = 'none'; return; }
    const h = b.bases[0], x = h.x - S.x, z = h.z - S.z, l = hypot(x, z) || 1, w = (R() < 0.5 ? -1 : 1) * (0.75 + 0.3 * R()), d = 4300, q = { x: S.x + ((x - z * w) / l) * d * 0.8, z: S.z + ((z + x * w) / l) * d * 0.8 }, site = o.k === 'sea' ? placeFleet(b, 1, q.x, q.z, 5000, R, ['toll']) : M.block('truck', 1, q, { r: 1800, n: o.n }); this.u = site?.units[0] ?? null; if (this.u) { this.u.loot = true; site.name = o.n; } else this.st = 'none';
  }
  /** Across the player's nose from one side to the other, some nine kilometres ahead. */
  fly() {
    const { M, o } = this, b = M.b, R = b.R, p = M.up, v = p.f.vel, l = hypot(v.x, v.z) || 1, fx = v.x / l, fz = v.z / l, side = R() < 0.5 ? -1 : 1, heavy = o.k === 'heavy', out = heavy ? 7600 : 9200, wide = heavy ? 3600 : 5200, x = p.pos.x + fx * out - fz * side * wide, z = p.pos.z + fz * out + fx * side * wide, gx = fx * 0.3 + fz * side * 0.95, gz = fz * 0.3 - fx * side * 0.95, y = max(b.terrain.surface(x, z) + 900, min(7000, p.pos.y + (R() - 0.35) * 900)), V = heavy ? 178 : min(214, AIRCRAFT[o.id].vsl * 205);
    const s = (this.s = b.slot({ team: 1, id: o.id, load: 0, skill: 0.2, scheme: 'cordon', lives: 1, i: 0, extra: true, loot: true, name: o.n, ups: { hp: heavy ? 0.45 : 0.75 }, run: { x: x + gx * 60000, z: z + gz * 60000, alt: y, left: 0, ferry: [{ x: x + gx * 60000, z: z + gz * 60000 }], flee: true, v: V } })), q = b.spawn(s); b.flair.put(q, x, z, y, Math.atan2(gx, -gz), V); q.groups.length = 0; q.fixed.length = 0; q.f.tankFuel = 0; if (heavy) q.f.hurt.eng[0] = 0.9; q.weigh();
  }
  end(st, l) { const M = this.M; this.st = st; M.talk(l); M.b.ev('loot', { what: st, o: this.o, s: this.s, u: this.u }); }

  step(dt) {
    const { M, o } = this, b = M.b, p = M.up, c = M.cur; if (this.st === 'wait') {
      if (M.phase !== 'on' || !p || M.i < (o.step ?? 0) || (c && BUSY.includes(c.s.k))) return; this.t += dt; if (this.t < SOON || (this.t < LATE && c && M.left(c))) return;
      if (this.u?.dead) { this.st = 'none'; return; } if (this.flies) this.fly(); this.t = 0; return this.end('here', o.say);
    }
    if (this.st !== 'here') return; if (this.s ? !up(this.s) : this.u.dead) { M.log.loot = { n: o.n, cash: o.cash ?? 0, bill: o.bill }; return this.end('got', o.got); } if (!this.s || (this.t -= dt) > 0) return;
    this.t = 0.25; const q = this.s.plane, tr = b.track[0], e = tr.get(q); if (e) e.t = b.time; else tr.set(q, { t: b.time, how: 2, by: M.p, t0: b.time }); this.away = p && q.pos.distanceTo(p.pos) < 17000 ? 0 : this.away + 0.25; if (this.away > 6 || this.s.run.home) { this.s.run.home ??= b.time; this.end('gone', M.phase === 'on' ? o.gone : null); }
  }
}
