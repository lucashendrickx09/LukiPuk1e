// Developer page: renders one airframe from preset angles for checking shapes.
import * as THREE from 'three';
import { buildJet, openHoles, setGear, TYPES } from '../src/aircraft/index.js';
import { storeGeo, storeMaterial } from '../src/aircraft/stores.js'; import { WEAPONS } from '../src/data/weapons.js'; import { SHARED, setPaintSize } from '../src/aircraft/paint.js';

const W = 1280, H = 720;
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.9;
const scene = new THREE.Scene(); SHARED.r = r; setPaintSize(4096);
// simple outdoor light
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){vec3 v=normalize(d);vec3 c=mix(vec3(.75,.83,.95),vec3(.16,.32,.62),pow(max(v.y,0.),.5));c=mix(c,vec3(.24,.23,.21),smoothstep(.02,-.06,v.y));vec3 s=normalize(vec3(.55,.62,-.45));c+=vec3(1.,.85,.6)*pow(max(dot(v,s),0.),350.)*18.;gl_FragColor=vec4(c,1.);}' }));
const es = new THREE.Scene(); es.add(sky.clone());
const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(es, 0, 0.1, 1000).texture; scene.background = new THREE.Color('#9fb0bd');
const sun = new THREE.DirectionalLight('#fff3e0', 3.2); sun.position.set(22, 25, -18); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 80 }); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.02; scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200, 40, 40), new THREE.MeshStandardMaterial({ color: '#7d8082', roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

import { SEATS, SHAPES, rig } from '../src/sim/plane.js'; import { SEAT, SIZES } from '../src/data/shapes.js'; Object.assign(SHAPES, SIZES); Object.assign(SEATS, SEAT);
const hung = []; let jet = null;
/** Small pictures without shadows, for checks that need many. */
window.small = () => { r.setPixelRatio(0.5); r.shadowMap.enabled = false; sun.castShadow = false; };
window.types = () => Object.keys(TYPES);
window.withBays = Object.keys(TYPES).filter((id) => { const g = buildJet(id, { lod: 1 }), y = !!g.anchors.bombs?.length; g.free?.(); return y; });
window.ready = (async () => { await document.fonts.load('700 20px "Barlow Condensed"'); await document.fonts.ready; return true; })();
window.show = (id, o = {}) => {
  if (jet) { scene.remove(jet.group); jet.free?.(); } SHARED.uWearK.value = o.wear ?? 1; if (o.px) setPaintSize(o.px);
  const t0 = performance.now();
  jet = buildJet(id, { scheme: o.scheme ?? 0, lod: o.lod ?? 0, ...(o.stand ? { stand: true, lod: 1 } : {}) }); scene.add(jet.group);
  const t1 = performance.now();
  const D = Math.PI / 180, gearDown = o.gear ?? true;
  setGear(jet, typeof gearDown === 'number' ? gearDown : gearDown ? 1 : 0); for (const g of hung) scene.remove(g); hung.length = 0; if (o.load != null) { const R = rig(id, o.load), used = new Set([...R.groups.flatMap((x) => x.items), ...R.fixed].map((x) => x.st)); for (const n of Object.values(jet.nodes)) if (n.name.startsWith('ext_')) n.obj.visible = used.has(n.name.slice(4, -1)) && (n.name[4] !== 'b' || !!o.set?.bay); for (const it of [...R.groups.flatMap((x) => x.items), ...R.fixed]) { const m = new THREE.Mesh(storeGeo(it.w.id), storeMaterial()); m.position.copy(it.pos); m.rotation.z = it.drum?.a ?? 0; m.castShadow = true; scene.add(m); hung.push(m); } } for (const n of Object.values(jet.nodes)) if (o.hide && n.name.startsWith(o.hide)) n.obj.visible = false;
  for (const [k, v] of Object.entries(o.set ?? {})) for (const n of Object.values(jet.nodes)) if (n.name.startsWith(k)) n.set(v * D);
  jet.u.uBurn.value = o.burn ?? 0; jet.u.uNoz.value = o.burn ? (jet.anchors.exhaust?.[0].open ?? 0.2) : 0;
  for (const h of o.hits ?? []) jet.u.uHits.value[(o.hits).indexOf(h)].set(...h);
  { const bay = Object.keys(o.set ?? {}).some((k) => k.startsWith('bay')), c = o.conv ?? 0; openHoles(jet, bay || c > 0, c > 0); if (c) for (const n of Object.values(jet.nodes)) { if (n.name.startsWith('stv')) n.set(n.open * c * D); if (n.name.startsWith('swv')) n.set((c * 92 / 3) * D, n.name === 'swvC' ? 1 - 0.45 * c : 1); if (n.name.startsWith('bayB')) n.set(-90 * c * D); } } { const h = Math.max(13, jet.box.x * 1.1, (jet.box.z1 - jet.box.z0) * 0.6); Object.assign(sun.shadow.camera, { left: -h, right: h, top: h, bottom: -h, far: 60 + h * 2 }); sun.position.set(22, 25, -18).multiplyScalar(h / 13); sun.shadow.camera.updateProjectionMatrix(); }
  const V = window.aim(o); return { build: Math.round(t1 - t0), ...V, tris: jet.tris, calls: r.info.render.calls, box: jet.box };
};
/** Draws the jet that is there from another place. */
window.aim = (o) => {
  const D = Math.PI / 180; ground.visible = o.ground ?? true; ground.position.y = jet.box.y0 + 0.05;
  const L = jet.box.z1 - jet.box.z0, c = new THREE.Vector3(o.cx ?? 0, (o.cy ?? 0), (o.cz ?? (jet.box.z0 + jet.box.z1) / 2));
  let cam;
  if (o.ortho) { const h = (o.size ?? Math.max(L, Math.abs(o.el ?? 0) > 80 ? jet.box.x * 3.4 : 0) * 1.06) / 2; cam = new THREE.OrthographicCamera(-h, h, h * H / W, -h * H / W, 0.1, 200); } else cam = new THREE.PerspectiveCamera(o.fov ?? 28, W / H, 0.05, 1000);
  const az = (o.az ?? 215) * D, el = (o.el ?? 14) * D, d = o.rel && o.dist ? o.dist * Math.max(L, jet.box.x * 2 * 0.95) : o.dist ?? L * 1.9;
  cam.position.set(c.x + Math.sin(az) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(az) * Math.cos(el) * d);
  if (o.duct != null) { const q = jet.anchors.ducts?.[o.duct]; if (!q) return { none: true }; c.set(...q.p); if (o.off) c.add(new THREE.Vector3(...o.off)); cam.position.set(c.x + Math.sin(az) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(az) * Math.cos(el) * d); }
  if (Math.abs(o.el ?? 0) > 89) cam.up.set(o.ortho === 'nl' ? 0 : -1, 0, 0);
  cam.lookAt(c); if (o.x != null) { cam.position.x += o.x; }
  cam.layers.enableAll(); window.lastCam = cam; const t1 = performance.now(); r.render(scene, cam); const t2 = performance.now(); if (!o.once) r.render(scene, cam); return { render: Math.round(t2 - t1), L };
};
/** A small picture of a jet in the air on nothing at all, cut to its size: a WebP as a data address. */
window.card = (id, { w = 320, h = 150, q = 0.72, az = 230, el = 19, roll = 0, scheme = 0, light = 1.36 } = {}) => {
  scene.background = null; r.setClearColor(0, 0); r.setPixelRatio(1.5); window.show(id, { scheme, gear: false, load: 0, ground: false, once: 1, az, el, rel: 1, dist: 2.1 }); jet.group.rotation.z = roll; r.toneMappingExposure = light; window.aim({ ground: false, az, el, rel: 1, dist: 2.1 }); r.toneMappingExposure = 0.9; jet.group.rotation.z = 0;
  const c = r.domElement, t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, t.width, t.height).data; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (let Y = 0; Y < t.height; Y++) for (let X = 0; X < t.width; X++) if (d[(Y * t.width + X) * 4 + 3] > 24) { x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
  const k = Math.min((w - 4) / (x1 - x0), (h - 4) / (y1 - y0)), W2 = (x1 - x0) * k, H2 = (y1 - y0) * k, o = document.createElement('canvas'); o.width = w; o.height = h; const y = o.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(t, x0, y0, x1 - x0, y1 - y0, (w - W2) / 2, (h - H2) / 2, W2, H2); return o.toDataURL('image/webp', q);
};
/** What lies under a point of the last picture (0..1 from the top left), front to back. */
window.probe = (x, y, n = 6) => { const R = new THREE.Raycaster(); R.layers.enableAll(); jet.group.updateMatrixWorld(true); R.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), window.lastCam); return R.intersectObject(jet.group, true).slice(0, n).map((h) => { const a = h.object.geometry.attributes, f = h.face, q = (k) => (a[k] ? [f.a, f.b, f.c].map((i) => +a[k].getX(i).toFixed(3)) : null); return { d: +h.distance.toFixed(3), p: h.point.toArray().map((v) => +v.toFixed(3)), n: f.normal.toArray().map((v) => +v.toFixed(2)), mat: a.aMat ? [a.aMat.getX(f.a), a.aMat.getY(f.a), a.aMat.getZ(f.a), a.aMat.getW(f.a)] : null, col: q('color'), back: f.normal.clone().transformDirection(h.object.matrixWorld).dot(R.ray.direction) > 0, name: h.object.name || h.object.parent?.name }; }); };
/** Shows part of a map on its own. which: uLines, uZones, uDecals or uGrain; ch: 0..3 for one channel, 4 for colour. */
window.atlas = ({ which = 'uLines', x = 0.5, y = 0.5, w = 1, ch = 4 } = {}) => { const t = jet.mat.userData.u[which].value, im = t.image, k = (w * (im.width / im.height) * H) / W; const m = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: t }, c: { value: new THREE.Vector4(x - w / 2, y - k / 2, w, k) }, ch: { value: ch } }, vertexShader: 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec4 c; uniform int ch; void main(){ vec2 p=c.xy+vec2(u.x,1.-u.y)*c.zw; vec4 v=texture2D(t,p); gl_FragColor=vec4(ch>3?v.rgb:vec3(v[ch]),1.); }' }), s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); s.children[0].frustumCulled = false; const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.render(s, new THREE.Camera()); r.toneMapping = tm; return { size: [im.width, im.height] }; };

