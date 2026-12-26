// Draws one aircraft: picks the model detail, moves its control surfaces,
// hangs its weapons and makes its flames, vapour, trails and smoke.
import * as THREE from 'three';
import { buildJet, openHoles, setGear, TYPES } from '../aircraft/index.js';
import { storeGeo, storeMaterial, shoe } from '../aircraft/stores.js';
import { glassMaterial } from '../aircraft/paint.js';
import { Panel } from './panel.js';
import { DEG, TAU, clamp, lerp, smooth } from '../lib/util.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), rnd = () => Math.random() * 2 - 1;
export const hasModel = (id) => !!TYPES[id];

/** How far each kind of surface moves, in degrees. A type can override any of it in `move`. */
const MOVE = { slat: 22, flap: 28, flapRoll: 0, ail: 20, elv: 20, elvRoll: 15, stab: 18, stabRoll: 6, can: 22, rud: 25, spoil: 50, brake: 45 };

export class JetView {
  constructor(view, p) {
    this.v = view; this.p = p; this.id = p.id; this.def = TYPES[p.id] ?? TYPES.f16c; this.mv = { ...MOVE, ...(this.def.move ?? {}) }; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; view.scene.add(this.root); this.pos = new V3(); this.quat = new THREE.Quaternion(); this.vel = new V3(); this.s = { p: 0, r: 0, y: 0, fl: 0, sl: 0 };
    this.p0 = p.pos.clone(); this.q0 = p.f.quat.clone(); this.lod = -1; this.models = []; this.stores = []; this.seed = Math.random() * 10; this.tips = [new V3(), new V3()]; this.fxT = 0; this.vap = 0; this.pilotOut = false; this.want(view.detail(p) ? 0 : 1);
  }
  /** Remembers where the jet was, so drawing can glide between simulation steps. */
  snap() { this.p0.copy(this.p.pos); this.q0.copy(this.p.f.quat); }

