// Ground: builds the height and land-use textures for a map, then draws them
// with a geometry clipmap. The same data answers collision queries.
import * as THREE from 'three';
import { MAPS, SIZE } from './maps.js';
import { computeRows } from './fields.js';
import { AIR, AIR_GLSL } from './atmo.js';
import { SHADE, SHADE_GLSL } from './shade.js';
import { clamp, lerp, nextFrame, rng, smooth } from '../lib/util.js';
import workerSrc from 'worker:fields';

const N = 2048, H = N / 2, TX = SIZE / N;

async function generate(id, onProgress) {
  const h = new Float32Array(N * N), f = new Float32Array(H * H * 5), bands = 32, rows = N / bands; let done = 0;
  const put = (r) => { h.set(r.h, r.y0 * N); f.set(r.f, Math.ceil(r.y0 / 2) * H * 5); done++; onProgress?.(done / bands); };
  const jobs = Array.from({ length: bands }, (_, i) => [i * rows, (i + 1) * rows]);
  let url = null, ws = [];
  try {
    url = URL.createObjectURL(new Blob([workerSrc], { type: 'text/javascript' }));
    const n = clamp((navigator.hardwareConcurrency || 4) - 1, 1, 6);
    await new Promise((res, rej) => {
      let left = jobs.length; const t = setTimeout(() => rej(new Error('worker timeout')), 45000);
      for (let i = 0; i < n; i++) {
        const w = new Worker(url); ws.push(w);
        const next = () => { const j = jobs.shift(); if (j) { w.job = j; w.postMessage({ id, N, y0: j[0], y1: j[1] }); } else w.job = null; };
        w.onmessage = (e) => { w.job = null; put(e.data); if (--left === 0) { clearTimeout(t); res(); } else next(); };
        w.onerror = (e) => { if (w.job) jobs.push(w.job); clearTimeout(t); rej(e); };
        next();
      }
    });
  } catch { // no workers here: do it on this thread, a slice at a time
    for (const w of ws) { if (w.job) jobs.push(w.job); w.terminate(); } ws = [];
    const seen = new Set(); for (const j of jobs) { if (seen.has(j[0])) continue; seen.add(j[0]); put(computeRows(id, N, j[0], j[1])); await nextFrame(); }
  }
  for (const w of ws) w.terminate(); if (url) URL.revokeObjectURL(url);
  return { h, f };
}

const cache = new Map();

/** Lets rock slide where neighbouring heights, 64 m apart, differ by more than a cliff can. */
function talus(h, max = 105) {
  const M = N - 1; for (let n = 0; n < 4; n++) for (let j = 0; j < N; j++) { const r = j * N, u = ((j - 1) & M) * N, d = ((j + 1) & M) * N; for (let i = 0; i < N; i++) { const c = h[r + i], a = h[r + ((i - 1) & M)], b = h[r + ((i + 1) & M)], e = h[u + i], f = h[d + i]; if (c - a > max || a - c > max || c - b > max || b - c > max || c - e > max || e - c > max || c - f > max || f - c > max) h[r + i] = c + ((a + b + e + f) / 4 - c) * 0.6; } }
}

// How much light a wood of real trees sends back compared with the painted one, measured from all sides for each kind of tree: [height of the sun, light in general,
// how much more with the sun behind the viewer], then the light in the shade. By day the gaps between its crowns are darker as well. The painted wood follows it, so one passes into the other without a rim.
const CANOPY = { broad: [1.01, [0.096, 1.12, 0.8], [0.276, 0.634, 0.526], [0.743, 0.384, 0.356]], conifer: [0.87, [0.096, 0.952, 0.993], [0.276, 0.586, 0.783], [0.743, 0.253, 0.487]], palm: [1.03, [0.5, 0.82, 0.03]], scrub: [0.94, [0.5, 0.89, 0.05]] };
function canopy(kind, y) { const [am, ...T] = CANOPY[kind] ?? CANOPY.broad; let i = 0; while (i < T.length - 2 && y > T[i + 1][0]) i++; const a = T[i], b = T[i + 1] ?? a, k = b === a ? 0 : clamp((y - a[0]) / (b[0] - a[0])); return new THREE.Vector4(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, am, T.length > 1 ? clamp((y - 0.1) / 0.6) * 4.6 : 0); }

export class Terrain {
  constructor(id) { this.id = id; this.map = MAPS[id]; this.group = new THREE.Group(); }

  async build(noise, onProgress) {
    this.noise = noise;
    let g = cache.get(id0(this.id)); if (!g) { g = await generate(this.id, onProgress); cache.clear(); cache.set(id0(this.id), g); }
    this.h = g.h.slice(); this.f = g.f; talus(this.h, this.map.cliff); await nextFrame();
    this.dist(); this.shape(); await nextFrame();
    this.land(); await nextFrame();
    return this;
  }

