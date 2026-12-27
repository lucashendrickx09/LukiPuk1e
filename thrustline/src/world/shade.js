// Shadows on the ground around the camera. Whatever stands there or flies low is laid flat along the
// sunlight into one picture seen from above, and the ground and the ships' decks read it. Red holds what
// stays put, drawn again only after the camera has gone some way; green holds what moves; blue holds the
// ships themselves, whose shadows lie on the sea and not on their own decks.
import * as THREE from 'three';
import { smooth } from '../lib/util.js';

const BEND = 0.3; // the picture is about four times finer in its middle than it would be evenly spread
export const SHADE = { tShd: { value: null }, shO: { value: new THREE.Vector4(0, 0, 1, 0) } };
/** tlShades(place): how much of the direct sunlight is blocked there, 0 to 1, by each of the three. */
export const SHADE_GLSL = `
uniform sampler2D tShd; uniform vec4 shO;
vec3 tlShades(vec2 p){ vec2 q=(p-shO.xy)/shO.z; float e=max(abs(q.x),abs(q.y)); q=clamp(q,-1.,1.); q*=${(1 + BEND).toFixed(2)}/(abs(q)+${BEND.toFixed(2)}); return texture2D(tShd,q*.5+.5).rgb*(1.-smoothstep(.86,.99,e))*shO.w; }
float tlShade(vec2 p){ vec3 s=tlShades(p); return max(s.r,max(s.g,s.b)); }
`;
/** tlPut(place): where a place on the ground lies in the picture. fall: how far a shadow reaches per metre of height. */
export const PUT_GLSL = `
uniform vec3 shA; uniform vec2 fall;
vec4 tlPut(vec2 s){ vec2 q=(s-shA.xy)/shA.z; return vec4(q*${(1 + BEND).toFixed(2)}/(abs(q)+${BEND.toFixed(2)}),0.,1.); }
`;
export const DARKEN = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
const VS = `${PUT_GLSL}
#ifdef FOOT
attribute vec2 foot;
#endif
varying float vK;
void main(){ vec4 w=instanceMatrix*vec4(position,1.);
#ifdef FOOT
 float g=foot.x; vK=foot.y;
#else
 float g=instanceMatrix[3].y; vK=1.;
#endif
 gl_Position=tlPut(w.xz+fall*max(0.,w.y-g)); }`;
const FS = 'varying float vK; uniform vec3 ch; void main(){ gl_FragColor=vec4(ch*vK,0.); }';

