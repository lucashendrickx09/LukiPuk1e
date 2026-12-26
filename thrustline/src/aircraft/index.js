// Turns an aircraft definition into something that can be put in a scene.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { SKIN } from './skin.js';
import { liveryKey, measureFin, schemeOf, toneOf } from './livery.js';
import { applyScheme, bindMaps, buildMarks, buildSkin, givePaint, glassMaterial, paintMaterial, paintSize } from './paint.js';
import f5e from './types/f5e.js';
import f15a from './types/f15a.js';
import f14d from './types/f14d.js';
import f22a from './types/f22a.js';
import a10a from './types/a10a.js';
import f16c from './types/f16c.js';
import f35a from './types/f35a.js';
import mig23ml from './types/mig23ml.js';
import mig29 from './types/mig29.js';
import su27 from './types/su27.js';
import su57 from './types/su57.js';
import su25 from './types/su25.js';
import mig31 from './types/mig31.js';
import su35 from './types/su35.js';
import miragef1 from './types/miragef1.js';
import mirage2000 from './types/mirage2000.js';
import gripen from './types/gripen.js';
import typhoon from './types/typhoon.js';
import seaharrier from './types/seaharrier.js';
import tornado from './types/tornado.js';
import rafale from './types/rafale.js';
import b52h from './types/b52h.js';
import b1b from './types/b1b.js';
import b2a from './types/b2a.js';
import fa18e from './types/fa18e.js';
import su33 from './types/su33.js';
import superetendard from './types/superetendard.js';
import tu95ms from './types/tu95ms.js';
import tu160 from './types/tu160.js';
import vulcan from './types/vulcan.js';
import pakda from './types/pakda.js';
import mirage4p from './types/mirage4p.js';
import neuron from './types/neuron.js';
import f35b from './types/f35b.js';

export const TYPES = { f5e, f15a, f14d, f22a, a10a, f16c, f35a, mig23ml, mig29, su27, su57, su25, mig31, su35, miragef1, mirage2000, gripen, typhoon, seaharrier, tornado, rafale, b52h, b1b, b2a, fa18e, su33, superetendard, tu95ms, tu160, vulcan, pakda, mirage4p, neuron, f35b };

// Every type can also be flown the way it leaves the workshop: polished metal, or primer and composite where it is built that way.
for (const t of Object.values(TYPES)) if (!t.schemes.some((s) => s.type === 5)) {
  const k = SKIN[t.id], east = ['mig23ml', 'mig29', 'su27', 'su57', 'su25', 'mig31', 'su35', 'su33', 'tu95ms', 'tu160', 'pakda'].includes(t.id), first = t.schemes[0], base = { type: 5, b: east ? '#23282b' : '#30372f', radome: east ? '#d5d8d2' : '#25282b', die: '#c9cdc8', gloss: 0.46, wear: 0.9, ink: '#1b1e21', glass: first.glass, glassA: first.glassA };
  t.schemes.push((k.alu ?? 1) === 1 ? { ...base, name: 'Bare metal', a: '#c6cbcd', c: '#9fa6a9', u: '#dde1e2' } : { ...base, name: 'Factory primer', a: k.primer, c: '#b0a881', u: '#5b625f' });
}

const geoCache = new Map();

/** Keeps maps while something wears them, and a few after that; the large ones would soon fill the graphics memory. */
class Maps {
  constructor(spare) { this.spare = spare; this.m = new Map(); }
  take(key, make) { let e = this.m.get(key); if (!e) this.m.set(key, (e = { v: make(), n: 0 })); else { this.m.delete(key); this.m.set(key, e); } e.n++; return e.v; }
  give(key) { const e = this.m.get(key); if (!e) return; e.n--; let idle = 0; for (const x of this.m.values()) if (x.n <= 0) idle++; for (const [k, x] of this.m) { if (idle <= this.spare) break; if (x.n <= 0) { x.v.dispose(); this.m.delete(k); idle--; } } }
}
const big = new Maps(2), small = new Maps(24), marks = new Maps(3), markS = new Maps(24);

