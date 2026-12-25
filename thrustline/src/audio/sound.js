// What the player hears: engines, wind, weapons, warnings and the voice in the headset.
// Everything runs through Web Audio from the synthesised pieces in kit.js.
import * as THREE from 'three';
import { AIRCRAFT } from '../data/aircraft.js';
import { clamp, lerp, nextFrame, smooth } from '../lib/util.js';
import { Kit } from './kit.js';
import { Music } from './music.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), C = 340;
// each side's warning receiver has its own tones: waveform, search chirp, lock pulse, launch pair
const TONES = { us: ['square', 1850, 1320, 1320, 1760, 0.09], eu: ['triangle', 1500, 1010, 1010, 1510, 0.2], ru: ['sawtooth', 920, 660, 660, 990, 0.1] };

/** Engine, wind and buffet of the aircraft the camera rides with. */
class Own {
  constructor(S) {
    const c = S.c; this.S = S; const G = (v = 0, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, B = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    this.out = G(1, S.bus.engine); this.roarG = G(0, this.out); this.roarF = B('lowpass', 300, 0.4, this.roarG); this.roar = S.src('roar', this.roarF); this.hissG = G(0, this.out); this.hiss = S.src('pink', B('highpass', 2200, 0.5, this.hissG)); this.heatG = G(0, this.out); this.heatF = B('lowpass', 4000, 0.4, this.heatG); this.heat = S.src('crackle', this.heatF);
    this.whineG = G(0, this.out); this.w1 = c.createOscillator(); this.w2 = c.createOscillator(); this.w1.setPeriodicWave(S.turbine); this.w2.setPeriodicWave(S.turbine); this.w2g = G(0.55, this.whineG); this.w1.connect(this.whineG); this.w2.connect(this.w2g); this.wob = G(9); S.src('brown', this.wob, 0.5); this.wob.connect(this.w1.detune); this.wob.connect(this.w2.detune); this.w1.start(); this.w2.start();
    this.windG = G(0, S.bus.engine); this.windF = B('bandpass', 700, 0.45, this.windG); S.src('pink', this.windF); this.shakeG = G(0, S.bus.engine); this.shakeF = B('lowpass', 80, 0.9, this.shakeG); S.src('brown', this.shakeF); this.airG = G(0, S.bus.engine); S.src('pink', B('bandpass', 1900, 0.5, this.airG), 0.9);
  }
  set(p, dt, view) {
    const S = this.S, f = p.f, s = clamp(f.spool), ab = f.ab, t = S.c.currentTime, inside = view === 1, to = (q, v, k = 0.06) => q.setTargetAtTime(v, t, k), per = p.spec.T[0], pitch = clamp((64000 / per) ** 0.22, 0.86, 1.38), fan = p.spec.ground || p.spec.vtol ? 1.8 : 1;
    let d = 0, dop = 1, aft = 1, open = 1; if (view === 3 || p !== S.g.player.p) { _a.subVectors(S.camP, p.pos); d = _a.length(); _a.divideScalar(Math.max(1, d)); dop = C / Math.max(120, C - clamp(_b.subVectors(p.vel, S.camV).dot(_a), -300, 215)); aft = -_a.dot(f.fwd); open = S.cone(p, d, _a) ? 1 : 0; }
    const att = d > 40 ? (40 / d) ** 0.95 : 1, dark = d > 60 ? 500 + 15000 * Math.exp(-d / 520) : 16000, back = lerp(0.24, 1, smooth(-0.7, 0.6, aft)), front = lerp(1, 0.42, smooth(-0.5, 0.6, aft)), alive = s > 0.02 ? 1 : 0; this.d = d;
    to(this.roarG.gain, (0.09 + 0.52 * s ** 1.7) * (1 + ab * 0.25) * att * back * open * alive); to(this.roarF.frequency, Math.min(dark, 210 + 1050 * s ** 1.5 + 1500 * ab)); to(this.roar.playbackRate, (0.82 + 0.26 * s) * dop * lerp(1, pitch, 0.35)); to(this.hissG.gain, 0.05 * s * s * att * back * open * alive * (d > 300 ? 0 : 1)); to(this.heatG.gain, 0.78 * ab * att * back * open); to(this.heatF.frequency, Math.min(dark, 5200)); to(this.heat.playbackRate, 0.96 * dop * lerp(1, pitch, 0.4));
    const hz = pitch * (340 + 1820 * s) * dop; to(this.w1.frequency, hz, 0.09); to(this.w2.frequency, hz * 1.487, 0.09); to(this.whineG.gain, (0.012 + 0.03 * s) * fan * (1 - 0.55 * ab) * att * front * open * alive * (inside ? 1.5 : 1));
    const q = clamp(f.q / 60000, 0, 1.7), ride = view === 3 || p !== S.g.player.p ? 0 : 1; to(this.windG.gain, ride * (0.02 + 0.34 * q ** 0.85) * (inside ? 0.95 : 0.7) * (f.speed > 12 ? 1 : 0)); to(this.windF.frequency, 380 + 900 * Math.sqrt(q)); to(this.airG.gain, inside ? 0.022 : 0);
    const roll = f.onGround ? smooth(2, 70, f.speed) : 0, buf = f.stall * 0.9 + smooth(5.5, 9, Math.abs(f.n)) * 0.45 + f.brake * smooth(90, 260, f.speed) * 0.7 + (f.gear > 0.05 ? f.gear * smooth(50, 170, f.speed) * 0.45 : 0) + roll * 0.9; to(this.shakeG.gain, ride * Math.min(1.5, buf) * 0.95); to(this.shakeF.frequency, f.onGround ? 130 : 75 + 40 * q);
  }
  still() { const t = this.S.c.currentTime; for (const g of [this.roarG, this.hissG, this.heatG, this.whineG, this.windG, this.shakeG, this.airG]) g.gain.setTargetAtTime(0, t, 0.15); }
}

/** Another aircraft passing within earshot. */
class Passer {
  constructor(S) { const c = S.c; this.S = S; this.pan = c.createStereoPanner(); this.pan.connect(S.bus.engine); this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.connect(this.pan); const G = () => { const g = c.createGain(); g.gain.value = 0; g.connect(this.f); return g; }; this.g1 = G(); this.g2 = G(); this.g3 = G(); this.s1 = S.src('roar', this.g1); this.s2 = S.src('crackle', this.g2); this.o = c.createOscillator(); this.o.setPeriodicWave(S.turbine); this.o.connect(this.g3); this.o.start(); this.p = null; }
  set(p) {
    const S = this.S, t = S.c.currentTime, to = (q, v, k = 0.05) => q.setTargetAtTime(v, t, k); if (!p) { if (this.p) for (const g of [this.g1, this.g2, this.g3]) to(g.gain, 0, 0.12); this.p = null; return; } const fresh = this.p !== p; this.p = p;
    const f = p.f; _a.subVectors(S.camP, p.pos); const d = Math.max(1, _a.length()); _a.divideScalar(d); const dop = clamp(C / Math.max(120, C - clamp(_b.subVectors(p.vel, S.camV).dot(_a), -300, 215)), 0.5, 2.4), aft = -_a.dot(f.fwd), open = S.cone(p, d, _a) ? 1 : 0, att = (70 / (70 + d)) ** 1.25 * open, back = lerp(0.3, 1, smooth(-0.7, 0.6, aft)), s = clamp(f.spool), k = fresh ? 0.004 : 0.05;
    to(this.f.frequency, 260 + 14000 * Math.exp(-d / 480), k); to(this.pan.pan, S.side(p.pos, d), k); to(this.g1.gain, (0.15 + 0.85 * s * s) * att * back, k * 2); to(this.g2.gain, f.ab * 0.95 * att * back, k * 2); to(this.g3.gain, (0.02 + 0.05 * s) * att * lerp(1, 0.25, smooth(-0.5, 0.5, aft)), k * 2); to(this.s1.playbackRate, (0.85 + 0.2 * s) * dop, k); to(this.s2.playbackRate, 0.95 * dop, k); to(this.o.frequency, (420 + 1700 * s) * dop, k);
  }
}

export class Sound {
  constructor(game, ctx = null) { this.g = game; this.c = null; this.ready = false; this.vol = { all: 0.8, engine: 0.8, fx: 1, music: 0.6 }; this.voice = true; this.said = {}; this.rank = 0; this.beepT = 0; this.heard = new Map(); this.live = 0; this.camP = new V3(); this.camV = new V3(); this.right = new V3(1, 0, 0); this.cones = new WeakMap(); this.hitT = 0; this.guns = new Map(); game?.on?.((e, d) => this.hear(e, d)); if (ctx) this.open(ctx); }

