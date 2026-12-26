// Life on a flight deck: the crew in their coloured shirts, blast deflectors,
// catapult shuttles and steam, arrestor wires, the landing light and parked
// aircraft. Everything hangs on the ship, so it moves with it.
import * as THREE from 'three';
import { DECKS, edgeAt, rampAt, strip } from '../data/ships.js';
import { AIRCRAFT, NATIONS } from '../data/aircraft.js';
import { buildJet } from '../aircraft/index.js';
import { SHARED } from '../aircraft/paint.js';
import { DEG, TAU, clamp, lerp, rng, smooth } from '../lib/util.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _s = new V3(), _e = new THREE.Euler(), _col = new THREE.Color(), rnd = () => Math.random() * 2 - 1;
const JERSEY = { yellow: '#d8a91c', green: '#2f7a45', red: '#a8322a', purple: '#6b3f86', brown: '#6d4a2c', white: '#d4d6d2', blue: '#2c5590' }, NAVY = '#1f2733', SKIN = '#b98a68';
const hook = (s) => SHARED.hook?.(s);

// ---- people --------------------------------------------------------------------------------
/** Angles in radians. arm: [forward swing, outward swing, elbow]; leg: [thigh forward, knee]; hip: height of the hips; lean: chest forward. */
const POSE = {
  stand: { hip: 0.93, lean: 0.03, R: [0.05, 0.12, 0.15], L: [0.02, 0.12, 0.15], r: [0, 0], l: [0, 0] },
  hands: { hip: 0.93, lean: 0.02, R: [-0.5, 0.62, 1.5], L: [-0.5, 0.62, 1.5], r: [0.04, 0.05], l: [-0.06, 0.04] },
  crouch: { hip: 0.5, lean: 0.62, R: [1.0, 0.1, 0.7], L: [0.9, 0.12, 0.8], r: [1.65, 2.25], l: [0.75, 2.2] },
  brace: { hip: 0.84, lean: 0.24, R: [0.5, 0.2, 0.9], L: [0.4, 0.3, 1.0], r: [0.55, 0.75], l: [-0.28, 0.3] },
  thumb: { hip: 0.93, lean: 0.02, R: [2.5, 0.35, 0.05], L: [0.05, 0.12, 0.2], r: [0, 0], l: [0, 0] },
  salute: { hip: 0.93, lean: 0.0, R: [1.0, 0.95, 2.25], L: [0.0, 0.08, 0.05], r: [0, 0], l: [0, 0] },
  touch: { hip: 0.5, lean: 1.05, R: [0.75, 0.1, 0.05], L: [-0.6, 0.3, 0.5], r: [0.15, 1.5], l: [1.5, 1.45] },
  point: { hip: 0.52, lean: 0.5, R: [1.62, 0.02, 0.0], L: [-0.5, 0.3, 0.4], r: [0.1, 1.45], l: [1.48, 1.4] },
  come: { hip: 0.93, lean: 0, R: [1.5, 0.5, 1.5], L: [1.5, 0.5, 1.5], r: [0.05, 0], l: [-0.05, 0] },
  hold: { hip: 0.93, lean: 0, R: [2.9, 0.3, 0.1], L: [2.9, 0.3, 0.1], r: [0.05, 0], l: [-0.05, 0] },
  rise: { hip: 0.93, lean: -0.05, R: [1.55, 1.45, 0.1], L: [1.55, 1.45, 0.1], r: [0.05, 0], l: [-0.05, 0] },
  run: { hip: 0.88, lean: 0.3, R: [0, 0.15, 1.4], L: [0, 0.15, 1.4], r: [0, 0.6], l: [0, 0.6] },
};
const flat = (p) => [p.hip, p.lean, ...p.R, ...p.L, ...p.r, ...p.l], FLAT = Object.fromEntries(Object.entries(POSE).map(([k, p]) => [k, flat(p)]));

