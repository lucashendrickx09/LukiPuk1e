// What an aircraft wears when it is not in the colours of an air force: the
// paint of the player's own company, of its clients, and of the Cordon.
// All of it is worked out from the shape of the aircraft, so every type can wear it.
import { COLOURS, CORDON, EMBLEM, inkOn } from '../data/emblems.js';
import { clamp } from '../lib/util.js';

const NATIONAL = new Set(['usaf', 'vvs', 'vks', 'france', 'raf', 'cross', 'sweden']), KEEP = new Set(['tri', 'stencils']), BONE = '#e9e4d6';
/** Friends and clients who fly their own colours. */
const FRIENDS = { freight: { own: 1, e: 5, c: 4, t: 'AIR FREIGHT' }, ally: { own: 1, e: 1, c: 3, t: 'FRIENDS OF THE BAY' }, luma: { own: 1, e: 3, c: 4, t: 'LUMA' }, grain: { own: 1, e: 5, c: 2, t: 'GRAIN BOARD' } };
/** The Cordon's paint, and what its better known pilots have done to it. */
const CORDONS = {
  '': { a: '#33393e', b: '#40474c', u: '#596066', band: '#a3225a', ink: '#d6d0c2' },
  margrave: { n: 'Grey Margrave', a: '#949b9f', b: '#a7adb0', u: '#bfc4c5', band: '#5b2340', ink: '#24282c', line: '#e9e4d6' },
  bells: { n: 'Twelve Bells', a: '#17191c', b: '#1f2226', u: '#2a2e32', band: '#c79a34', ink: '#c79a34', pips: 12 },
  ash: { n: 'Sister Ash', type: 1, a: '#c9cac6', b: '#a9aba9', c: '#d9d9d5', u: '#d9dad6', band: '#2c2f33', ink: '#2c2f33' },
  lock: { n: 'The Locksmith', a: '#6a5530', b: '#7a6540', u: '#94825c', band: '#e0b84c', ink: '#231c10' },
  harbour: { n: 'Pale Harbour', a: '#8fb0a8', b: '#a3c0b8', u: '#c4d6cf', band: '#17494c', ink: '#17343a' },
  master: { n: 'The Harbourmaster', a: '#18233c', b: '#1f2c48', u: '#2d3b5a', band: '#e9e4d6', ink: '#e9e4d6', line: '#a3225a' },
  w0: { band: '#d9731f' }, w1: { band: '#2f8f86' }, w2: { band: '#d8b23a' }, w3: { band: '#8fa3ad' }, w4: { band: '#5d7f2e' },
};
export const LOOKS = Object.keys(CORDONS);
const own = (s) => (typeof s === 'string' ? FRIENDS[s] : s?.own ? s : null);
/** A short name for a paint, the same for the same look. */
export const liveryKey = (s) => { const o = own(s); return typeof s === 'number' ? s : o ? `own.${o.e}.${o.c}.${o.n ?? ''}.${o.t ?? ''}` : String(s); };

const made = new Map();
/** The scheme an aircraft is painted in. s: a number for one of its own schemes, 'cordon' or 'cordon/<who>', a friend's name, or the player's company as { own, e emblem, c colour, n number, t name }.
    shape: { box, eye, fin } as measured from the finished model. */
export function schemeOf(def, s, shape) {
  if (typeof s === 'number' || s == null) return def.schemes[(s ?? 0) % def.schemes.length]; const key = `${def.id}/${liveryKey(s)}`; if (made.has(key)) return made.get(key);
  const o = own(s), q = o ? company(def, o, shape) : cordon(def, CORDONS[String(s).split('/')[1] ?? ''] ?? {}, shape); if (made.size > 160) made.clear(); made.set(key, q); return q;
}
/** One colour for flying pieces and specks far away. */
export const toneOf = (def, s) => { const o = own(s); return typeof s === 'number' || s == null ? def.schemes[(s ?? 0) % def.schemes.length].a : o ? '#8f999b' : { ...CORDONS[''], ...CORDONS[String(s).split('/')[1] ?? ''] }.a; };

