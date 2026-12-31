// The bombing camera for bombs that simply fall: a look down at the ground ahead
// with a cross where a bomb let go now would land. The jet holds its height and
// lines itself up; the player corrects, lets go, and watches the bombs come down.
import * as THREE from 'three';
import { DEG, TAU, clamp, damp, lerp, smooth } from '../lib/util.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), O = new V3(), Y = new V3(0, 1, 0);
const W = '#f3fff6', R = '#ff6a4d', YE = '#ffd36b', G = '#b4ffc4', DIM = 'rgba(180,255,196,.55)', LAB = '"Barlow Condensed",sans-serif';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Seconds between two bombs of a stick, and how many of them are laid across the middle of a target. */
const GAP = 0.18, STICK = 3;
/** Metres around the place where it lands that a bomb does harm. */
export const harm = (w) => 7 + Math.sqrt(w.wh ?? 20) * 2.1;

export class Sight {
  constructor(g) { this.g = g; this.at = new V3(); this.rel = new V3(); this.u = new V3(0, 0, -1); this.used = 0; this.reset(); }
  reset() { Object.assign(this, { on: false, hd: 0, alt: 0, handT: 9, close: 0, out: [], after: null, sum: null, relT: -9, fq: false, wait: false, one: 0, tipT: this.tipT ?? 0, dead: 0, end: 0, gone: 0 }); }
  /** Bombs under the wings, and a jet that flies straight enough to aim them. */
  can() { const g = this.g, p = g.player.p, A = p?.arms, f = p?.f; return !!p?.alive && !p.out && !f.onGround && A?.w.kind === 'bomb' && A.n > 0 && f.gear < 0.5 && !(f.nozT > 5) && !g.carrier.auto && !g.battle.hold && !g.battle.over; }
  toggle(on = !this.on) { const g = this.g; if (on === this.on) return; if (!on) return this.leave(); if (!this.can()) { const A = g.player.p?.arms, f = g.player.p?.f; g.hud.note(!A || A.w.kind !== 'bomb' ? 'Choose bombs first' : A.n <= 0 ? 'No bombs left' : f?.onGround ? 'Take off first' : 'Wheels up first', 1); g.sound?.ui('deny'); return; } this.enter(); this.used++; g.sound?.ui('select'); }
  enter() { const p = this.g.player.p, f = p.f; this.on = true; this.after = null; this.fq = true; this.hd = Math.atan2(f.vel.x, -f.vel.z); this.alt = p.pos.y; this.handT = 9; this.rel.set(0, 0, 0); this.close = 0; this.sum = null; this.end = 0; this.dead = p.b.me?.stats.ground ?? 0; }
  leave(why = '') { const g = this.g; if (!this.on) return; this.on = false; this.after = null; g.player.fq = true; g.player.settle(); g.cam.view = 0; g.cam.fresh = true; if (why) g.hud.note(why, 1); }

