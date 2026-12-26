// Renders the game's sound without speakers: scenes are played through the real
// mixer in an offline audio context, then handed back as samples.
import * as THREE from 'three';
import { Sound } from '../src/audio/sound.js';
import { SR } from '../src/audio/kit.js';
import { AIRCRAFT } from '../src/data/aircraft.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), RATE = 44100;
const jet = (id, o = {}) => ({ id, spec: AIRCRAFT[id], team: o.team ?? 0, alive: true, out: false, pos: o.pos ?? V(0, 3000, 0), get vel() { return this.f.vel; }, seek: { on: false, ok: false }, gun: { on: false, ammo: 900, n: AIRCRAFT[id].gun.n, g: { id: AIRCRAFT[id].gun.id } }, lock: null, f: { spool: 1, ab: 0, q: 26000, n: 1, stall: 0, brake: 0, gear: 0, speed: 250, mach: 0.8, fuel: 1e4, conv: 0, nozzle: 0, onGround: false, fwd: V(0, 0, -1), vel: V(0, 0, -250), ...o.f } });
function setup(sec, o = {}) {
  const c = new OfflineAudioContext(2, Math.ceil(sec * RATE), RATE), p = jet(o.id ?? 'f16c', o), g = { on() {}, player: { p }, focus: p, cam: { view: o.view ?? 0 }, warn: { list: [], missiles: [], locked: false, say: null }, world: { camera: { position: V(0, 3004, 24), quaternion: new THREE.Quaternion() } }, battle: { planes: [p], time: 0, mode: o.mode ?? 'free', shots: { missiles: [] }, track: [new Map(), new Map()], over: null } };
  const s = new Sound(g, c); s.voice = false; s.start(); s.levels({ all: 0.8, engine: 0.8, fx: 1, music: o.music ?? 0 }, false); return { c, g, p, s };
}
/** Runs a scene: step(t, dt, scene) is called sixty times a second. */
async function run(sec, o, step) { const S = setup(sec, o), dt = 1 / 60; for (let i = 0; i < sec * 60; i++) { const at = Math.ceil((i * dt * RATE) / 128) * 128 / RATE; if (at >= sec) break; S.c.suspend(at).then(() => { S.g.battle.time = i * dt; step(i * dt, dt, S); if (o.follow !== false) { S.p.pos.addScaledVector(S.p.vel, dt); if (S.g.cam.view !== 3) S.g.world.camera.position.copy(S.p.pos).add(V(0, 4, 24)); } S.s.update(dt); S.c.resume(); }); } return S.c.startRendering(); }