/** Where things go: heights and lengths of this type in its own coordinates. */
function places(def, { box, eye, fin }) {
  const cg = def.cg, L = box.z1 - box.z0, k = clamp(L / 16, 0.75, 2.4), marks = def.marks ?? [], flags = marks.filter((m) => NATIONAL.has(m.k) && m.s > 0).map((m) => ({ ...m })), text = marks.filter((m) => m.k === 'text' && m.v === 'S');
  const f = fin && { y0: fin.y0 + cg[1], y1: fin.y1 + cg[1], z: (fin.z0 + fin.z1) / 2 + cg[2], l: fin.z1 - fin.z0, top: fin.top + cg[1], zt: fin.zt + cg[2] };
  for (const m of flags) if (f && m.v === 'S' && Math.abs(m.z - f.z) < f.l * 0.7 && m.h > f.y0 - 2 * m.s) m.low = Math.min(m.h, f.y0 - (f.y1 - f.y0) * 0.12 - m.s * 1.3);
  return { L, k, z0: box.z0 + cg[2], x: box.x, eye: eye ? [eye[1] + cg[1], eye[2] + cg[2]] : [0.8, L * 0.25], fin: f, flags, keep: marks.filter((m) => KEEP.has(m.k)), nose: text.filter((m) => m.t.length <= 5 && m.z < L * 0.3)[0], side: text.filter((m) => m.t.length >= 6 && m.z < L * 0.62)[0] };
}
const finBand = (P, k0, k1, ink) => (P.fin ? [{ k: 'band', v: 'S', z: P.fin.z, h: P.fin.y0 + (P.fin.y1 - P.fin.y0) * ((k0 + k1) / 2), l: P.fin.l + 0.6 * P.k, s: (P.fin.y1 - P.fin.y0) * (k1 - k0), ink }] : []);
const tips = (P, from, w, ink) => ['T', 'B'].map((v) => ({ k: 'band', v, z: P.z0 + P.L * 0.6, h: P.x * from + w / 2, l: P.L * 0.9, s: w, ink, both: true }));

