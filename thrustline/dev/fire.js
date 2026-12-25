// Developer page: one jet, the sky and nothing else, for tuning flames, smoke and explosions quickly.
import * as THREE from 'three';
import { World } from '../src/world/world.js';
import { TIMES } from '../src/world/atmo.js';
import { buildJet, setGear } from '../src/aircraft/index.js';
const w = (window.w = new World(document.getElementById('c'))), D = Math.PI / 180; let jet, id;
window.ready = (async () => { await document.fonts.load('700 20px "Barlow Condensed"'); return true; })();
const at = new THREE.Vector3(), V3 = THREE.Vector3; let last = '';
/** views: when, id, q, az, el, d, fov, off, ab, ru, n frames of dt, js run once (w, V3, at), fx run every frame (w, i, V3, at) */
window.shot = (o) => {
  const q = o.q ?? 'high', W = o.W ?? 1280, H = o.H ?? 720, k = [q, W, H, o.when, o.res].join(); if (k !== last) { w.gfx.setQuality(q); w.gfx.res = o.res ?? 'auto'; w.gfx.resize(W, H, o.dpr ?? 1); const t = TIMES[o.when ?? 'day']; w.atmo.set({ ...t, ground: [0.16, 0.17, 0.12] }); w.clouds.set({ cover: 0 }); w.fx.setTime(); last = k; } w.fx.clear();
  if (id !== (o.id ?? 'f16c')) { if (jet) { w.scene.remove(jet.group); jet.free(); } id = o.id ?? 'f16c'; jet = buildJet(id, { scheme: o.scheme ?? 0 }); setGear(jet, 0); w.scene.add(jet.group); }
  at.set(0, o.alt ?? 1500, 0); jet.group.position.copy(at); jet.group.updateMatrixWorld(true); jet.group.visible = o.jet !== false; const c = w.camera, off = new V3(...(o.off ?? [0, 0, 0])), az = (o.az ?? 90) * D, el = (o.el ?? 5) * D, d = o.d ?? 9;
  c.fov = o.fov ?? 42; c.updateProjectionMatrix(); c.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d).add(off).add(at); c.lookAt(at.clone().add(off)); w.atmo.shadowAt(at, 12);
  const ab = o.ab ?? 0, E = jet.anchors.exhaust, m = new THREE.Matrix4(), flame = 1; jet.u.uBurn.value = ab * w.fx.u.emi.value * flame; jet.u.uNoz.value = ab * (E?.[0]?.open ?? 0.2); if (o.js) (0, eval)('(' + o.js + ')')(w, V3, at);
  const F = o.fx && (0, eval)('(' + o.fx + ')'), n = o.n ?? 3; for (let i = 0; i < n; i++) { const dt = o.dt ?? 1 / 60; w.fx.begin(); if (ab && o.jet !== false) for (const x of E) { const r = x.r * (1 + (x.open ?? 0.2) * 0.9 * ab) * 0.93, L = (1.6 + 5.8 * ab) * (r / 0.5); m.makeTranslation(at.x + x.p[0], at.y + x.p[1], at.z + x.p[2] - 0.12); w.fx.plume(m, r, L, ab, o.ru ? 0.35 : 0.85, o.seed ?? 3); w.fx.heat(m, r * 1.05, L * 1.1 + 5, 0.35 + 0.65 * ab, 2); } if (F) F(w, i, V3, at); w.fx.update(dt); if (i < n - 2) { w.time += dt; continue; } w.render(dt); }
  return { exhaust: E?.length };
};