const scenes = {
  // idle, full dry power, reheat, back to idle
  throttle: (o) => run(10, { id: o.id, view: o.view }, (t, dt, { p }) => { const f = p.f; f.spool = t < 2 ? 0.25 : t < 4 ? 0.25 + (t - 2) * 0.375 : t < 8 ? 1 : Math.max(0.3, 1 - (t - 8) * 0.6); f.ab = t > 4.5 && t < 7.8 ? Math.min(1, (t - 4.5) * 2) : 0; f.q = 9000 + t * 4500; f.n = t > 6 && t < 7.5 ? 7.5 : 1; }),
  // the camera stands still while the jet goes by
  passby: (o) => run(9, { id: o.id, view: 3, pos: V(30, 200, 900), f: { ab: 1, speed: o.v, mach: o.v / 335, vel: V(0, 0, -o.v) } }, (t, dt, { g }) => { g.world.camera.position.set(0, 190, 0); }),
  guns: (o) => run(4.5, { id: o.id, view: o.view, f: { spool: 0.5, q: 12000 } }, (t, dt, { p }) => { p.gun.on = (t > 0.5 && t < 1.6) || (t > 2.4 && t < 2.8); }),
  // launches, flares, hits, blasts at growing distance
  weapons: () => run(16, { id: 'f16c', f: { spool: 0.4, q: 9000 } }, (t, dt, { s, p }) => { const T = scenes.done ??= new Set(), at = (k, f) => { if (t >= k && !T.has(k)) { T.add(k); f(); } }; at(0.3, () => s.launch({ own: p, w: { m: 85 }, pos: p.pos })); at(3, () => s.hear('flare', { p })); at(3.3, () => s.hear('flare', { p })); at(4, () => s.clunk(p)); at(5, () => s.hit()); at(5.1, () => s.hit()); at(6, () => s.boom(p.pos.clone().add(V(60, 0, -120)), 14, 'plane')); at(9, () => s.boom(p.pos.clone().add(V(-900, 0, -1200)), 14, 'plane')); at(12, () => s.boom(p.pos.clone().add(V(200, -600, 0)), 20, 'ground')); at(14.5, () => s.gear()); }),
  warnings: (o) => run(8, { id: o.id, view: 1, f: { spool: 0.7 } }, (t, dt, { g, p }) => { const W = g.warn; W.list = t > 0.5 ? [{ n: 'a', s: t > 5 ? 3 : t > 3 ? 2 : 1, a: 0 }] : []; W.locked = t > 3; W.missiles = t > 5 ? [1] : []; p.seek.on = t > 1; p.seek.ok = t > 2 && t < 4; W.say = t > 7 ? 'Pull up' : null; }),
  // catapult stroke and water brake, wire, missed wire, wheels of a vertical landing
  deck: () => run(13, { id: 'fa18e', f: { spool: 0.3, q: 0, speed: 20 } }, (t, dt, { s, p }) => { const T = scenes.done ??= new Set(), at = (k, f) => { if (t >= k && !T.has(k)) { T.add(k); f(); } }, R = { kind: 'cat', len: 92, ve: 78 }; at(0.3, () => s.deck({ p, what: 'stroke', R })); at(2.7, () => s.deck({ p, what: 'away', R })); at(5, () => s.deck({ p, what: 'trap', R })); at(9.5, () => s.deck({ p, what: 'bolter' })); at(11.5, () => s.deck({ p, what: 'vland' })); }),
  // doors open, lift fan up to hover power, doors closed
  hover: () => run(9, { id: 'f35b', f: { q: 200, speed: 10 } }, (t, dt, { p }) => { const f = p.f; f.conv = Math.min(1, t / 3) * (t > 7 ? Math.max(0, 1 - (t - 7)) : 1); f.spool = 0.3 + 0.6 * Math.min(1, t / 4); }),
  rest: () => run(3, { id: 'f16c', f: { spool: 0, q: 0, speed: 0 } }, () => {}),
};
/** The score on its own, or one of the closing phrases. */
async function music(o) { const c = new OfflineAudioContext(2, Math.ceil(o.sec * RATE), RATE), g = { on() {} }, s = new Sound(g, c); s.levels({ all: 0.8, engine: 0, fx: 0, music: 0.6 }, false); if (o.sting) s.music.sting(o.sting); else { s.music.play(o.mode); s.music.level = o.level ?? 0; if (o.skip) s.music.i = o.skip * 16; for (let t = 0; t < o.sec; t += 0.25) { if (t) c.suspend(Math.ceil((t * RATE) / 128) * 128 / RATE).then(() => { s.music.tick(0.5); c.resume(); }); else s.music.tick(0.5); } } return c.startRendering(); }
window.render = async (name, o = {}) => { scenes.done = null; const b = name === 'music' ? await music(o) : await scenes[name](o); const L = b.getChannelData(0), R = b.getChannelData(1), n = L.length, out = new Int16Array(n * 2); let pk = 0, sq = 0, clip = 0; for (let i = 0; i < n; i++) { const l = L[i], r = R[i]; pk = Math.max(pk, Math.abs(l), Math.abs(r)); sq += (l * l + r * r) / 2; if (Math.abs(l) > 0.985 || Math.abs(r) > 0.985) clip++; out[i * 2] = Math.max(-1, Math.min(1, l)) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, r)) * 32767; } let bin = ''; const u = new Uint8Array(out.buffer); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return { b64: btoa(bin), peak: pk, rms: Math.sqrt(sq / n), clip, sec: n / RATE }; };
void SR;