function geometry(id, lod, stand = false) {
  const key = `${id}/${lod}${stand ? '/stand' : ''}`;
  if (!geoCache.has(key)) {
    const def = TYPES[id] ?? TYPES.f16c, k = new Kit({ lod, stand });
    def.build(k);
    const m = new THREE.MeshBasicMaterial(), built = k.finish(def.cg, { material: m, glass: m, merge: lod > 0, keep: stand ? /^(fold|swing)[RL]$/ : null });
    built.group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(built.group);
    built.box = { z0: bb.min.z - 0.05, z1: bb.max.z + 0.05, x: Math.max(-bb.min.x, bb.max.x) + 0.05, y0: bb.min.y - 0.05, y1: bb.max.y + 0.05 };
    if (!lod && !stand) built.fin = measureFin(built.group, built.box, built.anchors.eye, THREE);
    geoCache.set(key, built);
  }
  return geoCache.get(key);
}

/** Gear position 0 (stowed) to 1 (down): legs, doors and bays together. */
export function setGear(jet, t) {
  const door = Math.min(1, t * 2.5), leg = Math.max(0, Math.min(1, (t - 0.3) / 0.7)), e = leg * leg * (3 - 2 * leg);
  for (const n of jet.gearNodes) { if (n.gear) { n.obj.visible = t > 0.28; n.set((1 - e) * n.up * (Math.PI / 180)); } else if (n.fold) n.set(door * n.fold * (Math.PI / 180)); else { n.obj.visible = t > 0.02; n.set(door * n.open * (Math.PI / 180)); } }
  jet.u.uBayOpen.value = door;
}

