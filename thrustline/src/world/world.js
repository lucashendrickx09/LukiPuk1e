// Ties the renderer, sky, ground and clouds together for one place and time.
import * as THREE from 'three';
import { FAR, Gfx } from './gfx.js';
import { Atmosphere, TIMES } from './atmo.js';
import { Clouds } from './clouds.js';
import { Terrain } from './terrain.js';
import { groundMaps } from './ground.js';
import { MAPS } from './maps.js';
import { Scenery } from './scenery.js';
import { Fleet } from './fleet.js';
import { Shade } from './shade.js';
import { FX } from './fx.js';
import { noiseTexture } from '../lib/noise.js';
import { nextFrame } from '../lib/util.js';
import { SHARED, setPaintSize } from '../aircraft/paint.js';

export class World {
  constructor(canvas) {
    this.gfx = new Gfx(canvas); this.scene = new THREE.Scene(); this.fxScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, FAR); this.noise = noiseTexture();
    this.atmo = new Atmosphere(this.gfx, this.scene); this.atmo.su.tNoise.value = this.noise;
    this.clouds = new Clouds(this.gfx, this.atmo); this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.time = 0;
    this.fx = new FX(this); this.fleet = new Fleet(this); this.k = 1; this.gfx.onQuality = (q) => setPaintSize(q.atlas); setPaintSize(this.gfx.q.atlas);
    this.gfx.onTargets = (w, h) => { this.clouds.resize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.onResize?.(w, h); };
  }

  /** Loads a map at a time of day. */
  async load(id, when, onProgress) {
    this.unload(); const m = MAPS[id], t = TIMES[when];
    this.map = m; this.atmo.set({ ...t, haze: t.haze * (m.haze ?? 1), ground: m.ground, aurora: t.moon && m.aurora ? 1 : 0 });
    this.clouds.set({ ...m.clouds, ...(t.moon ? { dense: 1 } : {}) });
    this.terrain = await new Terrain(id).build(this.noise, (p) => onProgress?.(p * 0.8)); this.terrain.shade(this.atmo.dir); onProgress?.(0.86);
    this.scene.add(this.terrain.createMesh(this.gfx.q, this.atmo, this.clouds, this.gfx.q.fine ? groundMaps(this.gfx.r, ...(this.gfx.q.fine > 1 ? [1024, 8] : [512, 4])).texture : null));
    await nextFrame(); this.scenery = new Scenery(this); this.scene.add(this.scenery.group); this.shade = this.gfx.q.shade ? new Shade(this) : null; this.fx.setTime(); this.fx.vents = (m.fires ?? []).filter((f) => f[5]).map(([x, z, , , c]) => ({ x, z, y: this.terrain.base(x, z) + 8, r: c, acc: 0, next: 3 + Math.random() * 6 })); this.fx.clear(); { const P = m.pal, k = m.dryRiver ? 1 : 0.55; this.fx.dirt = P.soil.map((v, i) => v * (1 - k) + P.sand[i] * k); } onProgress?.(1);
    return this.terrain;
  }
  unload() { this.shade?.dispose(); this.shade = null; this.fleet.clear(); if (this.scenery) { this.scene.remove(this.scenery.group); this.scenery.dispose(); this.scenery = null; } if (this.terrain) { this.scene.remove(this.terrain.group); this.terrain.dispose(); this.terrain = null; } }

  /** Where the sun stands in the picture: x, y, whether it is in front, and the picture's shape. */
  sunSpot(cam) { if (this.atmo.moon) return null; const v = _v.copy(this.atmo.dir).transformDirection(cam.matrixWorldInverse); if (v.z > -0.05) return null; const P = cam.projectionMatrix.elements, x = 0.5 - (v.x * P[0] + v.y * P[4]) / v.z / 2, y = 0.5 - (v.x * P[1] + v.y * P[5]) / v.z / 2; return x < -0.2 || y < -0.2 || x > 1.2 || y > 1.2 ? null : _s.set(x, y, 1, this.gfx.h / this.gfx.w); }

  /** Canopies go on after the clouds, so a cloud shows through the glass and never covers what it reflects. */
  glass(cam) { const g = this.gfx, r = g.r, S = this.scene; SHARED.tDep.value = g.scene.depthTexture; SHARED.uDep.value = 1; cam.layers.set(1); r.shadowMap.autoUpdate = S.matrixWorldAutoUpdate = false; r.setRenderTarget(g.comp); r.render(S, cam); r.shadowMap.autoUpdate = S.matrixWorldAutoUpdate = true; cam.layers.set(0); }

  render(dt) {
    this.time += dt; const g = this.gfx, r = g.r, cam = this.camera; r.info.reset(); g.focal = cam.projectionMatrix.elements[5] / 2;
    cam.updateMatrixWorld(); this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pv);
    this.fx.nuclear(); this.atmo.update(cam.position.y, this.time); this.terrain?.update(cam.position, this.frustum, this.time, this.atmo); this.scenery?.update(cam, this.frustum); this.fleet.update(this.k); this.beforeRender?.(cam, this.frustum); this.shade?.render(cam, this.time, this.casters);
    r.setRenderTarget(g.scene); r.clear(true, true, false); r.render(this.scene, cam);
    this.clouds.render(cam, this.time); this.glass(cam); { const C = this.clouds, on = C.on && C.a; this.fx.u.tCl.value = on ? C.s.texture : null; this.fx.u.clB.value.set(C.base, C.top, on ? 1 : 0); }
    this.fx.flush(); this.fx.u.tDepth.value = g.scene.depthTexture; this.fx.u.res.value.set(g.w, g.h);
    if (this.fxScene.children.length) { r.setRenderTarget(g.comp); r.render(this.fxScene, cam); }
    if (this.fx.shimmer && g.bend) { r.setRenderTarget(g.bend); r.clear(true, false, false); this.fx.u.res.value.set(g.bend.width, g.bend.height); r.render(this.fx.heatScene, cam); this.fx.u.res.value.set(g.w, g.h); }
    g.finish(this.time, this.fx.shimmer, this.sunSpot(cam));
  }
}
const _v = new THREE.Vector3(), _s = new THREE.Vector4();
