// People in coveralls: jointed figures that stand, walk and work, drawn all at once. The flight decks and
// the yard of a company use them.
import * as THREE from 'three';
import { SHARED } from '../aircraft/paint.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new V3(), _e = new THREE.Euler(), _col = new THREE.Color();
const JERSEY = { yellow: '#d8a91c', green: '#2f7a45', red: '#a8322a', purple: '#6b3f86', brown: '#6d4a2c', white: '#d4d6d2', blue: '#2c5590', drab: '#6a7050', khaki: '#a8946a', slate: '#6f7d86', orange: '#c9622a' }, NAVY = '#1f2733', SKIN = '#b98a68';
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
  walk: { hip: 0.92, lean: 0.06, R: [0, 0.1, 0.35], L: [0, 0.1, 0.35], r: [0, 0.12], l: [0, 0.12] },
  sit: { hip: 0.5, lean: 0.05, R: [0.5, 0.12, 0.9], L: [0.5, 0.12, 0.9], r: [1.5, 1.45], l: [1.5, 1.4] },
  look: { hip: 0.93, lean: 0.04, R: [1.25, 0.35, 2.1], L: [1.25, 0.35, 2.1], r: [0, 0], l: [0, 0] },
  work: { hip: 0.9, lean: 0.34, R: [0.95, 0.05, 0.75], L: [0.8, 0.05, 0.95], r: [0.12, 0.1], l: [-0.08, 0.1] },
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

export class Crew {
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
      if (p.pose === 'walk') { const u = Math.sin(t * 5.6 + p.seed), c = Math.cos(t * 5.6 + p.seed); tr += u * 0.46; tl -= u * 0.46; r0 -= u * 0.34; l0 += u * 0.34; kr += Math.max(0, -c) * 0.75; kl += Math.max(0, c) * 0.75; hip += Math.abs(c) * 0.03; } else if (p.pose === 'work') { r1 += Math.sin(t * 6 + p.seed) * 0.12; r2 += Math.sin(t * 6 + p.seed) * 0.2; } else if (p.pose === 'run') { const u = Math.sin(t * 9.5 + p.seed); tr += u * 0.85; tl -= u * 0.85; r0 -= u * 0.8; l0 += u * 0.8; kr += Math.max(0, -Math.cos(t * 9.5 + p.seed)) * 0.9; kl += Math.max(0, Math.cos(t * 9.5 + p.seed)) * 0.9; hip += Math.abs(Math.cos(t * 9.5 + p.seed)) * 0.05; } else if (p.pose === 'come') { const u = Math.sin(t * 5 + p.seed) * 0.5; r2 += u; l2 += u; } else if (p.pose === 'rise') { const u = Math.sin(t * 3.4) * 0.35 + 0.25; r1 += u; l1 += u; } else { r0 += br; l0 -= br; }
      _q.setFromAxisAngle(_b.set(0, 1, 0), p.ry); const B = _q2; const H = _a.set(p.x, p.y + hip * S, p.z); // hips
      const chestQ = QA.copy(_q).multiply(B.setFromAxisAngle(_b.set(1, 0, 0), -lean)); this.chest.setMatrixAt(i, _m.compose(H, chestQ, _s.set(S, S, S))); const neck = VA.set(0, 0.57 * S, 0).applyQuaternion(chestQ).add(H); this.head.setMatrixAt(i, _m.compose(neck, QB.copy(_q).multiply(B.setFromEuler(_e.set(-lean * 0.35, Math.sin(t * 0.6 + p.seed * 3) * 0.35, 0, 'YXZ'))), _s.set(S, S, S)));
      const arm = (s, f, o, e, at) => { const j = VB.set(s * 0.225 * S, 0.47 * S, 0).applyQuaternion(chestQ).add(H), q = QB.copy(_q).multiply(B.setFromEuler(_e.set(f, 0, s * o, 'YXZ'))); this.bone(i * 8 + at, j, q, 0.3 * S, 1.02 * S); q.multiply(B.setFromAxisAngle(_b.set(1, 0, 0), e)); this.bone(i * 8 + at + 1, j, q, 0.33 * S, 0.86 * S); }; arm(1, r0, r1, r2, 0); arm(-1, l0, l1, l2, 2);
      const leg = (s, th, kn, at) => { const j = VB.set(s * 0.1 * S, 0, 0).applyQuaternion(_q).add(H), q = QB.copy(_q).multiply(B.setFromEuler(_e.set(th, 0, s * 0.05, 'YXZ'))); this.bone(i * 8 + at, j, q, 0.45 * S, 1.5 * S); q.multiply(B.setFromAxisAngle(_b.set(1, 0, 0), -kn)); this.bone(i * 8 + at + 1, j, q, 0.47 * S, 1.2 * S); }; leg(1, tr, kr, 4); leg(-1, tl, kl, 6);
    }); for (const m of [this.chest, this.head, this.limb]) m.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of [this.chest, this.head, this.limb]) m.dispose(); }
}
const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), VA = new V3(), VB = new V3();
