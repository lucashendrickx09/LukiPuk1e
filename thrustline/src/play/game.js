// Runs one sortie: world, battle, player, cameras, warnings and the frame loop.
import * as THREE from 'three';
import { World } from '../world/world.js';
import { Stage } from '../view/stage.js';
import { Battle, DT } from '../sim/battle.js';
import { SEATS, SHAPES } from '../sim/plane.js';
import { SEAT, SIZES } from '../data/shapes.js';
import { AIRCRAFT } from '../data/aircraft.js';
import { KINDS } from '../sim/ground.js';
import { buildJet, liveryKey } from '../aircraft/index.js';
import { SHARED } from '../aircraft/paint.js';
import { yieldName } from '../data/weapons.js';
import { radarSees } from '../sim/sensors.js';
import { JOBS, loud } from '../sim/stealth.js';
import { Player } from './player.js';
import { Cam } from './cam.js';
import { Hud, short } from './hud.js';
import { Input, keyLabel } from './input.js';
import { Carrier } from './carrier.js';
import { Extras } from './extras.js';
import { Goals } from './goals.js';
import { Mission } from '../sim/mission.js';
import { SHIPS } from '../data/ships.js';
import { clamp, nextFrame } from '../lib/util.js';

Object.assign(SHAPES, SIZES); Object.assign(SEATS, SEAT);
const _a = new THREE.Vector3();

export class Game {
  constructor(canvas, hudCanvas, settings) { this.settings = settings; this.canvas = canvas; this.input = new Input(hudCanvas); this.world = new World(canvas); this.stage = new Stage(this.world); this.stage.game = this; this.carrier = new Carrier(this); this.hud = new Hud(this, hudCanvas); this.extras = new Extras(this); this.goals = new Goals(this); this.player = new Player(this); this.cam = new Cam(this); this.warn = { list: [], missiles: [], locked: false, say: null, t: 0 }; this.battle = null; this.paused = false; this.acc = 0; this.ears = []; this.loaded = ''; this.ms = 16; this.still = matchMedia?.('(prefers-reduced-motion: reduce)').matches; }
  on(fn) { this.ears.push(fn); } ev(t, d) { for (const f of this.ears) f(t, d); }
  keyName(a) { return keyLabel(this.input.map[a]); }
  name(id) { return ((this.battle?.naval && AIRCRAFT[id]?.atSea) || AIRCRAFT[id]?.name) ?? SHIPS[id]?.name ?? id; }
  /** exact is the page's size in the screen's own pixels, when the browser tells it. */
  resize(w, h, exact) { const g = this.world.gfx; g.resize(w, h, devicePixelRatio || 1, exact); this.hud.resize(w, h, g.native, g.res === 'auto' ? (g.name === 'low' ? 1.6 : 2) : 9); }

  /** Loads one place at a time; a second request waits for the first. */
  load(map, when, onProgress) { const p = (this.queue ?? Promise.resolve()).catch(() => {}).then(() => this.fetch(map, when, onProgress)); this.queue = p; return p; }
  async fetch(map, when, onProgress) { const k = `${map}/${when}/${this.world.gfx.name}`; if (this.loaded === k) { onProgress?.(1); return; } this.stage.clear(); this.loaded = ''; await this.world.load(map, when, onProgress); this.loaded = k; SHARED.uNight.value = this.stage.dark; }

