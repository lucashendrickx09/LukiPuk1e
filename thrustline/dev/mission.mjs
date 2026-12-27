// Flies missions of the campaign without a browser, with a computer pilot in the
// player's seat: node dev/mission.mjs '{"k":"raid","v":1}' for a sample of one
// kind of goal, or an import of fly() from elsewhere.
import * as THREE from 'three';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { SIZES } from '../src/data/shapes.js';
import { Battle, DT } from '../src/sim/battle.js';
import { SHAPES } from '../src/sim/plane.js';
import { Pilot } from '../src/sim/pilot.js';
import { clamp } from '../src/lib/util.js';
import { mapTerrain } from './fake.mjs';

Object.assign(SHAPES, SIZES); const _a = new THREE.Vector3();

/** Flies like the others, but knows where low and quiet work has to be done. */
class Leader extends Pilot {
  think() {
    const F = this.p.f; if (F.onGround || ((F.agl ?? 99) < 90 && F.gear > 0.02)) { const h = this.b.homeOf(0).heading; this.mode = 'patrol'; this.tgt = this.g = null; this.thr = 1.1; this.brk = 0; F.ctl.wheel = 0; if (F.agl > 14) F.gearT = 0; this.dir.set(Math.sin(h), F.speed > 76 ? 0.17 : 0.01, -Math.cos(h)).normalize(); return; }
    const b = this.b, M = b.mission, p = this.p, c = M.cur, go = c && !M.spec.covert ? M.view().marks.find((m) => m.go) : null, gd = go ? Math.hypot(go.pos.x - p.pos.x, go.pos.z - p.pos.z) : 0, far = go && ((c.s.k === 'sink' && gd < 30000 && p.groups.some((g) => g.n > 0 && g.w.sea)) || (c.s.k === 'hit' && gd < 11500)), near = b.planes.some((q) => q.team !== p.team && q.alive && !q.out && !q.drone && q.pos.distanceTo(p.pos) < 9000), m = this.threat(); if (M.phase !== 'on') return this.patrol(); if (c?.goal && p.pilot.striker && !b.naval && !near && !p.groups.some((g) => g.n > 0 && g.w.kind !== 'aam')) return this.home(); if (go && !far && !near && !(m && this.inT < 6) && ['photo', 'find', 'run', 'land', 'hit', 'sink'].includes(c.s.k)) { const q = go.pos, low = ['photo', 'find', 'run'].includes(c.s.k), T = b.terrain, f = p.f; this.brk = 0; this.g = null; this.over = false; p.trig.fire = false; this.tgt = p.tgtOf = null; let top = -1e9; for (let s = 0; s < 7; s++) top = Math.max(top, T.surface(f.pos.x + f.vel.x * s, f.pos.z + f.vel.z * s)); const y = low ? Math.max(top + 170, q.y !== undefined && Math.hypot(q.x - f.pos.x, q.z - f.pos.z) < 3000 ? q.y : -1e9) : 1800 + top, d = Math.hypot(q.x - f.pos.x, q.z - f.pos.z) || 1; this.mode = low ? 'attack' : 'patrol'; this.dir.set((q.x - f.pos.x) / d, clamp((y - f.pos.y) / 900 - f.vel.y / 260, -0.35, 0.4), (q.z - f.pos.z) / d).normalize(); this.thr = f.speed > 240 ? 0.6 : 1; return; }
    if (c?.s.k === 'escort' || c?.s.k === 'raid') { const l = c.s.k === 'raid' ? b.flair.lead(c.op) : c.vip.find((s) => s.plane.alive && !s.plane.out)?.plane; if (l && !near) { this.mode = 'patrol'; this.tgt = c.s.k === 'raid' ? l : null; p.tgtOf = this.tgt; const f = p.f; if (this.tgt) { const d = l.pos.distanceTo(p.pos); if (d < 9000) return super.think(); } _a.copy(l.pos).addScaledVector(l.vel, clamp(l.pos.distanceTo(p.pos) / 330, 0, 40)).sub(f.pos); if (c.s.k === 'escort') _a.y += 500; this.dir.copy(_a.normalize()); this.thr = 1; this.brk = 0; this.g = null; return; } }
    return super.think();
  }
  // whatever the mission is about, wherever it is
  pickGround(by, any) { const b = this.b, g = b.units.filter((u) => u.goal && !u.dead); return g.length ? (this.gt && !this.gt.dead && this.gt.goal ? this.gt : (this.gt = g.sort((x, y) => x.pos.distanceTo(this.p.pos) - y.pos.distanceTo(this.p.pos))[0])) : super.pickGround(by, any); }
}

