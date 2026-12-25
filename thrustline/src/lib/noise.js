// Periodic gradient noise and the textures built from it.
import * as THREE from 'three';
import { rng } from './util.js';

const GX = [], GY = []; for (let i = 0; i < 32; i++) { GX.push(Math.cos((i / 32) * Math.PI * 2)); GY.push(Math.sin((i / 32) * Math.PI * 2)); }

/** 2D gradient noise that repeats every P cells. Returns roughly -1..1; d receives the gradient. */
export function makeNoise(seed) {
  const r = rng(seed), p = new Uint8Array(1024), b = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [b[i], b[j]] = [b[j], b[i]]; }
  for (let i = 0; i < 1024; i++) p[i] = b[i & 255];
  const d = [0, 0];
  const n = (x, y, P) => {
    const xf = Math.floor(x), yf = Math.floor(y), fx = x - xf, fy = y - yf;
    let x0 = xf % P; if (x0 < 0) x0 += P; let y0 = yf % P; if (y0 < 0) y0 += P;
    const x1 = x0 + 1 === P ? 0 : x0 + 1, y1 = y0 + 1 === P ? 0 : y0 + 1;
    const a0 = p[(x0 & 255) + 256] , a1 = p[(x1 & 255) + 256];
    const g00 = p[a0 + (y0 & 255)] & 31, g10 = p[a1 + (y0 & 255)] & 31, g01 = p[a0 + (y1 & 255)] & 31, g11 = p[a1 + (y1 & 255)] & 31;
    const v00 = GX[g00] * fx + GY[g00] * fy, v10 = GX[g10] * (fx - 1) + GY[g10] * fy, v01 = GX[g01] * fx + GY[g01] * (fy - 1), v11 = GX[g11] * (fx - 1) + GY[g11] * (fy - 1);
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const du = 30 * fx * fx * (fx * (fx - 2) + 1), dv = 30 * fy * fy * (fy * (fy - 2) + 1);
    const k1 = v10 - v00, k2 = v01 - v00, k3 = v00 - v10 - v01 + v11;
    d[0] = (GX[g00] + u * (GX[g10] - GX[g00]) + v * (GX[g01] - GX[g00]) + u * v * (GX[g00] - GX[g10] - GX[g01] + GX[g11]) + du * (k1 + v * k3)) * 1.45;
    d[1] = (GY[g00] + u * (GY[g10] - GY[g00]) + v * (GY[g01] - GY[g00]) + u * v * (GY[g00] - GY[g10] - GY[g01] + GY[g11]) + dv * (k2 + u * k3)) * 1.45;
    return (v00 + u * k1 + v * k2 + u * v * k3) * 1.45;
  };
  n.d = d;
  return n;
}

/** Tiling RGBA noise used for ground, water, cirrus and smoke. */
export function noiseTexture(size = 256, seed = 11) {
  const n = makeNoise(seed), D = new Uint8Array(size * size * 4), R = rng(seed + 5), pts = [];
  const W = 14; for (let i = 0; i < W * W; i++) pts.push([R(), R()]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4;
    let a = 0, b = 0, c = 0; for (let o = 0, am = 0.5, P = 4; o < 5; o++, am *= 0.5, P *= 2) { a += n(u * P, v * P, P) * am; b += n(u * P + 3.3, v * P + 9.1, P) * am; }
    for (let o = 0, am = 0.6, P = 24; o < 3; o++, am *= 0.5, P *= 2) c += n(u * P, v * P, P) * am;
    let w = 9; const cx = Math.floor(u * W), cy = Math.floor(v * W);
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const gx = (cx + k + W) % W, gy = (cy + j + W) % W, q = pts[gy * W + gx], dx = cx + k + q[0] - u * W, dy = cy + j + q[1] - v * W; w = Math.min(w, dx * dx + dy * dy); }
    D[i] = Math.max(0, Math.min(255, 128 + a * 150)); D[i + 1] = Math.max(0, Math.min(255, 128 + b * 150)); D[i + 2] = Math.max(0, Math.min(255, 128 + c * 130)); D[i + 3] = Math.max(0, 255 - Math.sqrt(w) * 230);
  }
  const t = new THREE.DataTexture(D, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.raw = D;
  return t;
}

/** Tiling Perlin-Worley volume for clouds: R shape, G erosion detail. */
export function cloudVolume(size = 64, seed = 4) {
  const R = rng(seed), D = new Uint8Array(size * size * size * 2), sets = [4, 8, 16].map((c) => ({ c, p: Float32Array.from({ length: c * c * c * 3 }, () => R()) }));
  const lat = new Float32Array(16 * 16 * 16).map(() => R() * 2 - 1);
  const worley = ({ c, p }, u, v, w) => { const x = u * c, y = v * c, z = w * c, ix = x | 0, iy = y | 0, iz = z | 0; let m = 9; for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = (ix + i + c) % c, b = (iy + j + c) % c, e = (iz + k + c) % c, q = (a + c * (b + c * e)) * 3, dx = ix + i + p[q] - x, dy = iy + j + p[q + 1] - y, dz = iz + k + p[q + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); };
  const vn = (u, v, w, P) => { const x = u * P, y = v * P, z = w * P, ix = x | 0, iy = y | 0, iz = z | 0; let a = x - ix, b = y - iy, c = z - iz; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const g = (i, j, k) => lat[((ix + i) % P) + 16 * (((iy + j) % P) + 16 * ((iz + k) % P))]; return (((g(0, 0, 0) * (1 - a) + g(1, 0, 0) * a) * (1 - b) + (g(0, 1, 0) * (1 - a) + g(1, 1, 0) * a) * b) * (1 - c) + ((g(0, 0, 1) * (1 - a) + g(1, 0, 1) * a) * (1 - b) + (g(0, 1, 1) * (1 - a) + g(1, 1, 1) * a) * b) * c); };
  let q = 0;
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, w = z / size, w0 = worley(sets[0], u, v, w), w1 = worley(sets[1], u, v, w), w2 = worley(sets[2], u, v, w);
    const pf = 0.5 + 0.5 * (vn(u, v, w, 4) * 0.6 + vn(u, v, w, 8) * 0.3 + vn(u, v, w, 16) * 0.15), wf = w0 * 0.62 + w1 * 0.26 + w2 * 0.12;
    D[q++] = 255 * Math.min(1, Math.max(0, pf * 0.45 + wf * 0.72)); D[q++] = 255 * Math.min(1, w1 * 0.55 + w2 * 0.5);
  }
  const t = new THREE.Data3DTexture(D, size, size, size); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