  /** Browsers only allow sound after a click or a key press, so everything waits for that. */
  wake() { if (!this.c) { const A = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!A || this.dead) return; try { this.open(new A({ latencyHint: 'interactive' })); this.warm(); } catch (e) { console.warn('No sound here', e); this.dead = true; this.c = null; return; } this.timer = setInterval(() => { if (this.c.state === 'running') this.score(); }, 160); document.addEventListener('visibilitychange', () => { if (document.hidden) this.c.suspend?.(); else this.c.resume?.().catch(() => {}); }); } if (this.c.state === 'suspended' && !document.hidden) this.c.resume?.()?.catch?.(() => {}); }

  open(c) {
    this.c = c; this.kit = new Kit(c); const G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, L = (to) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 18000; b.Q.value = 0.3; b.connect(to); return b; };
    const soft = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 1.5, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); } soft.curve = cv; soft.connect(c.destination); const pre = G(1 / 1.5, soft), cmp = c.createDynamicsCompressor(); cmp.threshold.value = -15; cmp.knee.value = 14; cmp.ratio.value = 4.5; cmp.attack.value = 0.004; cmp.release.value = 0.24; cmp.connect(G(0.72, pre)); this.main = G(1, cmp);
    this.earE = L(this.main); this.earF = L(this.main); this.gate = { e: G(1, this.earE), f: G(1, this.earF), u: G(1, this.main) }; this.bus = { engine: G(1, this.gate.e), fx: G(1, this.gate.f), ui: G(1, this.gate.u), music: G(1, this.main) }; const h = c.createConvolver(); h.normalize = false; h.buffer = this.kit.echo('hills'); h.connect(this.earF); this.echo = G(0.4, h); this.bus.fx.connect(this.echo);
    const im = new Float32Array(9), re = new Float32Array(9); [0, 0.8, 0.34, 0.2, 0.1, 0.07, 0.05, 0.03, 0.02].forEach((v, i) => { im[i] = v; }); this.turbine = c.createPeriodicWave(re, im); this.music = new Music(c, this.kit, this.bus.music); this.levels(this.vol, this.voice);
  }
  async warm(pause = nextFrame) { await this.kit.warm(pause); this.start(); }
  start() { this.own = new Own(this); this.pass = [0, 1, 2, 3].map(() => new Passer(this)); this.growler(); this.ready = true; }
  src(name, to, rate = 1) { const s = this.c.createBufferSource(); s.buffer = this.kit.get(name); s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * s.buffer.duration * 0.9); return s; }

  levels(vol, voice) { this.vol = vol; this.voice = voice; if (!this.c) return; const t = this.c.currentTime, v = (x) => clamp(x) ** 1.6, to = (g, x) => g.gain.setTargetAtTime(x, t, 0.04); to(this.main, v(vol.all) * 1.2); to(this.bus.engine, v(vol.engine)); to(this.bus.fx, v(vol.fx)); to(this.bus.ui, v(vol.fx)); to(this.bus.music, v(vol.music) * 1.9); }
  hush(on) { this.quiet = on; if (!this.c) return; const t = this.c.currentTime; for (const k of ['e', 'f', 'u']) this.gate[k].gain.setTargetAtTime(on ? 0 : 1, t, on ? 0.05 : 0.12); if (on) { this.said = {}; try { globalThis.speechSynthesis?.cancel(); } catch { /* none */ } } }

  // ---- playing single sounds ------------------------------------------------------------------------
  /** Left or right of the camera, -1 to 1. */
  side(pos, d) { return clamp(_b.subVectors(pos, this.camP).dot(this.right) / Math.max(1, d), -1, 1) * 0.85 * smooth(4, 60, d); }
  play(name, g = 1, { rate = 1, pan = 0, dark = 0, when = 0, bus = 'fx' } = {}) { if (!this.ready || this.live > 28) return; const c = this.c, s = c.createBufferSource(), a = c.createGain(); s.buffer = typeof name === 'string' ? this.kit.get(name) : name; s.playbackRate.value = rate; a.gain.value = g; let tail = a; if (dark) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dark; f.Q.value = 0.4; s.connect(f); f.connect(a); } else s.connect(a); if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; a.connect(p); tail = p; } tail.connect(this.bus[bus]); this.live++; s.onended = () => { this.live--; tail.disconnect(); }; s.start(c.currentTime + when); return s; }
  /** Plays something at a place in the world: later, darker and quieter with distance. */
  at(pos, name, { g = 1, ref = 90, max = 7000, rate = 1 } = {}) { const d = this.camP.distanceTo(pos); if (d > max) return; const a = g * (ref / (ref + d)) ** 1.15; if (a < 0.008) return; this.play(name, Math.min(1.5, a * 1.25), { rate, pan: this.side(pos, d), dark: d > 40 ? 190 + 15000 * Math.exp(-d / 900) : 0, when: Math.min(3, (d / C) * 0.7) }); }
  blip(f, dur, g, { type = 'sine', to = f, when = 0 } = {}) { if (!this.c) return; const c = this.c, t = c.currentTime + when, o = c.createOscillator(), a = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 3200; o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.004); a.gain.setValueAtTime(g, t + Math.max(0.005, dur - 0.012)); a.gain.linearRampToValueAtTime(0, t + dur); o.connect(l); l.connect(a); a.connect(this.bus.ui); o.start(t); o.stop(t + dur + 0.02); }

  // ---- called by the picture ---------------------------------------------------------------------------
  mine(p) { return p && (p === this.g.player.p || p === this.g.focus); }
  launch(m) { const n = Math.random() < 0.5 ? 'launch' : 'launch2', big = clamp((m.w.m ?? 90) / 90, 0.6, 3) ** 0.3; if (this.mine(m.own)) this.play(n, 0.95, { rate: 1.05 / big }); else this.at(m.pos, n, { g: 1.1, ref: 110, max: 3500, rate: 1 / big }); }
  clunk(p) { if (this.mine(p)) this.play('clunk', 0.75, { rate: 0.92 + Math.random() * 0.16 }); }
  rocket(o) { const r = 0.92 + Math.random() * 0.2; if (this.mine(o.own)) this.play('rocket', 0.6, { rate: r }); else this.at(o.pos, 'rocket', { g: 0.6, max: 2500, rate: r }); }
  mend() { /* the bang itself is sent separately */ }
  boom(pos, size, kind) { const r = 0.88 + Math.random() * 0.24, k = clamp(size / 14, 0.4, 2.2); if (kind === 'flak') this.at(pos, 'flak', { g: 0.8, ref: 45, max: 2200, rate: r * 1.05 }); else if (kind === 'splash') this.at(pos, 'splash', { g: 0.9, ref: 70 * k, rate: r }); else if (kind === 'plane') this.at(pos, this.kit?.any('boom', 3), { g: 1.15, ref: 85 * k, rate: r }); else this.at(pos, this.kit?.any('thud', 2), { g: 1.1, ref: 80 * k, rate: r / k ** 0.12 }); }
  /** A nuclear flash: for a moment everything else goes quiet. */
  flash(k) { if (!this.ready) return; const t = this.c.currentTime; for (const g of [this.bus.engine, this.bus.fx]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(clamp(g === this.bus.engine ? this.vol.engine : this.vol.fx) ** 1.6 * (1 - 0.8 * k), t, 0.05); g.gain.setTargetAtTime(clamp(g === this.bus.engine ? this.vol.engine : this.vol.fx) ** 1.6, t + 1.6 + 1.4 * k, 0.7); } this.blip(62, 1.5, 0.24 * k + 0.05, { to: 34 }); }
  /** Its pressure wave arriving: a crack, then thunder that rolls away for a long time. */
  shock(k, kt) {
    if (!this.ready) return; const c = this.c, t = c.currentTime, long = lerp(9, 17, clamp(Math.log10(kt) / 3)), far = 1 - k; if (k > 0.2) this.play('sonic', 1.5 * k, { rate: 0.62, dark: 900 + 9000 * k * k }); this.play(this.kit.any('boom', 3), 0.5 + 1.1 * k, { rate: 0.36 + 0.1 * far, dark: 260 + 2600 * k * k }); this.play(this.kit.any('boom', 3), 0.35 + 0.8 * k, { rate: 0.27, dark: 200 + 1200 * k, when: 0.5 + far, pan: -0.4 }); this.play(this.kit.any('thud', 2), 0.3 + 0.6 * k, { rate: 0.3, dark: 420, when: 1.3 + far * 1.5, pan: 0.45 });
    const a = c.createGain(), f = c.createBiquadFilter(), s = c.createBufferSource(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.kit.get('brown'); s.loop = true; s.playbackRate.value = 0.55; f.type = 'lowpass'; f.Q.value = 0.6; f.frequency.setValueAtTime(130 + 900 * k, t); f.frequency.exponentialRampToValueAtTime(55, t + long); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.35 + 1.3 * k, t + 0.06 + far * 1.2); a.gain.setTargetAtTime(0, t + 0.6 + far, long / 3.4); l.frequency.value = 0.9; lg.gain.value = 0.3 * (0.35 + 1.3 * k); l.connect(lg); lg.connect(a.gain); s.connect(f); f.connect(a); a.connect(this.bus.fx); s.start(t, Math.random()); l.start(t); s.stop(t + long + 1); l.stop(t + long * 0.4); s.onended = () => a.disconnect();
  }
  hit() { const t = this.c?.currentTime ?? 0; if (t - this.hitT < 0.045) return; this.hitT = t; this.play(this.kit?.any('hit', 3), 0.75 + Math.random() * 0.25, { rate: 0.85 + Math.random() * 0.35, pan: Math.random() * 0.8 - 0.4 }); }
  eject(p) { if (this.mine(p)) this.play('eject', 1); else this.at(p.pos, 'eject', { g: 0.6, max: 900 }); }
  gear() { this.play('gear', 0.42); }
  ui(k) { if (!this.ready) return; if (k === 'select') { this.play('click', 0.3, { rate: 1.2, bus: 'ui' }); this.play('tick', 0.12, { bus: 'ui', rate: 0.8 }); } else if (k === 'switch') this.play('click', 0.42, { bus: 'ui', rate: 0.9 }); else if (k === 'lock') { this.blip(980, 0.06, 0.1); this.blip(1470, 0.09, 0.1, { when: 0.075 }); } else if (k === 'deny') { this.blip(250, 0.07, 0.13, { type: 'triangle' }); this.blip(205, 0.11, 0.13, { type: 'triangle', when: 0.095 }); } else if (k === 'hit') this.play('tick', 0.42, { bus: 'ui', rate: 1.25 }); }

  /** Events from the battle that have no picture of their own. */
  hear(e, d) {
    if (!this.ready) return; const me = this.g.player.p; if (e === 'flare' || e === 'chaff') { const r = 0.9 + Math.random() * 0.2; if (this.mine(d.p)) this.play(e === 'flare' && Math.random() < 0.5 ? 'flare2' : e, 0.55, { rate: r }); else this.at(d.p.pos, e, { g: 0.5, ref: 60, max: 900, rate: r }); } else if ((e === 'touch' || e === 'thump') && d.p === me) this.play('tyre', clamp(0.35 + (d.v ?? 2) * 0.1), { rate: 0.95 + Math.random() * 0.1 }); else if (e === 'hurt' && d.p === me && d.d > 18) { this.hitT = 0; this.hit(); } else if (e === 'burn' && d.p === me) this.say('Engine fire', 6, 3); else if (e === 'kill' && d.p === me) { try { globalThis.speechSynthesis?.cancel(); } catch { /* none */ } } else if (e === 'over') { const k = d.win === 0 ? 'win' : 'lose'; if (this.g.battle?.mode !== 'free') this.music.sting(k); } else if (e === 'spawn' && d.p === me) this.said = {};
  }

  /** The recorded-lady part of every jet, spoken by the device's own voice. */
  say(text, gap = 2.4, rank = 1) { const now = this.c.currentTime; if (!this.voice || this.quiet || now < (this.said[text] ?? 0)) return; const sy = globalThis.speechSynthesis; if (!sy || typeof SpeechSynthesisUtterance === 'undefined') return; try { if (sy.speaking || sy.pending) { if (rank <= this.rank) return; sy.cancel(); } this.said[text] = now + gap; const u = new SpeechSynthesisUtterance(text); const V = sy.getVoices?.() ?? [], en = V.filter((v) => /^en/i.test(v.lang)); u.voice = en.find((v) => /samantha|zira|aria|jenny|female|karen|serena|google us/i.test(v.name)) ?? en[0] ?? null; u.lang = u.voice?.lang ?? 'en-US'; u.rate = 1.18; u.pitch = 1; u.volume = clamp(this.vol.all * (0.4 + 0.6 * this.vol.fx)); this.rank = rank; u.onend = u.onerror = () => { this.rank = 0; }; sy.speak(u); } catch { /* the voice is a bonus */ } }

  // ---- running --------------------------------------------------------------------------------------------
  /** True where the noise of a jet has arrived; faster than sound it only trails behind. */
  cone(p, d, toCam) { const M = p.f.mach; if (M <= 1.01) { this.cones.set(p, true); return true; } const on = -_b.copy(p.vel).normalize().dot(toCam) > Math.sqrt(1 - 1 / (M * M)), was = this.cones.get(p); this.cones.set(p, on); if (on && was === false && d < 2600 && this.c.currentTime - (p.bangT ?? -9) > 3) { p.bangT = this.c.currentTime; this.play('sonic', clamp(1.5 * (60 / (60 + d)) ** 0.75), { dark: 700 + 9000 * Math.exp(-d / 700), pan: this.side(p.pos, d) }); } return on; }

  update(dt) {
    if (!this.ready) return; const g = this.g, b = g.battle, cam = g.world.camera, t = this.c.currentTime; _a.copy(cam.position).sub(this.camP); if (dt > 0) { if (_a.length() > 900 * dt + 60) this.camV.set(0, 0, 0); else this.camV.lerp(_a.divideScalar(dt), 0.25); } this.camP.copy(cam.position); this.right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    if (!b) { if (this.flying) { this.flying = false; this.own.still(); for (const v of this.pass) v.set(null); for (const k of [...this.guns.keys()]) this.gunOff(k); this.growl(0); this.gate.e.gain.setTargetAtTime(1, t, 0.1); this.gate.f.gain.setTargetAtTime(1, t, 0.1); this.gate.u.gain.setTargetAtTime(1, t, 0.1); } this.quiet = false; return; }
    this.flying = true; const me = g.player.p, live = me && me.alive && !me.out, p = live ? me : g.focus && !g.focus.ghost && !g.focus.out ? g.focus : null, view = live ? g.cam.view : 9, inside = live && g.cam.view === 1; this.inside = inside; this.earE.frequency.setTargetAtTime(inside ? 760 : 18000, t, 0.05); this.earF.frequency.setTargetAtTime(inside ? 1700 : 18000, t, 0.05); this.echo.gain.setTargetAtTime(inside ? 0.1 : 0.4, t, 0.1);
    if (p) this.own.set(p, dt, view); else this.own.still();
    // the nearest other jets
    const L = []; for (const q of b.planes) { if (q === p || q.out) continue; const d = q.pos.distanceTo(this.camP); if (d < 2600) L.push([d, q]); } L.sort((x, y) => x[0] - y[0]); const want = L.slice(0, this.pass.length).map((x) => x[1]); for (const v of this.pass) if (v.p && !want.includes(v.p)) v.set(null); for (const q of want) (this.pass.find((v) => v.p === q) ?? this.pass.find((v) => !v.p))?.set(q);
    this.cannon(b, p); if (live) this.warnings(dt, g, me, b); else this.growl(0); if (live && inside) this.breathe(dt, me);
  }

  // ---- cannon ------------------------------------------------------------------------------------------------
  cannon(b, me) { const now = new Set(); let n = 0; for (const q of b.planes) { if (!q.gun?.on || q.out || q.gun.ammo <= 0) continue; const own = q === me, d = own ? 0 : q.pos.distanceTo(this.camP); if (!own && (d > 2600 || n++ > 2)) continue; now.add(q); let v = this.guns.get(q); if (!v) { const c = this.c, s = c.createBufferSource(), a = c.createGain(), f = c.createBiquadFilter(), pn = c.createStereoPanner(); s.buffer = this.kit.gun(q.gun.g.id, q.gun.n); s.loop = true; s.playbackRate.value = 0.985 + Math.random() * 0.03; f.type = 'lowpass'; f.Q.value = 0.4; a.gain.value = 0; s.connect(f); f.connect(a); a.connect(pn); pn.connect(this.bus.fx); s.start(); v = { s, a, f, pn }; this.guns.set(q, v); } const t = this.c.currentTime; v.a.gain.setTargetAtTime(own ? 1.05 : 1.2 * (80 / (80 + d)) ** 1.15, t, 0.006); v.f.frequency.setTargetAtTime(own ? 14000 : 260 + 12000 * Math.exp(-d / 600), t, 0.01); v.pn.pan.setTargetAtTime(own ? 0 : this.side(q.pos, d), t, 0.02); } for (const k of [...this.guns.keys()]) if (!now.has(k)) this.gunOff(k); }
  gunOff(k) { const v = this.guns.get(k), t = this.c.currentTime; v.a.gain.cancelScheduledValues(t); v.a.gain.setTargetAtTime(0, t, 0.022); v.s.stop(t + 0.2); v.s.onended = () => v.pn.disconnect(); this.guns.delete(k); }

  // ---- warnings --------------------------------------------------------------------------------------------------
  growler() { const c = this.c, G = (v) => { const g = c.createGain(); g.gain.value = v; return g; }; const o = c.createOscillator(), l = c.createOscillator(), d = G(0.5), am = G(0.5), f = c.createBiquadFilter(), a = G(0); o.type = 'sawtooth'; o.frequency.value = 90; l.type = 'triangle'; l.frequency.value = 17; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 2; o.connect(am); l.connect(d); d.connect(am.gain); am.connect(f); f.connect(a); a.connect(this.bus.ui); o.start(); l.start(); this.gr = { o, l, f, a }; }
  /** The sound of a heat seeker: a low growl that sings once it holds a target. */
  growl(k) { if (k === this.growlK) return; this.growlK = k; const G = this.gr, t = this.c.currentTime, ru = AIRCRAFT[this.g.player.p?.id]?.nation === 'ru'; G.a.gain.setTargetAtTime([0, 0.05, 0.17][k], t, 0.04); if (!k) return; G.o.frequency.setTargetAtTime(k === 2 ? (ru ? 520 : 330) : 88, t, 0.03); G.l.frequency.setTargetAtTime(k === 2 ? (ru ? 11 : 38) : 16, t, 0.03); G.f.frequency.setTargetAtTime(k === 2 ? 1150 : 400, t, 0.03); G.f.Q.setTargetAtTime(k === 2 ? 2.6 : 1.8, t, 0.03); }
  warnings(dt, g, p, b) {
    const W = g.warn, T = TONES[p.spec.nation ?? AIRCRAFT[p.id].nation] ?? TONES.us, now = b.time; this.growl(p.seek?.on && !p.f.onGround ? (p.seek.ok ? 2 : 1) : 0); this.beepT -= dt; const hot = W.missiles.length > 0 || W.list.some((w) => w.s === 3);
    if (p.spec.rwr !== 0 || W.missiles.length) { if (hot) { if (this.beepT <= 0) { this.beepT = 0.17; this.blip(T[3], 0.08, T[5], { type: T[0] }); this.blip(T[4], 0.08, T[5], { type: T[0], when: 0.085 }); } } else if (W.locked) { if (this.beepT <= 0) { this.beepT = 0.3; this.blip(T[2], 0.11, T[5] * 0.75, { type: T[0] }); } } else for (const w of W.list) { const k = w.n; if (now - (this.heard.get(k) ?? -99) > 9 && this.beepT <= 0) { this.beepT = 0.25; this.blip(T[1], 0.05, T[5] * 0.6, { type: T[0] }); } this.heard.set(k, now); } }
    if (W.say === 'Pull up') { this.say('Pull up', 1.5, 5); if ((this.whoopT = (this.whoopT ?? 0) - dt) <= 0) { this.whoopT = 0.85; this.blip(430, 0.3, 0.1, { type: 'triangle', to: 980 }); } } else { this.whoopT = 0; if (W.missiles.length) this.say('Missile', 2.6, 4); else if (W.say === 'Stall') this.say('Stall', 3, 2); else if (p.f.fuel < p.spec.fuel * 0.12 && p.f.fuel > 0) this.say('Bingo fuel', 60, 1); }
  }
  /** Heavy breathing after a few seconds of hard turning. */
  breathe(dt, p) { const g = Math.abs(p.f.n); this.work = clamp((this.work ?? 0) + (g > 4.5 ? (g - 4) * 0.16 : -0.14) * dt); if (this.work < 0.15 || (this.airT = (this.airT ?? 0) - dt) > 0) return; const f = lerp(1, 1.35, this.work); this.airT = 1.75 / f; const v = 0.05 + 0.13 * this.work; this.play('inhale', v, { rate: f, bus: 'ui' }); this.play('exhale', v * 1.15, { rate: f, when: 0.72 / f, bus: 'ui' }); }

  /** Chooses the music and keeps it going; runs on its own timer so loading pages do not stop it. */
  score() { const M = this.music, g = this.g, b = g.battle, now = this.c.currentTime; if (!M || (M.after && now < M.after)) return; M.after = 0; let mode = 'menu', L = 0; if (b && b.mode !== 'free') { mode = b.over ? null : 'fight'; const p = g.player.p; if (p?.alive && !p.out) { if (g.warn.missiles.length) L = 2; else { let near = 1e9; for (const [q] of b.track[p.team]) if (q.alive && !q.out) near = Math.min(near, q.pos.distanceTo(p.pos)); L = near < 3000 ? 1.6 : near < 9000 || p.lock ? 1 : 0; } if (L >= M.level) { M.level = L; this.calmT = now + 7; } else if (now > (this.calmT ?? 0)) M.level = L; } else M.level = 0; } M.play(mode); M.out.gain.setTargetAtTime(b ? (this.quiet ? 0.55 : mode === 'menu' ? 0.5 : 0.62) : 1, now, 0.5); M.tick(); }
}