let parts = null;
/** Three shapes make a person: a chest with its flotation vest, a head in a helmet, and one limb used eight times. */
function shapes() {
  if (parts) return parts; const paint = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); c.set(v, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const lathe = (pts, sx, sz, seg = 9) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(sx, 1, sz); g.computeVertexNormals(); return g; };
  const chest = paint(lathe([[0.001, -0.1], [0.15, -0.09], [0.165, 0.02], [0.16, 0.14], [0.21, 0.2], [0.225, 0.36], [0.2, 0.5], [0.09, 0.57], [0.055, 0.6], [0.001, 0.62]], 1.05, 0.72), (x, y) => (y < 0.0 ? [0.12, 0.15, 0.2] : y > 0.17 && y < 0.47 && Math.abs(x) < 0.17 ? [0.8, 0.8, 0.8] : [1, 1, 1]));
  const head = paint(lathe([[0.001, -0.02], [0.05, 0], [0.085, 0.05], [0.095, 0.11], [0.125, 0.12], [0.132, 0.19], [0.11, 0.26], [0.06, 0.295], [0.001, 0.305]], 1, 1.08, 10), (x, y, z) => (y < 0.115 ? [0.55, 0.42, 0.33] : z < -0.08 && y < 0.2 ? [0.06, 0.07, 0.08] : [1, 1, 1]));
  const limb = paint(lathe([[0.001, 0], [0.062, -0.01], [0.058, -0.5], [0.05, -0.92], [0.055, -0.95], [0.001, -1]], 1, 1, 7), () => [1, 1, 1]); return (parts = { chest, head, limb });
}

class Crew {
  constructor(n) {
    const P = shapes(), mat = () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }); m.onBeforeCompile = hook; return m; }, M = (Crew.mat ??= mat()), mk = (g, k) => { const m = new THREE.InstancedMesh(g, M, n * k); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, _col.set('#fff')); return m; };
    this.group = new THREE.Group(); this.n = n; this.chest = mk(P.chest, 1); this.head = mk(P.head, 1); this.limb = mk(P.limb, 8); this.group.add(this.chest, this.head, this.limb); this.p = []; for (const m of [this.chest, this.head, this.limb]) m.count = 0;
  }
  add(o) { const p = { x: 0, y: 0, z: 0, ry: 0, col: 'green', pose: 'stand', seed: Math.random() * 9, s: 0.96 + Math.random() * 0.09, now: [...FLAT[o.pose ?? 'stand']], show: true, ...o }; p.X = p.x; p.Z = p.z; this.p.push(p); this.dirty = true; return p; }
  /** Colours are fixed; places and limbs follow every frame while someone is near enough to see it. */
  paint() { this.dirty = false; this.p.forEach((p, i) => { const c = JERSEY[p.col]; this.chest.setColorAt(i, _col.set(c)); this.head.setColorAt(i, _col.set(p.hat ? JERSEY[p.hat] : c)); for (let k = 0; k < 8; k++) this.limb.setColorAt(i * 8 + k, _col.set(k < 4 ? c : NAVY)); }); for (const m of [this.chest, this.head, this.limb]) m.instanceColor.needsUpdate = true; this.chest.count = this.head.count = this.p.length; this.limb.count = this.p.length * 8; }
  /** One bone: from a joint, turned by a quaternion, len long, thick wide. */
  bone(i, at, q, len, thick) { this.limb.setMatrixAt(i, _m.compose(at, q, _s.set(thick, len, thick))); return at.add(_b.set(0, -len, 0).applyQuaternion(q)); }
  update(dt, t, near) {
    if (this.dirty) this.paint(); const k = 1 - Math.exp(-dt * 7); this.p.forEach((p, i) => {
      if (!near && p.set) return; p.set = true; const g = FLAT[p.pose] ?? FLAT.stand, w = p.now; for (let j = 0; j < w.length; j++) w[j] += (g[j] - w[j]) * k; const br = Math.sin(t * 1.7 + p.seed) * 0.02, S = p.show ? p.s : 0.0001; let [hip, lean, r0, r1, r2, l0, l1, l2, tr, kr, tl, kl] = w;
      if (p.pose === 'run') { const u = Math.sin(t * 9.5 + p.seed); tr += u * 0.85; tl -= u * 0.85; r0 -= u * 0.8; l0 += u * 0.8; kr += Math.max(0, -Math.cos(t * 9.5 + p.seed)) * 0.9; kl += Math.max(0, Math.cos(t * 9.5 + p.seed)) * 0.9; hip += Math.abs(Math.cos(t * 9.5 + p.seed)) * 0.05; } else if (p.pose === 'come') { const u = Math.sin(t * 5 + p.seed) * 0.5; r2 += u; l2 += u; } else if (p.pose === 'rise') { const u = Math.sin(t * 3.4) * 0.35 + 0.25; r1 += u; l1 += u; } else { r0 += br; l0 -= br; }
      _q.setFromAxisAngle(_b.set(0, 1, 0), p.ry); const B = _q2; const H = _a.set(p.x, p.y + hip * S, p.z); // hips
      const chestQ = QA.copy(_q).multiply(B.setFromAxisAngle(_b.set(1, 0, 0), -lean)); this.chest.setMatrixAt(i, _m.compose(H, chestQ, _s.set(S, S, S))); const neck = VA.set(0, 0.57 * S, 0).applyQuaternion(chestQ).add(H); this.head.setMatrixAt(i, _m.compose(neck, QB.copy(_q).multiply(B.setFromEuler(_e.set(-lean * 0.35, Math.sin(t * 0.6 + p.seed * 3) * 0.35, 0, 'YXZ'))), _s.set(S, S, S)));
      const arm = (s, f, o, e, at) => { const j = VB.set(s * 0.225 * S, 0.47 * S, 0).applyQuaternion(chestQ).add(H), q = QB.copy(_q).multiply(B.setFromEuler(_e.set(f, 0, s * o, 'YXZ'))); this.bone(i * 8 + at, j, q, 0.3 * S, 1.02 * S); q.multiply(B.setFromAxisAngle(_b.set(1, 0, 0), e)); this.bone(i * 8 + at + 1, j, q, 0.33 * S, 0.86 * S); }; arm(1, r0, r1, r2, 0); arm(-1, l0, l1, l2, 2);
      const leg = (s, th, kn, at) => { const j = VB.set(s * 0.1 * S, 0, 0).applyQuaternion(_q).add(H), q = QB.copy(_q).multiply(B.setFromEuler(_e.set(th, 0, s * 0.05, 'YXZ'))); this.bone(i * 8 + at, j, q, 0.45 * S, 1.5 * S); q.multiply(B.setFromAxisAngle(_b.set(1, 0, 0), -kn)); this.bone(i * 8 + at + 1, j, q, 0.47 * S, 1.2 * S); }; leg(1, tr, kr, 4); leg(-1, tl, kl, 6);
    }); for (const m of [this.chest, this.head, this.limb]) m.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of [this.chest, this.head, this.limb]) m.dispose(); }
}
const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), VA = new V3(), VB = new V3();