  want(lod) {
    if (lod === this.lod) return; if (!this.models[lod]) { const p = this.p, j = buildJet(this.id, { scheme: p.scheme ?? 0, lod, hi: lod === 0 && p.player, tally: p.player ? this.v.tally ?? 0 : 0 }); j.group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); if (lod === 0) { this.nodes = this.sort(j.nodes); this.exts(); } if (j.anchors.props) this.discs(j); this.models[lod] = j; this.root.add(j.group); }
    this.lod = lod; this.models.forEach((m, i) => { if (m) m.group.visible = i === lod; }); this.jet = this.models[lod];
  }
  sort(nodes) { const o = {}; for (const n of Object.values(nodes)) { const k = /^(slat|flap|ail|elv|stab|can|rud|spoil|swing|pyl|brake|bay|hatch|noz|intake|hook|fold|flex|prop|stv|swv|lfan|pilot|hoopOut|hoopIn|stick|throt|ext)/.exec(n.name)?.[1]; if (k) (o[k] ??= []).push({ n, s: /L$|L\d*$/.test(n.name) ? -1 : 1 }); } return o; }

  /** Whirling propellers: the blades turn at a speed the eye can follow, a thin disc of light stands for the rest. */
  discs(j) {
    const cg = this.def.cg; for (const a of j.anchors.props) { const n = j.nodes[a.name]; if (!n) continue; const m = new THREE.Mesh(new THREE.RingGeometry(a.root * 1.1, a.r * 0.995, 48, 1), (this.discM ??= glassMaterial('#1b2024', 0.16))); m.position.set(n.pivot[0], n.pivot[1], n.pivot[2]); m.renderOrder = 5; m.layers.set(1); m.frustumCulled = false; n.obj.add(m); (j.discs ??= []).push({ m, n, spin: a.spin, a: Math.random() * 6 }); } void cg;
  }
  /** Lets the wing hang on the ground and bend upwards in flight, turns propellers and the lift fan. */
  moving(dt, j, f) {
    if (j.discs) { const k = clamp(f.spool * 1.4, 0.12, 1) * (this.p.alive ? 1 : 0.2); this.discM.opacity = 0.17 * smooth(0.2, 0.8, k); for (const d of j.discs) { d.a += dt * d.spin * 25 * k; d.n.set(d.a); d.m.visible = k > 0.2; } }
    const F = this.def.flex; if (F) { const want = f.onGround ? smooth(40, 95, f.ias) * 0.8 : clamp(f.n, -0.5, 2.6); this.bend = lerp(this.bend ?? want, want, 1 - Math.exp(-dt * 2.6)); const a = (lerp(F[0], F[1], clamp(this.bend)) + Math.max(0, this.bend - 1) * 0.5 + Math.sin(this.fxT * 5.1) * 0.03 * clamp(f.ias / 160)) * DEG; for (const n of Object.values(j.nodes)) if (n.name.startsWith('flex')) n.set(a); }
  }

  /** Weapon models under the wings, rebuilt when the loadout object changes. */
  hang() {
    const p = this.p; if (this.rigOf === p.groups && this.fixedOf === p.fixed) return; for (const s of this.stores) this.root.remove(s.m); this.stores = []; this.rigOf = p.groups; this.fixedOf = p.fixed; const mat = storeMaterial();
    for (const it of [...p.groups.flatMap((g) => g.items), ...p.fixed]) { const g = new THREE.Group(), m = new THREE.Mesh(storeGeo(it.w.id), mat); m.castShadow = true; g.position.copy(it.pos); if (it.per > 1 && !it.inside && it.k === 0) { const r = new THREE.Mesh(shoe(), mat); r.position.set(it.per === 2 ? Math.max(0.17, it.w.d * 0.6) : 0, it.up - 0.05, 0); g.add(r); } g.add(m); g.traverse((o) => { o.frustumCulled = false; }); this.root.add(g); this.stores.push({ it, m: g }); }
    this.exts();
  }
  /** Pylons that are only bolted on when something hangs from them. */
  exts() { const on = new Set(this.stores.map((s) => s.it.st)); for (const { n } of this.nodes?.ext ?? []) { const st = n.name.slice(4, -1); n.obj.visible = on.has(st) && (st[0] !== 'b' || this.p.bayOpen > 0.3); } }
  /** Bomb bay drums turn the next one to the bottom after every drop. */
  drums(dt) {
    const out = new Map(); for (const { it } of this.stores) if (it.drum) { const k = it.st + it.side; out.set(k, (out.get(k) ?? 0) + (it.gone ? 1 : 0)); } if (!out.size) return;
    for (const x of this.stores) { const q = x.it.drum; if (!q) continue; x.turn ??= 0; x.turn += ((out.get(x.it.st + x.it.side) / q.n) * TAU - x.turn) * (1 - Math.exp(-dt * 9)); const a = q.a - x.turn; x.m.position.set(q.x + Math.sin(a) * q.R, q.y - Math.cos(a) * q.R, x.it.pos.z); x.m.rotation.z = a; }
  }

  update(dt, k) {
    const p = this.p, f = p.f, v = this.v, cam = v.camera; this.pos.lerpVectors(this.p0, p.pos, k); this.quat.copy(this.q0).slerp(f.quat, k); this.vel.copy(f.vel); const d = (this.d = this.pos.distanceTo(cam.position)), on = d < 24000; this.root.visible = on && !p.out && !(p === v.eyeOf && v.camHides);
    if (v.near(p, d)) this.want(0); else if (d > 260 && this.lod === 0 && !p.player) this.want(1); this.root.matrix.compose(this.pos, this.quat, _one); this.root.matrixWorldNeedsUpdate = true; const j = this.jet;
    // stick movements are eased so surfaces do not flicker
    const s = this.s, c = f.ctl, e = 1 - Math.exp(-dt * 14); s.p += (c.pitch * (f.hurt.tail > 0.6 ? 0.3 : 1) - s.p) * e; s.r += (c.roll - s.r) * e; s.y += (c.yaw + s.r * 0.15 - s.y) * e; s.fl += (f.flap - s.fl) * e; s.sl += (Math.max(f.flap, smooth(5, 16, f.alpha / DEG) * (f.ias < 330 ? 1 : 0)) - s.sl) * (1 - Math.exp(-dt * 5));
    if (d < 9000 && (j.discs || this.def.flex)) this.moving(dt, j, f); if (this.lod === 0) { this.surfaces(s, f, dt); setGear(j, f.gear); }
    j.u.uBurn.value = f.ab * v.flame + (f.spool > 0.6 ? (f.spool - 0.6) * 0.12 : 0) * (p.alive ? 1 : 0.3); j.u.uNoz.value = Math.max(f.ab, smooth(0.35, 0.0, f.spool) * 0.8) * (j.anchors.exhaust?.[0]?.open ?? 0.2);
    if (p.burnMarks.length !== this.marks) { this.marks = p.burnMarks.length; for (let i = 0; i < 8; i++) { const h = p.burnMarks[i]; for (const m of this.models) m?.u.uHits.value[i].set(h?.x ?? 0, h?.y ?? 0, h?.z ?? 0, h ? h.r : 0); } }
    const st = d < 900 || (p.player && d < 3000); this.hang(); for (const x of this.stores) x.m.visible = st && !x.it.gone && (x.it.w.kind !== 'rocket' || true) && (!x.it.inside || p.bayOpen > 0.02); if (st && p.bayOpen > 0.02) this.drums(dt); if (this.lod === 0 && this.nodes.ext) this.exts();
    if (p.shape.piv) for (const x of this.stores) if (x.it.st[0] === 'w') x.m.position.copy(this.lod ? x.it.home ?? x.it.pos : x.it.pos); // pylons on a swinging wing; far away the wing stays out
    if (this.lod === 0 && this.nodes.hoopOut) { const me = v.camera.userData.inside && p === v.eyeOf; for (const q of this.nodes.hoopOut) q.n.obj.visible = !me; for (const q of this.nodes.hoopIn) q.n.obj.visible = !!me; }
    if (this.lod === 0) this.cockpit(dt, s, f, v.camera.userData.inside && p === v.eyeOf);
    if (this.lod === 0 && this.nodes.pilot) for (const q of this.nodes.pilot) q.n.obj.visible = !p.bailed && !(v.camera.userData.inside && p === v.eyeOf);
    if (!p.out) this.effects(dt, d);
  }

  /** Stick, throttle and the live instrument panel, which only exists while someone sits behind it. */
  cockpit(dt, s, f, me) {
    const st = this.nodes.stick?.[0]?.n, a = this.jet.anchors.panel?.[0]; if (this.panel) this.panel.group.visible = me; if (!me) return;
    if (st) { const P = st.pivot; st.obj.matrix.makeTranslation(P[0], P[1], P[2]).multiply(_m.makeRotationX(s.p * 0.22)).multiply(_m.makeRotationZ(-s.r * 0.2)).multiply(_m.makeTranslation(-P[0], -P[1], -P[2])); st.obj.matrixWorldNeedsUpdate = true; }
    this.nodes.throt?.[0]?.n.set(lerp(0.42, -0.5, clamp(f.ctl.thr * 0.82 + f.ab * 0.18))); if (a && !this.panel) { this.panel = new Panel(this.v, a, this.p); this.root.add(this.panel.group); } this.panel?.update(dt);
  }

  surfaces(s, f, dt) {
    const N = this.nodes, M = this.mv, set = (k, fn) => { for (const { n, s: q } of N[k] ?? []) n.set(fn(q, n.name, n) * DEG); }, flaps = s.fl, ground = f.onGround;
    set('slat', () => s.sl * M.slat); set('flap', (q) => flaps * M.flap - q * s.r * M.flapRoll); set('ail', (q) => -q * s.r * M.ail + flaps * (M.ailDroop ?? 0)); set('elv', (q) => -s.p * M.elv - q * s.r * M.elvRoll + flaps * (M.elvDroop ?? 0));
    set('stab', (q) => -s.p * M.stab - q * s.r * M.stabRoll + (ground && f.speed > 30 && f.brake > 0.5 ? 0 : 0)); set('can', () => s.p * M.can - (f.alpha / DEG) * 0.4 - (ground && f.brake > 0.5 ? 40 : 0)); set('rud', (q) => q * s.y * M.rud); set('spoil', (q) => -(Math.max(0, q * s.r) * M.spoil + (ground ? f.brake * M.spoil : 0)));
    set('brake', (q, nm) => f.brake * (this.def.brakes?.[nm.replace(/[RL]$/, '')] ?? M.brake)); if (N.swing) { const a = lerp(this.def.sweep[0], this.def.sweep[1], f.sweep) - this.def.sweep[2]; set('swing', () => -a); set('pyl', () => a); }
    set('hatch', () => (f.nozzle / 90) * (M.hatch ?? 70)); set('hook', () => (f.hook ?? 0) * (this.def.hook ?? 55)); this.doors(f, dt, set); const hv = this.def.stovl ? smooth(0.05, 0.4, f.conv ?? 0) : 0; set('bay', (q, nm, n) => Math.max(this.p.bayOpen, nm.startsWith('bayB') ? hv : 0) * (n.open ?? this.def.bays?.[nm] ?? this.def.bays?.[nm.replace(/[RL]$/, '')] ?? 90));
    if (this.def.stovl) for (const { n } of N.swv ?? []) n.set((f.nozzle / 3) * DEG, n.name === 'swvC' ? lerp(1, 0.55, smooth(8, 80, f.nozzle)) : 1); else if (this.p.spec.vtol) for (const { n } of N.noz ?? []) n.set(f.nozzle * DEG); else if (this.p.spec.tvc) for (const { n, s: q } of N.noz ?? []) n.set((-s.p * 14 - q * s.r * 6) * DEG);
  }

  /** Holes in the skin for open bays, and the many doors of the F-35B, which open one after the other. */
  doors(f, dt, set) {
    const c = f.conv ?? 0, bay = this.p.bayOpen > 0.02 || (this.def.stovl && c > 0.06); openHoles(this.jet, bay, c > 0.01); if (!this.def.stovl) return;
    set('stv', (q, nm, n) => { const w = nm[3] === 'U' ? [0, 0.34] : nm[3] === 'D' ? [0.06, 0.36] : nm[3] === 'N' ? [0.04, 0.38] : nm[3] === 'A' ? [0.14, 0.46] : [0.2, 0.5]; return smooth(w[0], w[1], c) * n.open; });
    this.fan = ((this.fan ?? 0) + dt * smooth(0.3, 1, c) * (6 + 26 * f.spool)) % TAU; for (const { n } of this.nodes.lfan ?? []) n.set(this.fan);
  }

  // ---- flames, vapour and smoke -----------------------------------------------------
  effects(dt, d) {
    const p = this.p, f = p.f, fx = this.v.fx, ex = this.jet.anchors.exhaust ?? [], M = this.root.matrix, hot = p.alive; this.fxT += dt;
    // reheat flame, one per engine
    if (d < 16000) ex.forEach((x, i) => { const dead = f.hurt.eng[p.spec.n > 1 ? (x.p[0] > 0 ? 1 : 0) : 0] > 0.75, g = dead || !hot ? 0 : f.ab; if (g < 0.02 && (dead || !hot || d > 420)) return; const r = x.r * (1 + (x.open ?? 0.2) * 0.9 * g) * 0.93; _m.makeTranslation(x.p[0], x.p[1], x.p[2] - 0.12); if (f.nozzle > 2 && p.spec.vtol) this.swivel(_m, x, f.nozzle); if (p.spec.tvc && this.nodes?.noz) { _m.multiply(_n.makeRotationX((this.s.p * -14 * DEG) * -1)); } _m.premultiply(M); const L = lerp(1.6, 7.4, g) * (r / 0.5) * lerp(1, 1.35, smooth(2000, 11000, p.pos.y)); if (g > 0.02) fx.plume(_m, r, L, g, p.spec.nation === 'ru' ? 0.35 : 0.85, this.seed + i * 3); if (d < 420 && f.spool > 0.3) fx.heat(_m, r * 1.05, L * 1.1 + 5, 0.35 * f.spool + 0.65 * g, this.seed + i); });
    if (d > 2500 && f.ab > 0.4 && hot) fx.glow(_a.set(ex[0]?.p[0] * 0 || 0, 0, p.shape.z1 + 0.6).applyMatrix4(M), 1.4, 1, 0.5, 0.25, 0.5 * this.v.flame, 0.8);
    // exhaust haze for older engines, contrails up high
    const em = (this.emit ??= this.emitters(ex)), hi = smooth(8200, 9600, p.pos.y) * (hot ? 1 : 0), sm = (this.def.smoke ?? 0) * (hot ? 1 : 0) * (1 - f.ab) * smooth(0.5, 1, f.spool); this.con ??= []; if (hi > 0.05 && d < 40000) for (let i = 0; i < Math.min(4, em.length); i++) { const t = (this.con[i] ??= fx.trail({ color: [0.95, 0.96, 1], alpha: 0.6, w0: 0.5, grow: 1.7, life: 26, gap: 0.32, delay: 0.24 })); if (t.on) t.push(_a.set(em[i][0], em[i][1], em[i][2] + 3).applyMatrix4(M), hi); else this.con[i] = null; } else if (this.con.length) { for (const t of this.con) t?.stop(); this.con.length = 0; }
    if (sm > 0.05 && d < 9000) { const pods = this.def.pods?.length, sp = pods ? em.slice(0, 4) : [[0, 0, p.shape.z1 + 1]]; this.smk ??= sp.map(() => fx.trail({ color: [0.2, 0.19, 0.18], alpha: pods ? 0.26 : 0.34, w0: pods ? 0.6 : 0.3, grow: pods ? 1.1 : 0.9, life: pods ? 7 : 5, gap: 0.09, delay: 0.1 })); this.smk.forEach((t, i) => t.push(_a.set(...sp[i]).applyMatrix4(M), sm)); } else if (this.smk) { for (const t of this.smk) t.stop(); this.smk = null; }
    if (p.spec.vtol && f.nozzle > 35 && d < 3000 && hot) this.downwash(dt, f, fx);
    // wingtip vortices and vapour over the wing in a hard turn, stronger in damp low air
    const damp = lerp(1.15, 0.45, smooth(1500, 8000, p.pos.y)), g = Math.max(0, Math.abs(f.n) - 3.6) * damp, vk = clamp(g / 3.2) * smooth(110, 170, f.speed), tip = this.def.tip ?? [p.spec.span / 2, 0, p.shape.wing[1] - 0.5];
    if (vk > 0.06 && d < 7000) { this.vor ??= [1, -1].map(() => fx.trail({ color: [0.95, 0.97, 1], alpha: 0.5, w0: 0.05, grow: 0.22, life: 1.5, gap: 0.035, delay: 0.0 })); this.vor.forEach((t, i) => t.push(_a.set(tip[0] * (i ? -1 : 1), tip[1], tip[2]).applyMatrix4(M), vk)); } else if (this.vor) { for (const t of this.vor) t.stop(); this.vor = null; }
    if (d < 1500) { const tr = smooth(0.93, 0.985, f.mach) * (1 - smooth(1.0, 1.035, f.mach)) * smooth(4500, 600, p.pos.y), w = Math.max(smooth(5.4, 8, Math.abs(f.n)) * damp, 0); this.vap += dt * (w * 95 + tr * 130); const W = p.shape.wing, h = p.spec.span / 2; while (this.vap > 1) { this.vap--; if (w * 95 > Math.random() * (w * 95 + tr * 130)) { const u = Math.random() ** 1.3, q = Math.random() < 0.5 ? -1 : 1; _a.set(q * lerp(0.12, 0.8, u) * h, 0.22 + (1 - u) * 0.35, lerp(W[0], W[1], 0.35 + 0.35 * Math.random() + u * 0.25)).applyMatrix4(M); fx.spawn(5, _a, f.vel.x * 0.94, f.vel.y * 0.94, f.vel.z * 0.94, 0.09 + Math.random() * 0.07, 0.35, 1.1 + (1 - u) * 0.7, 0.97, 0.98, 1, 0.3 * w, 0.4); } else { const an = Math.random() * TAU, R = p.shape.r * 1.5 + Math.random() * h * 0.55; _a.set(Math.cos(an) * R, Math.sin(an) * R * 0.75, lerp(W[0], W[1], 0.6 + Math.random() * 0.35)).applyMatrix4(M); fx.spawn(5, _a, f.vel.x * 0.98, f.vel.y * 0.98, f.vel.z * 0.98, 0.08, 0.8, 2.1, 0.97, 0.98, 1, 0.34 * tr, 0.2); } } }
    // damage: fuel mist, grey smoke, then fire
    const hp = p.hp / p.maxHp; if (f.leak > 0.05 && (f.fuel > 0) && d < 12000) { this.fuelT ??= fx.trail({ color: [0.92, 0.93, 0.95], alpha: 0.55, w0: 0.12, grow: 0.7, life: 5, gap: 0.08, delay: 0.02 }); this.fuelT.push(_a.set(p.zones.wingL > (p.zones.wingR ?? 0) ? -1.7 : 1.7, 0, p.shape.wing[1]).applyMatrix4(M), clamp(f.leak / 2 + 0.3)); } else if (this.fuelT) { this.fuelT.stop(); this.fuelT = null; }
    const bad = p.down ? 1 : p.fire > 0 ? 0.95 : hp < 0.62 ? smooth(0.62, 0.2, hp) * 0.75 : 0; if (bad > 0.05) { this.dmg ??= fx.trail({ color: p.fire > 0 || p.down ? [0.045, 0.042, 0.04] : [0.3, 0.3, 0.31], alpha: 0.86, w0: 0.45, grow: p.down ? 2.6 : 1.5, rise: 0.8, life: p.down ? 15 : 7, gap: 0.1, delay: 0.05 }); if (!this.dmg.on || this.dmgFire !== (p.fire > 0 || p.down)) { this.dmgFire = p.fire > 0 || p.down; this.dmg.stop(); this.dmg = fx.trail({ color: this.dmgFire ? [0.045, 0.042, 0.04] : [0.3, 0.3, 0.31], alpha: 0.86, w0: 0.45, grow: p.down ? 2.6 : 1.5, rise: 0.8, life: p.down ? 15 : 7, gap: 0.1, delay: 0.05 }); } this.dmg.push(_a.set(0, 0.1, p.shape.z1 * 0.75).applyMatrix4(M), bad); } else if (this.dmg) { this.dmg.stop(); this.dmg = null; }
    if ((p.fire > 0 || p.down) && d < 12000) { this.fl = (this.fl ?? 0) + dt * (p.down ? 46 : 30); while (this.fl > 1) { this.fl--; _a.set(rnd() * 0.7, 0.2 + rnd() * 0.4, lerp(p.shape.wing[0], p.shape.z1, Math.random())).applyMatrix4(M); fx.spawn(1, _a, f.vel.x * 0.9 + rnd() * 3, f.vel.y * 0.9 + rnd() * 3, f.vel.z * 0.9 + rnd() * 3, 0.22 + Math.random() * 0.25, 0.7, 1.6 + Math.random() * 1.3, 1, 1, 1, 1, 0.8, 1, rnd()); } }
    // lights: steady on the tips, a flash on the tail
    if (d < 9000 && p.alive && (this.v.dark > 0.02 || f.onGround)) { const k = lerp(0.25, 1, this.v.dark) * this.v.flame, blink = this.fxT % 1.3 < 0.06; fx.glow(_a.set(tip[0], tip[1], tip[2] - 1).applyMatrix4(M), 0.16, 0.1, 1, 0.35, 1.2 * k, 0.6); fx.glow(_a.set(-tip[0], tip[1], tip[2] - 1).applyMatrix4(M), 0.16, 1, 0.1, 0.06, 1.2 * k, 0.6); if (blink) fx.glow(_a.set(0, p.shape.top * 0.95, p.shape.z1 - 0.8).applyMatrix4(M), 0.5, 1, 0.15, 0.1, 5 * k, 1.2); if (f.gear > 0.9 && this.jet.anchors.wheels) fx.glow(_a.set(0, -1.1, p.shape.z0 * 0.55).applyMatrix4(M), 0.35, 1, 0.95, 0.85, 4 * k * Math.max(0, _b.subVectors(this.v.camera.position, this.pos).normalize().dot(f.fwd)), 1, 2); }
    // keep distant jets visible as a dark speck
    if (d > 1300) fx.glow(this.pos, 1, 0.012, 0.013, 0.016, clamp((d - 1300) / 1500) * (1 - smooth(9000, 16000, d)) * 0.9, 1.15, 1);
  }
  /** Where smoke and vapour leave the aircraft: each engine pod, or the first two exhausts. */
  emitters(ex) { const P = this.def.pods, cg = this.def.cg; return P?.length ? P.flatMap(([x, y, z]) => [[x - cg[0], y - cg[1], z - cg[2]], [-x - cg[0], y - cg[1], z - cg[2]]]) : ex.slice(0, 2).map((e) => e.p); }
  /** Turns an exhaust frame down with the nozzle it belongs to. */
  swivel(m, x, deg) {
    const a = deg * DEG; if (!this.def.stovl) { const n = this.nodes?.noz?.find((q) => Math.sign(q.n.pivot[0]) === Math.sign(x.p[0]) && Math.abs(q.n.pivot[2] - x.p[2]) < 1.2)?.n, P = n?.pivot ?? x.p; m.makeTranslation(P[0], P[1], P[2]).multiply(_n.makeRotationX(a)).multiply(_n.makeTranslation(x.p[0] - P[0], x.p[1] - P[1], x.p[2] - P[2])); return; }
    // three bends of a third each, as the model has them
    const b = a / 3, S = [0.3, 0.3, lerp(1.8, 0.99, smooth(8, 80, deg))]; let y = x.p[1], z = x.p[2] - 2.4; S.forEach((l, i) => { const t = b * (i + 1); y -= Math.sin(t) * l; z += Math.cos(t) * l; }); m.makeTranslation(x.p[0], y, z).multiply(_n.makeRotationX(a));
  }
  /** Air blown down in the hover throws up spray, dust or haze from whatever is below. */
  downwash(dt, f, fx) {
    const p = this.p, h = (f.agl ?? 99) + Math.min(...f.wheels.map((w) => w.y)); if (h > 26 || f.spool < 0.35) return; const k = (1 - h / 26) * smooth(30, 80, f.nozzle) * f.spool, T = this.v.b.ground ?? this.v.b.terrain, deck = f.deck, wet = !deck && T.water(p.pos.x, p.pos.z), y = T.surface(p.pos.x, p.pos.z, p.pos.y); this.dw = (this.dw ?? 0) + dt * 60 * k * (deck ? 0.5 : 1);
    while (this.dw > 1) { this.dw--; const g = Math.random() * TAU, r = 1.5 + Math.random() * 3, v = 9 + Math.random() * 13, vx = f.deckV?.x ?? 0, vz = f.deckV?.z ?? 0; _a.set(p.pos.x + Math.cos(g) * r, y + 0.3, p.pos.z + Math.sin(g) * r); const c = deck ? [0.8, 0.8, 0.82, 0.16] : wet ? [0.86, 0.9, 0.93, 0.5] : [0.52, 0.47, 0.4, 0.34]; fx.spawn(0, _a, vx + Math.cos(g) * v, 0.6 + Math.random() * (wet ? 3.2 : 1.6), vz + Math.sin(g) * v, 0.9 + Math.random() * 1.1, 0.7, 3.2 + Math.random() * 2.4, c[0], c[1], c[2], c[3] * k, 1.5, 0.25, rnd() * 0.4); }
  }
  stopTrails() { for (const t of [...(this.con ?? []), ...(this.smk ?? []), ...(this.vor ?? []), this.fuelT, this.dmg]) t?.stop(); this.con = []; this.smk = this.vor = this.fuelT = this.dmg = null; }
  dispose() { this.stopTrails(); this.panel?.dispose(); this.v.scene.remove(this.root); for (const m of this.models) m?.free(); }
}
const _one = new V3(1, 1, 1);
