// Developer page: free camera over any map, for screenshots.
import * as THREE from 'three';
import { World } from '../src/world/world.js';
import { buildJet, setGear } from '../src/aircraft/index.js';
const cv = document.getElementById('c'); let w;
window.ready = (async () => { await Promise.all([500, 700].map((k) => document.fonts.load(`${k} 20px "Barlow Condensed"`))); w = window.w = new World(cv); return true; })();
window.load = async (id, when, q, W = 1280, H = 720) => { const t = performance.now(); w.gfx.setQuality(q); w.gfx.resize(W, H, 1); await w.load(id, when); const T = w.terrain; return { ms: Math.round(performance.now() - t), bases: T.bases.map((b) => [b.x, Math.round(b.y), b.z]), towns: T.towns.length, h: [0, 1, 2, 3].map((i) => Math.round(T.height(i * 9000 - 13500, 0))) }; };
let jet;
window.shot = (o) => {
  if (o.jet && !jet) { jet = buildJet(o.jet); setGear(jet, 0); w.scene.add(jet.group); }
  const c = w.camera, g = o.agl != null ? Math.max(0, w.terrain.height(o.x, o.z)) + o.agl : o.y; c.fov = o.fov ?? 60; c.updateProjectionMatrix(); c.position.set(o.x, g, o.z); c.rotation.set((o.pitch ?? 0) * Math.PI / 180, -(o.hdg ?? 0) * Math.PI / 180, 0, 'YXZ');
  if (jet) { jet.group.visible = !!o.jet; const f = new THREE.Vector3(0, -0.12, -1).applyQuaternion(c.quaternion); jet.group.position.copy(c.position).addScaledVector(f, o.jd ?? 24); jet.group.rotation.set(0.1, -(o.hdg ?? 0) * Math.PI / 180 + (o.jy ?? 0.5), o.jr ?? 0.5, 'YXZ'); w.atmo.shadowAt(jet.group.position, 12); jet.u.uBurn.value = o.burn ?? 0; }
  if (o.js) (0, eval)(o.js); if (o.base) window.base(o.base);
  w.clouds.fresh = true; const t = performance.now(); const F = o.fx && (0, eval)('(' + o.fx + ')'); for (let i = 0; i < (o.n ?? 3); i++) { const dt = o.dt ?? 0.016; w.fx.begin(); if (F) F(w, i, THREE); w.fx.update(dt); if (o.fast && i < o.n - 3) continue; w.render(dt); } return { ms: Math.round(performance.now() - t), calls: w.gfx.r.info.render.calls, tris: w.gfx.r.info.render.triangles };
};
import { Terrain } from '../src/world/terrain.js';
import { paintChart } from '../src/ui/chart.js';
/** Builds a terrain without drawing it and hands back a painter that returns a small picture. */
window.chart = async (id) => { const T = await new Terrain(id).build(w.noise); return { T, paint: (t, px, span, x, z, o) => { const a = paintChart(t, px, span, x, z, o), c = document.createElement('canvas'); c.width = c.height = px / 2; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, px / 2, px / 2); return c.toDataURL('image/webp', 0.8); } }; };
import { KINDS } from '../src/sim/ground.js';
import { SHIPS } from '../src/data/ships.js';
/** Stands models of ground units or ships round a point: [[type, dx, dz, turn], ...]. */
window.show = (x, z, list, tint = '#6e7458') => { const T = w.terrain, U = list.map(([type, dx, dz, ry = 0]) => { const k = SHIPS[type] ?? KINDS[type] ?? {}, X = x + dx, Z = z + dz, y = k.ship ? 0 : T.surface(X, Z); return { type, k, speed: k.ship ? k.speed ?? 8 : 0, pos: new THREE.Vector3(X, y, Z), up: k.ship || k.upright ? undefined : T.normal(X, Z, new THREE.Vector3()), ry, tint: k.tint ? tint : undefined }; }); w.scenery.setUnits(U); w.atmo.shadowAt(U[0].pos.clone().setY(U[0].k.deck ? 20 : U[0].pos.y), U[0].k.deck ? 90 : 60); return U; };
/** A company's yard: {lv, sign, at: [x, z, y], az, el, r, fov, half, jets: [ids]} in the yard's own measure. */
const parked = []; window.base = (o) => {
  const S = w.scenery; S.grow({ ...(o.lv ?? {}), sign: o.sign ?? { e: 2, c: 0, t: 'The Ferrymen' } }); const Y = S.yard; Y.settle() && Y.bake(); const [x, z, y] = o.at ?? [0, 0, 6], T = Y.at(x, z, y), c = w.camera, e = (o.el ?? 20) * Math.PI / 180, a = (o.az ?? 0) * Math.PI / 180, d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).applyAxisAngle(new THREE.Vector3(0, 1, 0), Y.ry);
  c.fov = o.fov ?? 36; c.updateProjectionMatrix(); c.position.copy(T).addScaledVector(d, o.r ?? 150); c.lookAt(T); c.updateMatrixWorld(); w.atmo.shadowAt(T, o.half ?? 100); for (const j of parked.splice(0)) w.scene.remove(j.group);
  (o.jets ?? []).forEach((id, i, l) => { const j = buildJet(id, { scheme: 0, stand: true, folded: false, tally: 0 }), X = [62, 40, 18, -4, -26, -48, -70][i]; Y.at(X, -52, 0, j.group.position); j.group.position.y = w.terrain.bases[0].y - j.box.y0 + 0.02; j.group.rotation.y = Y.ry; j.group.traverse((q) => { q.frustumCulled = false; }); w.scene.add(j.group); parked.push(j); });
};
