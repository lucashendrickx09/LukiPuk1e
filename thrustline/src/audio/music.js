// The score. Written for this game as chords, a line and rhythms, and played live
// by a handful of synthesised instruments, so nothing is a recording.
import { clamp } from '../lib/util.js';

const F = (n) => 440 * 2 ** ((n - 69) / 12);
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Hangar piece, sixteen bars: bass note, then the chord above it (MIDI numbers).
const CH = [
  [38, 57, 60, 64, 65], [36, 57, 60, 62, 64], [34, 57, 62, 65, 69], [34, 58, 62, 65, 69], [31, 58, 62, 65, 69], [31, 57, 62, 65, 70], [33, 57, 62, 64, 67], [33, 57, 61, 64, 67],
  [41, 57, 60, 65, 67], [40, 55, 60, 64, 67], [38, 57, 60, 65, 69], [36, 55, 60, 64, 69], [34, 57, 62, 65, 70], [36, 58, 62, 64, 67], [33, 57, 62, 64, 69], [33, 55, 61, 64, 69],
];
// The line: bar, sixteenth, note, length in sixteenths.
const LINE = [
  [0, 4, 69, 4], [0, 8, 74, 6], [0, 14, 76, 2], [1, 0, 72, 12], [2, 4, 74, 4], [2, 8, 77, 6], [2, 14, 81, 2], [3, 0, 79, 6], [3, 6, 77, 2], [3, 8, 74, 8], [4, 4, 70, 4], [4, 8, 74, 4], [4, 12, 81, 4], [5, 0, 79, 10], [5, 10, 77, 2], [5, 12, 76, 4], [6, 0, 74, 8], [6, 8, 76, 8], [7, 0, 73, 12],
  [8, 0, 72, 6], [8, 6, 74, 2], [8, 8, 77, 8], [9, 0, 76, 8], [9, 8, 79, 8], [10, 2, 81, 6], [10, 8, 77, 4], [10, 12, 76, 4], [11, 0, 74, 12], [12, 4, 77, 4], [12, 8, 82, 6], [12, 14, 81, 2], [13, 0, 79, 8], [13, 8, 76, 8], [14, 0, 77, 6], [14, 6, 76, 2], [14, 8, 74, 8], [15, 0, 73, 6], [15, 6, 69, 8],
];
const STEP = [0, 2, 4, 1, 3, 5, 2, 4], RUN = [0, 0, 12, 0, 0, 7, 0, 10, 0, 0, 12, 0, 3, 0, 5, 7]; // broken chords; bass figure of the battle piece
const ROOTS = [38, 38, 39, 38, 34, 36, 39, 37];