  // ---- queries -------------------------------------------------------------
  raw(i, j) { return this.h[(j & (N - 1)) * N + (i & (N - 1))]; }
  /** Smooth height without fine detail. */
  base(x, z) {
    const gx = (x / SIZE + 0.5) * N, gz = (z / SIZE + 0.5) * N, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
    const w = (t) => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t], a = w(u), b = w(v); let s = 0;
    for (let q = 0; q < 4; q++) { let r = 0; for (let p = 0; p < 4; p++) r += this.raw(i + p - 1, j + q - 1) * a[p]; s += r * b[q]; }
    return s;
  }
  tile(u, v) { const D = this.noise.raw, x = u * 256 - 0.5, y = v * 256 - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, g = (p, q) => D[(((q & 255) << 8) + (p & 255)) * 4] / 255; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; }
  sampleL(x, z, c) { const D = this.L, gx = (x / SIZE + 0.5) * H, gz = (z / SIZE + 0.5) * H, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, g = (p, q) => D[(((q & (H - 1)) * H) + (p & (H - 1))) * 4 + c] / 255; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; }
  /** Ground height, exactly as drawn near the camera. */
  height(x, z) { const b = this.base(x, z), r = this.sampleL(x, z, 2) * 9; return b + ((this.tile(x / 2048, z / 2048) - 0.5) * 2 + (this.tile(x / 512 + 0.37, z / 512 + 0.37) - 0.5) * 0.5) * r; }
  /** Surface an aircraft would hit: ground or sea. */
  surface(x, z) { return Math.max(0, this.height(x, z)); }
  water(x, z) { return this.base(x, z) < 0; }
  normal(x, z, out) { const e = 12, a = this.height(x + e, z) - this.height(x - e, z), b = this.height(x, z + e) - this.height(x, z - e); return out.set(-a, 2 * e, -b).normalize(); }
  /** True if the ground blocks the line between two points. */
  blocked(a, b) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, n = Math.min(48, Math.ceil(Math.hypot(dx, dz) / 260)); for (let i = 1; i < n; i++) { const t = i / n, y = a.y + dy * t; if (y < 2600 && this.base(a.x + dx * t, a.z + dz * t) > y) return true; } return false; }

  // ---- shaping --------------------------------------------------------------
  /** Turns the river and road noise into signed distances in metres. */
  dist() {
    const f = this.f, D = (this.D = new Float32Array(H * H * 4)), s = TX * 4, ix = (i, j) => ((j & (H - 1)) * H + (i & (H - 1))) * 5;
    for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) { const k = ix(i, j), a = ix(i + 1, j), b = ix(i - 1, j), c = ix(i, j + 1), e = ix(i, j - 1), o = (j * H + i) * 4; for (let q = 0; q < 3; q++) { const gx = (f[a + q] - f[b + q]) / s, gz = (f[c + q] - f[e + q]) / s; D[o + q] = clamp(f[k + q] / Math.max(2e-5, Math.hypot(gx, gz)), -1500, 1500); } }
  }
  sampleD(x, z, c) { const D = this.D, gx = (x / SIZE + 0.5) * H, gz = (z / SIZE + 0.5) * H, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, g = (p, q) => D[(((q & (H - 1)) * H) + (p & (H - 1))) * 4 + c]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; }

  flatten(x, z, r0, r1, y) {
    const c = [(x / SIZE + 0.5) * N, (z / SIZE + 0.5) * N], R = Math.ceil(r1 / TX);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const gi = Math.round(c[0]) + i, gj = Math.round(c[1]) + j, d = Math.hypot(gi - c[0], gj - c[1]) * TX; if (d > r1) continue; const k = (gj & (N - 1)) * N + (gi & (N - 1)); this.h[k] = lerp(y, this.h[k], smooth(r0, r1, d)); }
  }

  shape() {
    const m = this.map;
    // rivers cut their beds through low ground
    this.rw = new Float32Array(H * H);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, h0 = this.h[k]; if (h0 < 0 || h0 > m.riverMax + 60) continue;
      const u = i / 2, v = j / 2, a = u | 0, b = v | 0, fu = u - a, fv = v - b, g = (p, q) => this.D[((q & (H - 1)) * H + (p & (H - 1))) * 4];
      const d = Math.abs((g(a, b) * (1 - fu) + g(a + 1, b) * fu) * (1 - fv) + (g(a, b + 1) * (1 - fu) + g(a + 1, b + 1) * fu) * fv), low = 1 - smooth(m.riverMax * 0.6, m.riverMax, h0);
      if (d < 620) this.h[k] = h0 - (1 - smooth(60, 620, d)) * low * Math.min(h0 * 0.55, m.dryRiver ? 9 : 26);
    }
    // airfields
    this.bases = m.bases.map((b, i) => { let y = 0, c = 0; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { y += Math.max(6, this.base(b.x + p * 700, b.z + q * 700)); c++; } y = clamp(y / c, 9, m.baseMax ?? 420); this.flatten(b.x, b.z, 2300, 5200, y); return { x: b.x, z: b.z, y, heading: b.h, side: i }; });
    this.pickTowns();
    this.mips = [this.h]; for (let l = 1, w = N; l < 7; l++) { const p = this.mips[l - 1], q = w >> 1, o = new Float32Array(q * q); for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) o[j * q + i] = p[j * 2 * w + i * 2]; this.mips.push(o); w = q; }
  }

  pickTowns() {
    const r = rng(this.map.seed * 7 + 1), out = (this.towns = []), m = this.map;
    for (let t = 0; t < 2600 && out.length < 16; t++) {
      const x = r.range(-36000, 36000), z = r.range(-36000, 36000), y = this.base(x, z);
      if (y < 7 || y > (m.townMax ?? Math.min(m.snow * 0.5, 420))) continue;
      const sl = Math.max(Math.abs(this.base(x + 420, z) - y), Math.abs(this.base(x - 420, z) - y), Math.abs(this.base(x, z + 420) - y), Math.abs(this.base(x, z - 420) - y)); if (sl > 46) continue;
      if (Math.min(Math.abs(this.sampleD(x, z, 1)), Math.abs(this.sampleD(x, z, 2))) > 260) continue;
      if (this.bases.some((b) => Math.hypot(b.x - x, b.z - z) < 6200) || out.some((b) => Math.hypot(b.x - x, b.z - z) < 5200)) continue;
      const R = r.range(420, 1050); out.push({ x, z, y, r: R, a: r() * 3.14, seed: (r() * 1e9) | 0 }); this.flatten(x, z, R * 0.9, R * 1.9, y);
    }
  }

  land() {
    const m = this.map, L = (this.L = new Uint8Array(H * H * 4)), nor = (this.nrm = new Uint8Array(N * N * 4)), f = this.f, h = this.h;
    for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) {
      const o = j * H + i, k = o * 4, x = i * TX * 2 - SIZE / 2, z = j * TX * 2 - SIZE / 2, y = this.raw(i * 2, j * 2);
      const sx = (this.raw(i * 2 + 2, j * 2) - this.raw(i * 2 - 2, j * 2)) / (4 * TX), sz = (this.raw(i * 2, j * 2 + 2) - this.raw(i * 2, j * 2 - 2)) / (4 * TX), sl = Math.hypot(sx, sz);
      let town = 0; for (const t of this.towns) { const d = Math.hypot(x - t.x, z - t.z); if (d < t.r * 1.3) town = Math.max(town, 1 - smooth(t.r * 0.72, t.r * 1.15, d + f[o * 5 + 3] * 260)); }
      let air = 0; for (const b of this.bases) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) + Math.abs(dz) > 5200) continue; const c = Math.cos(b.heading), s = Math.sin(b.heading), u = dx * c + dz * s, v = -dx * s + dz * c, w = f[o * 5 + 3] * 420, d = Math.max(Math.abs(u - 260) - 760, (Math.abs(v) - 2050) * 0.8) + w; air = Math.max(air, 1 - smooth(-60, 240, d)); }
      const flat = 1 - smooth(0.05, 0.17, sl);
      L[k] = 255 * (m.fires ? this.green(x, z) : 1) * clamp(flat * m.farm * smooth(-0.12, 0.1, f[o * 5 + 4]) * smooth(5, 14, y) * (m.baseMax ? 1 : 1 - smooth(300, 560, y)) * (1 - air) * (1 - town));
      L[k + 1] = 255 * town; L[k + 2] = 255 * clamp((0.05 + smooth(0.1, 0.55, sl) * 0.95) * (1 - air) * (1 - town)); L[k + 3] = 255 * air;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4, gx = (h[j * N + ((i + 1) & (N - 1))] - h[j * N + ((i - 1) & (N - 1))]) / (2 * TX), gz = (h[((j + 1) & (N - 1)) * N + i] - h[((j - 1) & (N - 1)) * N + i]) / (2 * TX), l = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      nor[k] = 127.5 - gx * l * 127.5; nor[k + 1] = 127.5 - gz * l * 127.5; nor[k + 2] = 255;
      const y = h[j * N + i], o = (((j >> 1) * H + (i >> 1)) * 5), lo = (o / 5) * 4, w = f[o + 3], sl = Math.hypot(gx, gz);
      const tl = m.snow * 0.92 + w * 160;
      nor[k + 3] = 255 * clamp(smooth(0.18 - m.wood * 0.55, 0.32 - m.wood * 0.5, w) * (1 - smooth(tl - 120, tl, y)) * smooth(3, 9, y) * (1 - smooth(0.62, 0.95, sl)) * (1 - L[lo] / 255 * 0.93) * (1 - L[lo + 1] / 255) * (1 - smooth(0.05, 0.4, L[lo + 3] / 255)));
      if (m.fires && nor[k + 3]) nor[k + 3] *= this.green(i * TX - SIZE / 2, j * TX - SIZE / 2, w);
    }
  }

  /** Bakes which slopes the sun reaches, for the chosen time of day. */
  shade(dir) {
    const W = H, st = TX * 2, y = (i, j) => this.h[((j * 2) & (N - 1)) * N + ((i * 2) & (N - 1))], hl = Math.hypot(dir.x, dir.z) || 1e-3, ux = dir.x / hl, uz = dir.z / hl, tan = Math.max(0.02, dir.y) / hl, out = new Uint8Array(W * W).fill(255);
    if (tan < 1.6) for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const y0 = Math.max(0, y(i, j)) + 6; let v = 1; for (let s = 1, d = 1.2; s < 26; s++, d *= 1.17) { const r = d * st, hy = y0 + r * tan; if (hy > 2600) break; const q = y(Math.round(i + ux * d), Math.round(j + uz * d)) - hy; if (q > 0) { v = Math.min(v, 1 - clamp(q / (r * 0.045))); if (v <= 0) break; } } out[j * W + i] = v * 255; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = i >> 1, b = j >> 1, a1 = (a + (i & 1)) & (W - 1), b1 = (b + (j & 1)) & (W - 1); this.nrm[(j * N + i) * 4 + 2] = (out[b * W + a] + out[b * W + a1] + out[b1 * W + a] + out[b1 * W + a1]) >> 2; }
    if (this.tN) this.tN.needsUpdate = true;
  }

  /** What still grows this near to a volcano: 0 on bare ash, 1 further down. */
  green(x, z, w = 0) { let g = 1; for (const F of this.map.fires) { const d = Math.hypot(x - F[0], z - F[1]) / F[4]; if (d < 15) g = Math.min(g, smooth(8, 11.5, d + w * 5)); } return g; }
  /** Fells the trees around a ground site so it can be seen; uncut() brings every wood back for the next battle. */
  cut(x, z, r) { const c = [(x / SIZE + 0.5) * N, (z / SIZE + 0.5) * N], R = Math.ceil((r * 1.5) / TX); this.felled ??= new Map(); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const a = Math.round(c[0]) + i, b = Math.round(c[1]) + j, d = Math.hypot(a - c[0], b - c[1]) * TX, k = ((b & (N - 1)) * N + (a & (N - 1))) * 4 + 3; if (d > r * 1.5) continue; if (!this.felled.has(k)) this.felled.set(k, this.nrm[k]); this.nrm[k] = Math.min(this.nrm[k], 255 * smooth(r, r * 1.5, d)); } if (this.tN) this.tN.needsUpdate = true; }
  uncut() { if (!this.felled?.size) return; for (const [k, v] of this.felled) this.nrm[k] = v; this.felled.clear(); if (this.tN) this.tN.needsUpdate = true; }

  // ---- drawing ----------------------------------------------------------------
  createMesh(q, atmo, clouds, fine) {
    const tex = (d, w, fmt, type, linear, mip) => { const t = new THREE.DataTexture(d, w, w, fmt, type); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = linear ? (mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter) : THREE.NearestFilter; t.generateMipmaps = !!mip; t.anisotropy = mip ? 8 : 1; t.needsUpdate = true; return t; };
    this.tH = this.mips.map((m, l) => tex(m, N >> l, THREE.RedFormat, THREE.FloatType));
    this.tN = tex(this.nrm, N, THREE.RGBAFormat, THREE.UnsignedByteType, true, true); this.tL = tex(this.L, H, THREE.RGBAFormat, THREE.UnsignedByteType, true, true);
    const hd = new Uint16Array(H * H * 4); for (let i = 0; i < hd.length; i++) hd[i] = THREE.MathUtils ? toHalf(this.D[i]) : 0; this.tD = tex(hd, H, THREE.RGBAFormat, THREE.HalfFloatType, true);
    const P = this.map.pal, col = (k) => ({ value: new THREE.Color(...P[k]) });
    this.u = { ...AIR, tN: { value: this.tN }, tL: { value: this.tL }, tD: { value: this.tD }, tNz: { value: this.noise }, tAmb: { value: atmo.tA.texture }, sunG: { value: atmo.sunGround }, time: { value: 0 }, snow: { value: this.map.snow }, dryR: { value: this.map.dryRiver ? 1 : 0 }, ...SHADE, rivMax: { value: this.map.riverMax }, night: { value: atmo.moon ? 1 : 0 },
      gA: col('grassA'), gB: col('grassB'), dry: col('dry'), wood: col('forest'), rA: col('rockA'), rB: col('rockB'), snd: col('sand'), soil: col('soil'), deep: col('deep'), shal: col('shallow'), c1: col('cropA'), c2: col('cropB'), c3: col('cropC'), tSh: { value: null }, shM: { value: atmo.sun.shadow.matrix }, shOn: { value: 0 }, ...clouds.shadowU, nearTrees: { value: 0 }, cnp: { value: canopy(this.map.tree, atmo.dir.y) }, tGr: { value: fine }, bs: { value: this.bases.map((b) => new THREE.Vector4(b.x, b.z, Math.cos(b.heading), Math.sin(b.heading))) }, bn: { value: this.bases.map((b) => { const k = Math.round((((b.heading * 180) / Math.PI + 360) % 360) / 10) || 36, o = ((k + 17) % 36) + 1; return new THREE.Vector4(Math.floor(k / 10), k % 10, Math.floor(o / 10), o % 10); }) },
      fir: { value: (this.map.fires ?? []).map(([x, z, , , c, on]) => new THREE.Vector4(x, z, c, on)) }, fiE: { value: Math.pow(0.31 / atmo.exposure, 0.86) } };
    const G = q.grid, mk = (hole) => { const parts = [[], [], [], []], v = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) v.push(i - G / 2, 0, j - G / 2); const hs = G / 4 - 1; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = i - G / 2, z = j - G / 2; if (hole && x >= -hs && x < hs && z >= -hs && z < hs) continue; const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; const p = parts[(x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0)]; (i + j) & 1 ? p.push(a, c, b, b, c, d) : p.push(a, c, d, a, d, b); } const pos = new THREE.BufferAttribute(new Float32Array(v), 3); return parts.map((p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setIndex(p); return g; }); };
    const full = mk(false), ring = mk(true); this.levels = []; const LV = 10 + (G < 96 ? 1 : 0);
    for (let l = 0; l < LV; l++) {
      const lod = Math.max(0, l - 3 + (G < 96 ? 0 : 0)), near = l < 3, u = { ...this.u, org: { value: new THREE.Vector2() }, sp: { value: 8 * 2 ** l }, hf: { value: G / 2 }, tHa: { value: this.tH[Math.min(6, lod)] }, tHb: { value: this.tH[Math.min(6, near ? 0 : lod + 1)] }, szA: { value: N >> Math.min(6, lod) }, szB: { value: N >> Math.min(6, near ? 0 : lod + 1) } };
      const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, defines: { ...(near ? { NEAR: 1 } : {}), ...(q.shade ? { SHADES: 1 } : {}), ...(fine ? { FINE: 1 } : {}), ...(this.map.ice ? { ICE: 1 } : {}), ...(this.map.strata ? { STRATA: 1 } : {}), ...(this.map.karst ? { KARST: 1 } : {}), ...(this.map.fires ? { FIRES: this.map.fires.length } : {}) } });
      const meshes = (l ? ring : full).map((g, i) => { const me = new THREE.Mesh(g, mat); me.frustumCulled = false; me.userData.q = i; me.renderOrder = -5 + l * 0.1; this.group.add(me); return me; });
      this.levels.push({ u, s: 8 * 2 ** l, meshes });
    }
    this.G = G; return this.group;
  }

  update(cam, frustum, time, atmo) {
    this.u.time.value = time; const b = _b, G = this.G; const sm = atmo.sun.shadow.map; this.u.tSh.value = sm?.depthTexture ?? null; this.u.shOn.value = sm ? 1 : 0;
    for (const L of this.levels) {
      const s = L.s, k = s * 2, ox = Math.round(cam.x / k) * k, oz = Math.round(cam.z / k) * k; L.u.org.value.set(ox, oz); const e = (G / 2) * s;
      for (const m of L.meshes) { const q = m.userData.q, x0 = q & 1 ? 0 : -e, z0 = q & 2 ? 0 : -e; b.min.set(ox + x0, -9000, oz + z0); b.max.set(ox + x0 + e, 2700, oz + z0 + e); m.visible = frustum.intersectsBox(b); }
    }
  }
  dispose() { for (const t of [...(this.tH ?? []), this.tN, this.tL, this.tD]) t?.dispose(); for (const l of this.levels ?? []) { l.meshes[0].material.dispose(); for (const m of l.meshes) m.geometry.dispose(); } }
}
const _b = new THREE.Box3(), id0 = (s) => s;
const fv = new Float32Array(1), iv = new Int32Array(fv.buffer);
function toHalf(v) { fv[0] = v; const x = iv[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112, m = x & 0x7fffff; if (e <= 0) return s; if (e >= 31) return s | 0x7bff; return s | (e << 10) | (m >> 13); }

/** Shared by anything that needs to stand on the ground (trees use it too). */
export const GROUND_GLSL = `
uniform highp sampler2D tHa; uniform sampler2D tL,tNz; uniform int szA;
float hF(highp sampler2D t,ivec2 i,int s){ return texelFetch(t,i&(s-1),0).r; }
vec4 crW(float t){ return vec4(((-.5*t+1.)*t-.5)*t,(1.5*t-2.5)*t*t+1.,((-1.5*t+2.)*t+.5)*t,(.5*t-.5)*t*t); }
float hCR(vec2 p){ vec2 g=(p/${SIZE}.+.5)*float(szA),f=fract(g); ivec2 i=ivec2(floor(g)); vec4 a=crW(f.x),b=crW(f.y); float s=0.; for(int y=0;y<4;y++){ float r=0.; for(int x=0;x<4;x++) r+=hF(tHa,i+ivec2(x-1,y-1),szA)*a[x]; s+=r*b[y]; } return s; }
float hBi(highp sampler2D t,vec2 p,int s){ vec2 g=(p/${SIZE}.+.5)*float(s),f=fract(g); ivec2 i=ivec2(floor(g)); return mix(mix(hF(t,i,s),hF(t,i+ivec2(1,0),s),f.x),mix(hF(t,i+ivec2(0,1),s),hF(t,i+ivec2(1,1),s),f.x),f.y); }
float hDet(vec2 p){ float r=texture2DLodEXT(tL,p/${SIZE}.+.5+.5/${H}.,0.).b*9.; return ((texture2DLodEXT(tNz,p/2048.,0.).r-.5)*2.+(texture2DLodEXT(tNz,p/512.+.37,0.).r-.5)*.5)*r; }
`.replaceAll('texture2DLodEXT', 'textureLod');

const VERT = `
uniform vec2 org; uniform float sp,hf; uniform highp sampler2D tHb; uniform int szB; uniform sampler2D tAmb;
varying vec3 vR; varying vec2 vXZ; varying float vH; 
${GROUND_GLSL}
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
 vec2 g=position.xz; float al=clamp((max(abs(g.x),abs(g.y))/hf-.68)/.24,0.,1.); vec2 p=org+g*sp-mod(g,2.)*sp*al; float h;
#ifdef NEAR
 h=hCR(p); float dc=distance(vec3(p.x,h,p.y),cameraPosition); float fd=1.-smoothstep(700.,1500.,dc); if(fd>0.) h+=hDet(p)*fd;
#else
 h=mix(hBi(tHa,p,szA),hBi(tHb,p,szB),al);
#endif
 vH=h; vXZ=p; vec3 w=vec3(p.x,max(h,0.),p.y); vR=w-cameraPosition; float d2=dot(vR.xz,vR.xz); vR.y-=d2/12742000.;
 gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.);
 #include <logdepthbuf_vertex>
}`;

const FRAG = `
varying vec3 vR; varying vec2 vXZ; varying float vH;
uniform sampler2D tN,tL,tD,tNz,tAmb; uniform vec3 sunG; uniform float time,snow,dryR,rivMax,shOn,night,nearTrees; uniform vec4 cnp; uniform vec3 gA,gB,dry,wood,rA,rB,snd,soil,deep,shal,c1,c2,c3; uniform highp sampler2DShadow tSh; uniform mat4 shM;
uniform sampler2D tCov; uniform vec4 cvA; uniform vec3 cvB; uniform vec4 bs[2],bn[2];
${AIR_GLSL}
float boxAA(vec2 p,vec2 c,vec2 h,vec2 a){ vec2 q=(h-abs(p-c))/a+.5; vec2 k=clamp(q,0.,1.)*min(vec2(1.),h*2./a); return k.x*k.y; }
float seg7(vec2 p,float n,vec2 a){ // runway numerals from seven strokes, 6 m wide and 12 m tall
 int m=n<.5?63:n<1.5?6:n<2.5?91:n<3.5?79:n<4.5?102:n<5.5?109:n<6.5?125:n<7.5?7:n<8.5?127:111; float r=0.; vec2 hw=vec2(2.6,.55), vw=vec2(.55,2.9);
 if((m&1)>0) r=max(r,boxAA(p,vec2(0.,5.6),hw,a)); if((m&2)>0) r=max(r,boxAA(p,vec2(2.2,2.9),vw,a)); if((m&4)>0) r=max(r,boxAA(p,vec2(2.2,-2.9),vw,a)); if((m&8)>0) r=max(r,boxAA(p,vec2(0.,-5.6),hw,a)); if((m&16)>0) r=max(r,boxAA(p,vec2(-2.2,-2.9),vw,a)); if((m&32)>0) r=max(r,boxAA(p,vec2(-2.2,2.9),vw,a)); if((m&64)>0) r=max(r,boxAA(p,vec2(0.,0.),hw,a)); return r; }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
${SHADE_GLSL}
#ifdef FINE
uniform highp sampler2DArray tGr;
vec4 one(float l,vec2 u,vec2 a,vec2 b,float k){ return textureGrad(tGr,vec3(u*k,l),a*k,b*k); }
// a material read twice, the second time turned and larger, so the eye finds no repeat. Returns tone, slope and height.
vec4 two(float l,vec2 u,vec2 a,vec2 b,float k){ const mat2 R=mat2(.7986,.6018,-.6018,.7986); vec4 x=one(l,u,a,b,k), y=one(l,R*u+17.,R*a,R*b,k*.387); return vec4(x.r*.62+y.r*.38,(x.gb-.5)*1.5+((y.gb-.5)*R)*1.2,x.a*.6+y.a*.4); }
// rock wrapped round the slope from three sides: adds m parts of tone and height to a, and of slope to s
void crag(vec2 p,float h,vec3 w,vec2 gx,vec2 gy,vec2 gh,float k,float m,inout vec2 a,inout vec3 s){
 if(w.x>.04){ vec4 q=two(1.,vec2(p.y,h),vec2(gx.y,gh.x),vec2(gy.y,gh.y),k); a+=q.xw*w.x*m; s+=vec3(0.,q.z,q.y)*w.x*m; }
 if(w.y>.04){ vec4 q=two(1.,p,gx,gy,k); a+=q.xw*w.y*m; s+=vec3(q.y,0.,q.z)*w.y*m; }
 if(w.z>.04){ vec4 q=two(1.,vec2(p.x,h),vec2(gx.x,gh.x),vec2(gy.x,gh.y),k); a+=q.xw*w.z*m; s+=vec3(q.y,q.z,0.)*w.z*m; } }
#endif
#ifdef ICE
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
// a pavement of cells: distance to the nearest joint, and a number for the cell
vec2 plate(vec2 x){ vec2 n=floor(x),f=fract(x),mg=vec2(0.),mr=vec2(0.); float md=9.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),r=g+h22(n+g)-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } }
 float e=9.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=mg+vec2(i,j),r=g+h22(n+g)-f; if(dot(mr-r,mr-r)>1e-5) e=min(e,dot(.5*(mr+r),normalize(r-mr))); } return vec2(e,h12(n+mg+3.7)); }
#endif
#ifdef FIRES
uniform vec4 fir[FIRES]; uniform float fiE;
#endif
vec3 crop(float h,vec3 a,vec3 b,vec3 c,vec3 s){ return h<.27?a:h<.52?b:h<.72?c:h<.86?s:mix(a,b,.5)*1.15; }
void main(){
 vec2 p=vXZ; float d=length(vR); vec3 v=vR/d; vec2 uv=p/${SIZE}.+.5; float fp=d*.0016+.02; // rough pixel footprint in metres
 vec4 nm=texture2D(tN,uv+.5/${N}.); vec2 q=nm.rg*2.-1.; vec3 n=normalize(vec3(q.x,sqrt(max(.04,1.-dot(q,q))),q.y));
 vec4 ld=texture2D(tL,uv+.5/${H}.); vec4 rd=texture2D(tD,uv+.5/${H}.);
 vec4 na=texture2D(tNz,p/7300.), nb=texture2D(tNz,p/1130.+na.rg*.06), nc=texture2D(tNz,p/163.), ne=texture2D(tNz,p/21.);
 vec2 gx=dFdx(p), gy=dFdy(p); vec2 gh=vec2(dFdx(vH),dFdy(vH)); float slope=1.-n.y, near=smoothstep(5200.,300.,d), fine=smoothstep(420.,30.,d), h=vH;
 float cs=1.; { vec2 sp=p+tlSun.xz/max(tlSun.y,.08)*(cvB.x-max(h,0.)); float c=texture2D(tCov,sp*cvA.x+cvA.zw).r; c=smoothstep(cvB.y,cvB.y+.2,c); cs=1.-c*cvB.z; }
 float vis=nm.b*cs;
 if(shOn>.5&&d<900.){ vec4 sc=shM*vec4(cameraPosition+vR,1.); if(all(greaterThan(sc.xy,vec2(.002)))&&all(lessThan(sc.xy,vec2(.998)))&&sc.z<1.){ vec2 px=.8/vec2(textureSize(tSh,0)), qx=vec2(px.x,-px.y)*.45; float z=sc.z-.00003; vis*=.25*(texture(tSh,vec3(sc.xy+px,z))+texture(tSh,vec3(sc.xy-px,z))+texture(tSh,vec3(sc.xy+qx*2.2,z))+texture(tSh,vec3(sc.xy-qx*2.2,z))); } }
#ifdef SHADES
 vis*=1.-tlShade(p);
#endif
 vec3 amb=texture2D(tAmb,vec2(.25,.5)).rgb;
 float rw=mix(48.,112.,na.a)*(1.-dryR*.35), rv=abs(rd.r)+(nc.r-.5)*14.; float riv=(1.-smoothstep(rw-3.,rw+3.+fp,rv))*(1.-smoothstep(rivMax*.45,rivMax*.7,h))*step(0.,h)*(1.-ld.a);
 bool sea=h<0.; vec3 col; vec3 nLight=vec3(0.);
 if(sea||(riv>.5&&dryR<.5)){
  float dep=sea?-h:3.5*(1.-rv/rw)+.4; vec2 t1=vec2(time*.021,time*.013); vec3 w1=texture2D(tNz,p/61.+t1).rgb-.5, w2=texture2D(tNz,p.yx/23.-t1*1.7).rgb-.5, w3=texture2D(tNz,p/410.-t1*.3).rgb-.5;
  float am=mix(.028,.34,smoothstep(6000.,150.,d))*(sea?1.:.4); vec2 ws=(w1.rg*.6+w2.rg*.5*near+w3.rg*.7)*am; float crest=0.;
#ifdef FINE
   { // the wind waves at three sizes, each read at two angles and swapped by a slow noise, so no line of repeats can form
    vec2 wd=vec2(time*1.9,time*.5); const mat2 A=mat2(.970,.242,-.242,.970),B=mat2(.940,-.342,.342,.940),C=mat2(.829,.559,-.559,.829); float m1=smoothstep(.40,.60,nc.r*.6+nb.g*.4), m2=smoothstep(.42,.58,nb.b*.65+na.a*.35), f1=1./(1.+d*d/1.2e7);
    vec4 a=mix(one(4.,A*p-wd*1.6,A*gx,A*gy,1./72.),one(4.,B*p-wd*1.45,B*gx,B*gy,1./59.),m1), b=one(4.,C*p-wd*.9,C*gx,C*gy,1./17.), c=mix(one(4.,B*p-wd*3.4,B*gx,B*gy,1./283.),one(4.,A*p-wd*3.1,A*gx,A*gy,1./367.),m2);
    vec2 sa=a.gb-.5, sb=(b.gb-.5)*C, sc=c.gb-.5; sa=mix(sa*A,sa*B,m1); sc=mix(sc*B,sc*A,m2); float calm=sea?mix(.75,1.25,smoothstep(.35,.65,na.r)):.35; ws=(sa*1.5*f1+sb*.85*smoothstep(1500.,60.,d)+sc*1.3*(.45+.55*f1))*calm; crest=(a.r*.55+c.r*.45)*calm; }
#endif
   vec3 wn=normalize(vec3(ws.x,1.,ws.y));
  float cv=max(dot(-v,wn),.02), F=.02+.98*pow(max(1.-cv,0.),5.); vec3 r=reflect(v,wn); r.y=abs(r.y)+.02; vec3 sk=tlSkyAt(normalize(r));
  vec3 body=mix(shal,deep,1.-exp(-dep*(sea?.085:.35))); body=mix(mix(snd,shal,.5),body,smoothstep(0.,2.2,dep)); body*=(.9+.2*na.g);
  col=body*(sunG*max(tlSun.y,0.)*vis+amb)/3.14159; col=mix(col,sk*mix(.75,1.,cs),F);
  vec3 hv=normalize(tlSun-v); float ro=mix(.09,.2,smoothstep(300.,9000.,d)), a2=ro*ro*ro*ro, nh=max(dot(wn,hv),0.), dn=nh*nh*(a2-1.)+1.; col+=sunG*vis*min(a2/(3.14159*dn*dn),160.)*F*.55;
  if(sea){ float sh=sin(dep*3.4+time*.8+nc.r*7.)*.5+.5; float fo=smoothstep(1.5,.05,dep)*(.3+.7*sh)*smoothstep(.42,.66,ne.b+nc.b*.3)*smoothstep(5200.,1200.,d); 
#ifdef FINE
    { // broken crests: small, torn and lacy, with a paler trail where one has just collapsed
     float cr=smoothstep(.60,.86,crest+w2.b*.16)*smoothstep(.34,.62,na.r*.6+nb.g*.4), l1=texture2D(tNz,vec2(p.x*.9+p.y*.4,p.y*.9-p.x*.4)/5.3+ws*.06).r, l2=texture2D(tNz,p/1.7-ws*.1).b, lace=l1*.6+l2*.4, fz=smoothstep(430.,170.,d); lace=mix(ne.r*.7+nc.b*.3,mix(l1*.6+ne.r*.4,lace,smoothstep(170.,45.,d)),fz); fo+=(smoothstep(.70-cr*.34,.80-cr*.22,lace)*min(1.,cr*1.5)*.85+cr*.10*smoothstep(.4,.6,ne.g))*smoothstep(7000.,1800.,d); }
#else
    fo+=smoothstep(.77,.84,w1.b+.5+w2.g*.55)*smoothstep(.45,.62,na.r)*.5*near;
#endif
     col=mix(col,vec3(.86)*(sunG*max(tlSun.y,0.)*vis+amb)/3.14159,clamp(fo,0.,.85)); }
#ifdef ICE
  if(sea){ // drift ice: big plates, then small ones in the gaps, thickest near the land
   vec2 ip=p+(nb.rg-.5)*260.+(nc.rg-.5)*46.; float cov=smoothstep(.30,.74,na.r*.62+nb.b*.22+.34*smoothstep(75.,4.,dep)), k=0., tn=1.; vec2 a=plate(ip/390.), b=plate(ip/74.+7.);
   float w1=6.+26.*(1.-cov), w2=1.6+5.*(1.-cov); k=smoothstep(-fp*.7,fp*.7+.4,a.x*390.-w1)*step(a.y,cov*1.15-.18); tn=.86+.28*a.y; float k2=smoothstep(-fp*.7,fp*.7+.3,b.x*74.-w2)*step(b.y,cov*1.05-.08)*smoothstep(26.,6.,fp); if(k2>k){ k=k2; tn=.80+.34*b.y; } k=mix(k,cov*.8,smoothstep(40.,150.,fp));
   float ed=smoothstep(0.,9.,a.x*390.-w1); vec3 ic=mix(vec3(.42,.63,.72),vec3(.78,.83,.88),clamp(ed*.7+tn*.3,0.,1.))*tn*(.80+.34*nc.r)*(.92+.16*ne.b); vec3 gn=normalize(vec3((nc.r-.5)*.35,1.,(nc.g-.5)*.35)); col=mix(col,ic*(sunG*max(dot(gn,tlSun),0.)*vis+amb)/3.14159,k*smoothstep(0.,2.,dep)); }
#endif
 } else {
  vec3 g=mix(gA,gB,smoothstep(.3,.7,na.r*.55+nb.r*.45)); g=mix(g,dry,smoothstep(.5,.82,nb.g*.6+na.b*.45)*.75); g=mix(vec3(dot(g,vec3(.3,.59,.11))),g,.88); g*=.62+.76*mix(.5,nc.r*.6+nc.b*.4,near); g*=mix(1.,.72+.56*ne.b,fine); { float bush=smoothstep(.84,.95,nc.a+(nb.g-.5)*.5+(na.a-.62)*.35)*near*smoothstep(180.,900.,d); g=mix(g,wood*(.7+.5*nc.g),bush*.75); }
  vec3 alb=g; vec3 rk=mix(rA,rB,smoothstep(.3,.7,mix(nb.b,nb.b*.5+nc.g*.5,near)));
  if(slope>.05){ // steep faces are textured along the face, in uneven layers, so nothing stretches or repeats like brick
   vec2 fw=n.xz*n.xz+.0005; fw/=fw.x+fw.y; float ll=log2(max(1.,fp*4.)), hy=h+(nb.r-.5)*90.; vec2 a1=vec2(p.y,hy*1.3), a2=vec2(p.x,hy*1.3); float sd=smoothstep(.05,.2,slope);
   vec4 s1=textureLod(tNz,a1/127.,ll+1.)*fw.x+textureLod(tNz,a2/127.+.37,ll+1.)*fw.y, s2=textureLod(tNz,a1*vec2(.3,.8)/383.+.11,max(0.,ll-1.))*fw.x+textureLod(tNz,a2*vec2(.3,.8)/383.+.63,max(0.,ll-1.))*fw.y, s3=textureLod(tNz,a1/23.,ll+3.3)*fw.x+textureLod(tNz,a2/23.+.21,ll+3.3)*fw.y;
   rk=mix(rk,mix(rA,rB,smoothstep(.34,.66,s2.b*.6+nb.b*.4)),sd*.7); rk*=mix(1.,(.66+.5*smoothstep(.34,.64,s2.g*.62+s1.r*.38))*(.6+.8*mix(s2.a,s1.a,.4+.6*near))*mix(1.,.62+.76*s3.a,near),sd);
  }
#ifdef STRATA
  { // beds of rock laid down one on another: the same colours at the same height, all the way along a gorge
   float yb=h+(nb.r-.5)*22.+(na.g-.5)*46., lb=log2(max(1.,fp*1.6)); float s1=textureLod(tNz,vec2(yb/420.,.37),lb).r, s2=textureLod(tNz,vec2(yb/131.,.71),lb).g; vec3 bd=mix(rA*.78,rB*1.12,smoothstep(.34,.64,s1*.6+s2*.4)); bd=mix(bd,vec3(.60,.41,.27),smoothstep(.60,.66,s2)*.75); bd=mix(bd,rA*.55,smoothstep(.40,.35,s2)*.7); rk=mix(rk,bd*(.45+.55*dot(rk,vec3(.8))/max(dot(mix(rA,rB,.5),vec3(.8)),.05)),.82); }
#endif
  rk*=.7+.6*mix(.5,nc.a*.6+ne.g*.4,near*(1.-.8*smoothstep(.05,.2,slope)));
#ifdef ICE
  { float cl=smoothstep(105.,62.,h+(nb.g-.5)*40.)*smoothstep(.40,.54,na.b); rk=mix(rk,mix(vec3(.30,.52,.64),vec3(.66,.78,.85),smoothstep(.35,.65,texture2D(tNz,vec2((p.x+p.y)/61.,h/24.)).r)),cl*.9); }
#endif
#ifdef FIRES
  float ash=0.; for(int i=0;i<FIRES;i++){ vec4 F=fir[i]; ash=max(ash,smoothstep(9.5,6.,length(p-F.xy)/F.z+(nb.r-.5)*7.+(na.g-.5)*6.+(nc.g-.5)*1.2)); }
  { vec3 as=mix(vec3(.050,.046,.045),vec3(.105,.078,.066),smoothstep(.35,.7,nb.g*.6+na.b*.4)); as=mix(as,vec3(.17,.085,.055),smoothstep(.56,.70,nb.b*.7+nc.r*.3)*.7); alb=mix(alb,as*(.62+.76*mix(.5,nc.r*.6+nc.b*.4,near)),ash); }
#endif
  float rf=smoothstep(.13,.27,slope+(nc.r-.5)*.1*near+(nb.g-.5)*.08);
  float fd=ld.r; if(fd>.02){ vec2 wp=p+(na.rg-.5)*900.+(nb.rg-.5)*170.; vec2 rg=floor(wp/1900.); float ra=floor(h12(rg)*7.)*.449, sz=mix(.75,1.5,h12(rg+5.)); vec2 cell=vec2(118.,290.)*sz; vec2 f=mat2(cos(ra),-sin(ra),sin(ra),cos(ra))*(p+(nb.rg-.5)*46.)/cell; f.y+=h12(vec2(floor(f.x),rg.x))*.9; vec2 id=floor(f), fr=fract(f); float hh=h12(id+rg*17.), h2=h12(id.yx+31.); vec3 cc=crop(hh,c1,c2,c3,soil); cc=mix(cc,g*1.05,.34+.3*h2)*(.84+.32*h2); float fur=sin(fr.x*(hh>.5?150.:96.))*.5+.5; cc*=mix(1.,.86+.24*fur,smoothstep(420.,60.,d)); vec2 e=min(fr,1.-fr)*cell; float hd=1.-smoothstep(1.2,3.+fp,min(e.x,e.y)); cc=mix(cc,wood*1.15,hd*.6*step(.35,h12(rg+id.xx))); vec2 rf2=fract(wp/1900.); vec2 re=min(rf2,1.-rf2)*1900.; cc=mix(cc,wood*(.8+.5*nc.a),1.-smoothstep(5.,13.+fp,min(re.x,re.y))); float far=smoothstep(40.,190.,fp); cc=mix(cc,mix((c1+c2+c3+soil)*.25,g,.45),far*.8); alb=mix(alb,cc*(.82+.36*nb.r),smoothstep(.1,.45,fd)); }
  float wdn=nearTrees>1.?1.-smoothstep(nearTrees*.80,nearTrees*.97,distance(p,cameraPosition.xz)):0.; // 1 where real trees stand on the painted wood
  float fr=nm.a, fk=smoothstep(.4,.62,fr+(nb.b-.5)*.45+(nc.b-.5)*.25)*(.86+.14*nc.a); vec3 wd=mix(wood,wood*vec3(1.35,1.22,.95),na.g)*(.72+.95*mix(.5,nc.a,smoothstep(9000.,500.,d)))*(.8+.45*nb.r); wd*=mix(1.,.62+.8*ne.a,smoothstep(1400.,200.,d)*(1.-.6*wdn)); alb=mix(alb,wd,fk);
  if(ld.g>.02){ vec2 c=mat2(.88,-.47,.47,.88)*p/vec2(92.,128.); vec2 fc=fract(c), e=min(fc,1.-fc)*vec2(92.,128.); float st=1.-smoothstep(5.,7.+fp,min(e.x,e.y)); vec2 b=floor(c*4.); float r=h12(b); vec3 u=mix(vec3(.2,.19,.17),vec3(.33,.27,.22),r); u=mix(u,g*(.75+.4*nc.a),step(.36,h12(b+3.))); u=mix(u,vec3(.12,.12,.125),st); alb=mix(alb,mix(u,vec3(.19,.18,.15),smoothstep(12.,60.,fp)),smoothstep(.15,.6,ld.g)); }
#ifdef KARST
  { vec2 wn=abs(n.xz)+.001; float wx=wn.x*wn.x/(wn.x*wn.x+wn.y*wn.y); wx=smoothstep(.25,.75,wx); vec2 qa=vec2(p.y,h), qb=vec2(p.x,h)+vec2(53.,0.);
   vec4 v1=mix(texture2D(tNz,qb*vec2(1.,.8)/470.),texture2D(tNz,qa*vec2(1.,.8)/470.),wx), v2=mix(texture2D(tNz,qb*vec2(1.,1.7)/118.),texture2D(tNz,qa*vec2(1.,1.7)/118.),wx), v3=mix(texture2D(tNz,qb*vec2(1.,.16)/64.),texture2D(tNz,qa*vec2(1.,.16)/64.),wx), v4=mix(texture2D(tNz,qb/27.),texture2D(tNz,qa/27.),wx);
   float gr=v1.r*.46+v2.g*.30+mix(.5,v4.b,near)*.16+nb.b*.08; gr=smoothstep(.485,.535,gr+.055*(1.-smoothstep(.42,.70,slope))-.05*smoothstep(.55,.75,slope));
   rk=mix(rk*vec3(1.10,1.06,.96),rk*vec3(.40,.39,.37),smoothstep(.50,.72,v3.r)*.72); rk*=.80+.40*v2.a; rk=mix(rk,rk*vec3(1.18,1.0,.78),smoothstep(.54,.66,v1.b)*.6); rk=mix(rk,wood*(.70+.95*v4.g)*(.75+.5*v2.b),gr*.92); }
#endif
  alb=mix(alb,rk,rf);
  float be=(1.-smoothstep(2.,5.+4.*nc.r,h))*(1.-smoothstep(.1,.25,slope)); alb=mix(alb,snd*(.8+.35*nc.r),be);
  float ro1=abs(rd.g),ro2=abs(rd.b),rr=min(ro1,ro2),raa=(ro1<ro2?fwidth(rd.g):fwidth(rd.b))+.15, okr=(1.-smoothstep(.05,.13,slope))*smoothstep(4.,9.,h)*(1.-smoothstep(snow*.5,snow*.7,h))*(1.-smoothstep(500.,900.,h))*(1.-ld.a); float rwid=4.6; float ra2=clamp((rwid-rr)/raa+.5,0.,1.)*min(1.,rwid*2./raa); alb=mix(alb,snd*.62,clamp((rwid+5.-rr)/(raa+.4)+.5,0.,1.)*min(1.,rwid*2./raa)*okr*.5); alb=mix(alb,vec3(.105,.105,.11),ra2*okr); alb=mix(alb,vec3(.7),step(rr,.13)*step(.5,fract((p.x+p.y)*.09))*okr*fine);
  if(dryR>.5) alb=mix(alb,snd*1.08*(.85+.3*nc.r),riv); else if(riv>.0) alb=mix(alb,soil*.7,riv);
  float ln=snow+(nb.r-.5)*340.+(na.g-.5)*260.; 
#ifdef ICE
  float sn=smoothstep(ln-70.,ln+130.,h)*(1.-smoothstep(.11,.24,slope+(nc.g-.5)*.09+(nb.r-.5)*.07));
#else
  float sn=smoothstep(ln-70.,ln+130.,h)*(1.-smoothstep(.24,.42,slope+(nc.g-.5)*.14));
#endif
   alb=mix(alb,vec3(.82,.86,.9),sn);
#ifdef ICE
  { // blue ice shows where a glacier bends and cracks open
   float cr=abs(texture2D(tNz,p/520.+(nb.rg-.5)*.09).r-.5), c2=abs(texture2D(tNz,p.yx/170.+(nc.rg-.5)*.05).g-.5); float w=smoothstep(.018,.07,slope)*(1.-smoothstep(.16,.28,slope))*smoothstep(.40,.60,na.a*.5+nb.b*.5); alb=mix(alb,vec3(.33,.56,.70),sn*w*max(smoothstep(.034,.006,cr),smoothstep(.026,.004,c2)*near)*.85); alb=mix(alb,vec3(.62,.75,.84),sn*w*.45); }
  if(ld.g>.02){ // a town in the snow: ploughed streets with banks beside them, trodden yards round the houses
   vec2 c=mat2(.88,-.47,.47,.88)*p/vec2(92.,128.), fc=fract(c), eg=min(fc,1.-fc)*vec2(92.,128.); float q=min(min(eg.x,eg.y),rr), aa=fp*.6+.35, k=smoothstep(.15,.6,ld.g)*sn;
   float yd=smoothstep(.40,.66,nc.r*.40+nb.g*.20+h12(floor(c*4.))*.40)*smoothstep(48.,22.,eg.x)*smoothstep(6.,12.,q); alb=mix(alb,vec3(.46,.465,.48)*(.72+.56*nc.g),yd*k*.62);
   alb=mix(alb,vec3(.90,.93,.96),smoothstep(5.4,6.4+aa,q)*smoothstep(10.+aa,7.,q)*k*smoothstep(9.,2.,fp));
   vec3 pl=mix(vec3(.17,.175,.185),vec3(.42,.435,.46),smoothstep(.34,.66,nc.r*.55+mix(.5,ne.g,fine)*.45)); pl=mix(pl,vec3(.13,.132,.138),smoothstep(1.1,.5,abs(q-2.1))*fine*.6); alb=mix(alb,pl,smoothstep(5.4+aa,5.4-aa,q)*min(1.,5.4/aa)*k*.94); }
#endif
  { vec3 mown=mix(mix(gA,gB,smoothstep(.3,.7,nb.r)),dry,.12+.5*smoothstep(.45,.75,nb.g*.7+nc.b*.3)); vec2 mw=vec2(p.x*bs[0].z+p.y*bs[0].w,0.); mown*=(.93+.1*step(.5,fract(mw.x/84.))*near)*(.78+.42*mix(.5,nc.r*.5+nc.a*.5,near))*mix(1.,.74+.52*ne.b,fine); mown=mix(vec3(dot(mown,vec3(.3,.59,.11))),mown,.72); alb=mix(alb,mown,ld.a*.85); sn*=1.-ld.a*.85; }
  float pav=0.;
  if(ld.a>.02){ int bi=distance(p,bs[0].xy)<distance(p,bs[1].xy)?0:1; vec4 B=bs[bi], bN=bn[bi]; vec2 r=p-B.xy, q2=vec2(r.x*B.z+r.y*B.w, r.x*B.w-r.y*B.z), a=fwidth(q2)+.03; float u=q2.x, y=q2.y, ay=abs(y);
   float rwy=boxAA(q2,vec2(0.),vec2(25.,1450.),a), over=boxAA(q2,vec2(0.),vec2(25.,1530.),a);
   float tx=boxAA(q2,vec2(170.,0.),vec2(11.,1440.),a); float yc=ay<360.?0.:ay<1050.?700.:1428.; tx=max(tx,boxAA(vec2(u,ay),vec2(97.,yc),vec2(75.,11.),a)); tx=max(tx,boxAA(vec2(u,ay),vec2(255.,250.),vec2(85.,11.),a)); tx=max(tx,boxAA(vec2(u,ay),vec2(325.,985.),vec2(155.,10.),a)); tx=max(tx,boxAA(q2,vec2(480.,y>0.?955.:-1015.),vec2(10.,190.),a)); for(int i=0;i<4;i++){ float sy=y>0.?820.+90.*float(i):-1150.+90.*float(i); tx=max(tx,boxAA(q2,vec2(480.,sy),vec2(72.,8.),a)); }
   float ap=boxAA(q2,vec2(488.,0.),vec2(152.,500.),a);
   vec3 as=vec3(.092,.093,.097)*(.8+.4*nc.r)*(.9+.2*nb.g), cn=vec3(.30,.295,.28)*(.82+.32*nc.g); vec2 j=abs(fract(q2/7.5)-.5); cn*=1.-.28*smoothstep(.485,.498,max(j.x,j.y))*smoothstep(700.,100.,d); { float hc=h12(floor(q2/7.5)); cn*=.93+.12*hc; }
   vec3 rs=mix(as,cn*.9,smoothstep(1270.,1290.,ay)); float tz=smoothstep(1180.,1330.,ay)*(1.-smoothstep(1380.,1440.,ay)); rs*=1.-.62*tz*smoothstep(9.5,2.5,abs(abs(u)-4.2))*(.6+.5*texture2D(tNz,vec2(u*.23,y*.006)).b); rs*=.9+.18*texture2D(tNz,vec2(u*.02,y*.0011)).r;
   float side=y>0.?-1.:1.; vec2 m=vec2(u*side,(1450.-ay)); float w=0.; w=max(w,boxAA(vec2(abs(u),y),vec2(23.4,0.),vec2(.5,1440.),a)); w=max(w,boxAA(vec2(u,mod(y+25.,50.)),vec2(0.,25.),vec2(.45,15.),a)*step(ay,1330.)); { float px=mod(abs(u)-2.6,3.6); w=max(w,boxAA(vec2(px,m.y),vec2(.9,24.),vec2(.9,15.),a)*step(2.6,abs(u))*step(abs(u),22.)); }
   vec4 nd=y>0.?bN.zwxy:bN; vec2 dp=vec2(m.x,m.y-56.); w=max(w,max(seg7(dp-vec2(-5.,0.),nd.x,a),seg7(dp-vec2(5.,0.),nd.y,a))); w=max(w,boxAA(vec2(abs(u),m.y),vec2(8.5,330.),vec2(3.,23.),a)); for(int i=0;i<3;i++) w=max(w,boxAA(vec2(abs(u),m.y),vec2(8.5+1.2*float(2-i),150.+90.*float(i==2?3:i)),vec2(2.4,11.),a));
   rs=mix(rs,vec3(.62),w*(.6+.35*nc.g)); vec3 ox=mix(as*.8,vec3(.55,.42,.06),smoothstep(.36,.42,abs(fract((abs(u)+ay)/14.)-.5))*.0); 
   vec3 ts=as*1.12; float yl=boxAA(q2,vec2(170.,0.),vec2(.16,1428.),a); yl=max(yl,boxAA(vec2(u,ay),vec2(97.,yc),vec2(73.,.16),a)); yl=max(yl,boxAA(vec2(u,ay),vec2(255.,250.),vec2(85.,.16),a)); ts=mix(ts,vec3(.55,.4,.04),yl*.9);
   vec3 ac=cn; ac*=1.-.45*smoothstep(.55,.8,texture2D(tNz,q2/47.).g)*smoothstep(2.,0.,abs(mod(y,70.)-35.)*.12); ac=mix(ac,vec3(.55,.4,.04),boxAA(vec2(u,ay),vec2(440.,0.),vec2(.18,480.),a)); ac=mix(ac,vec3(.55,.4,.04),boxAA(vec2(u,mod(y+35.,70.)),vec2(500.,35.),vec2(62.,.16),a)*step(ay,440.));
   alb=mix(alb,ox,over); alb=mix(alb,ts,tx); alb=mix(alb,ac,ap); alb=mix(alb,rs,rwy); pav=max(max(over,tx),ap);
   if(night>.5){ vec2 e=vec2(abs(u)-26.5,mod(y+30.,60.)-30.); float g=smoothstep(1.,.0,length(e/(1.1+a*.9)))*step(ay,1452.); vec3 lc=ay>1050.?vec3(1.,.72,.35):vec3(1.,.95,.85); vec2 t2=vec2(abs(u-170.)-12.,mod(y+15.,30.)-15.); float g2=smoothstep(1.,0.,length(t2/(.6+a*.8)))*step(ay,1430.); float th=smoothstep(1.,0.,abs(ay-1452.)/(1.+a.y))*step(abs(u),25.)*step(.5,fract(u/3.)); alb*=1.; nLight=lc*g*.6+vec3(.15,.3,1.)*g2*.22+vec3(.1,1.,.35)*th*.35; }
  }
  float burnt=tlSc[0].z>0.?tlScorch(p,nb.r*.6+nc.r*.4):0.; if(burnt>0.){ alb=mix(alb,vec3(.028,.024,.021)*(.7+.9*nc.r)+vec3(.05,.045,.04)*smoothstep(.62,.8,nc.b),burnt*.94); }
  vec3 dn=vec3(0.); float lid=1.;
#ifdef FINE
  if(d<9000.){ // what is underfoot, by how much of each there is
   float wS=max(sn,max(be,dryR*riv))*(1.-pav), wR=rf*(1.-wS)*(1.-pav), wF=fk*(1.-rf)*(1.-wS)*(1.-pav)*(1.-ld.a)*(1.-.55*wdn), wG=(1.-rf)*(1.-fk)*(1.-wS)*(1.-pav)*smoothstep(5200.,1500.,d); vec3 tone=vec3(1.);
   if(wG>.02){ vec4 a=two(0.,p,gx,gy,1./30.); float t=a.r*2.; vec3 k=vec3(.42)+vec3(.60,.58,.50)*t; tone=mix(tone,mix(k,vec3(dot(k,vec3(.33))),fd*.4),wG*(1.-.45*ld.g)); dn+=vec3(a.g,0.,a.b)*wG*(1.-ld.a*.55); }
   if(wF>.02){ vec4 a=two(3.,p,gx,gy,1./96.); vec2 sd=tlSun.xz/max(tlSun.y,.25)*2.2; float up=one(3.,p+sd,gx,gy,1./96.).a; lid=mix(1.,clamp(1.15-(up-a.a)*2.6,.35,1.15)*max(.08,1.+cnp.w*(a.a-.6)),wF*smoothstep(7000.,2500.,d)); tone=mix(tone,vec3(.34,.36,.32)+vec3(1.34,1.30,1.10)*a.r,wF); dn+=vec3(a.g,0.,a.b)*wF*1.15; }
   float af=smoothstep(350.,1700.,d);
   if(wS>.02){ vec4 a=vec4(0.); if(af<1.) a+=two(2.,p,gx,gy,1./26.)*(1.-af); if(af>0.) a+=two(2.,p.yx,gx.yx,gy.yx,1./310.).xzyw*af; float k=sn>.5?.22+.1*af:.62; tone=mix(tone,vec3(1.-k*.5+k*a.r),wS); dn+=vec3(a.g,0.,a.b)*wS*(.95-.4*af*sn); }
   if(wR>.02){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec2 a=vec2(0.); vec3 s=vec3(0.); if(af<1.) crag(p,h,w,gx,gy,gh,1./44.,1.-af,a,s); if(af>0.) crag(p,h,w,gx,gy,gh,1./230.,af,a,s); tone=mix(tone,vec3(.30+1.45*a.x),wR); dn+=s*wR*1.1; lid*=mix(1.,.55+.75*a.y,wR); }
   alb*=mix(vec3(1.),tone,smoothstep(9000.,5000.,d)); if(pav>.01){ vec4 a=one(1.,p,gx,gy,1./7.); alb*=1.+(a.r-.45)*.35*pav; }
  }
#endif
  vec2 bp=(nb.rg-.5)*(.22+rf*.75)+(nc.rg-.5)*near*(.3+rf*.9+fk*.7)+(ne.rg-.5)*fine*(.35+rf*.5); bp*=(1.-ld.a*.75-ld.r*.4)*(1.-pav*.9); n=normalize(n+vec3(bp.x,0.,bp.y)*(1.-sn*.5)+dn);
  float nl=max(dot(n,tlSun),0.); nl=mix(nl,smoothstep(0.,1.,nl*.9+.1)*.8,fk*.5); float ao=(1.-fk*.3-rf*.12)*(.45+.55*lid); vis*=lid; float cw=fk*(1.-rf)*(1.-sn)*(1.-wdn); nl*=mix(1.,max(.12,cnp.x-cnp.y*dot(v,tlSun)),cw); ao*=mix(1.,cnp.z,cw);
  vec3 am2=mix(texture2D(tAmb,vec2(.75,.5)).rgb,amb,n.y*.5+.5)*ao; vec3 bounce=sunG*max(tlSun.y,0.)*.05*(1.-n.y);
  col=alb*(sunG*nl*vis+am2+bounce)/3.14159; col+=sunG*vis*pow(max(dot(reflect(v,n),tlSun),0.),24.)*(.004+sn*.03+pav*.02)+nLight;
#ifdef FIRES
  for(int i=0;i<FIRES;i++){ vec4 F=fir[i]; if(F.w<.5) continue; vec2 dv=p-F.xy; float dd=length(dv); if(dd>F.z*15.) continue; // molten rock in the crater, and two streams that have broken out of it
   float an=atan(dv.y,dv.x), g=smoothstep(F.z*.60,F.z*.34,dd+(nc.r-.5)*50.), cru=g; for(int j=0;j<2;j++){ float fj=float(j), ph=fj*2.3+float(i)*1.7, da=abs((mod(an-F.x*.0007-fj*2.4+3.14159,6.28318)-3.14159)*dd+210.*sin(dd/640.+ph)+74.*sin(dd/233.+ph*2.)+22.*sin(dd/79.+ph*3.)), ln=F.z*(6.5+4.*fj), al=smoothstep(F.z*.5,F.z,dd)*smoothstep(ln,ln*.35,dd); g=max(g,smoothstep(17.+fp*.8,4.,da+(nc.g-.5)*14.)*al); cru=max(cru,smoothstep(95.,48.,da+(nc.r-.5)*60.)*smoothstep(F.z*.5,F.z,dd)*smoothstep(ln*1.3,ln,dd)); }
   float ht=g*smoothstep(.40,.80,texture2D(tNz,p/83.+time*.0007).a*.62+ne.a*.38+g*.12); col=mix(col,vec3(dot(col,vec3(.2)))*(.55+.5*nc.b),cru*.88); col+=mix(vec3(1.,.09,.008),vec3(1.,.46,.10),ht)*ht*ht*7.*fiE+alb*vec3(1.,.26,.05)*exp(-dd/(F.z*.9))*.9*fiE*(1.-g); }
#endif
  if(night>.5&&ld.g>.05){ vec2 lg=floor(p/24.); float l=step(.86,h12(lg)); vec2 lf=fract(p/24.)-.5; col+=vec3(1.,.62,.28)*l*smoothstep(.3,.05,length(lf))*smoothstep(.2,.6,ld.g)*.05*smoothstep(26000.,2000.,d); }
 }
 gl_FragColor=vec4(tlAir(col,vR,cameraPosition.y),0.); // alpha marks things that stand in front of the land: see JOIN in clouds.js
}`;