  // ---- flying ----------------------------------------------------------------------------------
  /** Stick, mouse and keys turn the jet gently and move its height. Left alone it flies over the chosen target. */
  hands(dt) {
    const g = this.g, P = g.player, p = P.p, f = p.f, I = P.in, md = P.mode, inv = P.invert ? -1 : 1, T = g.battle.ground, tr = Math.atan2(f.vel.x, -f.vel.z), V = Math.max(60, f.speed); let x = I.axis('rollL', 'rollR', 'ArrowLeft', 'ArrowRight') || I.axis('yawL', 'yawR') * 0.5, y = (I.held('pitchUp') ? 1 : 0) - (I.held('pitchDn') ? 1 : 0); const dead = (v, d) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
    if (md === 'mouse') { if (I.mx || I.my) { this.hd = tr + clamp(wrap(this.hd + I.mx * 0.0007 * P.sens - tr), -0.5, 0.5); this.alt -= I.my * 1.7 * P.sens * inv; if (Math.abs(I.mx) > 1) this.handT = 0; } } else if (md === 'touch') { x ||= dead(I.touch.x, 0.12); y ||= -dead(I.touch.y, 0.18) * inv; } else if (I.pad) { x ||= dead(I.pad.x, 0.05); y ||= dead(I.pad.y, 0.05) * inv; } else if (I.seenMouse) { x ||= dead(I.cx, 0.22); y ||= -dead(I.cy, 0.3) * inv; }
    if (x) { this.hd = tr + x * 0.34; this.handT = 0; } if (y) this.alt += y * dt * 95; this.handT += dt; if (I.pressed('lock')) this.pick(true); const t = this.quarry(); if (t && P.help > 1 && this.handT > 1.1) this.hd = Math.atan2(t.pos.x - p.pos.x, -(t.pos.z - p.pos.z));
    let top = 0; const fx = Math.sin(tr), fz = -Math.cos(tr); for (let d = 0; d <= 5000; d += 625) top = Math.max(top, T.surface(p.pos.x + fx * d, p.pos.z + fz * d, 1e5) - d * 0.05); this.alt = clamp(this.alt, top + 280, 13000); const lim = this.handT < 1.1 ? 0.1 : 0.055, e = clamp(wrap(this.hd - tr), -lim, lim), nose = Math.atan2(f.fwd.x, -f.fwd.z) + e, climb = clamp((this.alt - p.pos.y) * 0.13, -26, 20), s = clamp(f.fwd.y + clamp((climb - f.vel.y) / V, -0.09, 0.09) * 1.3, -0.35, 0.4), c = Math.sqrt(1 - s * s); P.aim.set(Math.sin(nose) * c, s, -Math.cos(nose) * c);
  }
  quarry() { const u = this.g.player.p?.gtgt; return u && !u.dead ? u : null; }
  /** How far a place lies ahead of the cross and beside the line, in metres. */
  from(q) { const dx = q.x - this.at.x, dz = q.z - this.at.z, u = this.u; return [dx * u.x + dz * u.z, dx * -u.z + dz * u.x]; }
  /** The target to fly over: what the mission wants first, else the nearest to the line. Each press of the lock key takes the next one. */
  pick(next = false) {
    const g = this.g, b = g.battle, p = g.player.p, w = p.arms?.w, l = []; for (const u of b.units) { if (u.dead || u.team === p.team || u.hid || (u.base && !b.freeBase) || (w?.sea && !u.ship)) continue; const [al, la] = this.from(u.pos); if (al < 60 || al > 15000 || Math.abs(la) > 400 + al * 0.6) continue; l.push({ u, s: al * 0.4 + Math.abs(la) * 1.5 - (u.goal ? 5000 : 0) - u.pts * 2 }); } l.sort((m, n) => m.s - n.s); if (!l.length) { if (next) { g.hud.note('No target ahead', 1); g.sound?.ui('deny'); } return; }
    const i = l.findIndex((q) => q.u === p.gtgt); p.gtgt = l[next ? (i + 1) % l.length : 0].u; if (next) g.sound?.ui('lock');
  }

  // ---- letting go --------------------------------------------------------------------------------
  /** Does a bomb leave now? Shortly before the target a held key waits for the right moment by itself, and a tap lets one bomb go there. */
  trigger(held) {
    const g = this.g, q = this.sum, p = g.player.p, doors = () => { if (p.arms?.items.find((i) => i.rounds > 0)?.inside) p.bayT = Math.max(p.bayT, 0.6); };
    if (!held) { if (this.wait) this.one = 1; this.fq = this.wait = false; if (!this.one) return false; if (this.one === 1) { if (!q?.ok || q.go > 6 || q.al < -60) { this.one = 0; return false; } const t = q.al / Math.max(60, Math.hypot(p.f.vel.x, p.f.vel.z)); if (t < 0.9) doors(); if (q.al > 8) return false; this.one = 2; } return true; }
    this.one = 0; if (this.fq) return false; if (!this.after && !(p.arms?.n > 0)) return false; if (this.after) { this.after = null; this.relT = -9; this.fq = true; return false; }
    if (!this.wait && g.battle.time - this.relT > 0.6) this.wait = !!q && g.player.help > 0 && q.go > 0 && q.go < 5 && q.ok; if (this.wait && q && q.go > 0) { if (q.go < 0.9) doors(); return false; } this.wait = false; return true;
  }
  hear(e, d) { if (!this.on) return; const g = this.g, b = g.battle, S = g.player.sol; if (e === 'bomb' && d.p === g.player.p) { this.relT = b.time; this.one = 0; if (d.o.w.kt) { this.gone = b.time; return; } this.out.push({ o: d.o, x: this.at.x, y: this.at.y, z: this.at.z, t: b.time + (S.fallT ?? 10), w: d.o.w }); } }