/** o: {id, load, squad: [[id, load, skill]], seed, skill, me, v, map, t} */
export function fly(spec, o = {}) {
  const id = o.id ?? 'f5e', load = o.load ?? 0, squad = (o.squad ?? [['mig23ml', 0, 0.45], ['miragef1', 0, 0.45]]).map(([i, l, k], n) => ({ craft: `c${n + 1}`, mate: `m${n + 1}`, id: i, load: l, skill: k ?? 0.45, name: `Wing ${n + 1}`, scheme: 0 })), b = new Battle({ mode: 'mission', mission: spec, terrain: o.terrain ?? mapTerrain(spec.map), clouds: { at: () => 0 }, player: { id, load, craft: 'c0', scheme: 0 }, squad, nation: AIRCRAFT[id].nation, enemy: spec.enemy ?? (AIRCRAFT[id].nation === 'ru' ? 'us' : 'ru'), when: spec.when ?? 'day', skill: o.skill ?? 0.4, seed: o.seed ?? 1, start: o.start ?? spec.start ?? 'air', flair: o.flair }), M = b.mission, log = [], say = (...a) => { log.push([b.time, ...a]); if (o.v) console.log(b.time.toFixed(0).padStart(4), ...a); };
  b.on((e, d) => { if (e === 'radio') say(`   ${d.foe ? '«' : ''}${d.who}: ${d.t}`); else if (e === 'step') say(`STEP ${d.i + 1}/${d.of} ${d.s.k}: ${d.s.t}`); else if (e === 'stepdone') say(`step ${d.i + 1} done`); else if (['won', 'lost'].includes(e)) say(e.toUpperCase(), d.why ?? ''); else if (e === 'extra') say(`extra "${d.n}" ${d.ok}`); else if (e === 'kill') say(`kill ${d.p.id} (${d.p.name}) of ${d.p.team} by ${d.by?.name ?? d.by?.id ?? d.how}, ${d.p.killHow ?? d.how}`); else if (e === 'op') say(`op ${d.op.kind} ${d.what}, drops ${d.op.drop}`); else if (e === 'ace') say(`ace ${d.s.name} ${d.what}`); else if (e === 'takeover') say(`take over ${d.p.id} from ${d.from}`); else if (e === 'gate') say(`gate ${d.i + 1} ${d.ok ? 'ok' : d.low ? 'beside' : 'too high'}`); else if (['photo', 'found', 'more', 'escaped', 'alarm', 'exit', 'dropped', 'wave'].includes(e)) say(e, d.n ?? d.q?.n ?? '', d.ok ?? ''); });
  const seat = (p) => { if (o.me !== null) { p.pilot = new Leader(p, b, o.me ?? 0.65); p.pilot.striker = p.groups.some((g) => g.w.kind !== 'aam'); } }; if (b.me.plane) seat(b.me.plane); const take = M.takeOver.bind(M); M.takeOver = (s) => { const p = take(s); if (p) seat(p); return p; }; const t0 = performance.now(); let n = 0; while (b.time < (o.t ?? 1100) && !b.over) { b.step(DT); n++; if (o.tell) o.tell(b, M, n); if (M.phase === 'won' && M.stays()) M.close(); if (n % 120 === 0) for (const p of b.planes) if (!Number.isFinite(p.pos.x + p.vel.x + p.f.quat.x)) throw new Error(`${p.id} is nowhere`); }
  return { b, M, r: M.result(), log, ms: performance.now() - t0 };
}

