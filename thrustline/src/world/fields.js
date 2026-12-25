// Heavy per-map computation. Runs in Web Workers when it can.
import { MAPS, SIZE, tools } from './maps.js';

/** Rows y0..y1 of the N x N height grid, plus noise fields at half resolution. */
export function computeRows(id, N, y0, y1) {
  const m = MAPS[id], T = tools(m.seed), W = N, h = new Float32Array(W * (y1 - y0)), H = N >> 1, r0 = Math.ceil(y0 / 2), r1 = Math.ceil(y1 / 2), f = new Float32Array(H * (r1 - r0) * 5), s = SIZE / N;
  for (let j = y0; j < y1; j++) { const z = j * s - SIZE / 2; for (let i = 0; i < W; i++) h[(j - y0) * W + i] = m.height(i * s - SIZE / 2, z, T); }
  for (let j = r0; j < r1; j++) { const z = j * s * 2 - SIZE / 2; for (let i = 0; i < H; i++) { const x = i * s * 2 - SIZE / 2, k = ((j - r0) * H + i) * 5; f[k] = m.river(x, z, T); f[k + 1] = T.fbm(x, z, 13, 2, 61, 0.35); f[k + 2] = T.fbm(x, z, 11, 2, 77, 0.35); f[k + 3] = T.fbm(x, z, 26, 4, 83, 0.55); f[k + 4] = T.fbm(x, z, 12, 3, 97, 0.5); } }
  return { y0, y1, h, f };
}

if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (e) => { const { id, N, y0, y1 } = e.data, r = computeRows(id, N, y0, y1); self.postMessage(r, [r.h.buffer, r.f.buffer]); };
}