  /** Once per picture, after the simulation. */
  update(dt) {
    if (!this.on) return; const g = this.g, P = g.player, p = P.p, b = g.battle, f = p?.f, A = p?.arms, now = b.time; if (!p?.alive || p.out || f.onGround || f.gear > 0.5 || b.over) return this.leave(); const danger = g.warn.missiles.some((m) => { const d = m.pos.distanceTo(p.pos); return d / Math.max(200, m.vel.length() - f.speed * 0.4) < 6; }); if (danger) return this.leave('Missile warning: look out'); if (P.as.behind && P.as.behind.pos.distanceTo(p.pos) < 1000) return this.leave('Enemy behind you'); if (this.gone && now - this.gone > 1.6) { this.gone = 0; return this.leave('Bomb away: turn and get clear of it'); }
    { const v = Math.hypot(f.vel.x, f.vel.z) || 1, q = P.sol.fall, first = this.rel.lengthSq() < 1; _a.set(f.vel.x / v, 0, f.vel.z / v); if (first) this.u.copy(_a); else this.u.lerp(_a, 1 - Math.exp(-dt * 7)).normalize(); if (q) { _b.subVectors(q, P.sol.from); if (first || this.rel.distanceTo(_b) > 2500) this.rel.copy(_b); else this.rel.lerp(_b, 1 - Math.exp(-dt * 9)); } this.at.copy(p.pos).add(this.rel); }
    for (const q of this.out) if (!q.o.alive && !q.dead) q.dead = now; this.out = this.out.filter((q) => !q.dead || now - q.dead < 2.6); const left = this.out.filter((q) => !q.dead), S = P.sol, more = p.groups.findIndex((q) => q.w.kind === 'bomb' && q.n > 0), bombs = more >= 0 && A?.w.kind === 'bomb'; if (bombs && A.n <= 0 && now - this.relT > 0.5) { p.pick(more); this.fq = true; g.hud.note(`Next: ${p.arms.w.name}`); }
    if (!this.after) { // the next target, and how long until the cross is on it
      if (P.help && !this.quarry()) this.pick(); const t = this.quarry(), v = Math.hypot(f.vel.x, f.vel.z); this.sum = null; if (t && S.fall && bombs) { const [al, la] = this.from(t.pos), n = Math.min(A.n, STICK), w = A.w, R0 = harm(w) + (t.size ?? 0) * 0.4 + (w.kt ? 400 : 0); this.sum = { t, al, la, go: (al - ((n - 1) / 2) * GAP * v) / Math.max(60, v) - 0.03, ok: Math.abs(la) < R0 + 14, R: R0 }; if (al < -R0 - 260 && this.handT > 1.1) { p.gtgt = null; this.pick(); } }
      const first = left.reduce((m, q) => Math.min(m, q.t - now), 99), busy = this.sum && this.sum.go > -0.5 && this.sum.go < 6; if (left.length && now - this.relT > (bombs ? 1 : 0.6) && (first < 5.4 || !bombs) && !(busy && bombs)) { const l = left.filter((q) => q.t - now < first + 3), c = l.reduce((m, q) => m.add(_a.set(q.x, q.y, q.z)), new V3()).divideScalar(l.length); this.after = { c, u: this.u.clone(), t: 0, k: 0, b: null, l, n: b.me.stats.ground, w: l[0].w }; }
      if (!bombs && !left.length) { if ((this.end += dt) > 0.5) this.leave(A?.w.kind === 'bomb' ? 'No bombs left' : ''); } else this.end = 0;
    } else { this.after.t += dt; if (!this.after.l.some((q) => !q.dead || now - q.dead < 2.5) || this.after.t > 60) { this.after = null; this.relT = now; if (!bombs) this.leave('No bombs left'); } }
  }