// ---- things that move ----------------------------------------------------------------------
let gear = null;
const gearMat = () => { const m = new THREE.MeshStandardMaterial({ color: '#5b6164', roughness: 0.62, metalness: 0.55, side: THREE.DoubleSide }); m.onBeforeCompile = hook; return m; };
function things() {
  if (gear) return gear; const flap = new THREE.BufferGeometry(), P = [], box = (x0, y0, z0, x1, y1, z1) => { const v = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]; for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) for (const k of [a, b, c, a, c, d]) P.push(...v(k)); };
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 2.16; box(x - 1.04, -0.12, 0, x + 1.04, 0.05, 4.3); for (const s of [-0.7, 0.7]) box(x + s - 0.09, -0.42, 0.7, x + s + 0.09, -0.12, 3.6); } flap.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); flap.computeVertexNormals();
  const P2 = P.length; P.length = 0; box(-0.24, 0, -0.55, 0.24, 0.17, 0.5); box(-0.1, 0.1, -0.35, 0.1, 0.34, 0.05); const shuttle = new THREE.BufferGeometry(); shuttle.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shuttle.computeVertexNormals(); void P2;
  const rope = new THREE.CylinderGeometry(0.034, 0.034, 1, 5, 1, true); rope.rotateX(Math.PI / 2); rope.translate(0, 0, 0.5); return (gear = { flap, shuttle, rope, metal: gearMat(), wire: (() => { const m = new THREE.MeshStandardMaterial({ color: '#17191a', roughness: 0.5, metalness: 0.6 }); m.onBeforeCompile = hook; return m; })() });
}

