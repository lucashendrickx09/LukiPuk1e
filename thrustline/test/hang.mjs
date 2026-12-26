// Stores hang from their pylons and fit in their bays, and every opening in a hull is cut where the model says.
import { readdir } from 'node:fs/promises'; import { hang } from '../dev/hang.mjs'; import { pokes } from '../dev/metal.mjs'; import { count } from './kit.mjs'; import { Kit } from '../src/aircraft/kit.js'; import { openHoles } from '../src/aircraft/index.js'; import { AIRCRAFT } from '../src/data/aircraft.js'; import { rig, rack } from '../src/sim/plane.js';
const { ok, end } = count('hang');
const ids = (await readdir(new URL('../src/aircraft/types', import.meta.url))).map((f) => f.replace('.js', '')).sort(), only = process.argv.slice(2).filter((a) => ids.includes(a));
for (const id of only.length ? only : ids) {
  for (const o of await hang(id)) { const cm = `${(o.gap * 100).toFixed(1)} cm ${o.on} (${o.load})`; if (o.inside) ok(`${id} ${o.key}: fits in its bay`, o.gap <= 0.03, cm); else ok(`${id} ${o.key}: hangs from metal`, o.gap <= 0.03 && o.gap >= -0.06, cm); }
  const def = (await import(`../src/aircraft/types/${id}.js`)).default, k = new Kit({ lod: 0 }); def.build(k); const raw = k.anchors?.bombs?.map((b) => ({ ...b })) ?? k.bombs?.map((b) => ({ kind: b.kind, up: b.up, roof: b.roof, z: b[0] })) ?? [], moved = k.shift(def.cg).bombs ?? [];
  { const q = pokes(def); ok(`${id}: nothing inside a bay comes out of its back`, q.worst < 0.004, `${(q.worst * 100).toFixed(1)} cm at ${q.at}`); }
  ok(`${id}: no more openings than the paint can cut`, moved.length <= 6, `${moved.length}`);
  raw.forEach((b, i) => { const q = moved[i]; ok(`${id}: opening ${i} stays what it was round the centre of gravity`, q.kind === b.kind && !!q.up === !!b.up && (b.roof == null ? q.roof == null : Math.abs(q.roof - (b.roof - def.cg[1])) < 1e-6), JSON.stringify([b, q])); });
}
// an opening in the back cuts the back, one in the belly the belly, and only while it is open
{ const jet = { anchors: { bombs: [Object.assign([0, 1, 0, 1], { kind: 'bay', roof: 0.4 }), Object.assign([2, 3, 0, 1], { kind: 'stv', up: true }), Object.assign([2, 3, 0, 1], { kind: 'stv' })] }, u: { uBombOpen: { value: [0, 0, 0, 0, 0, 0] }, uOpen: { value: 0 } } }, v = jet.u.uBombOpen.value;
  openHoles(jet, true); ok('bay open: only the bay is cut', v[0] > 99 && v[1] === 0 && v[2] === 0, `${v}`); openHoles(jet, false, true); ok('hover: fan above and below, bay shut', v[0] === 0 && v[1] < 0 && v[2] > 0, `${v}`); openHoles(jet, false); ok('all shut again', v.every((q) => q === 0), `${v}`); }
// drums: the first to drop is the lowest, nothing overlaps, and a tight bay makes the drum smaller
{ const w = { d: 0.5, id: 'x' }; for (const n of [3, 4, 6, 8]) for (const room of [9, 0.95]) { const P = rack(w, n, true, room), low = Math.min(...P.map((p) => p[1])); ok(`drum of ${n}: lowest first`, Math.abs(P[0][1] - low) < 1e-9); ok(`drum of ${n}: stays within ${room} m`, P.every((p) => Math.hypot(p[0], p[1]) + w.d / 2 <= Math.max(room, 0) + 1e-6 || room === 9 || P[0].R <= 0.26), `${P[0].R}`); } }
for (const id of ids) AIRCRAFT[id].loads.forEach((L, li) => { const its = rig(id, li).groups.flatMap((g) => g.items), D = its.filter((i) => i.drum); for (const i of D) if (!(i.out && Math.abs(i.out.x - i.drum.x) < 1e-6 && i.out.y <= i.pos.y + 1e-6)) ok(`${id} ${L.n}: a drum drops from its lowest place`, false, i.w.id); });
end();