/** One of each kind of goal. */
export const SAMPLES = {
  down: { map: 'skarnvik', steps: [{ k: 'down', t: 'Shoot down the scouts', foes: [['f5e', 2, {}], ['mig23ml', 1, {}]], more: [{ left: 1, foes: [['miragef1', 2, {}]], say: [['ines', 'Two more.']] }] }] },
  flee: { map: 'skarnvik', steps: [{ k: 'down', t: 'Stop the mail plane', foes: [['tu95ms', 1, { from: [0.45, 5000, 3000], to: [1.05, -3000], job: 'flee' }]] }] },
  drone: { map: 'skarnvik', start: 'runway', steps: [{ k: 'down', t: 'Shoot down the targets', foes: [['mig23ml', 3, { job: 'drone' }]] }] },
  raid: { map: 'skarnvik', steps: [{ k: 'raid', t: 'Stop the bombers', bombers: ['vulcan', 2], foes: [['mig23ml', 2, {}]] }], bonus: [{ k: 'none' }, { k: 'whole' }] },
  escort: { map: 'skarnvik', steps: [{ k: 'escort', t: 'See the tanker through', name: 'The tanker', who: ['vulcan', 1], route: [[0.12, 1500, 3600], [0.5, 3000], [0.85, 0]], foes: [['f5e', 2, {}]], more: [{ at: 60, foes: [['mig23ml', 2, {}]] }] }], bonus: [{ k: 'all' }] },
  hit: { map: 'ostermark', steps: [{ k: 'hit', t: 'Destroy the depot', need: 4, sites: [['depot', 0.5, 0], ['camp', 0.56, 2500]], foes: [], more: [{ at: 60, foes: [['mig23ml', 2, {}]] }] }], bonus: [{ k: 'time', t: 420 }, { k: 'ground', n: 4 }] },
  convoy: { map: 'skarnvik', steps: [{ k: 'hit', t: 'Sink the convoy', need: 2, sites: [['convoy', 0.4, 9000, { ships: ['cargo', 'cargo', 'tanker', 'frigate'] }]] }] },
  hold: { map: 'dahrat', place: [], from: [0.2, 0, 3000], steps: [{ k: 'hold', t: 'Protect the depot', site: ['depot', 0.24, 0, { n: 'the water plant' }], foes: [['su25', 2, { job: 'strike', from: [0.85, 3000, 2600] }], ['mig23ml', 2, {}]], more: [{ at: 80, foes: [['su25', 2, { job: 'strike', from: [0.85, -6000, 2600] }]] }] }], bonus: [{ k: 'ward' }, { k: 'kills', n: 3 }] },
  photo: { map: 'corrada', steps: [{ k: 'photo', t: 'Photograph three places', at: [[0.35, 2000, 'Bridge'], [0.55, -3000, 'Depot', 'depot'], [0.7, 1500, 'Camp', 'camp']] }] },
  find: { map: 'isfall', steps: [{ k: 'find', t: 'Find Lantern', name: 'Lantern', at: [[0.35, 3000], [0.5, -4000], [0.6, 5000]] }] },
  run: { map: 'corrada', from: [0.11, 0, 700], steps: [{ k: 'run', t: 'Through the canyon', from: [0.15, 0], to: [0.75, 3000], limit: 300 }], bonus: [{ k: 'low', n: 1 }] },
  ace: { map: 'skarnvik', steps: [{ k: 'ace', t: 'Beat Grey Margrave', id: 'f15a', ace: { n: 'Grey Margrave', in: 'So.', win: 'Down.', out: 'Well.' } }], bonus: [{ k: 'self' }] },
  dash: { map: 'corrada', from: [0.55, 0, 3000], steps: [{ k: 'dash', t: 'Get home with it', to: [0.1, 0], n: 'Home', foes: [['mig23ml', 2, { from: [0.8, 0, 3000] }]] }] },
  sink: { map: 'meridian', naval: true, fleet: { ships: { burke: 2 } }, foeFleet: { carrier: null, ships: { sovr: 1, udaloy: 1, chilikin: 2 } }, steps: [{ k: 'sink', t: 'Sink the marked ships', n: 2, foes: [['su33', 2, {}]] }] },
  guard: { map: 'meridian', naval: true, fleet: { ships: { burke: 1, tico: 1 } }, steps: [{ k: 'guard', t: 'Protect the carrier', waves: [[['superetendard', 2]], [['su33', 2, { load: 3 }], ['mig29', 1, { fight: 1 }]]] }] },
  covert: { map: 'isfall', when: 'night', covert: true, pool: ['mig29', 'f16c'], steps: [{ k: 'covert', t: 'Destroy the radar' }], bonus: [{ k: 'ghost' }] },
};
const line = (k, x) => `${k.padEnd(8)} ${x.r.win ? 'won ' : 'lost'} ${String(Math.round(x.b.time)).padStart(4)} s, stars ${x.r.stars}, extras ${x.r.extra.map((e) => (e.ok ? 'yes' : 'no')).join(' ') || '-'}, kills ${x.r.kills.length} (mine ${x.M.mine()}), lost ${x.r.lost.length}, took ${x.r.took}, score ${x.r.score}+${x.r.wing}, ${Math.round(x.ms)} ms ${x.r.why}`;
export { line };
if (process.argv[1].endsWith('dev/mission.mjs')) { const o = JSON.parse(process.argv[2] ?? '{}'); for (const k of o.k ? o.k.split(',') : Object.keys(SAMPLES)) { const S = SAMPLES[k], O = { ...(k === 'covert' ? { id: 'b2a', load: 1, squad: [] } : ['sink', 'guard'].includes(k) ? { id: 'fa18e', load: k === 'sink' ? 1 : 0, squad: [['f14d', 0], ['fa18e', k === 'sink' ? 1 : 0]] } : k === 'hit' || k === 'convoy' ? { id: 'f5e', load: 1, squad: [['a10a', 0, 0.5], ['mig23ml', 0, 0.5]] } : {}), ...o }; for (let s = o.seed ?? 1; s < (o.seed ?? 1) + (o.n ?? 1); s++) console.log(line(k, fly(S, { ...O, seed: s }))); } }
