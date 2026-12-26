// The sea behind the menus: the fleet as it is planned, under way in close
// order, with the chosen aircraft waiting on the flight deck.
import * as THREE from 'three';
import { DECKS, SHIPS } from '../data/ships.js';
import { Ground, board, solid, starts, swell, toWorld } from '../sim/deck.js';
import { findSea, stations } from '../sim/navy.js';
import { TAU, damp, rng } from '../lib/util.js';

const V3 = THREE.Vector3, PACE = 11, CLOSE = 0.42, _e = new THREE.Euler(), _q = new THREE.Quaternion(), Y = new V3(0, 1, 0);

export class Armada {
  constructor(game, nation) {
    const w = game.world, T = w.terrain; this.g = game; this.ships = []; this.run = 0; this.p = null;
    findSea(T, rng(5)); let best = null, bs = -1; for (const l of T.lanes) { let land = 0; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; for (const r of [8000, 12000]) if (T.base(l[0] + Math.cos(a) * r, l[1] + Math.sin(a) * r) > 20) land++; } if (land > bs) { bs = land; best = l; } }
    this.from = { x: best[0], z: best[1], ry: best[2] }; this.lead = { pos: { x: best[0], y: 0, z: best[1] }, ry: best[2] };
    this.b = { terrain: T, clouds: w.clouds, mode: 'free', peace: true, nations: [nation, nation === 'us' ? 'ru' : 'us'], planes: [], units: this.ships, sites: [], shots: { missiles: [], decoys: [], bullets: [] }, R: Math.random, time: 0, ev() {}, on() {}, track: [new Map(), new Map()] }; this.b.ground = new Ground(this.b);
  }
  /** Shows this fleet. Ships that were there before sail over to their new places. */
  set(F) {
    const pool = new Map(); for (const u of this.ships) { if (!pool.has(u.type)) pool.set(u.type, []); pool.get(u.type).push(u); }
    const list = stations(F).map(([type, x, z], i) => { const u = pool.get(type)?.shift() ?? this.launch(type); u.sx = x * CLOSE; u.sz = z * CLOSE; u.flag = i === 0 && type === F.carrier; if (u.px === undefined) { u.px = u.sx; u.pz = u.sz; } return u; }); this.ships.splice(0, this.ships.length, ...list); this.b.ground.list = list.filter((u) => u.D); this.sail(0); this.g.world.scenery.setUnits(list); this.g.stage.b = this.b; this.g.stage.dock();
  }
  launch(type) { const k = SHIPS[type]; return { kind: 'unit', type, team: 0, k, vessel: true, ship: 1, D: DECKS[k.deck] ?? null, pos: new V3(), vel: new V3(), ry: this.from.ry, S: new V3(), S0: new V3(), clock: Math.random() * 200, seed: Math.random() * 9, speed: PACE, now: PACE, list: 0, trim: 0, char: 0, dead: false, alive: true, hp: k.hp, size: k.size }; }
  get flag() { return this.ships.find((u) => u.D) ?? null; }
  /** Moves everything on by a moment. */
  sail(dt) {
    const L = this.from, s = Math.sin(L.ry), c = Math.cos(L.ry); this.b.time += dt; this.run = (this.run + PACE * dt) % 8000; this.lead.pos.x = L.x - s * this.run; this.lead.pos.z = L.z - c * this.run;
    for (const u of this.ships) { u.px = damp(u.px, u.sx, 1.1, dt); u.pz = damp(u.pz, u.sz, 1.1, dt); const w = toWorld(this.lead, u.px, u.pz); u.pos.set(w.x, 0, w.z); u.vel.set(-s * PACE, 0, -c * PACE); u.clock += dt; u.S0.copy(u.S); swell(u, u.clock, u.S); } if (this.p) this.hold();
  }
  /** Stands an aircraft where it would leave from. False if this fleet has no deck for it. */
  seat(p) { const u = this.flag, at = u && starts(p, u)[0]; this.b.planes = p ? [p] : []; this.p = null; if (!p || !at) return false; board(p, u, at[0], at[1]); p.rail.t = 9; this.p = p; this.hold(); return true; }
  empty() { this.p = null; this.b.planes = []; }
  /** Keeps it there while the ship moves, pitches and rolls. */
  hold() { const p = this.p, R = p.rail, u = R.u, f = p.f, s = Math.sin(R.a), c = Math.cos(R.a); _q.setFromEuler(_e.set(u.S.x, u.ry, u.S.z, 'YXZ')); f.pos.set(R.x - s * R.off, u.D.y - Math.min(...f.wheels.map((w) => w.y)) - 0.02, R.z - c * R.off).applyQuaternion(_q).add(u.pos); f.pos.y += u.S.y; f.quat.copy(_q).multiply(_q.setFromAxisAngle(Y, R.a)); f.vel.copy(u.vel); f.axes(); }
  /** Is this place inside a hull or an island? */
  inside(v) { return this.ships.some((u) => Math.abs(v.x - u.pos.x) < u.k.L && Math.abs(v.z - u.pos.z) < u.k.L && solid(u, v)); }
  frame(dt) { this.sail(dt); for (const d of this.g.stage.decks.values()) d.update(dt); }
}