/** All solid parts of an aircraft or a ship as one bare mesh. */
function bare(group) {
  group.updateWorldMatrix(true, true); const inv = group.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), P = [];
  group.traverse((o) => { if (!o.isMesh || o.renderOrder === 5) return; for (let q = o; q && q !== group; q = q.parent) if (!q.visible) return; const p = o.geometry.attributes.position, I = o.geometry.index; m.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < (I ? I.count : p.count); i++) { v.fromBufferAttribute(p, I ? I.getX(i) : i).applyMatrix4(m); P.push(v.x, v.y, v.z); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
}
const bares = new Map();

/** Aircraft or ships of all types at once: put() them one by one between begin() and end(). */
class Flock {
  constructor(scene, mat) { this.scene = scene; this.mat = mat; this.all = new Map(); }
  begin() { for (const s of this.all.values()) s.n = 0; this.sum = 0; }
  put(key, group, M, ground, k = 1) {
    let s = this.all.get(key); if (!s || s.n === s.max) { const max = (s?.max ?? 2) * 2, n = s?.n ?? 0, old = s?.m; if (!bares.has(key)) bares.set(key, bare(group)); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', bares.get(key).attributes.position); const f = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('foot', f); const m = new THREE.InstancedMesh(g, this.mat, max); m.frustumCulled = false; if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); f.array.set(s.f.array); this.scene.remove(old); old.dispose(); } this.scene.add(m); this.all.set(key, (s = { m, f, n, max })); }
    s.m.setMatrixAt(s.n, M); s.f.setXY(s.n++, ground, k); const e = M.elements; this.sum = (this.sum * 31 + Math.round((e[12] + e[13] * 3 + e[14] * 7 + e[0] * 11 + e[5] * 13 + e[9] * 17) * 50) + Math.round(k * 99)) % 1e9;
  }
  end() { for (const s of this.all.values()) { s.m.count = s.n; s.m.visible = s.n > 0; if (s.n) s.m.instanceMatrix.needsUpdate = s.f.needsUpdate = true; } }
  dispose() { for (const s of this.all.values()) { s.m.dispose(); s.f = null; } this.all.clear(); }
}

export class Shade {
  constructor(world) {
    this.w = world; const { gfx, scenery, atmo } = world, n = Math.min(gfx.q.shade, gfx.r.capabilities.maxTextureSize), d = atmo.dir, k = 1 / Math.max(0.09, d.y); this.fall = new THREE.Vector2(-d.x * k, -d.z * k); this.steep = k;
    this.reach = this.least = Math.max(520, (scenery.forest.rad ?? 0) * 1.03); this.u = { shA: { value: new THREE.Vector3(0, 0, this.reach) }, fall: { value: this.fall } };
    this.rt = new THREE.WebGLRenderTarget(n, n, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4 });
    const mat = (x, y, foot, z = 0) => new THREE.ShaderMaterial({ uniforms: { ...this.u, ch: { value: new THREE.Vector3(x, y, z) } }, vertexShader: VS, fragmentShader: FS, defines: foot ? { FOOT: 1 } : {}, ...DARKEN }); this.mats = [mat(1, 0), mat(0, 1), mat(1, 0, 1), mat(0, 1, 1), mat(0, 0, 1, 1)];
    this.still = new THREE.Scene(); this.live = new THREE.Scene(); this.cam = new THREE.Camera(); this.stay = new Flock(this.still, this.mats[2]); this.move = new Flock(this.live, this.mats[3]); this.ships = new Flock(this.live, this.mats[4]); this.twins = new Map(); this.age = 9; this.at = new THREE.Vector2(1e9, 0); this.sums = [0, 0]; this.had = false;
    // wipes green and blue and leaves red alone
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const wipe = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.,0.,0.,1.); }', transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor })); wipe.frustumCulled = false; wipe.renderOrder = -9; this.live.add(wipe); this.wipe = wipe;
    this.trees = scenery.forest.shed?.(this.u) ?? null; if (this.trees) this.still.add(this.trees); SHADE.tShd.value = this.rt.texture;
  }
  /** The same things as another mesh draws, laid flat. */
  twin(m, scene, mat) { let t = this.twins.get(m); if (!t) { t = new THREE.InstancedMesh(m.geometry, mat, 0); t.instanceMatrix = m.instanceMatrix; t.frustumCulled = false; scene.add(t); this.twins.set(m, t); } t.count = m.count; return t; }
  /** How far away along the light the ground lies under something in the air, and how high it is there. */
  ground(p) { const T = this.w.terrain; let g = Math.max(0, T.height(p.x, p.z)); for (let i = 0; i < 3; i++) { const h = Math.max(0, p.y - g); g = Math.max(0, T.height(p.x + this.fall.x * h, p.z + this.fall.y * h)); } return g; }

  /** How far the picture reaches. Out at sea it widens, so that ships further off have their shadow too; only near a flight deck it stays small and sharp for the aircraft there. */
  span(p, high) { let near = 1e9, deck = 1e9; if (this.w.terrain.height(p.x, p.z) < 1) for (const s of this.w.fleet.all.values()) if (s.g.visible) { const d = Math.hypot(s.pos.x - p.x, s.pos.z - p.z, high) - s.K.L * 0.5; near = Math.min(near, d); if (s.K.deck) deck = Math.min(deck, d); } const want = near < 4200 ? Math.min(3400, deck * 1.25 + 380) : 0; return this.least * 1.18 ** Math.max(0, Math.ceil(Math.log(Math.max(want, 1) / this.least) / Math.log(1.18))); }

  /** casters(put): the stage lists its aircraft: put(stays, key, group, matrix, ground, strength). */
  render(cam, time, casters) {
    const w = this.w, r = w.gfx.r, p = cam.position, T = w.terrain, high = p.y - Math.max(0, T.height(p.x, p.z)), R = this.span(p, high), wide = R !== this.reach, k = 1 - smooth(R * 1.1, R * 1.6, high); this.reach = R; SHADE.shO.value.w = k; if (k <= 0) { this.at.x = 1e9; return; }
    const near = (x, z, m = 60) => Math.abs(x - p.x) < R + m && Math.abs(z - p.z) < R + m; this.stay.begin(); this.move.begin(); this.ships.begin(); for (const s of w.fleet.all.values()) if (s.g.visible && near(s.pos.x, s.pos.z, s.K.L * 0.5 + 60)) this.ships.put(`ship/${s.u.type}`, s.m, s.g.matrix, 0); this.ships.end();
    casters?.((stays, key, group, M, ground, dark) => { const e = M.elements; if (near(e[12], e[14])) (stays ? this.stay : this.move).put(key, group, M, ground, dark); }); this.stay.end(); this.move.end();
    let sum = (this.move.sum * 31 + this.ships.sum) % 1e9, some = sum !== 0; for (const m of w.scenery.units.values()) { const on = m.count > 0 && m.userData.list.some((u) => near(u.pos.x, u.pos.z, 200)); if (on || this.twins.has(m)) this.twin(m, this.live, this.mats[1]).visible = on; if (on) { some = true; sum = (sum * 31 + m.instanceMatrix.version * 7 + m.count) % 1e9; } } for (const m of this.twins.keys()) if (m.gone) { this.twins.get(m).removeFromParent(); this.twins.delete(m); }
    const far = Math.hypot(p.x - this.at.x, p.z - this.at.y), redo = wide || far > R * 0.07 || time - this.age > 2.5 || time < this.age || this.stay.sum !== this.sums[0]; if (!redo && sum === this.sums[1]) return; const old = r.getRenderTarget(), tex = this.rt.texture;
    this.cam.position.copy(p); this.cam.updateMatrixWorld(); r.setRenderTarget(this.rt); tex.generateMipmaps = !some;
    if (redo) {
      this.age = time; this.at.set(p.x, p.z); this.sums[0] = this.stay.sum; this.u.shA.value.set(p.x, p.z, R); SHADE.shO.value.set(p.x, p.z, R, k); this.trees?.userData.place(p);
      const Y = w.scenery.yard; if (Y) this.twin(Y.solid, this.still, this.mats[0]).visible = near(Y.o.x, Y.o.z, 200);
      for (const t of w.scenery.towns) { const on = Math.hypot(t.x - p.x, t.z - p.z) < R * 1.42 + t.r; if (!on && !t.flat) continue; t.flat = true; for (const m of t.g.children) this.twin(m, this.still, this.mats[0]).visible = on; }
      r.clear(true, false, false); r.render(this.still, this.cam);
    }
    if (some || (this.had && !redo)) { tex.generateMipmaps = true; this.wipe.visible = !redo; r.render(this.live, this.cam); } this.had = some; this.sums[1] = sum; r.setRenderTarget(old);
  }
  dispose() { SHADE.shO.value.w = 0; SHADE.tShd.value = null; this.rt.dispose(); this.stay.dispose(); this.move.dispose(); this.ships.dispose(); for (const m of this.mats) m.dispose(); this.wipe.geometry.dispose(); this.wipe.material.dispose(); this.trees?.geometry.dispose(); this.trees?.material.dispose(); this.twins.clear(); }
}