window.stores = (o = 0, n = 24) => { const { from = 0, looks = null, open = false, cam: C = [0, 13, 14], at = [0, 0.6, 0], fov = 33, gap = 0.95, rows = 8, wide = 6 } = typeof o === 'object' ? o : { from: o };
  if (jet) { scene.remove(jet.group); jet = null; } const g = new THREE.Group(), seen = new Set(); let i = 0, t = 0; const list = Object.values(WEAPONS).filter((w) => w.look && (!looks || looks.includes(w.look)) && !seen.has(w.look) && seen.add(w.look)).slice(from, from + n);
  for (const w of list) { const m = new THREE.Mesh(storeGeo(w.id, open), storeMaterial()); m.castShadow = true; m.position.set(Math.floor(i / rows) * wide - (Math.ceil(list.length / rows) - 1) * wide / 2, 1, (i % rows) * gap - (rows - 1) * gap / 2); m.rotation.y = Math.PI / 2; g.add(m); i++; t += m.geometry.index.count / 3; } scene.add(g); jet = { group: g }; ground.visible = true; ground.position.y = 0; const cam = new THREE.PerspectiveCamera(fov, W / H, 0.05, 500); cam.position.set(...C); cam.lookAt(...at); r.render(scene, cam); return { list: list.map((w) => w.look), tris: Math.round(t / i) };
};
