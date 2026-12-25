// Developer page: free camera over any map, for screenshots.
import * as THREE from 'three';
import { World } from '../src/world/world.js';
import { buildJet, setGear } from '../src/aircraft/index.js';
const cv = document.getElementById('c'); let w;
window.ready = (async () => { await document.fonts.load('700 20px "Barlow Condensed"'); w = window.w = new World(cv); return true; })();
window.load = async (id, when, q, W = 1280, H = 720) => { const t = performance.now(); w.gfx.setQuality(q); w.gfx.resize(W, H, 1); await w.load(id, when); const T = w.terrain; return { ms: Math.round(performance.now() - t), bases: T.bases.map((b) => [b.x, Math.round(b.y), b.z]), towns: T.towns.length, h: [0, 1, 2, 3].map((i) => Math.round(T.height(i * 9000 - 13500, 0))) }; };
let jet;
window.shot = (o) => {
  if (o.jet && !jet) { jet = buildJet(o.jet); setGear(jet, 0); w.scene.add(jet.group); }
  const c = w.camera, g = o.agl != null ? Math.max(0, w.terrain.height(o.x, o.z)) + o.agl : o.y; c.fov = o.fov ?? 60; c.updateProjectionMatrix(); c.position.set(o.x, g, o.z); c.rotation.set((o.pitch ?? 0) * Math.PI / 180, -(o.hdg ?? 0) * Math.PI / 180, 0, 'YXZ');
  if (jet) { jet.group.visible = !!o.jet; const f = new THREE.Vector3(0, -0.12, -1).applyQuaternion(c.quaternion); jet.group.position.copy(c.position).addScaledVector(f, o.jd ?? 24); jet.group.rotation.set(0.1, -(o.hdg ?? 0) * Math.PI / 180 + (o.jy ?? 0.5), o.jr ?? 0.5, 'YXZ'); w.atmo.shadowAt(jet.group.position, 12); jet.u.uBurn.value = o.burn ?? 0; }
  if (o.js) (0, eval)(o.js);
  w.clouds.fresh = true; const t = performance.now(); const F = o.fx && (0, eval)('(' + o.fx + ')'); for (let i = 0; i < (o.n ?? 3); i++) { const dt = o.dt ?? 0.016; w.fx.begin(); if (F) F(w, i, THREE); w.fx.update(dt); if (o.fast && i < o.n - 3) continue; w.render(dt); } return { ms: Math.round(performance.now() - t), calls: w.gfx.r.info.render.calls, tris: w.gfx.r.info.render.triangles };
};