  /** Loads the place, builds every aircraft involved and puts the player in the sky. */
  async start(o, onProgress = () => {}) {
    this.end(); await this.load(o.map, o.when, (p) => onProgress(p * 0.6, 'Drawing the map')); this.world.scenery.grow(o.grow); const b = (this.battle = new Battle({ ...o, terrain: this.world.terrain, clouds: this.world.clouds })); const kinds = new Map(); for (const p of b.planes) if (!kinds.has(`${p.id}/${liveryKey(p.scheme)}`) || p.player) kinds.set(`${p.id}/${liveryKey(p.scheme)}`, p); if (b.mission) for (const q of [...Mission.cast(b.mission.spec), ...(b.flair.list().includes('flight') ? b.flair.pair().map((id) => ({ id, scheme: 'ally' })) : [])]) { const k = `${q.id}/${liveryKey(q.scheme)}`; if (!kinds.has(k)) kinds.set(k, q); } let i = 0; for (const p of kinds.values()) { onProgress(0.62 + (0.3 * i++) / kinds.size, `Preparing ${AIRCRAFT[p.id].name}`); await nextFrame(); buildJet(p.id, { scheme: p.scheme, lod: p.player ? 0 : 1, hi: p.player }).free(); }
    onProgress(0.94, 'Warming up'); await nextFrame(); this.stage.tally = o.tally ?? 0; this.stage.show(b); b.control = (p, dt) => this.player.control(p, dt); b.on((e, d) => this.hear(e, d)); this.hud.clear(); this.cam.view = o.view ?? 0; this.cam.padlock = false; this.watching = false; this.focus = null; this.carrier.reset(); this.extras.reset(); this.goals.reset(); this.seat(b.me.plane); this.lastKill = null; this.asked = false; if (b.mission) this.goals.begin(); else if (b.net) this.say(JOBS[b.job].name, loud(b.me.plane.id) ? 'Stay low. Your escort keeps the fighters busy.' : 'Follow the route and stay out of the circles on your scope.', 6); if (o.mode === 'duel') this.say('Round 1', AIRCRAFT[b.slots[1].id].name, 3); this.paused = false; this.acc = 0; this.world.fx.clear(); this.still2 = true; for (let j = 0; j < 3; j++) { this.frame(0.016, true); await nextFrame(); } onProgress(1); this.input.on = true; return b;
  }
  seat(p) { this.player.take(p); this.focus = p; this.watching = false; this.cam.fresh = true; }
  /** Takes the player's next aircraft, chosen on the respawn screen. */
  respawn(o) { const b = this.battle, s = b.me; Object.assign(s, o); s.ready = false; const p = b.spawn(s); this.stage.add(p); this.seat(p); return p; }
  end() { this.battle = null; this.input.on = false; this.hud.wipe(); this.stage.clear(); this.warn.list = []; this.warn.missiles = []; }