function company(def, { e = 0, c = 0, n, t = '' }, shape) {
  const P = places(def, shape), col = COLOURS[c] ?? COLOURS[0], ink = '#20272c', first = def.schemes[0], dark = ['b2a', 'neuron', 'pakda'].includes(def.id), k = P.k, line = P.eye[0] - 0.66 * Math.min(k, 1.5), m = [];
  const pale = inkOn(col) !== '#f3eedf', edge = dark ? '#c9c5b8' : pale ? '#2a3237' : BONE;
  // a line in the company's colour along the side, like any honest carrier has one
  if (!dark) m.push({ k: 'band', v: 'S', z: (P.eye[1] - 2.3 * k + P.z0 + P.L) / 2, h: line, l: P.z0 + P.L - P.eye[1] + 2.3 * k, s: 0.13 * k, ink: col }, { k: 'band', v: 'S', z: (P.eye[1] - 2.3 * k + P.z0 + P.L) / 2, h: line - 0.12 * k, l: P.z0 + P.L - P.eye[1] + 2.3 * k, s: 0.035 * k, ink: edge });
  m.push(...finBand(P, 0.02, 1, col), ...finBand(P, -0.1, -0.02, edge), ...(dark ? [] : tips(P, 0.93, P.x * 0.09, col)));
  for (const q of P.flags) { const big = q.k === 'usaf' ? 1.3 : 1.12; m.push({ k: 'crest', v: q.v, z: q.z, h: q.low ?? q.h, rot: q.v === 'S' ? 0 : 90, both: q.both, s: q.s * big, e, col: dark ? '#3a4146' : col, ink: dark ? '#8d9698' : inkOn(col), edge: dark ? '#8d9698' : edge }); }
  if (P.fin && !P.flags.some((q) => q.v === 'S' && Math.abs(q.z - P.fin.z) < P.fin.l * 0.6)) m.push({ k: 'emblem', v: 'S', z: P.fin.z, h: P.fin.y0 + (P.fin.y1 - P.fin.y0) * 0.51, s: Math.min(P.fin.l * 0.3, (P.fin.y1 - P.fin.y0) * 0.4), e, col, ink: inkOn(col) });
  if (n != null) { const at = P.nose ?? { z: P.eye[1] - 1.15 * k, h: P.eye[0] - 0.98 * k, s: 0.34 * k }; m.push({ k: 'text', v: 'S', z: Math.max(at.z, P.eye[1] - 1.75 * k), h: at.h, t: String(n).padStart(2, '0'), s: Math.min(at.s, 0.62 * k), ink: dark ? '#8d9698' : ink }); }
  if (t) { const at = P.side ?? null, s = at ? Math.min(at.s, 0.3 * k) : 0.16 * k; m.push({ k: 'text', v: 'S', z: at?.z ?? P.eye[1] + 0.35 * k, h: at ? Math.max(at.h, line + 0.1 * k + s * 0.75) : line - 0.3 * k, t: String(t).toUpperCase(), s, ink: dark ? '#8d9698' : ink, a: 0.94 }); }
  return { name: 'Company colours', type: 0, a: dark ? '#3d4449' : '#929c9e', u: dark ? '#3d4449' : '#c6cbc8', radome: dark ? '#363c41' : '#3b4246', accent: dark ? '#3d4449' : '#929c9e', die: dark ? '#33393e' : '#6c777b', under: first.under > -5 ? first.under : -0.2, fade: 0.9, soft: 0.06, gloss: dark ? 0.6 : 0.4, wear: dark ? 0.05 : 0.95, ink, glass: first.glass, glassA: first.glassA, bare: first.bare, only: [...m, ...P.keep] };
}

function cordon(def, w, shape) {
  const C = { ...CORDONS[''], ...w }, P = places(def, shape), first = def.schemes[0], m = [...finBand(P, 0.02, 1, C.band), ...finBand(P, -0.1, -0.02, C.line ?? C.ink), ...tips(P, 0.95, P.x * 0.07, C.band)];
  for (const q of P.flags) m.push({ k: 'cordon', v: q.v, z: q.z, h: q.low ?? q.h, rot: q.v === 'S' ? 0 : 90, both: q.both, s: q.s * (q.k === 'usaf' ? 1.3 : 1.12), ink: C.ink, bar: C.band === C.ink ? C.line ?? C.ink : C.band });
  if (P.fin && !P.flags.some((q) => q.v === 'S' && Math.abs(q.z - P.fin.z) < P.fin.l * 0.6)) m.push({ k: 'cordon', v: 'S', z: P.fin.z, h: P.fin.y0 + (P.fin.y1 - P.fin.y0) * 0.51, s: Math.min(P.fin.l * 0.3, (P.fin.y1 - P.fin.y0) * 0.38), ink: inkOn(C.band), bar: inkOn(C.band) });
  if (C.pips) for (let i = 0; i < C.pips; i++) m.push({ k: 'emblem', v: 'S', z: P.eye[1] - 0.4 * P.k + (i % 6) * 0.26 * P.k, h: P.eye[0] - (0.72 + Math.floor(i / 6) * 0.26) * P.k, s: 0.1 * P.k, e: 6, col: C.a, ink: C.ink });
  return { name: C.n ?? 'The Cordon', type: C.type ?? (C.b ? 1 : 0), a: C.a, b: C.b, c: C.c ?? C.a, u: C.u, radome: w.a && !w.type ? '#1d2023' : '#24282b', accent: C.a, die: '#24282b', scale: 0.2 / P.k, seed: 6.3, soft: 0.5, under: first.under > -5 ? first.under : -0.2, fade: 0.8, gloss: 0.46, wear: 1, ink: C.ink, glass: first.glass, glassA: first.glassA, bare: first.bare, only: [...m, ...P.keep] };
}