export class Music {
  constructor(c, kit, out) {
    this.c = c; this.kit = kit; this.out = c.createGain(); this.out.connect(out); this.mode = null; this.level = 0; this.next = 0; this.i = 0; const G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.hall = c.createConvolver(); this.hall.normalize = false; this.hall.buffer = kit.echo('hall'); this.wet = G(0.75, this.out); this.hall.connect(this.wet); this.echo = c.createDelay(1.5); this.fb = G(0.36); this.dark = c.createBiquadFilter(); this.dark.type = 'lowpass'; this.dark.frequency.value = 2300; this.echo.connect(this.dark); this.dark.connect(this.fb); this.fb.connect(this.echo); this.dark.connect(G(0.5, this.out)); this.dark.connect(G(0.3, this.hall));
    const saw = (n, k) => { const re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) im[i] = (1 / i) * Math.exp(-i * k); return c.createPeriodicWave(re, im); }; this.soft = saw(24, 0.09); this.full = saw(40, 0.03);
  }
  play(mode) { if (mode === this.mode) return; const c = this.c, t = c.currentTime; if (this.part) { const g = this.part; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.7); setTimeout(() => g.disconnect(), 5000); } this.mode = mode; this.i = 0; this.next = t + 0.12; this.part = null; if (!mode) return; this.part = c.createGain(); this.part.gain.value = 0; this.part.gain.setTargetAtTime(1, t, mode === 'menu' ? 1.2 : 0.8); this.part.connect(this.out); this.toHall = c.createGain(); this.toHall.gain.value = 0.55; this.part.connect(this.toHall); this.toHall.connect(this.hall); this.bpm = mode === 'menu' ? 92 : 124; this.echo.delayTime.setValueAtTime((60 / this.bpm) * 0.75, t); }
  /** Plays everything that starts in the next half second. */
  tick(ahead = 0.5) { if (!this.mode) return; const now = this.c.currentTime; if (this.next < now) this.next = now + 0.05; while (this.next < now + ahead) { this[this.mode](this.i++, this.next, 15 / this.bpm); this.next += 15 / this.bpm; } }

  // ---- instruments ------------------------------------------------------------------------------
  osc(f, t, end, to, { type = 'sine', wave, cents = 0 } = {}) { const o = this.c.createOscillator(); if (wave) o.setPeriodicWave(wave); else o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = cents; o.connect(to); o.start(t); o.stop(end); return o; }
  amp(t, to, pts) { const g = this.c.createGain(); g.gain.setValueAtTime(0, t); for (const [kind, v, at, k] of pts) { if (kind === 'to') g.gain.linearRampToValueAtTime(v, t + at); else g.gain.setTargetAtTime(v, t + at, k); } g.connect(to); return g; }
  lp(f, q, to) { const b = this.c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  pad(notes, t, dur, g, bright = 900) { const a = this.amp(t, this.part, [['to', g, 0.9], ['fade', 0, dur - 0.2, 0.6]]), l = this.lp(bright * 0.55, 0.4, a), end = t + dur + 3; l.frequency.setValueAtTime(bright * 0.55, t); l.frequency.linearRampToValueAtTime(bright, t + dur * 0.55); l.frequency.linearRampToValueAtTime(bright * 0.6, t + dur); for (const n of notes) { this.osc(F(n), t, end, l, { wave: this.soft, cents: -6 }); this.osc(F(n), t, end, l, { wave: this.soft, cents: 7 }); } }
  bass(n, t, dur, g, bright = 420) { const a = this.amp(t, this.part, [['to', g, 0.012], ['fade', g * 0.6, 0.03, 0.12], ['fade', 0, dur, 0.05]]), l = this.lp(bright, 1.1, a); l.frequency.setValueAtTime(bright * 2.1, t); l.frequency.setTargetAtTime(bright, t, 0.07); this.osc(F(n), t, t + dur + 0.4, l, { wave: this.full }); this.osc(F(n), t, t + dur + 0.4, a, { type: 'sine' }); }
  pluck(n, t, g, bright = 1) { const c = this.c, f = F(n), a = this.amp(t, this.part, [['to', g, 0.004], ['fade', 0, 0.01, 0.24]]), end = t + 1.6, o = this.osc(f, t, end, a), m = c.createGain(); m.gain.setValueAtTime(f * 2.4 * bright, t); m.gain.setTargetAtTime(f * 0.12, t, 0.09); m.connect(o.frequency); this.osc(f * 2, t, end, m); this.osc(f * 1.003, t, end, a, { type: 'triangle' }); a.connect(this.echo); }
  lead(n, t, dur, g) { const c = this.c, a = this.amp(t, this.part, [['to', g, 0.07], ['fade', g * 0.72, 0.09, 0.3], ['fade', 0, dur, 0.13]]), l = this.lp(1050, 0.8, a), end = t + dur + 1.1; l.frequency.setValueAtTime(700, t); l.frequency.linearRampToValueAtTime(1550, t + Math.min(0.5, dur * 0.6)); const v = c.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(9, t + Math.min(0.9, dur)); this.osc(5.1, t, end, v); for (const d of [-5, 5]) { const o = this.osc(F(n), t, end, l, { wave: this.full, cents: d }); v.connect(o.detune); } a.connect(this.echo); }
  kick(t, g) { const a = this.amp(t, this.part, [['to', g, 0.003], ['fade', 0, 0.02, 0.09]]), o = this.osc(118, t, t + 0.6, a); o.frequency.setTargetAtTime(44, t, 0.032); }
  noise(t, g, tau, type, f, q = 0.7) { const c = this.c, s = c.createBufferSource(); s.buffer = this.kit.get('white'); const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const a = this.amp(t, this.part, [['to', g, 0.002], ['fade', 0, 0.004, tau]]); s.connect(b); b.connect(a); s.start(t, hash(Math.floor(t * 1000), 7) * 1.5, tau * 9 + 0.05); }
  tom(t, f, g) { const a = this.amp(t, this.part, [['to', g, 0.003], ['fade', 0, 0.02, 0.13]]), o = this.osc(f * 1.7, t, t + 0.9, a); o.frequency.setTargetAtTime(f, t, 0.04); this.noise(t, g * 0.22, 0.03, 'bandpass', f * 7); }

  // ---- the hangar ---------------------------------------------------------------------------------
  menu(i, t, d) {
    const bar = i >> 4, s = i & 15, b = bar & 15, round = bar >> 4, [root, ...ch] = CH[b], calm = round % 3 === 2, on = bar >= 4 && !(calm && b < 8);
    if (s === 0) this.pad(ch, t, d * 16, 0.031, calm ? 700 : 1000 + 260 * (b >= 8)); if (bar >= 2) { if (s === 0) this.bass(root, t, d * 5, 0.13); else if (s === 6 && on) this.bass(root, t, d * 1.6, 0.085); else if (s === 10) this.bass(root + (hash(bar, 3) < 0.4 ? 12 : 7), t, d * 3, 0.085); }
    if (!(s & 1) && hash(bar, s) < (calm ? 0.6 : 0.88)) { const k = STEP[(s / 2 + bar * 3) & 7], n = ch[k % 4] + 12 * (1 + Math.floor(k / 4)); this.pluck(n, t + (hash(i, 5) - 0.5) * 0.008, (s % 8 === 0 ? 0.062 : 0.042) * (0.85 + hash(i, 1) * 0.3), 0.55 + hash(bar >> 1, 9) * 0.5); }
    if (round % 3 === 1 || (round % 3 === 0 && b >= 8) || (calm && b >= 8)) for (const [B, S, n, l] of LINE) if (B === b && S === s) this.lead(n - (calm ? 12 : 0), t, l * d * 0.96, 0.036);
    if (on) { if (s === 0 || s === 10) this.kick(t, s ? 0.15 : 0.22); if (s === 8) this.noise(t, 0.055, 0.075, 'bandpass', 1500, 0.6); if (s % 4 === 2) this.noise(t, 0.017, 0.028, 'highpass', 7200); else if (s % 2 === 0 && hash(i, 2) < 0.6) this.noise(t, 0.008, 0.016, 'highpass', 8200); if (b % 8 === 7 && s >= 12) this.tom(t, [150, 128, 104, 86][s - 12], 0.075); }
  }
  // ---- in the air: tension follows the fight --------------------------------------------------------------
  fight(i, t, d) {
    const bar = i >> 4, s = i & 15, L = this.level, r = ROOTS[(bar >> 1) & 7]; if (s === 0 && !(bar & 1)) this.pad([r + 12, r + 19, r + 24 + (bar & 2 ? 1 : 0)], t, d * 32, 0.026 + 0.008 * L, 480 + 240 * L); if (L < 0.5) { if (s === 0 && !(bar & 1)) this.tom(t, 62, 0.13); if (s === 6 && bar % 4 === 1) this.pluck(r + 36 + (hash(bar, 4) < 0.5 ? 7 : 3), t, 0.03, 0.4); return; }
    const k = RUN[s], hit = s % 4 === 0; if (L >= 1.5 || hit || hash(bar & 3, s) < 0.62) this.bass(r + k, t, d * 0.72, hit ? 0.105 : 0.072, 330 + 160 * L); if (s === 0 || s === 7 || (L >= 1.5 && s === 10)) this.kick(t, 0.24); if (s === 4 || s === 12) this.noise(t, 0.075, 0.06, 'bandpass', 1700, 0.6); if (s % 2 === 0) this.noise(t, s % 4 === 2 ? 0.02 : 0.011, 0.022, 'highpass', 7600); if (bar % 4 === 3 && s >= 10) this.tom(t, [140, 118, 140, 104, 92, 80][s - 10], 0.11);
    if (L >= 1.5) { if (s % 2 === 0) this.pluck(r + 36 + [0, 7, 3, 12, 0, 8, 3, 10][s / 2], t, 0.03, 1.1); if (s === 0 && bar % 2 === 0) this.lead(r + 36 + [0, 1, 3, 1][(bar >> 1) & 3], t, d * 26, 0.034); }
  }
  /** A few notes to close a flight or greet a new aircraft. */
  sting(kind) {
    this.play(null); const c = this.c, t = c.currentTime + 0.25, keep = this.part; this.part = c.createGain(); this.part.connect(this.out); const h = c.createGain(); h.gain.value = 0.7; this.part.connect(h); h.connect(this.hall); this.echo.delayTime.setValueAtTime(0.33, c.currentTime);
    if (kind === 'win') { [[50, 57, 62], [55, 59, 62], [57, 61, 64], [50, 57, 62, 66, 69]].forEach((ch, i) => this.pad(ch, t + i * 0.62, i === 3 ? 3.2 : 0.75, 0.05, 1500)); [[62, 0], [66, 0.31], [69, 0.62], [67, 0.93], [71, 1.24], [73, 1.55], [74, 1.86]].forEach(([n, a], i) => this.lead(n, t + a, i === 6 ? 2.4 : 0.26, 0.05)); this.kick(t, 0.24); this.kick(t + 1.86, 0.28); [0, 1, 2, 3].forEach((i) => this.tom(t + 1.24 + i * 0.155, 84 + i * 16, 0.09)); }
    else if (kind === 'unlock') { [74, 78, 81, 85, 86].forEach((n, i) => this.pluck(n, t + i * 0.13, 0.07, 0.8)); this.pad([50, 57, 61, 66], t, 2.4, 0.045, 1500); } else { [[50, 57, 62, 65], [46, 58, 62, 65], [45, 57, 61, 64], [50, 57, 62, 65]].forEach((ch, i) => this.pad(ch, t + i * 0.95, i === 3 ? 3 : 1.05, 0.045, 800)); [[69, 0], [67, 0.47], [65, 0.95], [62, 1.9], [61, 2.38], [62, 2.85]].forEach(([n, a], i) => this.lead(n - 12, t + a, i === 5 ? 2.4 : 0.44, 0.045)); this.tom(t, 62, 0.13); this.tom(t + 2.85, 52, 0.16); }
    void keep; this.mode = null; this.after = t + 6;
  }
}
export { clamp };
