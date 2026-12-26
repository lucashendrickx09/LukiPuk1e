// What the pilot can see: casts rays from the eye and prints where the view is open (.), through glass (o) or blocked (#).
//   node dev/sight.mjs b52h b1b        map of the view, 5 degrees a step
//   node dev/sight.mjs --hit b52h 0 0  what a single ray meets (degrees right, degrees up)
import * as THREE from 'three'; import { Kit } from '../src/aircraft/kit.js';
const args = process.argv.slice(2), one = args[0] === '--hit' ? args.slice(1) : null, ids = one ? [one[0]] : args;
export async function view(id) {
  const def = (await import(`../src/aircraft/types/${id}.js`)).default, k = new Kit({ lod: 0 }); def.build(k); const m = new THREE.MeshBasicMaterial(), b = k.finish(def.cg, { material: m, glass: m, merge: false }), tri = []; b.group.updateMatrixWorld(true);
  const skip = (o) => { for (let q = o; q; q = q.parent) if (/^(pilot|gear|prop|stick)/.test(q.name)) return true; return false; };
  b.group.traverse((o) => { if (!o.isMesh || skip(o)) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count, v = new THREE.Vector3(), g = o.renderOrder === 5; for (let i = 0; i < n; i += 3) { const t = []; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); t.push(v.x, v.y, v.z); } tri.push({ t, g, n: o.parent?.name || o.name }); } });
  const e = b.anchors.eye.map((v, i) => v), near = tri.filter(({ t }) => Math.min(t[2], t[5], t[8]) < e[2] + 0.5);
  const cast = (yaw, pit) => { const D = Math.PI / 180, d = [Math.sin(yaw * D) * Math.cos(pit * D), Math.sin(pit * D), -Math.cos(yaw * D) * Math.cos(pit * D)]; let best = 1e9, hit = null, glass = false; for (const q of near) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = q.t, e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az, px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const f = 1 / det, tx = e[0] - ax, ty = e[1] - ay, tz = e[2] - az, u = (tx * px + ty * py + tz * pz) * f; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * f; if (v < 0 || u + v > 1) continue; const s = (e2x * qx + e2y * qy + e2z * qz) * f; if (s < 0.04) continue; if (q.g) { glass = true; continue; } if (s < best) { best = s; hit = { n: q.n, at: d.map((w, i) => +(e[i] + w * s + def.cg[i]).toFixed(2)), s: +s.toFixed(2) }; } } return { hit, glass }; };
  return { e: e.map((v, i) => v + def.cg[i]), cast };
}
if (process.argv[1].endsWith('dev/sight.mjs')) for (const id of ids) {
  const V = await view(id); if (one) { console.log(id, 'eye', V.e.map((v) => v.toFixed(2)).join(' '), JSON.stringify(V.cast(+one[1], +one[2]))); continue; }
  console.log(`${id}  eye ${V.e.map((v) => v.toFixed(2)).join(' ')}   left 90 to right 90, 5 degrees a step`); for (let p = 40; p >= -30; p -= 5) { let s = ''; for (let y = -90; y <= 90; y += 5) { const r = V.cast(y, p); s += r.hit && r.hit.s < 14 ? '#' : r.glass ? 'o' : '.'; } console.log(String(p).padStart(4), s); }
}