/** Everything alive on one carrier. */
export class Deck {
  constructor(stage, u, s) {
    this.v = stage; this.u = u; this.s = s; const D = (this.D = u.D), G = things(); this.group = new THREE.Group(); s.g.add(this.group); this.t = Math.random() * 50; this.steam = u.type === 'cvn' || u.type === 'cdg'; this.hidden = false; const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; this.group.add(o); return o; };
    // the places aircraft leave from, each with its deflector and its own small team
    const cats = (D.cats ?? []).map(([x0, z0, x1, z1]) => ({ kind: 'cat', x: x0, z: z0, a: Math.atan2(x0 - x1, z0 - z1), len: Math.hypot(x1 - x0, z1 - z0) })), runs = D.runs.map(([x, z, a]) => ({ kind: 'run', x, z, a: -(a ?? 0) * DEG, len: 0 })); this.lines = [...cats, ...runs];
    this.crew = new Crew(cats.length * 5 + runs.length * 5 + 16); this.group.add(this.crew.group); const y = D.y;
    for (const L of this.lines) {
      const at = (r, f) => [L.x + Math.cos(L.a) * r - Math.sin(L.a) * f, L.z - Math.sin(L.a) * r - Math.cos(L.a) * f]; L.at = at; if (L.kind === 'cat' || u.type === 'kuz') { const [x, z] = at(0, -18.4), m = mesh(G.flap, G.metal); m.position.set(x, y + 0.02, z); m.rotation.order = 'YXZ'; m.rotation.y = L.a; m.visible = false; L.flap = m; L.up = 0; } if (L.kind === 'cat') { const m = mesh(G.shuttle, G.metal); m.rotation.y = L.a; L.shuttle = m; L.sh = 0; this.slide(L); }
      const man = (r, f, o) => { const [x, z] = at(r, f); return this.crew.add({ x, y, z, r, f, L, show: false, ry: L.a + (r > 0 ? 1.2 : -1.2), ...o }); }, side = L.x + 11 > (edgeAt(D.xr, clamp(L.z, -D.L / 2 + 1, D.L / 2 - 1)) || 0) - 2 ? -1 : 1; L.side = side; L.boss = man(side * 9.6, -1.5, { col: 'yellow', role: 'boss' }); L.dir = man(-side * 5.5, 8, { col: 'yellow', role: 'dir', ry: L.a + Math.PI - side * 0.4 }); L.men = [man(side * 7.4, -10.5, { col: 'green', role: 'cat' }), man(-side * 8.4, -11.5, { col: 'green', role: 'cat' }), man(side * 9.2, -15, { col: 'white', role: 'check' })];
    }
    this.extras(); this.wires(mesh, G); this.parked = []; this.wantPark = true;
  }
  /** People who are always about: beside the island, among the parked jets and on the landing officer's platform. */
  extras() {
    const D = this.D, R = rng(this.u.type.length * 91 + D.L), y = D.y, cols = ['brown', 'purple', 'red', 'blue', 'green', 'white', 'brown', 'red']; const isl = D.isl[0]; for (let i = 0; i < 6; i++) { const z = lerp(isl[1], isl[3], R()), x = isl[0] - 1.6 - R() * 2.6; this.crew.add({ x, y, z, ry: Math.PI / 2 + (R() - 0.5) * 1.2, col: cols[i], hat: i % 3 ? null : 'white', pose: ['stand', 'hands', 'stand'][i % 3], role: 'idle' }); }
    D.park.slice(0, 5).forEach(([x, z, a], i) => { const c = Math.cos(a * DEG), s = Math.sin(a * DEG), r = 6.4; this.crew.add({ x: x - s * r * 0.4 - c * 3.6, y, z: z + c * r * 0.4 - s * 3.6, ry: R() * TAU, col: cols[(i + 2) % 8], pose: i % 2 ? 'hands' : 'stand', role: 'idle' }); });
    if (D.land) { const [sx, sz] = strip(D, 30), x = Math.max(edgeAt(D.xl, clamp(sz, -D.L / 2, D.L / 2 - 1)) + 1.6, sx - D.land.w - 6); this.lso = [0, 1, 2].map((i) => this.crew.add({ x: x + i * 0.9 - 0.6, y, z: sz - i * 1.3, ry: Math.PI, col: 'white', hat: i ? 'green' : 'white', pose: i ? 'stand' : 'hands', role: 'lso' })); const [hx, hz] = strip(D, D.land.wires[2] + 40); this.runner = this.crew.add({ x: hx + D.land.w + 5, y, z: hz, ry: -Math.PI / 2, col: 'green', pose: 'stand', role: 'hook' }); }
    else { const [sx, sz] = D.spots[Math.floor(D.spots.length / 2)]; this.sig = this.crew.add({ x: Math.min(edgeAt(D.xr, sz) - 1.5, sx + 13), y, z: sz - 15, ry: Math.PI, col: 'yellow', pose: 'stand', role: 'signal' }); }
  }
  wires(mesh, G) { const l = this.D.land; if (!l) { this.w = []; return; } const a = l.a * DEG, k = l.w + 3; this.w = l.wires.map((s) => { const [x, z] = strip(this.D, s), c = Math.cos(a), n = Math.sin(a); return { L: new V3(x - c * k, this.D.y + 0.07, z + n * k), R: new V3(x + c * k, this.D.y + 0.07, z - n * k), a: mesh(G.rope, G.wire), b: mesh(G.rope, G.wire), mid: new V3(x, this.D.y + 0.07, z), rest: new V3(x, this.D.y + 0.07, z), v: 0 }; }); for (const w of this.w) this.stretch(w); }
  /** Two lengths of rope from the deck sheaves to a point between them. */
  stretch(w) { for (const [m, p] of [[w.a, w.L], [w.b, w.R]]) { _a.subVectors(w.mid, p); const l = _a.length(); m.position.copy(p); m.quaternion.setFromUnitVectors(Z, _a.divideScalar(l)); m.scale.set(1, 1, l); } }
  slide(L) { const [x, z] = L.at(0, L.sh); L.shuttle.position.set(x, this.D.y, z); }

  /** Aircraft waiting their turn, wings folded where they can be. */
  park(on) {
    if (on === this.shown) return; this.shown = on; if (!on) { for (const j of this.parked) { this.group.remove(j.group); j.free(); } this.parked = []; return; }
    const b = this.v.b, D = this.D, n = b.nations[this.u.team], ids = ({ cvn: ['fa18e', 'f14d', 'fa18e'], lha: ['f35b'], kuz: ['su33'], cdg: ['rafale', 'superetendard', 'rafale'], qe: ['f35b'], inv: ['seaharrier'] })[this.u.type] ?? NATIONS[n].sea; D.park.forEach(([x, z, a], i) => { const id = ids[i % ids.length]; if (!AIRCRAFT[id]) return; const j = buildJet(id, { scheme: 0, stand: true }); j.group.position.set(x, D.y - j.box.y0 + 0.02, z); j.group.rotation.y = -a * DEG; j.group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); this.group.add(j.group); this.parked.push(j); });
  }

  // ---- every frame -----------------------------------------------------------------------------
  update(dt) {
    const v = this.v, u = this.u, s = this.s, b = v.b, d = v.camera.position.distanceTo(s.pos), near = d < 1500, D = this.D; this.d = d; this.t += dt; if (u.dead) { if (!this.gone) { this.gone = true; this.group.visible = d < 9000; this.crew.group.visible = false; } this.park(d < 5000 && u.pos.y > -30); return; }
    this.group.visible = d < 9000; this.crew.group.visible = d < 1400; this.park(d < (this.shown ? 5600 : 5000)); if (d > 9000) return;
    for (const L of this.lines) this.line(L, dt, b, near); this.catchers(dt, b, near); if (d < 6000) this.ball(d); if (near) this.crew.update(dt, this.t, d < 420);
  }
  /** One catapult or take-off line: who stands on it, what the crew does about it, deflector and steam. */
  line(L, dt, b, near) {
    const u = this.u, i = L.kind === 'cat' ? this.lines.indexOf(L) : this.lines.indexOf(L) - (this.D.cats?.length ?? 0), p = b.planes.find((q) => q.rail && q.rail.u === u && q.rail.kind === L.kind && q.rail.i === i && !q.out), R = p?.rail, ph = R?.phase, f = p?.f, full = f && f.spool > 0.55, fx = this.v.fx; L.p = p; const busy = !!p;
    if (L.flap) { const want = p && L.kind === 'cat' ? (ph === 'stroke' && R.pt > 1.1 ? 0 : 1) : p && ph !== 'away' ? 1 : 0; L.up += clamp(want - L.up, -dt / 1.8, dt / 1.5); L.flap.visible = L.up > 0.01; L.flap.rotation.x = -smooth(0, 1, L.up) * 52 * DEG; if (p && full && near && L.up > 0.6 && ph !== 'stroke' && Math.random() < dt * (18 + 30 * f.ab)) { const [x, z] = L.at(rnd() * 4, -19.8); this.world(x, this.D.y + 2.2, z, _c); fx.spawn(0, _c, u.vel.x + rnd() * 3, 9 + Math.random() * 9 * f.spool, u.vel.z + rnd() * 3 + 2, 0.9, 1.6, 6, 0.62, 0.6, 0.58, 0.13, 0.9, 0.6, rnd()); } }
    if (L.shuttle) { if (R && ph === 'stroke') L.sh = R.s; else if (L.sh > 0) L.sh = Math.max(0, L.sh - dt * (L.sh > L.len * 0.98 ? 6 : 15)); this.slide(L); if (this.steam && near) this.vapour(L, dt, ph, R, fx); }
    // the team: appears with the aircraft, keeps low while the engines run up, and sends it off
    for (const m of [L.boss, L.dir, ...L.men]) m.show = busy || (L.after ?? 0) > 0; L.after = busy ? 6 : Math.max(0, (L.after ?? 0) - dt); const vt = p?.spec.vtol, B = L.boss, away = ph === 'stroke' || ph === 'roll' || (!busy && L.after > 0); let boss = 'stand', dir = 'hands', men = 'stand'; if (busy) { dir = full ? 'brace' : R.t < 2.6 ? 'come' : 'thumb'; men = full ? 'crouch' : 'brace'; boss = full ? 'hold' : 'stand'; if (ph === 'salute') boss = R.pt < 0.5 ? 'salute' : R.pt < 0.95 ? 'touch' : 'point'; else if (ph === 'stroke') boss = R.pt < 0.8 ? 'point' : 'brace'; else if (ph === 'roll') boss = R.pt < 1 ? 'point' : 'brace'; } else if (away) { men = 'crouch'; boss = L.after > 4.6 ? 'brace' : 'stand'; dir = 'brace'; } if (away) men = 'crouch'; void vt;
    B.pose = boss; B.ry = L.a + (boss === 'point' || boss === 'touch' ? 0 : L.side * 1.35); L.dir.pose = dir; L.men.forEach((m, k) => { m.pose = k === 2 && busy && !full ? 'thumb' : men; });
  }
  /** Steam leaking from the slot, a wall of it behind the shuttle, and what hangs over the track afterwards. */
  vapour(L, dt, ph, R, fx) {
    const u = this.u, puff = (s, k, up, life, size) => { const [x, z] = L.at(rnd() * 0.35, s); this.world(x, this.D.y + 0.15, z, _c); fx.spawn(0, _c, u.vel.x * 0.4 + rnd() * 0.9, up * (0.6 + Math.random() * 0.8), u.vel.z * 0.4 + rnd() * 0.9, life * (0.7 + Math.random() * 0.6), size * 0.35, size * (0.9 + Math.random() * 0.7), 0.93, 0.94, 0.95, k, 1.3, 0.9, rnd()); };
    if (ph === 'stroke') { const n = Math.min(7, Math.ceil(dt * 260)); for (let i = 0; i < n; i++) puff(Math.max(0, R.s - Math.random() * Math.min(R.s, R.v * dt * 3 + 6)), 0.42, 1.6, 2.4, 3.2); L.fog = 4.5; } else if (L.fog > 0) { L.fog -= dt; if (Math.random() < dt * 34 * (L.fog / 4.5)) puff(Math.random() * L.len, 0.24, 1.1, 2.6, 2.8); } if (ph && ph !== 'stroke' && Math.random() < dt * 9) puff(Math.random() * 8 - 2, 0.2, 0.8, 1.9, 1.7); else if (!ph && Math.random() < dt * 1.6) puff(Math.random() * L.len, 0.12, 0.6, 2.2, 1.6);
  }
  /** Wires pulled out by a hook, and wound back in once it has let go. */
  catchers(dt, b) {
    const l = this.D.land; if (!l) { this.signals(dt, b); return; } const u = this.u, p = b.planes.find((q) => q.rail?.kind === 'trap' && q.rail.u === u && !q.out), i = p ? p.rail.i : -1, fx = this.v.fx;
    this.w.forEach((w, k) => { if (k === i && !p.rail.free) { const R = p.rail, j = this.v.jets.get(p), hk = this.hookOf(p, j); w.mid.copy(hk).setY(this.D.y + 0.12); w.out = 1; this.stretch(w); if (R.phase === 'stop' && R.pt > 1.5) R.free = true; if (R.phase === 'run' && Math.random() < dt * 40 && R.v > 12) { this.world(w.mid.x, w.mid.y, w.mid.z, _c); fx.sparks(_c, 1, 7, _b.set(u.vel.x, 1, u.vel.z), 0.03); } } else if (w.out) { _a.subVectors(w.rest, w.mid); const q = _a.length(), st = dt * 26; if (q <= st) { w.mid.copy(w.rest); w.out = 0; } else w.mid.addScaledVector(_a, st / q); this.stretch(w); } });
    // the runner signals the pilot to raise the hook; landing officers watch whoever comes in
    if (this.runner) { const r = this.runner, on = p && p.rail.phase === 'stop'; r.pose = on ? (p.rail.pt < 0.9 ? 'run' : 'thumb') : p ? 'brace' : 'hands'; const X = on ? 4 : 0; r.x += clamp(r.X - X - r.x, -dt * 5, dt * 5); }
    // a hook trailing over the steel throws sparks
    for (const q of b.planes) { if (q.f.hook > 0.8 && q.f.onGround && q.f.deck === u && !q.rail && q.f.gspeed > 12) { const h = this.hookOf(q, this.v.jets.get(q)); this.world(h.x, this.D.y + 0.05, h.z, _c); fx.sparks(_c, 2, 8, _b.set(q.f.vel.x * 0.5, 2, q.f.vel.z * 0.5), 0.04); } }
  }
  /** Tip of an aircraft's hook in ship coordinates. */
  hookOf(p, j) { let my = 0, mz = -9; for (const q of p.f.wheels) if (q.z > mz) { mz = q.z; my = q.y; } _c.set(0, my - 0.2, Math.min(mz + 4.6, p.shape.z1 - 0.6)).applyQuaternion(j?.quat ?? p.f.quat).add(j?.pos ?? p.pos); return this.local(_c, VB); }
  /** On decks without wires one marshaller waves the jets down. */
  signals(dt, b) { const g = this.sig; if (!g) return; const u = this.u, p = b.planes.find((q) => q.spec.vtol && q.f.nozzle > 60 && !q.out && q.team === u.team && Math.hypot(q.pos.x - u.pos.x, q.pos.z - u.pos.z) < 220); if (!p) { g.pose = 'stand'; return; } this.local(p.pos, _c); g.ry = Math.atan2(-(_c.x - g.x), -(_c.z - g.z)); const h = _c.y - this.D.y; g.pose = p.f.onGround ? (p.f.spool > 0.5 ? 'rise' : 'thumb') : p.f.ctl && p.f.vel.y < -0.4 ? 'hold' : h > 25 ? 'come' : 'rise'; }
  world(x, y, z, o) { return o.set(x, y, z).applyQuaternion(this.s.quat).add(this.s.pos); }
  local(p, o) { return o.copy(p).sub(this.s.pos).applyQuaternion(QB.copy(this.s.quat).conjugate()); }

  /** The landing light as seen from here: an amber ball between two green rows, high when you are high, red when far too low. */
  ball(d) {
    const D = this.D, [x, z] = D.ols, fx = this.v.fx, k = this.v.flame, cam = this.local(this.v.camera.position, VA).clone(), a = (D.land?.a ?? 0) * DEG, ox = x, oy = D.y + 1.15, oz = z + 0.4, dx = cam.x - ox, dy = cam.y - oy, dz = cam.z - oz, back = dx * Math.sin(a) + dz * Math.cos(a); if (back < 20) return; const across = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) / back; if (across > 0.42) return; const gs = Math.atan2(dy, back) / DEG, b = (gs - 3.5) / 0.75, px = 2.1, spot = (sx, sy, r, g, bl, i, sz = 0.2) => { this.world(ox + sx, oy + sy, oz, _c); fx.glow(_c, sz + d * 0.00042, r, g, bl, i * k, px, 0); };
    const far = 1 + d / 1400, w = 1 + d * 0.0011; for (let i = 1; i < 5; i++) for (const s of [1, -1]) spot(s * (0.5 + i * 0.42) * w, 0, 0.12, 1, 0.36, 5 * far); const C = this.v.game?.carrier, on = C?.waved && C.u === this.u, wave = on && this.t % 0.5 < 0.25; if (on) { if (wave) for (const s of [1, -1]) for (const h of [-0.7, 0.7]) spot(s * 0.9 * w, h * w, 1, 0.08, 0.05, 11 * far); return; } if (Math.abs(b) < 2.4) { const h = clamp(b, -1.7, 1.7) * 0.72 * w, low = b < -1.05; spot(0, h, 1, low ? 0.1 : 0.62, low ? 0.06 : 0.12, 12 * far, 0.26); }
  }
  dispose() { this.park(false); this.s.g.remove(this.group); this.crew.dispose(); }
}
const Z = new V3(0, 0, 1); void rampAt; void SKIN; void _n;