  hear(e, d) {
    const me = this.player.p, H = this.hud, S = this.sound; if (e === 'award') { if (!d.feat) H.score(d.why === 'Aircraft destroyed' && d.t ? `${this.name(d.t.id)} destroyed` : d.why, d.pts); } else if (e === 'refuse') { H.note(d.why, 1); S?.ui('deny'); } else if (e === 'empty' && d.p === me) { H.note('Empty', 1); S?.ui('deny'); } else if ((e === 'bhit' || e === 'ghit') && d.own === me) { H.hitT = 0.25; H.hitR = false; S?.ui('hit'); } else if (e === 'mhit' && d.m.own === me) { H.hitT = 0.8; H.hitR = true; H.note('Missile hit'); S?.ui('hit'); } else if (e === 'miss' && d.m.own === me && !d.m.told) { d.m.told = 1; H.note('Missile lost its target', 1); }
    else if (e === 'kill') { if (d.p === me) { this.input.down.clear(); this.lastKill = d; } else if (d.by === me) { H.hitR = true; H.hitT = 1; } } else if (e === 'part' && d.p === me) H.note(d.part, 1); else if (e === 'burn' && d.p === me) H.note('Engine fire: dive to put it out', 1); else if (e === 'fireout' && d.p === me) H.note('Fire out'); else if (e === 'lock' && d.p === me) S?.ui('lock'); else if (e === 'unlock' && d.p === me && d.why !== 'off') H.note(d.why === 'gone' ? 'Target gone' : 'Lock lost', 1); else if (e === 'site') H.note(`${d.site.name} cleared`); else if (e === 'held' && d.by === me) { if (d.q) H.note(`${d.u.k.name} damaged: ${Math.max(1, Math.round((d.u.hp / d.u.k.hp) * 100))}% left`); else H.note(d.w?.pen ? `${d.u.k.name} held: too shallow or too far off` : `${d.u.k.name} held: use a bunker buster`, 1); if (d.low) H.note('Drop from higher up: it goes in deeper', 1); } else if (e === 'nuke') { if (!H.big || H.t - H.big.at > 0.5) this.say('Nuclear burst', `${yieldName(d.kt)}${this.battle.blind ? '. Radar is out for a few seconds' : ''}`, 3.4, d.by?.team === 1); } else if (e === 'armed' && d.p === me) { H.note(`${d.o.w.name} away: turn and run`); S?.ui('lock'); } else if (e === 'touch' && d.p === me && !this.player.start) H.note('Touchdown'); else if (e === 'rearm' && d.p === me) { H.note(d.park ? 'Repaired, rearmed and refuelled' : 'Rearmed and refuelled'); S?.ui('lock'); }
    else if (e === 'round' && d.n > 1) { this.world.fx.clear(); this.lastKill = null; this.seat(d.p); this.say(`Round ${d.n}`, `You ${d.wins[0]}, them ${d.wins[1]}`); } else if (e === 'fight') { this.say('Weapons free', '', 1.6); S?.ui('lock'); } else if (e === 'score') this.say(['Round won', 'Round lost'][d.win] ?? (d.late ? 'Time: no winner' : 'Both down: no point'), '', 2.4, d.win === 1); else if (e === 'takeover') { this.stage.redo(d.p); this.input.down.clear(); this.seat(d.p); this.lastKill = null; this.asked = false; } else if (e === 'over') { this.input.down.clear(); if (this.battle && !this.battle.mission) this.say(d.win === 0 ? 'Victory' : d.win === 1 ? 'Defeat' : 'Draw', '', 5, d.win === 1); }
    if (this.battle?.naval) this.sea(e, d); else if (this.battle?.net) this.shadow(e, d); this.extras.hear(e, d); this.goals.hear(e, d); this.ev(e, d);
  }
  /** Where something is, as pilots say it: twelve o'clock is straight ahead. */
  clock(q) { const p = this.player.p; if (!p) return 12; const a = Math.atan2(q.x - p.pos.x, -(q.z - p.pos.z)) - Math.atan2(p.f.fwd.x, -p.f.fwd.z); return ((Math.round((a / (Math.PI * 2)) * 12) + 24) % 12) || 12; }
  /** News on a stealth mission. */
  shadow(e, d) {
    const H = this.hud, S = this.sound, N = this.battle.net, HOURS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], at = (u) => { const c = this.clock(u.pos); return [`${c} o’clock`, `${HOURS[c]} o'clock`]; }, who = (u) => (u.kind === 'plane' ? 'Fighter' : u.k?.sam ? 'Missile crew' : u.type === 'watch' ? 'Early-warning radar' : 'Radar');
    if (e === 'sniffed') { const [t, v] = at(d.by); H.note(`${who(d.by)} is picking you up, ${t}`, 1); S?.say?.(`${d.by.kind === 'plane' ? 'Fighter' : 'Radar'}, ${v}`, 5, 4); }
    else if (e === 'ear') { const [t, v] = at(d.u); H.note(`New radar, ${t}`, 1); S?.say?.(`New radar, ${v}`, 6, 3); }
    else if (e === 'alarm') { this.say('Detected', d.by?.kind === 'plane' ? 'A fighter has found you. Turn away and get low.' : 'Fighters are on their way. Leave the radar and get low.', 3.6, true); S?.say?.('They have you. Break away', 9, 3); }
    else if (e === 'evade') { this.say('You lost them', N.phase === 'out' ? 'Follow the way out' : 'Go on with the mission', 2.8); S?.say?.('They have lost you', 8, 3); }
    else if (e === 'exit') { this.say(d.n > 1 ? 'Targets destroyed' : 'Target destroyed', 'Now get out: the way is on your map', 4); S?.say?.('Target destroyed. Come home', 8, 3); }
  }
  /** News from the fleets. */
  sea(e, d) {
    const H = this.hud, S = this.sound, me = this.player.p, b = this.battle, nm = (u) => `the ${u.k.short}`, cap = (t) => t[0].toUpperCase() + t.slice(1); this.carrier.hear(e, d);
    if (e === 'wave') { if (d.done) { if (b.mission ? d.n < d.of : b.wave < b.waves) this.say(`Wave ${d.n} beaten`, 'Next one is on its way: rearm while you can', 3); } else { const f = b.planes.find((p) => p.team === 1 && p.slot?.raid?.w === d.n), h = b.homeOf(0), a = f ? (Math.round((Math.atan2(f.pos.x - h.x, -(f.pos.z - h.z)) * 57.3 + 360) / 10) * 10) % 360 : 0; this.say(`Wave ${d.n} of ${d.of}`, `${d.count} × ${AIRCRAFT[d.id].name} with anti-ship missiles, bearing ${String(a).padStart(3, '0')}`, 4, true); S?.say?.(`Raid inbound, bearing ${String(a).padStart(3, '0').split('').join(' ')}`, 3, 4); } }
    else if (e === 'salvo') { if (d.team) { H.note(`Missiles fired at ${nm(d.t)}`, 1); S?.say?.('Vampire, vampire', 9, 3); } else H.note(`${cap(nm(d.u))} fires on ${nm(d.t)}`); }
    else if (e === 'shiphit' && d.k > 0.004) { const left = Math.max(0, Math.round((d.u.hp / d.u.k.hp - d.k) * 100)); if (d.by && d.by === me) { H.hitT = 0.9; H.hitR = true; S?.ui('hit'); if (left > 0) H.note(`${cap(nm(d.u))} hit: ${left}% left`); } else if (d.u.team === 0 && d.u.flag && b.time > (this.hitSaid ?? -9) + 5) { this.hitSaid = b.time; H.note(`Our carrier is hit: ${left}% left`, 1); } }
    else if (e === 'unitdead' && d.u.vessel) { const own = d.u.team === 0; if (d.u.flag) this.say(own ? 'Our carrier is sinking' : 'Their carrier is sinking', '', 3.6, own); else if (own || d.by !== me) H.note(`${cap(nm(d.u))} is sinking`, own ? 1 : 0); }
    else if (e === 'intercept' && d.m.own === me) H.note(d.how === 'guns' ? 'Your missile was shot down by close-in guns' : 'Your missile was intercepted', 1);
  }

  /** Large words in the upper middle of the screen for a moment. */
  say(t, sub = '', time = 2.2, bad = false) { this.hud.big = { t, sub, time, bad, at: this.hud.t }; }

  /** Radar warning receiver, missile warnings and spoken cautions. */
  warnings(dt) {
    const W = this.warn, p = this.player.p, b = this.battle; W.t -= dt; if (W.t > 0) return; W.t = 0.1; W.list = []; W.missiles = []; W.locked = false; W.say = null; if (!p || !p.alive || p.out) return; const add = (pos, s, n) => { W.list.push({ a: Math.atan2(pos.x - p.pos.x, -(pos.z - p.pos.z)), s, n }); if (s > 1) W.locked = true; };
    for (const e of b.planes) if (e.team !== p.team && e.alive && !e.out && e.spec.radar && e.radarOn && !e.radarOut) { const shot = b.shots.missiles.some((m) => m.own === e && m.tgt === p && m.w.k !== 'ir'); if (shot || e.lock === p) add(e.pos, shot ? 3 : 2, short(e.id)); else if (radarSees(e, p, b.terrain)) add(e.pos, 1, short(e.id)); } for (const u of b.units) if (u.team !== p.team && !u.dead && u.k.sam && u.k.radar) { const d = u.pos.distanceTo(p.pos), shot = b.shots.missiles.some((m) => m.own === u && m.tgt === p); if (shot) add(u.pos, 3, 'SAM'); else if (u.lock === p || u.tgt === p) add(u.pos, 2, 'SAM'); else if (d < u.k.sreach * 1.6 && !b.peace && !b.terrain.blocked(u.pos, p.pos)) add(u.pos, 1, 'SAM'); }
    for (const m of b.shots.missiles) if (m.tgt === p) { const d = m.pos.distanceTo(p.pos), seen = m.w.k !== 'ir' || d < (p.spec.maws ? 9000 : 3800); if (seen) W.missiles.push(m); } W.missiles.sort((x, y) => x.pos.distanceToSquared(p.pos) - y.pos.distanceToSquared(p.pos));
    const f = p.f; if (!f.onGround && f.gear < 0.5) { _a.copy(p.pos).addScaledVector(f.vel, 3.4); const T = b.ground; let hit = false; for (let k = 1; k <= 4; k++) { _a.copy(p.pos).addScaledVector(f.vel, 0.9 * k); if (_a.y < T.surface(_a.x, _a.z, p.pos.y) + 12) { hit = true; break; } } if (hit) W.say = 'Pull up'; } if (!W.say && f.stall > 0.55 && f.speed < 140 && !f.onGround && !(p.spec.vtol && f.nozzle > 30)) W.say = 'Stall'; const mid = b.mid, out = Math.max(Math.abs(p.pos.x - mid.x), Math.abs(p.pos.z - mid.z)); if (out > 58000 && b.mode !== 'free') W.say = `Turn back: ${Math.ceil(45 - (p.away ?? 0))}`;
  }

  frame(dt, warm = false) {
    const b = this.battle, g = this.world.gfx; dt = Math.min(dt, 0.1); const P = this.player; let k = 1; this.world.fx.begin(b && !this.paused ? dt * (this.slow ?? 1) : 0); if (b) {
      if (!this.paused && !warm) { P.frame(dt); this.acc += dt * (this.slow ?? 1); let n = 0; while (this.acc >= DT && n < 7) { this.stage.snap(); b.step(DT); this.acc -= DT; n++; } if (n === 7) this.acc = 0; k = this.acc / DT; this.k = k; this.warnings(dt); this.carrier.update(dt); this.extras.update(dt); this.goals.update(dt); this.follow(dt); if (this.input.pressed('pause')) this.ev('pause'); this.ev('tick', dt); this.input.flush(); } else k = this.k ?? 1; const sdt = this.paused ? 0 : dt * (this.slow ?? 1); this.stage.update(sdt, k); this.cam.update(this.paused ? 0.0001 : dt); if (!this.paused) this.world.fx.update(sdt); const m = this.player.p, fx = g.fx, on = m && m.alive && !m.out && !this.watching && this.settings.strain !== false; fx.black = Math.max(on ? clamp((m.gl - 0.25) * 1.05) : 0, clamp(this.carrier.fade * 1.4), clamp(this.goals.dark)); fx.grey = on ? clamp(m.gl * 1.5) : 0; fx.red = on && m.f.n < -1.5 ? clamp(-m.f.n / 5) : 0; this.stage.hurtK = Math.max(0, (this.stage.hurtK ?? 0) - dt * 1.6); fx.hurt = this.stage.hurtK * 0.7; const jv = this.stage.jets.get(this.focus); if (jv) { const fl = this.world.fleet.all, sh = this.focus.f?.deck ?? (fl.size && !this.focus.ghost ? b.ground.near(jv.pos, null, 900) : null), low = sh && jv.pos.y - sh.pos.y < 260; if (low) { const s = fl.get(sh), wide = clamp(Math.max(this.world.camera.position.distanceTo(jv.pos) * 0.5, 34), 34, 120); this.world.atmo.shadowAt(_a.copy(jv.pos).lerp(s.pos, clamp((this.b0 ?? 0))).setY(Math.max(jv.pos.y, s.pos.y + 16)), wide); } else this.world.atmo.shadowAt(jv.pos, jv.d > 200 ? 30 : 13); }
    } else { this.idle?.(dt); this.world.fx.update(dt); }
    this.world.render(dt); if (b) this.hud.draw(dt); this.sound?.update(dt, this); }

  follow() { // after the player goes down: watch the wreck, then the action
    const b = this.battle, s = b.me, me = this.player.p; if (me && !me.out) return; if (!this.watching) { this.watching = true; this.watchT = 3.4; if (me && !this.stage.jets.has(me)) this.focus = this.ghost(me); } if ((this.watchT -= 1 / 60) < 0) { this.watchT = 9; const l = b.planes.filter((p) => p.alive && p.team === 0 && !p.f.onGround); const n = l.find((p) => p.pilot?.mode === 'fight') ?? l[0] ?? b.planes.find((p) => p.alive); if (n && (this.focus?.out || !this.focus?.f || this.focus.ghost)) { this.focus = n; this.cam.orbit = 0; } } if (s.ready && !this.asked && !b.mission) { this.asked = true; this.ev('choose', { s }); } if (!s.ready) this.asked = false;
  }
  /** Stand-in for a jet that no longer exists, so the camera can linger where it fell. */
  ghost(p) { return { ghost: true, id: p.id, spec: p.spec, team: p.team, pos: p.pos.clone(), vel: new THREE.Vector3(), shape: p.shape, alive: false, out: true, f: { quat: p.f.quat.clone(), fwd: p.f.fwd.clone(), vel: new THREE.Vector3(), speed: 0, ab: 0, acc: new THREE.Vector3() }, player: true }; }
}
export { KINDS };
