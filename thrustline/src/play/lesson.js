// The first lesson: a short flight with one thing to do at a time.
import * as THREE from 'three';
import { AIRCRAFT } from '../data/aircraft.js';
import { WEAPONS } from '../data/weapons.js';

const _a = new THREE.Vector3();

export class Lesson {
  constructor(game, done) { this.g = game; this.done = done; this.i = -1; this.t = 0; this.turned = 0; this.el = document.getElementById('lesson'); this.steps = this.plan(); this.next(); }
  get touch() { return this.g.input.touch?.on; }

  plan() {
    const g = this.g, K = (a) => g.keyName(a), T = this.touch, P = () => g.player.p, b = g.battle, own = () => !g.player.as.H.chase, heat = () => P().groups.find((q) => q.w.k === 'ir' && q.n > 0);
    const free = () => { g.player.as.free = true; }; return [
      { t: 'Fly where you point', d: T ? 'Drag with your thumb on the left. The jet turns towards the large ring. Make a full turn.' : 'Move the mouse. The jet turns towards the large ring. Make a full turn.', on: (dt) => { const f = P().f, h = Math.atan2(f.fwd.x, -f.fwd.z); if (this.h0 != null) this.turned += Math.abs(Math.atan2(Math.sin(h - this.h0), Math.cos(h - this.h0))); this.h0 = h; void dt; return this.turned / 5.2; } },
      { t: 'Open the throttle', d: T ? 'Slide the throttle right to the top for reheat.' : `Hold ${K('thrUp')} until the throttle reads “Reheat”. ${K('thrDn')} closes it again.`, on: () => (P().f.ab > 0.5 ? (this.t2 = (this.t2 ?? 0) + 1 / 60) / 2 : 0) },
      { t: 'Climb', d: 'Point above the horizon and climb 800 metres. Watch the speed on the left fall as the height on the right grows.', start: () => { this.y0 = P().pos.y; }, on: () => (P().pos.y - this.y0) / 800 },
      { t: 'Find the target', d: T ? 'A slow practice jet is flying ahead. Point towards the red marker, then press Lock.' : `A slow practice jet is flying ahead. Point towards the red marker, then press ${K('lock')}.`, start: () => this.bring(), on: () => (g.player.target || P().lock ? 1 : 0) },
      { t: 'Fly after it', d: T ? 'Tap Chase. Your jet now flies after the target by itself and stays behind it. Tap it again to take over.' : `Hold ${K('chase')}. Your jet flies after the target by itself and stays behind it, for as long as you hold.`, skip: own, start: () => { free(); this.t3 = 0; }, on: (dt) => (own() ? 1 : 0) || (g.player.as.chasing ? (this.t3 += dt) : this.t3) / 3 },
      { t: 'Fire a missile', d: () => `Get behind it with the target inside the circle. At “Seeker locked” press ${T ? 'the missile button' : K('fire')}.`, start: () => { const p = P(), i = p.groups.findIndex((q) => q.w.k === 'ir'); if (i >= 0) p.pick(i); this.n0 = heat()?.n ?? 0; }, on: () => { const q = P().groups.find((x) => x.w.k === 'ir'); return !q || q.n < this.n0 ? 1 : 0; } },
      { t: 'Drop flares', d: T ? 'Somebody will do the same to you. Press the flare button.' : `Somebody will do the same to you. Tap ${K('flare')}.`, start: () => { this.f0 = P().cm.flare; }, on: () => (P().cm.flare < this.f0 ? 1 : 0) },
      { t: 'Use the gun', d: () => T ? `Get within 1000 m of the next target and put your nose on the ring ahead of it. ${own() ? '' : 'Chase does that for you. '}${g.player.as.trigger ? 'The gun fires by itself when it will hit, or hold its button.' : 'Hold the gun button when it says “Fire”.'}` : `Get within 1000 m of the next target and put your nose on the ring ahead of it. ${own() ? '' : `${K('chase')} does that for you. `}Hold ${K('gun')} when it says “Fire”.`, start: () => { free(); this.bring(1700); this.k0 = b.me.stats.air; this.h1 = 0; b.on((e, d) => { if (e === 'bhit' && d.own === P()) this.h1++; }); }, on: () => (b.me.stats.air > this.k0 ? 1 : this.h1 / 8) },
    ];
  }
  /** Puts the practice jet in front of the player, flying away gently. */
  bring(dist = 3800) { const g = this.g, b = g.battle, p = g.player.p, s = b.slots.find((q) => q.team === 1); if (!s) return; let t = s.plane; if (!t || t.out || !t.alive) { s.out = false; t = b.spawn(s); } _a.copy(p.f.fwd).setY(0).normalize(); const h = Math.atan2(_a.x, -_a.z), pos = p.pos.clone().addScaledVector(_a, dist); pos.y = Math.max(p.pos.y, b.terrain.surface(pos.x, pos.z) + 900); t.f.set(pos, h, 190); t.f.ctl.thr = 0.6; b.track[0].set(t, { t: b.time, how: 1, by: p, t0: b.time }); g.player.target = null; p.unlock?.('off'); }

  next() { this.i++; while (this.steps[this.i]?.skip?.()) this.i++; this.t = 0; const s = this.steps[this.i]; if (!s) { this.el.hidden = true; this.done(true); return; } s.start?.(); this.draw(0); }
  draw(k) { const s = this.steps[this.i], d = typeof s.d === 'function' ? s.d() : s.d; if (this.shown !== s) { this.shown = s; this.el.hidden = false; this.el.replaceChildren(); const e = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; this.el.append(n); return n; }; e('h2', '', s.t); e('p', '', d); const b = e('span', 'bar'); this.bar = document.createElement('i'); b.append(this.bar); e('p', 'note', `Step ${this.steps.slice(0, this.i + 1).filter((q) => !q.skip?.()).length} of ${this.steps.filter((q) => !q.skip?.()).length}`); } this.bar.style.width = `${Math.min(1, Math.max(0, k)) * 100}%`; }

  step(dt) { const s = this.steps[this.i], p = this.g.player.p; if (!s || !p?.alive || p.out) return; this.t += dt; if (this.pass > 0) { if ((this.pass -= dt) <= 0) this.next(); return; } const k = s.on(dt); this.draw(k); if (k >= 1) { this.pass = 0.9; this.draw(1); this.g.sound?.ui('lock'); } }
  end() { this.el.hidden = true; }
}
export { AIRCRAFT, WEAPONS };