  // ---- the picture ----------------------------------------------------------------------------------
  view(C, dt) {
    const g = this.g, P = g.player, p = P.p, c = C.c, S = P.sol, j = g.stage.jets.get(p), eye = j ? j.pos : p.pos, f = p.f, A = this.after; C.live = false; C.t += dt; g.stage.camHides = false; c.userData.inside = false; let el, near, fov, to = _c; void S; void f; this.at.copy(eye).add(this.rel);
    if (A) return this.down(C, A, dt); { const q = this.sum, k = Math.max(P.zoom, q && q.ok ? smooth(9, 2, q.go) * smooth(-2.2, -0.4, q.go) : 0); this.close = damp(this.close, k, 2.6, dt); to.copy(this.at); el = lerp(47, 60, this.close) * DEG; near = lerp(2900, 1150, this.close); fov = 44; }
    const u = this.u; _a.set(-u.x * Math.cos(el), Math.sin(el), -u.z * Math.cos(el)); C.pos.copy(to).addScaledVector(_a, near); const gy = g.battle.ground.surface(C.pos.x, C.pos.z, 1e5) + 90; if (C.pos.y < gy) C.pos.y = gy; _b.copy(to).addScaledVector(u, near * 0.075).sub(C.pos).normalize(); _m.lookAt(O, _b, Y); C.q.setFromRotationMatrix(_m); c.quaternion.copy(C.q);
    this.shake(C, fov);
  }
  shake(C, fov, near = 1) {
    const g = this.g, c = C.c, a = g.still ? 0 : (g.world.fx.shake * 0.012 + 0.0007) * (g.settings.shake ?? 1), t = C.t; if (a > 1e-5) c.quaternion.multiply(_q.setFromAxisAngle(_b.set(1, 0, 0), a * (Math.sin(t * 41) + Math.sin(t * 9.7)))).multiply(_q.setFromAxisAngle(Y, a * Math.sin(t * 37 + 2)));
    c.position.copy(C.pos); const nf = fov * (c.aspect < 1 ? 1.2 : 1); if (Math.abs(nf - c.fov) > 0.01 || c.near !== near) { c.fov = nf; c.near = near; c.updateProjectionMatrix(); }
  }
  /** Down with the bombs that have left, and from a safe distance where they go off. */
  down(C, A, dt) {
    const g = this.g, c = C.c, now = g.battle.time, l = A.l.filter((q) => !q.dead), size = 260 + Math.sqrt(A.w.wh ?? 87) * 15, eta = l.reduce((m, q) => Math.min(m, q.t - now), l.length ? 99 : 0); if (l.length && eta > 0.3) { const q = l.at(-1); (A.b ??= new V3()).copy(g.stage.shots.get(q.o)?.at ?? q.o.pos); } const B = A.b ?? A.c; A.k = Math.max(A.k, l.length ? smooth(4.6, 1.8, eta) : 1);
    const L = A.w.L ?? 2.3, len = (5 + L * 3.2) * (1 + 1.5 * Math.max(0, 1 - A.t) ** 2); _b.subVectors(A.c, B); if (_b.lengthSq() < 1) _b.set(0, -1, 0); _b.normalize(); C.pos.copy(B).addScaledVector(_b, -len).addScaledVector(Y, 0.8 + L * 0.75); _a.copy(A.c).addScaledVector(A.u, -size * 0.8); _a.y += size * 0.62; const k = A.k; C.pos.lerp(_a, k); const gy = g.battle.ground.surface(C.pos.x, C.pos.z, 1e5) + 60; if (C.pos.y < gy) C.pos.y = gy;
    _c.copy(A.c).addScaledVector(Y, 12 * k).sub(C.pos).normalize(); _m.lookAt(O, _c, Y); C.q.setFromRotationMatrix(_m); c.quaternion.copy(C.q); this.shake(C, lerp(54, 46, k), 0.3);
  }

