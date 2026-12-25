// Ties the renderer, sky, ground and clouds together for one place and time.
import * as THREE from 'three';
import { FAR, Gfx } from './gfx.js';
import { Atmosphere, TIMES } from './atmo.js';
import { Clouds } from './clouds.js';
import { Terrain } from './terrain.js';
import { MAPS } from './maps.js';
import { Scenery } from './scenery.js';
import { FX } from './fx.js';
import { noiseTexture } from '../lib/noise.js';
import { nextFrame } from '../lib/util.js';

export class World {
  constructor(canvas) {
    this.gfx = new Gfx(canvas); this.scene = new THREE.Scene(); this.fxScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, FAR); this.noise = noiseTexture();
    this.atmo = new Atmosphere(this.gfx, this.scene); this.atmo.su.tNoise.value = this.noise;
    this.clouds = new Clouds(this.gfx, this.atmo); this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.time = 0;
    this.fx = new FX(this);
    this.gfx.onTargets = (w, h) => { this.clouds.resize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.onResize?.(w, h); };
  }

  /** Loads a map at a time of day. */
  async load(id, when, onProgress) {
    this.unload(); const m = MAPS[id], t = TIMES[when];
    this.map = m; this.atmo.set({ ...t, haze: t.haze * (m.haze ?? 1), ground: m.ground });
    this.clouds.set({ ...m.clouds, ...(t.moon ? { dense: 1 } : {}) });
    this.terrain = await new Terrain(id).build(this.noise, (p) => onProgress?.(p * 0.8)); this.terrain.shade(this.atmo.dir); onProgress?.(0.86);
    this.scene.add(this.terrain.createMesh(this.gfx.q, this.atmo, this.clouds));
    await nextFrame(); this.scenery = new Scenery(this); this.scene.add(this.scenery.group); this.fx.setTime(); this.fx.clear(); { const P = m.pal, k = m.dryRiver ? 1 : 0.55; this.fx.dirt = P.soil.map((v, i) => v * (1 - k) + P.sand[i] * k); } onProgress?.(1);
    return this.terrain;
  }
  unload() { if (this.scenery) { this.scene.remove(this.scenery.group); this.scenery.dispose(); this.scenery = null; } if (this.terrain) { this.scene.remove(this.terrain.group); this.terrain.dispose(); this.terrain = null; } }

  render(dt) {
    this.time += dt; const g = this.gfx, r = g.r, cam = this.camera; r.info.reset();
    cam.updateMatrixWorld(); this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pv);
    this.atmo.update(cam.position.y, this.time); this.terrain?.update(cam.position, this.frustum, this.time, this.atmo); this.scenery?.update(cam, this.frustum); this.beforeRender?.(cam, this.frustum);
    r.setRenderTarget(g.scene); r.clear(true, true, false); r.render(this.scene, cam);
    this.clouds.render(cam, this.time);
    this.fx.flush(); this.fx.u.tDepth.value = g.scene.depthTexture; this.fx.u.res.value.set(g.w, g.h);
    if (this.fxScene.children.length) { r.setRenderTarget(g.comp); r.render(this.fxScene, cam); }
    g.finish(this.time);
  }
}
