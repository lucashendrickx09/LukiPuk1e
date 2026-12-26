// Draws the bare shape of an aircraft exactly from the side, from above, from the front and from below, without a browser.
//   node dev/ortho.mjs outdir pxPerMetre id [id …] [--gear]     writes <id>.side.ppm, .top.ppm, .front.ppm, .under.ppm and <id>.json with the origin of each picture
// Coordinates are the ones of the type files: z = 0 at the nose, y = 0 at the reference line.
import { writeFile, mkdir } from 'node:fs/promises'; import * as THREE from 'three'; import { Kit } from '../src/aircraft/kit.js';
const args = process.argv.slice(2), gear = args.includes('--gear'), [dir, sc, ...ids] = args.filter((a) => !a.startsWith('--')), S = +sc; await mkdir(dir, { recursive: true });
export async function soup(id, withGear = false) {
  const def = (await import(`../src/aircraft/types/${id}.js`)).default, k = new Kit({ lod: 0 }); def.build(k); const m = new THREE.MeshBasicMaterial(), b = k.finish(def.cg, { material: m, glass: m, merge: false }), hid = new Set(); if (!withGear) b.group.traverse((o) => { for (const n of Object.values(b.nodes)) if (n.gear && o.name === n.name) o.traverse((q) => hid.add(q)); }); b.group.updateMatrixWorld(true);
  const T = [], C = []; b.group.traverse((o) => { if (!o.isMesh || !o.visible || hid.has(o)) return; const P = o.geometry.attributes.position, I = o.geometry.index, v = new THREE.Vector3(), n = I ? I.count : P.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(o.matrixWorld); T.push(v.x + def.cg[0], v.y + def.cg[1], v.z + def.cg[2]); if (i % 3 === 0) C.push(o.renderOrder === 5 ? 1 : 0); } });
  return { T, C, def };
}
if (ids.length) for (const id of ids) {
  const { T, C } = await soup(id, gear), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < T.length; i++) { lo[i % 3] = Math.min(lo[i % 3], T[i]); hi[i % 3] = Math.max(hi[i % 3], T[i]); }
  const views = { side: [2, 1, 0, -1, 1], top: [2, 0, 1, 1, 1], front: [0, 1, 2, -1, -1], under: [2, 0, 1, -1, -1] }, info = { S, lo, hi, views: {} }; // u, v, depth axis, sign of the depth that is nearest, sign for shade
  for (const [name, [u, v, w, ds]] of Object.entries(views)) {
    const pad = 0.5, u0 = lo[u] - pad, v1 = hi[v] + pad, W = Math.ceil((hi[u] - lo[u] + pad * 2) * S), H = Math.ceil((hi[v] - lo[v] + pad * 2) * S), Z = new Float32Array(W * H).fill(-1e9), B = Buffer.alloc(W * H * 3, 255);
    for (let i = 0; i < T.length; i += 9) {
      const p = [0, 3, 6].map((o) => [(T[i + o + u] - u0) * S, (v1 - T[i + o + v]) * S, T[i + o + w] * ds]), [a, b, c] = p, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(area) < 1e-9) continue;
      const e1 = [T[i + 3] - T[i], T[i + 4] - T[i + 1], T[i + 5] - T[i + 2]], e2 = [T[i + 6] - T[i], T[i + 7] - T[i + 1], T[i + 8] - T[i + 2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1, face = Math.abs(n[w] / l), lit = 0.42 + 0.5 * face + 0.16 * (n[v] / l) * Math.sign(n[w] * ds || 1), g = C[i / 9], col = g ? [70 + 60 * lit, 110 + 70 * lit, 150 + 80 * lit] : [250 * lit, 250 * lit, 246 * lit];
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, wa = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, wb = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, wc = 1 - wa - wb; if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue; const z = wa * a[2] + wb * b[2] + wc * c[2], q = y * W + x; if (z <= Z[q]) continue; Z[q] = z; for (let k = 0; k < 3; k++) B[q * 3 + k] = Math.max(0, Math.min(250, col[k])); }
    }
    await writeFile(`${dir}/${id}.${name}.ppm`, Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), B])); info.views[name] = { u0, v1, W, H };
  }
  await writeFile(`${dir}/${id}.json`, JSON.stringify(info)); console.log(id.padEnd(14), 'z', lo[2].toFixed(2), hi[2].toFixed(2), ' x', lo[0].toFixed(2), hi[0].toFixed(2), ' y', lo[1].toFixed(2), hi[1].toFixed(2));
}