  /** Drawn over the picture. */
  draw(H, b, p) {
    const g = this.g, P = g.player, s = H.s, k = H.x, cx = H.w / 2, S = P.sol, A = p.arms, w = this.after?.w ?? A?.w, f = p.f, m = (this.m ??= {}), n = (this.n ??= {}), met = H.u === 'metric', tc = g.input.touch?.on, v = Math.hypot(f.vel.x, f.vel.z), now = b.time, u = this.u, pt = (al, la, o) => { _a.set(this.at.x + u.x * al - u.z * la, 0, this.at.z + u.z * al + u.x * la); _a.y = Math.abs(al) > 60 ? b.ground.surface(_a.x, _a.z, 1e5) : this.at.y; return H.pr(_a, o); };
    if (!tc) { const e = 26 * s, x0 = H.w * 0.21, y0 = H.h * 0.09, x1 = H.w - x0, y1 = H.h * 0.955; for (const [x, y, i, q] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) H.line([x + i * e, y, x, y, x, y + q * e], DIM, 1.4); }
    for (const q of b.units) { if (q.dead || q.team === p.team || q.hid || (q.base && !b.freeBase)) continue; H.pr(_b.copy(q.pos).setY(q.pos.y + (q.aimY ?? 1)), m); if (!m.in) continue; const d = m.z, sel = q === p.gtgt, c = q.goal ? YE : 'rgba(255,170,90,.95)', r = clamp((q.size * 620) / d, 5, 40) * s; if (sel) { H.line([m.x - r - 5, m.y - r - 5, m.x + r + 5, m.y - r - 5, m.x + r + 5, m.y + r + 5, m.x - r - 5, m.y + r + 5], YE, 2.2, true); H.text(q.name, m.x, m.y - r < 110 * s ? m.y + r + 17 * s : m.y - r - 17 * s, { c: YE, s: 14, a: 'center', f: LAB, w: 700 }); } else { const z = r * 0.5; H.line([m.x - r, m.y - r + z, m.x - r, m.y - r, m.x - r + z, m.y - r], c, 1.5); H.line([m.x + r, m.y + r - z, m.x + r, m.y + r, m.x + r - z, m.y + r], c, 1.5); if (q.k?.sam && H.claim(m.x, m.y - r - 9 * s, 54 * s, 13 * s)) H.text('Missiles', m.x, m.y - r - 9 * s, { c, s: 11, a: 'center', f: LAB, w: 500 }); } }
    const big = (t, c, sz = 26, sub = '', c2 = W) => { const y = H.h * (this.after ? (tc && H.tall ? 0.24 : 0.17) : tc && H.tall ? 0.6 : 0.665); H.text(t, cx, y, { c, s: sz, a: 'center', f: LAB, w: 700, halo: 4 }); if (sub) H.text(sub, cx, y + 23 * s, { c: c2, s: 14.5, a: 'center', f: LAB, w: 500 }); };
    if (this.after) { const l = this.after.l, t = Math.min(...l.filter((q) => !q.dead).map((q) => q.t - now)), hit = (b.me.stats.ground ?? 0) - this.after.n; if (l.some((q) => !q.dead) && t > 0.25) big(`Impact in ${Math.ceil(t)}`, YE, 26, this.used < 4 && t > 4 ? `${tc ? 'tap the bomb button' : g.keyName('fire')} to go back` : ''); else if (hit > 0) big(`${hit} destroyed`, W, 30); for (const q of l) if (!q.dead) { H.pr(q.o.pos, m); if (m.in && this.after.k > 0.3) H.ring(m.x, m.y, 6 * s, W, 1.6); H.pr(_a.set(q.x, q.y, q.z), n); if (n.in) H.ring(n.x, n.y, 3 * s, YE, 1.4); } return; }
    if (!S.fall) { big('Hold still', YE, 18); return; } H.pr(this.at, m); if (!(m.z > 0)) return;
    // the way ahead, with the seconds until each mark comes under the cross
    { const l = []; for (let i = 0; i <= 12; i += 1.5) { pt(i * v, 0, n); if (n.z > 0 && n.y > 84 * s) l.push(n.x, n.y); } if (l.length > 3) H.line(l, 'rgba(180,255,196,.5)', 1.3); for (const i of [2, 4, 6, 8, 10]) { pt(i * v, 0, n); if (!n.in || n.y < H.h * 0.12) continue; H.line([n.x - 9 * s, n.y, n.x + 9 * s, n.y], 'rgba(180,255,196,.7)', 1.4); H.text(`${i} s`, n.x + 15 * s, n.y, { c: DIM, s: 10.5 }); } }
    const q = this.sum, R0 = harm(w), wd = q?.ok && q.go < 0.25 && q.go > -1.1, c = wd ? (H.t % 0.2 < 0.1 ? W : R) : G; { const l = []; for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; pt(Math.cos(a) * R0, Math.sin(a) * R0, n); l.push(n.x, n.y); } H.line(l, c, 1.6, true); for (let i = 1; i < Math.min(A.n, STICK); i++) { pt(i * GAP * v, 0, n); H.ring(n.x, n.y, 2.4 * s, c, 1.4); } }
    const r = 25 * s; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) H.line([m.x + i * r, m.y + j * r, m.x + i * r * 2.1, m.y + j * r * 2.1], c, 2.2); H.ring(m.x, m.y, 1.6, c, 2.2);
    // what to do now
    if (q) { H.pr(q.t.pos, n); if (n.z > 0 && Math.hypot(n.x - m.x, n.y - m.y) > r * 1.5) { const dx = n.x - m.x, dy = n.y - m.y, d = Math.hypot(dx, dy); k.setLineDash([4, 7]); H.line([m.x + (dx / d) * r * 2.2, m.y + (dy / d) * r * 2.2, n.x - (dx / d) * 16 * s, n.y - (dy / d) * 16 * s], q.ok ? 'rgba(255,211,107,.75)' : 'rgba(255,106,77,.8)', 1.3); k.setLineDash([]); } } const hold = tc ? 'the bomb button' : P.mode === 'pad' ? 'the left bumper' : `${g.keyName('fire')} or ${g.keyName('gun').toLowerCase()}`;
    if (this.wait || this.one) big('Dropping at the mark', YE, 24, this.one ? 'one bomb' : 'keep holding for more'); else if (wd) big('Drop now', c, 32, this.used < 4 ? `hold ${hold}` : ''); else if (q && q.go > 0.2 && q.go < 60) { if (!q.ok && q.go < 25) big(q.la > 0 ? 'Come right' : 'Come left', YE, 24, `${Math.round(Math.abs(q.la) / 10) * 10} m beside the line`); else big(`Drop in ${Math.ceil(q.go)}`, q.go < 5 ? YE : W, 26, this.used < 4 && q.go < 8 ? `hold ${hold}, it lets go at the mark` : q.t.name); } else if (!q) big('No target ahead', DIM, 17, tc ? 'turn with your left thumb' : 'turn towards one, or drop where you like');
    const agl = p.pos.y - b.terrain.surface(p.pos.x, p.pos.z), y = H.h - (tc ? 96 : 66) * s, l = [[`${H.alt(agl)} ${met ? 'm' : 'ft'} up`, agl < 500 ? YE : G], [`${H.spd(f.ias)} ${met ? 'km/h' : 'kt'}`, G], [`falls ${(S.fallT ?? 0).toFixed(0)} s`, G], [`${A.n} × ${w.name}`, W]], gap = Math.min(112 * s, H.w / 5); if (tc) { H.text(l[0][0], m.x - 62 * s, m.y, { c: l[0][1], s: 13.5, a: 'right', f: LAB, w: 700 }); H.text(l[1][0], m.x + 62 * s, m.y, { c: G, s: 13.5, f: LAB, w: 700 }); } else { l.forEach(([t, c1], i) => H.text(t, cx + (i - 1.5) * gap, y, { c: c1, s: 14.5, a: 'center', f: LAB, w: i === 3 ? 700 : 500 })); const near = this.out.filter((o) => !o.dead); if (near.length) H.text(`First bomb lands in ${Math.max(0, Math.ceil(Math.min(...near.map((o) => o.t - now))))} s`, cx, y - 20 * s, { c: YE, s: 14, a: 'center', f: LAB, w: 700 }); if (!tc && this.used < 5) H.text(P.mode === 'pad' ? 'Left stick: turn, height    A: next target    Y: back' : `Mouse: turn, height    ${g.keyName('lock')}: next target    ${g.keyName('zoom')}: closer    ${g.keyName('sight')}: back`, cx, y + 19 * s, { c: DIM, s: 13, a: 'center', f: LAB, w: 500 }); }
  }
}