/** The fin at the height of a tail band, from the finished model: where a level cut meets upright skin near the tail. null for aircraft without one. */
export function measureFin(group, box, eye, THREE) {
  const root = Math.max((eye?.[1] ?? 0.8) * 0.8, 0.3), H = box.y1 - 0.05 - root, z0 = box.z0 + (box.z1 - box.z0) * 0.5; if (H < 0.9) return null; const y0 = root + H * 0.58, y1 = root + H * 0.9, cuts = [0.1, 0.5, 0.9].map((k) => y0 + (y1 - y0) * k), found = cuts.map(() => []), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  group.traverse((o) => { if (!o.isMesh || o.renderOrder === 5) return; const p = o.geometry.attributes.position, ix = o.geometry.index, c = ix ? ix.count : p.count; for (let i = 0; i < c; i += 3) { for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); const lo = Math.min(v[0].y, v[1].y, v[2].y), hi = Math.max(v[0].y, v[1].y, v[2].y); if (hi < cuts[0] || lo > cuts[2] || Math.max(v[0].z, v[1].z, v[2].z) < z0) continue; n.crossVectors(e1.subVectors(v[1], v[0]), e2.subVectors(v[2], v[0])).normalize(); if (Math.abs(n.y) > 0.6 || Math.abs(n.x) < 0.45) continue;
    cuts.forEach((y, q) => { if (y < lo || y > hi) return; const z = []; for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3]; if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) z.push(a.z + ((b.z - a.z) * (y - a.y)) / (b.y - a.y)); } if (z.length > 1) found[q].push([Math.min(...z), Math.max(...z)]); }); } });
  // only what hangs together with the aftmost piece: engine pods further forward are not the fin
  const runs = found.map((l) => { if (!l.length) return null; l.sort((a, b) => b[1] - a[1]); let [a, b] = l[0]; for (const [x, y] of l) if (y > a - 0.3) a = Math.min(a, x); return b - a > 0.25 && a > z0 - 1 ? [a, b] : null; }).filter(Boolean); if (runs.length < 2) return null;
  return { y0, y1, z0: Math.min(...runs.map((r) => r[0])), z1: Math.max(...runs.map((r) => r[1])), top: box.y1 - 0.05, zt: (runs.at(-1)[0] + runs.at(-1)[1]) / 2 };
}

// ---- drawing ------------------------------------------------------------------------------------
/** Draws an emblem with radius r round the origin of a canvas. col: the ground it stands on. */
export function drawEmblem(c, e, r, ink, col) { const E = EMBLEM[e] ?? EMBLEM[0]; c.save(); c.scale(r / 50, r / 50); c.lineJoin = 'round'; c.lineCap = 'butt'; for (const [k, d, w] of E.p) { const p = new Path2D(d); if (k === 'f' || k === 'h') { c.fillStyle = k === 'f' ? ink : col; c.fill(p); } else { c.lineWidth = w; c.strokeStyle = k === 's' ? ink : col; c.stroke(p); } } c.restore(); }
const disc = (c, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); };
export const LIVERY_MARKS = {
  crest(c, { s = 0.5, e = 0, col, ink, edge }) { disc(c, s, edge); disc(c, s * 0.91, col); drawEmblem(c, e, s * 0.74, ink, col); },
  emblem(c, { s = 0.5, e = 0, col, ink }) { drawEmblem(c, e, s, ink, col); },
  cordon(c, { s = 0.5, ink, bar }) { c.save(); c.scale(s / 46, s / 46); for (const [k, d, w] of CORDON) { c.lineWidth = w; c.strokeStyle = k === 'b' ? bar : ink; c.stroke(new Path2D(d)); } c.restore(); },
};