/** Builds a jet. lod 0 has every moving part; lod 1 is a single light mesh; stand: a light one on its wheels, wings folded if they can be. */
export function buildJet(id, { scheme = 0, stand = false, lod = stand ? 1 : 0, hi = lod === 0, tally = 0, folded = stand } = {}) {
  const def = TYPES[id] ?? TYPES.f16c, full = geometry(id, 0), src = geometry(id, lod, stand), sc = schemeOf(def, scheme, { box: full.box, eye: full.anchors.eye, fin: full.fin });
  const mat = paintMaterial(), gl = glassMaterial(sc.glass ?? def.glass ?? '#14181c', sc.glassA ?? def.glassA ?? 0.32);
  applyScheme(mat, sc, def.id, full.anchors.eye); { const e = full.anchors.exhaust?.[0]; if (e) mat.userData.u.uTail.value.set(Math.max(0, Math.abs(e.p[0]) - (e.r0 ?? e.r) * 1.12) || -1, Math.abs(e.p[0]) + (e.r0 ?? e.r) * 1.12, e.petals ?? 0); }
  const S = hi ? big : small, M = hi ? marks : markS, sk = `${id}/${paintSize()}`, mk = `${sk}/${liveryKey(scheme)}/${tally}`; let worn = true;
  bindMaps(mat, S.take(sk, () => buildSkin(def, full.art, full.box, full.anchors, hi)), M.take(mk, () => buildMarks(def, full.box, sc, { hi, tally })));
  (full.anchors.bays ?? []).slice(0, 4).forEach((b, i) => mat.userData.u.uBay.value[i].set(...b));
  (full.anchors.bombs ?? []).slice(0, 6).forEach((b, i) => mat.userData.u.uBomb.value[i].set(b[0], b[1], b[2], b[3]));
  (full.anchors.ducts ?? []).slice(0, 2).forEach((d, i) => { const v = mat.userData.u.uDuct.value; v[i * 4].set(d.p[0], d.p[1], ...d.h); v[i * 4 + 1].set(d.p[2], d.k, d.to[2], d.n); v[i * 4 + 2].set(d.to[0], d.to[1], d.r, d.cut); v[i * 4 + 3].set(d.sk ?? 0, d.kx ?? 0, 0, 0); });
  // fresh copy of the node tree sharing geometry
  const def2 = def, k = src;
  const group = new THREE.Group(), nodes = {};
  const clone = (o, parent) => {
    const c = new THREE.Group(); c.name = o.name; c.matrixAutoUpdate = o.matrixAutoUpdate; parent.add(c);
    for (const ch of o.children) {
      if (ch.isMesh) { const g = ch.renderOrder === 5; const me = new THREE.Mesh(ch.geometry, g ? gl : mat); me.renderOrder = ch.renderOrder; me.layers.mask = ch.layers.mask; me.castShadow = !g; me.receiveShadow = !g; c.add(me); } else clone(ch, c);
    }
    if (k.nodes[o.name]) nodes[o.name] = hinge(k.nodes[o.name], c);
    return c;
  };
  for (const ch of k.group.children) { if (ch.isMesh) { const g = ch.renderOrder === 5; const me = new THREE.Mesh(ch.geometry, g ? gl : mat); me.renderOrder = ch.renderOrder; me.layers.mask = ch.layers.mask; me.castShadow = !g; me.receiveShadow = !g; group.add(me); } else clone(ch, group); }
  for (const n of Object.values(nodes)) if (n.name.startsWith('ext_')) n.obj.visible = false;
  const gearNodes = Object.values(nodes).filter((n) => n.gear || n.door || n.fold);
  if (folded) for (const n of Object.values(nodes)) { if (/^fold[RL]$/.test(n.name)) n.set((def.folds ?? 100) * (Math.PI / 180)); else if (/^swing[RL]$/.test(n.name) && def.sweep) n.set((def.sweep[2] - def.sweep[1] - (def.over ?? 0)) * (Math.PI / 180)); }
  /** Call when the jet leaves the scene, so its maps can be reused or let go. */
  const free = () => { if (!worn) return; worn = false; S.give(sk); M.give(mk); givePaint(mat); gl.dispose(); };
  return { gearNodes, def: def2, group, nodes, mat, glass: gl, u: mat.userData.u, anchors: k.anchors, box: full.box, tris: src.tris, free };
}

/** Opens or shuts the holes behind bomb doors and, on the F-35B, behind the doors for hovering. */
export function openHoles(jet, bay, hover = false) { let any = 0; (jet.anchors.bombs ?? []).slice(0, 6).forEach((b, i) => { const on = b.kind === 'stv' ? hover : bay; jet.u.uBombOpen.value[i] = on ? (b.up ? -1 : 100 + (b.roof ?? -99)) : 0; if (on) any = 1; }); jet.u.uOpen.value = any; }

/** The light model without paint, for the shadow it throws on the ground. */
export const plainModel = (id, stand) => geometry(TYPES[id] ? id : 'f16c', 1, stand).group;

/** The main colour of a paint, for pieces that fly off. */
export const paintTone = (id, scheme) => toneOf(TYPES[id] ?? TYPES.f16c, scheme);
export { liveryKey };

const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), ax = new THREE.Vector3();
function hinge(nd, obj) {
  return {
    name: nd.name, obj, pivot: nd.pivot, axis: nd.axis, up: nd.up, open: nd.open, gear: nd.gear, door: nd.door, fold: nd.fold, angle: 0,
    set(rad, sz = 1) {
      if (Math.abs(rad - this.angle) < 1e-4) return; this.angle = rad;
      const p = nd.pivot; m1.makeTranslation(p[0], p[1], p[2]); m2.makeRotationAxis(ax.set(...nd.axis), rad); m3.makeTranslation(-p[0], -p[1], -p[2]); if (sz !== 1) m2.scale(ax.set(1, 1, sz));
      obj.matrix.multiplyMatrices(m1, m2).multiply(m3); obj.matrixWorldNeedsUpdate = true;
    },
  };
}
