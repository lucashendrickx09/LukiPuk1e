// Turns an aircraft definition into something that can be put in a scene.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { applyScheme, bindAtlas, buildAtlas, glassMaterial, paintMaterial } from './paint.js';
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

export const TYPES = { f5e, f15a, f14d, f22a, a10a, f16c, f35a, mig23ml, mig29, su27, su57, su25, mig31, su35, miragef1, mirage2000, gripen, typhoon, seaharrier, tornado, rafale };

const geoCache = new Map(), atlasCache = new Map();

function geometry(id, lod) {
  const key = `${id}/${lod}`;
  if (!geoCache.has(key)) {
    const def = TYPES[id] ?? TYPES.f16c, k = new Kit({ lod });
    def.build(k);
    const m = new THREE.MeshBasicMaterial(), built = k.finish(def.cg, { material: m, glass: m, merge: lod > 0 });
    built.group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(built.group);
    built.box = { z0: bb.min.z - 0.05, z1: bb.max.z + 0.05, x: Math.max(-bb.min.x, bb.max.x) + 0.05, y0: bb.min.y - 0.05, y1: bb.max.y + 0.05 };
    geoCache.set(key, built);
  }
  return geoCache.get(key);
}

/** Builds a jet. lod 0 has every moving part; lod 1 is a single light mesh. */
/** Gear position 0 (stowed) to 1 (down): legs, doors and bays together. */
export function setGear(jet, t) {
  const door = Math.min(1, t * 2.5), leg = Math.max(0, Math.min(1, (t - 0.3) / 0.7)), e = leg * leg * (3 - 2 * leg);
  for (const n of jet.gearNodes) { if (n.gear) { n.obj.visible = t > 0.28; n.set((1 - e) * n.up * (Math.PI / 180)); } else if (n.fold) n.set(door * n.fold * (Math.PI / 180)); else { n.obj.visible = t > 0.02; n.set(door * n.open * (Math.PI / 180)); } }
  jet.u.uBayOpen.value = door;
}

export function buildJet(id, { scheme = 0, lod = 0, hi = lod === 0, tally = 0 } = {}) {
  const def = TYPES[id] ?? TYPES.f16c, full = geometry(id, 0), src = geometry(id, lod), sc = def.schemes[scheme % def.schemes.length];
  const mat = paintMaterial(), gl = glassMaterial(sc.glass ?? def.glass ?? '#14181c', sc.glassA ?? def.glassA ?? 0.32);
  applyScheme(mat, sc);
  const ak = `${id}/${scheme}/${hi}/${tally}`;
  if (!atlasCache.has(ak)) atlasCache.set(ak, buildAtlas(def, full.art, full.box, sc, { hi, tally }));
  bindAtlas(mat, atlasCache.get(ak));
  (full.anchors.bays ?? []).slice(0, 4).forEach((b, i) => mat.userData.u.uBay.value[i].set(...b));
  // fresh copy of the node tree sharing geometry
  const def2 = def, k = src;
  const group = new THREE.Group(), nodes = {};
  const clone = (o, parent) => {
    const c = new THREE.Group(); c.name = o.name; c.matrixAutoUpdate = o.matrixAutoUpdate; parent.add(c);
    for (const ch of o.children) {
      if (ch.isMesh) { const g = ch.renderOrder === 5; const me = new THREE.Mesh(ch.geometry, g ? gl : mat); me.renderOrder = ch.renderOrder; me.castShadow = !g; me.receiveShadow = !g; c.add(me); } else clone(ch, c);
    }
    if (k.nodes[o.name]) nodes[o.name] = hinge(k.nodes[o.name], c);
    return c;
  };
  for (const ch of k.group.children) { if (ch.isMesh) { const g = ch.renderOrder === 5; const me = new THREE.Mesh(ch.geometry, g ? gl : mat); me.renderOrder = ch.renderOrder; me.castShadow = !g; me.receiveShadow = !g; group.add(me); } else clone(ch, group); }
  const gearNodes = Object.values(nodes).filter((n) => n.gear || n.door || n.fold);
  return { gearNodes, def: def2, group, nodes, mat, glass: gl, u: mat.userData.u, anchors: k.anchors, box: full.box, tris: src.tris };
}

const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), ax = new THREE.Vector3();
function hinge(nd, obj) {
  return {
    name: nd.name, obj, pivot: nd.pivot, axis: nd.axis, up: nd.up, open: nd.open, gear: nd.gear, door: nd.door, fold: nd.fold, angle: 0,
    set(rad) {
      if (Math.abs(rad - this.angle) < 1e-4) return; this.angle = rad;
      const p = nd.pivot; m1.makeTranslation(p[0], p[1], p[2]); m2.makeRotationAxis(ax.set(...nd.axis), rad); m3.makeTranslation(-p[0], -p[1], -p[2]);
      obj.matrix.multiplyMatrices(m1, m2).multiply(m3); obj.matrixWorldNeedsUpdate = true;
    },
  };
}
