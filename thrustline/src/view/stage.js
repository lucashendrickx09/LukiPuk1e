// Shows a running battle: listens to its events and draws jets, missiles,
// rounds, decoys, explosions, wreckage and parachutes.
import * as THREE from 'three';
import { JetView } from './jets.js';
import { storeGeo, storeMaterial } from '../aircraft/stores.js';
import { buildJet, setGear } from '../aircraft/index.js';
import { PLAN, fieldPoint } from '../world/scenery.js';
import { SHARED } from '../aircraft/paint.js';
import { DT } from '../sim/battle.js';
import { DEG, TAU, clamp, lerp, smooth } from '../lib/util.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new V3(), FWD = new V3(0, 0, -1), rnd = () => Math.random() * 2 - 1, rr = (a, b) => a + Math.random() * (b - a), ONE = new V3(1, 1, 1);
const TRACER = { us: [1, 0.34, 0.1], ru: [0.45, 1, 0.32], eu: [1, 0.62, 0.22] };

export class Stage {
  constructor(world) { this.w = world; this.scene = world.scene; this.fx = world.fx; this.camera = world.camera; this.group = new THREE.Group(); this.scene.add(this.group); this.jets = new Map(); this.shots = new Map(); this.bits = []; this.chutes = []; this.parked = []; this.k = 0; this.sound = null; this.eyeOf = null; this.camHides = false; this.k0 = 0; this.makeShared(); }
  makeShared() {
    this.mat = storeMaterial(); const g = new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8, 1); g.rotateX(Math.PI / 2); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.3), 3)); { const a = new Uint8Array(g.attributes.position.count * 4); for (let i = 0; i < a.length; i += 4) { a[i] = 80; a[i + 1] = 130; } g.setAttribute('aMat', new THREE.BufferAttribute(a, 4)); } this.rocketGeo = g;
    // torn panels: a bent plate, coloured per piece
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0.08, -0.36, 0.34, 0.02, 0.5, -0.42, 0.15, 0.3, 0.05, -0.12, 0.05], 3)); s.setIndex([0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0]); s.computeVertexNormals(); this.shards = new THREE.InstancedMesh(s, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }), 160); this.shards.material.onBeforeCompile = (x) => this.w.atmo && _hook(x); this.shards.setColorAt(0, new THREE.Color('#fff')); this.shards.count = 0; this.shards.frustumCulled = false; this.group.add(this.shards);
    // parachute: gores in two colours, lines and a small figure
    const P = [], C = [], N = 16, H = 9, tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); }, pt = (i, h) => { const t = (i / N) * TAU, e = h * Math.PI * 0.46, r = Math.sin(e) * 3.6 * (i % 2 ? 0.96 : 1); return [Math.cos(t) * r, Math.cos(e) * 2.9 + 6.2, Math.sin(t) * r]; }; for (let i = 0; i < N; i++) for (let h = 0; h < 5; h++) { const k = i % 4 < 2 ? [0.82, 0.8, 0.74] : [0.75, 0.22, 0.06], a = pt(i, h / 5), b = pt(i + 1, h / 5), c = pt(i + 1, (h + 1) / 5), d = pt(i, (h + 1) / 5); tri(a, b, c, k); tri(a, c, d, k); }
    for (let i = 0; i < N; i += 2) { const a = pt(i, 1), k = [0.2, 0.2, 0.18]; tri(a, [a[0] + 0.03, a[1], a[2]], [0, 0.9, 0], k); } for (const [x, y, z, w, h, dd, k] of [[0, 0.45, 0, 0.45, 0.7, 0.3, [0.1, 0.12, 0.07]], [0, 0.98, 0, 0.28, 0.3, 0.3, [0.7, 0.7, 0.68]], [0.13, -0.25, 0.05, 0.17, 0.8, 0.2, [0.09, 0.1, 0.06]], [-0.13, -0.25, 0.05, 0.17, 0.8, 0.2, [0.09, 0.1, 0.06]], [0.33, 0.7, 0, 0.12, 0.6, 0.14, [0.1, 0.12, 0.07]], [-0.33, 0.7, 0, 0.12, 0.6, 0.14, [0.1, 0.12, 0.07]]]) { const v = (i) => [x + (i & 1 ? w / 2 : -w / 2), y + (i & 2 ? h / 2 : -h / 2), z + (i & 4 ? dd / 2 : -dd / 2)]; for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) { tri(v(a), v(b), v(c), k); tri(v(a), v(c), v(d), k); } }
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); c.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); c.computeVertexNormals(); this.chuteGeo = c; this.chuteMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }); this.chuteMat.onBeforeCompile = (x) => _hook(x);
  }
  get flame() { return this.fx.u.emi.value; }
  get dark() { return this.w.atmo.moon ? 1 : clamp(1 - this.w.atmo.dir.y * 5, 0, 0.6); }
  detail(p) { return p.player; }
  near(p, d) { return p === this.eyeOf || p.player || d < 190; }

  /** Starts showing a battle. */
  show(b) {
    this.clear(); this.b = b; b.on((e, d) => this[`on_${e}`]?.(d)); for (const p of b.planes) this.add(p); this.unitsLater = 0; this.w.scenery.setUnits(b.units); b.unitsDirty = false;
  }
  add(p) { if (!this.jets.has(p)) this.jets.set(p, new JetView(this, p)); return this.jets.get(p); }
  clear() { for (const j of this.jets.values()) j.dispose(); this.jets.clear(); for (const s of this.shots.values()) { if (s.mesh) this.group.remove(s.mesh); s.trail?.stop(); } this.shots.clear(); this.bits.length = 0; for (const c of this.chutes) this.group.remove(c.m); this.chutes.length = 0; this.shards.count = 0; this.b = null; }

  /** Idle aircraft on the apron: light models that never move. */
  park(list) { for (const j of this.parked) { this.scene.remove(j.group); j.free(); } this.parked = []; const T = this.w.terrain; list.forEach(({ id, base, spot, scheme = 0 }) => { const j = buildJet(id, { scheme, lod: 1 }), b = T.bases[base], [u, v] = PLAN.park[spot]; fieldPoint(b, u, v, j.group.position); j.group.position.y = b.y - j.box.y0 + 0.02; j.group.rotation.y = -b.heading + Math.PI / 2; j.group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); this.scene.add(j.group); this.parked.push(j); }); }

  // ---- stepping ------------------------------------------------------------------------
  /** Call before every simulation step, so frames can be drawn between steps. */
  snap() { for (const j of this.jets.values()) j.snap(); for (const s of this.shots.values()) s.p0.copy(s.o.pos); }

  update(dt, k) {
    this.k = k; const b = this.b, fx = this.fx; if (!b) return; fx.setTime();
    for (const p of b.planes) if (!this.jets.has(p)) this.add(p); for (const [p, j] of this.jets) { if (p.out || !b.planes.includes(p)) { j.dispose(); this.jets.delete(p); continue; } j.update(dt, k); }
    this.missiles(dt, k); this.tracers(k); this.decoys(dt, k); this.guns(dt); this.debris(dt); this.chute(dt);
    // moving ships and damaged vehicles
    const sc = this.w.scenery; if (b.unitsDirty) { b.unitsDirty = false; for (const u of b.units) sc.placeUnit(u); } else if ((this.unitsLater -= dt) < 0) { this.unitsLater = 0.05; for (const u of b.units) if (u.moved) sc.placeUnit(u); }
    for (const u of b.units) if (u.moved && !u.dead && this.w.camera.position.distanceToSquared(u.pos) < 9e7 && Math.random() < dt * 14) { const s = Math.sin(u.ry), c = Math.cos(u.ry); _a.set(u.pos.x + s * u.size * 0.8 + rnd() * 5, 0.6, u.pos.z + c * u.size * 0.8 + rnd() * 5); fx.spawn(0, _a, rnd(), 0.2, rnd(), 9, 3, 11, 0.85, 0.9, 0.93, 0.35, 1, 0); }
  }

  // ---- things that fly on their own ----------------------------------------------------
  on_launch({ m, p, it }) { const w = m.w, g = new THREE.Mesh(storeGeo(w.id), this.mat); g.castShadow = false; g.frustumCulled = false; this.group.add(g); this.shots.set(m, { o: m, mesh: g, p0: m.pos.clone(), w, own: p }); this.sound?.launch(m); }
  on_bomb({ o, p }) { const g = new THREE.Mesh(storeGeo(o.w.id), this.mat); g.frustumCulled = false; this.group.add(g); this.shots.set(o, { o, mesh: g, p0: o.pos.clone(), w: o.w, own: p }); this.sound?.clunk(p); }
  on_rocket({ o, p }) { const g = new THREE.Mesh(this.rocketGeo, this.mat); g.frustumCulled = false; this.group.add(g); this.shots.set(o, { o, mesh: g, p0: o.pos.clone(), w: o.w, own: p, rk: true }); this.sound?.rocket(o); }
  on_mend({ m }) { const s = this.shots.get(m); if (!s) return; this.group.remove(s.mesh); s.trail?.stop(); this.shots.delete(m); this.sound?.mend(m); }
  missiles(dt, k) {
    const fx = this.fx; let rockets = 0; for (const s of this.shots.values()) {
      const o = s.o, w = s.w; _a.lerpVectors(s.p0, o.pos, k); s.mesh.position.copy(_a); _q.setFromUnitVectors(FWD, o.dir); s.mesh.quaternion.copy(_q); const d = this.camera.position.distanceTo(_a); s.mesh.visible = d < 6000; s.at = (s.at ?? new V3()).copy(_a);
      const r = s.rk ? 0.045 : w.d / 2, tail = _b.copy(o.dir).multiplyScalar(-(s.rk ? 0.7 : w.L / 2)).add(_a);
      if (o.burning) {
        s.lit = true; const big = Math.min(1.5, r / 0.085), cruise = w.id === 'meteor' && o.t > 2.4; if (d < 9000) { _m.compose(tail, _q, ONE).multiply(_flip); fx.plume(_m, r * 0.85, cruise ? 0.7 : (s.rk ? 1.1 : 2.4) * big, cruise ? 0.35 : 1, 0.1, o.ph ?? (o.ph = Math.random() * 9), this.flame * 1.7, 1); if (d < 700) fx.heat(_m, r * 1.4, 4 * big, 0.8, o.ph); } fx.glow(tail, (cruise ? 0.4 : 1.7) * big, 1, 0.66, 0.32, (cruise ? 4 : 15) * this.flame, d > 2500 ? 1.4 : 0.7, 2);
        if (!s.trail && !s.rk && !cruise) s.trail = fx.trail({ color: w.sea ? [0.7, 0.7, 0.7] : [0.93, 0.93, 0.94], alpha: w.clean ? 0.5 : 0.92, w0: 0.16 * big + 0.05, grow: (w.clean ? 0.75 : 1.15) * Math.sqrt(big), life: w.ground ? 17 : w.clean ? 8 : 13, gap: 0.055, delay: 0.03, rise: 0.1 });
        if (s.rk && ++rockets < 26 && d < 5000 && Math.random() < dt * 70) fx.spawn(0, tail, rnd() * 2, rnd() * 2, rnd() * 2, 1.7, 0.25, 1.5, 0.85, 0.85, 0.86, 0.5, 1.4, 0.4, rnd()); if (cruise && s.trail) { s.trail.stop(); s.trail = null; }
        s.trail?.push(tail, 1);
      } else if (s.trail) { s.off = (s.off ?? 0) + dt; if (s.off < 0.25) s.trail.push(tail, 1 - s.off * 4); else { s.trail.stop(); s.trail = null; } if (d > 500 && w.kind === 'aam') fx.glow(_a, 0.1, 0.1, 0.1, 0.12, 0.6, 0.8, 1); }
      // missiles bending hard leave thin vapour of their own
      if (!o.burning && o.load > 14 && d < 4000 && w.kind === 'aam') { s.vor ??= fx.trail({ color: [0.95, 0.96, 1], alpha: 0.4, w0: 0.05, grow: 0.25, life: 1.4, gap: 0.05, delay: 0 }); s.vor.push(tail, clamp((o.load - 14) / 12)); } else if (s.vor) { s.vor.stop(); s.vor = null; }
    }
  }
  tracers(k) {
    const fx = this.fx, me = this.eyeOf, back = (1 - k) * DT; for (const B of this.b.shots.bullets) { const own = B.own, mine = own === me, n = mine ? 2 : 3; if (B.n % n || B.t < 0.012) continue; const v = B.vel.length(), d = this.camera.position.distanceTo(B.pos); if (d > 9000) continue; _a.copy(B.pos).addScaledVector(B.vel, -back); _b.copy(B.vel).divideScalar(v); const col = TRACER[own.spec?.nation ?? (B.team === this.b.planes[0]?.team ? this.b.nations[0] : this.b.nations[1])] ?? TRACER.us, c = Math.max(0, 1 - B.t / 3.4) * 9 * this.flame, big = B.g.cal / 25; fx.tracer(_a, _b, Math.min(9 + d * 0.012, v * Math.max(0.012, Math.min(0.022, B.t))) * (B.g.flak ? 0.6 : 1), 0.045 * big + d * 0.00004, col[0] * c, col[1] * c, col[2] * c); }
  }
  guns(dt) { for (const [p, j] of this.jets) { const G = p.gun; if (!G.on || j.d > 5000) continue; const fx = this.fx, g = p.shape.guns; for (const m of G.n > 1 ? g : [g[0]]) { _a.set(...m).applyQuaternion(j.quat).add(j.pos); _a.addScaledVector(p.f.fwd, 0.5); const s = rr(0.5, 1) * (G.g.cal / 24); if (j.d < 900 && Math.random() < 0.8) { _m.compose(_a, j.quat, ONE).multiply(_turn); fx.plume(_m, rr(0.05, 0.08) * (G.g.cal / 24), rr(0.7, 1.5) * s, 1, 0.1, Math.random() * 9, this.flame * 1.3, 1); } if (Math.random() < 0.75) { fx.glow(_a, 0.8 * s, 1, 0.72, 0.36, 9 * this.flame, 0.6, 2); fx.spawn(3, _a, p.f.vel.x, p.f.vel.y, p.f.vel.z, 0.05, 0.2 * s, 0.75 * s, 1, 0.8, 0.5, 26, 0.1); } if (Math.random() < dt * 34) fx.spawn(0, _a, p.f.vel.x * 0.82 + rnd() * 3, p.f.vel.y * 0.82 + rnd() * 3, p.f.vel.z * 0.82 + rnd() * 3, 0.55, 0.16, 1.1, 0.62, 0.61, 0.59, 0.3, 1.2, 0.4, rnd()); } } }
  decoys(dt, k) {
    const fx = this.fx; this.lit ??= new Set(); for (const d of this.lit) if (!this.b.shots.decoys.includes(d)) { d.trail?.stop(); this.lit.delete(d); } for (const d of this.b.shots.decoys) { _a.copy(d.pos).addScaledVector(d.vel, -(1 - k) * DT); const far = this.camera.position.distanceTo(_a); if (far > 14000) continue; if (d.type === 'flare') { const f = clamp(d.t / 0.9) * clamp(d.age * 9), w = 0.85 + Math.random() * 0.3; fx.glow(_a, 1.9 * w, 1, 0.86, 0.66, 26 * f * this.flame, 1.3, 2); if (!d.trail && !d.noTrail) { d.trail = far < 5000 ? fx.trail({ color: [0.92, 0.92, 0.92], alpha: 0.5, w0: 0.22, grow: 0.62, life: 3.4, gap: 0.05, delay: 0.02, rise: 0.3 }) : null; if (!d.trail) d.noTrail = true; } d.trail?.push(_a, f); this.lit.add(d); } else if (far < 6000) { if (Math.random() < dt * 40) { _b.set(rnd(), rnd(), rnd()).multiplyScalar(1.5 + d.age * 2.4).add(_a); fx.glow(_b, 0.12, 0.9, 0.95, 1, Math.random() * 7 * clamp(d.t / 3) * (1 - this.dark * 0.85), 0.6, 0); } } }
  }

  // ---- things blowing up ---------------------------------------------------------------------
  on_boom({ pos, vel, size, kind, p, self }) { this.fx.burst(pos, size, vel, kind === 'plane' ? 0.95 : 0.35); this.sound?.boom(pos, size, kind); if (kind === 'plane') { this.scatter(pos, vel, p, 26); this.fx.burst(_c.copy(pos).addScaledVector(vel, 0.05).add(_a.set(rnd() * 5, rnd() * 4, rnd() * 5)), size * 0.6, vel, 1); this.fall(pos, vel); } }
  fall(pos, vel) { for (let i = 0; i < 3; i++) { const o = { pos: pos.clone(), vel: vel.clone().multiplyScalar(rr(0.4, 0.8)).add(_a.set(rnd() * 26, rnd() * 18 + 6, rnd() * 26)), t: 14, size: rr(1.2, 2.4), spin: _b.set(rnd(), rnd(), rnd()).normalize().clone(), rate: rr(3, 9), a: 0, col: '#26282a', burn: true }; o.trail = this.fx.trail({ color: [0.05, 0.047, 0.045], alpha: 0.8, w0: 0.5, grow: 1.9, life: 11, gap: 0.12, delay: 0.04, rise: 0.6 }); this.bits.push(o); } }
  scatter(pos, vel, p, n) { const c = p ? (this.jets.get(p)?.def.schemes?.[p.scheme % this.jets.get(p).def.schemes.length]?.a ?? '#777a7c') : '#777a7c'; for (let i = 0; i < n; i++) this.bits.push({ pos: pos.clone(), vel: vel.clone().multiplyScalar(rr(0.35, 0.95)).add(_a.set(rnd() * 34, rnd() * 26 + 5, rnd() * 34)), t: rr(4, 9), size: rr(0.35, 1.7), spin: _b.set(rnd(), rnd(), rnd()).normalize().clone(), rate: rr(5, 18), a: Math.random() * 6, col: Math.random() < 0.55 ? c : '#3a3b3c', tw: Math.random() * 9 }); if (this.bits.length > 158) this.bits.splice(0, this.bits.length - 158).forEach((b) => b.trail?.stop()); }
  debris(dt) {
    const S = this.shards, T = this.b.terrain; let n = 0; for (let i = this.bits.length - 1; i >= 0; i--) { const o = this.bits[i]; o.t -= dt; const sp = o.vel.length(); o.vel.multiplyScalar(1 - Math.min(0.5, dt * (o.burn ? 0.0016 : 0.006) * sp)); o.vel.y -= 9.8 * dt; o.pos.addScaledVector(o.vel, dt); o.a += o.rate * dt; if (o.trail) { o.trail.push(o.pos, clamp(o.t / 3)); if (Math.random() < dt * 24) this.fx.spawn(1, o.pos, o.vel.x * 0.8, o.vel.y * 0.8, o.vel.z * 0.8, 0.3, 0.6, 1.7, 1, 1, 1, 1, 1, 1, rnd()); } const g = T.surface(o.pos.x, o.pos.z); if (o.t <= 0 || o.pos.y < g) { if (o.pos.y < g && this.fx.far(o.pos) < 6000) { this.fx.impact(o.pos.setY(g), o.burn ? 5 : 1.3, T.water(o.pos.x, o.pos.z)); if (o.burn && !T.water(o.pos.x, o.pos.z)) this.fx.fire(o.pos.clone(), 3, 14); } o.trail?.stop(); this.bits.splice(i, 1); continue; } if (n < 160) { S.setMatrixAt(n, _m.compose(o.pos, _q.setFromAxisAngle(o.spin, o.a), _s.setScalar(o.size))); S.setColorAt(n, _col.set(o.col)); n++; } }
    S.count = n; if (n) { S.instanceMatrix.needsUpdate = true; S.instanceColor.needsUpdate = true; }
  }
  on_crash({ pos, vel, water, p }) { const sp = vel.length(); this.fx.impact(pos, water ? 22 : 24, water); if (!water) { this.fx.burst(_a.copy(pos).setY(pos.y + 5).clone(), 17, _b.set(vel.x * 0.12, 22, vel.z * 0.12).clone(), 0.95); this.fx.fire(pos.clone(), 11, 55); this.fx.fire(pos.clone().add(new V3(vel.x, 0, vel.z).multiplyScalar(0.09)), 6, 40); this.scatter(_c.copy(pos).setY(pos.y + 2), _b.copy(vel).multiplyScalar(0.3).setY(18), p, 16); this.fx.shakeFrom(pos, 30); } else this.scatter(_c.copy(pos).setY(pos.y + 2), _b.copy(vel).multiplyScalar(0.25).setY(14), p, 9); this.sound?.boom(pos, water ? 14 : 26, water ? 'splash' : 'crash'); }
  on_impact({ pos, size, water, big }) { this.fx.impact(pos, size, water); if (big && !water) this.fx.fire(pos.clone(), size * 0.25, 5, { smokeOnly: true }); this.sound?.boom(pos, size, water ? 'splash' : 'ground'); }
  on_unitdead({ u, how }) { const s = u.size, w = u.ship; this.fx.burst(_a.copy(u.pos).setY(u.pos.y + (w ? 8 : 2)).clone(), w ? 26 : clamp(s, 6, 13), ZERO, 0.95); this.fx.fire(w ? () => (this.b ? _c.copy(u.pos).setY(u.pos.y + 9) : null) : u.pos.clone(), w ? 16 : clamp(s * 0.5, 3, 7), w ? 400 : 160); if (w) { this.fx.fire(() => _c.set(u.pos.x + Math.sin(u.ry) * s * 0.35, 8, u.pos.z + Math.cos(u.ry) * s * 0.35), 9, 300); u.sink = 1; } this.sound?.boom(u.pos, w ? 26 : 14, 'ground'); }
  on_flak({ pos }) { this.fx.flashAt(pos, 3.4, 0.6); for (let i = 0; i < 5; i++) this.fx.spawn(0, pos, rnd() * 7, rnd() * 7, rnd() * 7, rr(2, 4), 0.9, rr(3, 5.5), 0.1, 0.1, 0.1, 0.8, 2.6, 0.3, rnd()); if (this.fx.far(pos) < 2500) this.sound?.boom(pos, 4, 'flak'); }
  on_bhit({ pos, vel, own, p }) { const d = this.fx.far(pos); if (d > 6000) return; this.fx.sparks(pos, 5, 16, vel, 0.02); this.fx.spawn(3, pos, vel.x, vel.y, vel.z, 0.09, 0.5, 1.7, 1, 0.85, 0.6, 40, 0.1); this.fx.spawn(0, pos, vel.x * 0.75, vel.y * 0.75, vel.z * 0.75, 0.8, 0.3, 1.8, 0.4, 0.4, 0.4, 0.5, 1.2, 0.2, rnd()); if (Math.random() < 0.3) this.scatter(pos, vel, p, 1); if (p === this.eyeOf) { this.fx.shake = Math.min(1.5, this.fx.shake + 0.3); this.sound?.hit(); } }
  on_ghit({ pos }) { this.fx.sparks(pos, 6, 14, ZERO, 0.03); this.fx.spawn(3, pos, 0, 0, 0, 0.1, 0.6, 2, 1, 0.85, 0.6, 40, 1); }
  on_dirt({ pos, water, cal }) { const d = this.fx.far(pos); if (d < 5200 && Math.random() < (d < 1500 ? 0.8 : 0.45)) this.fx.impact(pos, cal > 25 ? 2.2 : 1.6, water); }
  on_drop({ p, it }) { const g = new THREE.Mesh(storeGeo(it.w.id), this.mat); g.frustumCulled = false; this.group.add(g); const o = { pos: p.at(it.pos, new V3()), vel: p.vel.clone().addScaledVector(p.f.up, -5), dir: p.f.fwd.clone() }, s = { o, mesh: g, p0: o.pos.clone(), w: it.w, own: p, fall: true }; this.shots.set(o, s); this.sound?.clunk(p); }
  on_wingoff({ p, side }) { const j = this.jets.get(p); if (!j) return; const pos = p.at([side * p.spec.span * 0.3, 0, 1], new V3()); this.fx.burst(pos, 7, p.vel, 0.8); this.scatter(pos, p.vel, p, 14); j.lost = side; }
  on_burn({ p }) { if (this.fx.far(p.pos) < 5000) this.fx.burst(p.pos, 5, p.vel, 0.8); }
  on_hurt({ p, d, how }) { if (p === this.eyeOf) { this.hurtK = Math.min(1, (this.hurtK ?? 0) + d / 80); this.fx.shake = Math.min(1.6, this.fx.shake + d / 55); } }
  on_eject({ p }) { const j = this.jets.get(p), o = { pos: p.at(p.shape.eye ?? [0, 1, -4], new V3()), vel: p.vel.clone().multiplyScalar(0.8).addScaledVector(p.f.up, 26), t: 0, p }; const m = new THREE.Mesh(this.chuteGeo, this.chuteMat); m.frustumCulled = false; m.scale.setScalar(0.01); this.group.add(m); o.m = m; o.ry = Math.random() * 6; this.chutes.push(o); this.fx.flashAt(o.pos, 2, 0.6); for (let i = 0; i < 9; i++) this.fx.spawn(0, o.pos, o.vel.x * 0.7 + rnd() * 4, o.vel.y * 0.4 + rnd() * 4, o.vel.z * 0.7 + rnd() * 4, 1.8, 0.4, 2.2, 0.8, 0.8, 0.8, 0.6, 1.2, 0.2, rnd()); this.sound?.eject(p); }
  chute(dt) { for (let i = this.chutes.length - 1; i >= 0; i--) { const c = this.chutes[i]; c.t += dt; const open = smooth(1.1, 2.3, c.t); if (open < 1) { c.vel.multiplyScalar(1 - Math.min(0.9, dt * (0.35 + open * 4))); c.vel.y -= 9.8 * dt * (1 - open); } if (open > 0.3) { c.vel.y = lerp(c.vel.y, -6, Math.min(1, dt * 2)); c.vel.x *= 1 - dt * 0.8; c.vel.z *= 1 - dt * 0.8; } c.pos.addScaledVector(c.vel, dt); const g = this.b.terrain.surface(c.pos.x, c.pos.z); if (c.pos.y < g + 0.6 || c.t > 200) { this.group.remove(c.m); this.chutes.splice(i, 1); continue; } c.m.position.copy(c.pos); c.m.rotation.set(Math.sin(c.t * 1.3 + c.ry) * 0.13, c.ry + c.t * 0.1, Math.cos(c.t * 1.1) * 0.13); c.m.scale.setScalar(Math.max(0.15, open)); if (c.t < 0.4) this.fx.spawn(1, c.pos, c.vel.x, c.vel.y - 12, c.vel.z, 0.2, 0.3, 0.8, 1, 1, 1, 1, 1); } }
}
const _flip = new THREE.Matrix4().identity(), _turn = new THREE.Matrix4().makeRotationY(Math.PI), ZERO = new V3(), _col = new THREE.Color(); const _hook = (s) => SHARED.hook?.(s);
