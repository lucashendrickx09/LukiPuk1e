// The metal of a finished model as plain triangles, for checks that measure instead of look.
import * as THREE from 'three'; import { Kit } from '../src/aircraft/kit.js'; import { storeGeo } from '../src/aircraft/stores.js';
const m = new THREE.MeshBasicMaterial();
/** Every triangle around the centre of gravity: nine numbers, with .box, .n (node name) and .ny (which way it faces). */
export function metal(def, skip = /^(pilot|gear|prop|stick)/) {
  const k = new Kit({ lod: 0 }); def.build(k); const b = k.finish(def.cg, { material: m, glass: m, merge: false, ao: false }), tri = [], v = new THREE.Vector3(); b.group.updateMatrixWorld(true);
  const off = (o) => { for (let q = o; q; q = q.parent) if (skip.test(q.name)) return true; return false; };
  b.group.traverse((o) => { if (!o.isMesh || off(o)) return; const P = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : P.count; for (let i = 0; i < N; i += 3) { const t = []; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); t.push(v.x, v.y, v.z); } t.box = [Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6]), Math.min(t[1], t[4], t[7]), Math.max(t[1], t[4], t[7]), Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8])]; t.ny = (t[5] - t[2]) * (t[6] - t[0]) - (t[3] - t[0]) * (t[8] - t[2]); t.n = o.parent?.name || o.name; tri.push(t); } });
  return tri;
}
/** Squared distance from a point to a triangle. */
export function near(p, t) {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t, abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = p[0] - ax, apy = p[1] - ay, apz = p[2] - az, q = (x, y, z) => (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) return q(ax, ay, az);
  const bpx = p[0] - bx, bpy = p[1] - by, bpz = p[2] - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return q(bx, by, bz);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return q(ax + v * abx, ay + v * aby, az + v * abz); }
  const cpx = p[0] - cx, cpy = p[1] - cy, cpz = p[2] - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return q(cx, cy, cz);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return q(ax + w * acx, ay + w * acy, az + w * acz); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return q(bx + w * (cx - bx), by + w * (cy - by), bz + w * (cz - bz)); }
  const k = 1 / (va + vb + vc), v = vb * k, w = vc * k; return q(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}
/** Height at which a line straight up or down through (x, z) meets a triangle, or null. */
export function through(t, x, z) {
  if (x < t.box[0] || x > t.box[1] || z < t.box[4] || z > t.box[5]) return null; const [ax, ay, az, bx, by, bz, cx, cy, cz] = t, d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-10) return null; const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; return u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 ? null : u * ay + v * by + (1 - u - v) * cy;
}
/** The lower face of the pylon or belly right above a station, if there is one. */
export function faceOver(tri, [x, y, z]) {
  const T = tri.filter((t) => t.box[0] < x + 0.02 && t.box[1] > x - 0.02 && t.box[3] > y - 0.1 && t.box[2] < y + 0.75 && t.box[5] > z - 0.6 && t.box[4] < z + 0.6), hits = [-0.5, -0.35, -0.2, -0.05, 0.05, 0.2, 0.35, 0.5].map((dz) => { let low = 1e9; for (const t of T) { const h = through(t, x + 0.004, z + dz); if (h != null && h > y - 0.1 && h < low) low = h; } return low; }), f = Math.min(...hits);
  return f < y + 0.75 && hits.filter((h) => h < f + 0.05).length >= 3 ? f : null;
}
const skins = new Map();
/** A store's body without its fins: points on its skin, radius, length, and how far above its middle it is held (rails included). */
export function storeSkin(w) {
  if (skins.has(w.id)) return skins.get(w.id); const g = storeGeo(w.id), P = g.attributes.position, I = g.index, T = [], N = I ? I.count : P.count, med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  for (let i = 0; i < N; i += 3) { const t = []; for (let j = 0; j < 3; j++) { const k = I ? I.getX(i + j) : i + j; t.push(P.getX(k), P.getY(k), P.getZ(k)); } T.push(t); } let z0 = 1e9, z1 = -1e9; for (const t of T) { z0 = Math.min(z0, t[2], t[5], t[8]); z1 = Math.max(z1, t[2], t[5], t[8]); }
  /** How far out the skin reaches from the axis at height z, in the direction (sx, sy). */
  const out = (z, sx, sy) => { let far = 0; for (const t of T) { if ((t[2] < z) === (t[5] < z) && (t[5] < z) === (t[8] < z)) continue; const q = []; for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) if ((t[a + 2] < z) !== (t[b + 2] < z)) { const f = (z - t[a + 2]) / (t[b + 2] - t[a + 2]); q.push([t[a] + (t[b] - t[a]) * f, t[a + 1] + (t[b + 1] - t[a + 1]) * f]); } if (q.length < 2) continue; const [[ax, ay], [bx, by]] = q, ca = ax * sy - ay * sx, cb = bx * sy - by * sx; if (ca * cb > 1e-12) continue; const f = Math.abs(ca - cb) < 1e-9 ? 0 : ca / (ca - cb), d = (ax + (bx - ax) * f) * sx + (ay + (by - ay) * f) * sy; if (d > far) far = d; } return far; };
  const L = z1 - z0, mid = (z0 + z1) / 2, pts = [], rs = [], tops = [], DIR = Array.from({ length: 20 }, (_, i) => [Math.sin(((i + 0.13) / 20) * 6.2832), Math.cos(((i + 0.13) / 20) * 6.2832)]); for (let i = 0; i <= 10; i++) { const z = mid + L * (i / 10 - 0.5) * 0.86, r = DIR.map(([x, y]) => out(z, x, y)), m = med(r); rs.push(m); r.forEach((d, j) => { if (d > 0 && d < m * 1.3 + 0.01) pts.push([DIR[j][0] * d, DIR[j][1] * d, z]); }); }
  const r = Math.max(...rs.slice(3, 8)); for (let i = 0; i <= 8; i++) { const z = L * (i / 8 - 0.5) * 0.44; tops.push(Math.max(out(z, 0.02, 1), out(z, -0.03, 1))); } const o = { pts, r, L, z0, z1, seat: Math.min(med(tops), r * 1.5 + 0.09) }; skins.set(w.id, o); return o;
}
/** Everything a type's bays offer: [z0, z1, x0, x1] with roof, as measured by the model. */
export function baysOf(def) { const k = new Kit({ lod: 0 }); def.build(k); return (k.shift(def.cg).bombs ?? []).filter((b) => b.kind !== 'stv' && !b.up); }
/** How far out a drum round a station inside a bay may reach before it touches walls, roof or doors. */
export function roomIn(tri, bays, [x, y, z]) {
  const b = bays.find((q) => z > q[0] && z < q[1] && (q[2] < 0 ? Math.abs(x) < q[3] : x > q[2] && x < q[3])); if (!b) return null; let r = Math.min(b.roof - y, b[2] < 0 ? b[3] - Math.abs(x) : Math.min(x - b[2], b[3] - x));
  const T = tri.filter((t) => t.box[5] > b[0] && t.box[4] < b[1] && t.box[2] < y); const z0 = Math.max(b[0], z - 2.3), z1 = Math.min(b[1], z + 2.3); for (const f of [0.03, 0.25, 0.5, 0.75, 0.97]) for (let dx = -0.9; dx < 0.91; dx += 0.15) { if (x + dx > b[3] || x + dx < (b[2] < 0 ? -b[3] : b[2])) continue; let low = 9; for (const t of T) { const h = through(t, x + dx + 0.003, z0 + (z1 - z0) * f); if (h != null && h < low) low = h; } if (low < y) r = Math.min(r, Math.hypot(dx, y - low) - 0.05); } return r - 0.02;
}
/** How far the inside of a bay sticks out through the back of its aircraft, in metres (0 = nowhere), and where. */
export function pokes(def) {
  const k = new Kit({ lod: 0 }), bay = k.bay.bind(k), add = k.add.bind(k), P = []; let inside = false; k.bay = (...a) => { inside = true; bay(...a); inside = false; }; k.add = (pos, idx, mm, o) => { if (inside && mm?.e !== 8) { if (k.side >= 0) for (let i = 0; i < pos.length; i += 3) P.push([pos[i], pos[i + 1], pos[i + 2]]); return undefined; } return add(pos, idx, mm, o); };
  def.build(k); const b = k.finish(def.cg, { material: m, glass: m, merge: false, ao: false }), v = new THREE.Vector3(), T = []; b.group.updateMatrixWorld(true); b.group.traverse((o) => { if (!o.isMesh) return; const G = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : G.count; for (let i = 0; i < N; i += 3) { const t = []; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(G, I ? I.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); t.push(v.x, v.y, v.z); } t.box = [Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6]), Math.min(t[1], t[4], t[7]), Math.max(t[1], t[4], t[7]), Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8])]; T.push(t); } });
  let worst = 0, at = null; for (const p of P) { const x = p[0], y = p[1] - def.cg[1], z = p[2] - def.cg[2]; let top = -9; for (const t of T) { const h = through(t, x + 0.001, z + 0.001); if (h != null && h > top) top = h; } if (top > -9 && y - top > worst) { worst = y - top; at = p.map((q) => +q.toFixed(2)); } } return { worst, at, n: P.length };
}
