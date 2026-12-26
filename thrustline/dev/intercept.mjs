// How many anti-ship missiles does a fleet stop? Pairs from 16 km against every marked ship in turn, no aircraft about.
// node dev/intercept.mjs [skill=0.5] [player=1] [side/foe/weapon …]
import * as THREE from 'three'; import { Battle } from '../src/sim/battle.js'; import { SHAPES } from '../src/sim/plane.js'; import { SIZES } from '../src/data/shapes.js'; import { WEAPONS } from '../src/data/weapons.js'; import { sea } from './fake.mjs';
Object.assign(SHAPES, SIZES); const A = process.argv.slice(2), num = A.filter((a) => !Number.isNaN(+a)).map(Number), k = num[0] ?? 0.5, me = (num[1] ?? 1) > 0, sets = A.filter((a) => a.includes('/'));
for (const set of sets.length ? sets : ['eu/us/am39', 'us/ru/agm84', 'ru/eu/kh31']) {
  const [nat, foe, wid] = set.split('/'), w = WEAPONS[wid], b = new Battle({ mode: 'hunt', terrain: sea(), clouds: { at: () => 0 }, nation: nat, enemy: foe, seed: 5, skill: k, player: { id: { us: 'fa18e', ru: 'su33', eu: 'rafale' }[nat], load: 1 } }), p = b.me.plane, c = { missile: 0, guns: 0, hit: 0 }; for (const q of b.planes) q.out = true; b.slots.length = 0; p.player = me; b.on((e, d) => { if (e === 'intercept') c[d.how]++; if (e === 'shiphit') c.hit++; }); let n = 0;
  for (let r = 0; r < 20; r++) {
    for (const u of b.fleets[1].ships) { u.hp = 99999; u.dead = false; u.mag = u.k.mag ?? 0; u.antiT = 0; } const u = b.goal[r % b.goal.length], a = r * 0.9, from = u.pos.clone().add(new THREE.Vector3(Math.cos(a) * 16000, 80, Math.sin(a) * 16000)), hd = Math.atan2(u.pos.x - from.x, -(u.pos.z - from.z)); p.alive = true;
    for (let i = 0; i < 2; i++) { const at = from.clone(); at.x += i * 60; p.f.set(at, hd, 240); b.shots.launch(p, w, at.clone(), u); n++; } const t = b.time + 90; while (b.time < t && b.shots.missiles.some((m) => m.w === w)) { b.over = null; b.step(1 / 60); }
  }
  console.log(`${nat} v ${foe} ${wid}, skill ${k}, ${me ? 'player' : 'computer'}: ${n} launched, ${c.missile} stopped by missiles, ${c.guns} by guns, ${Math.round((c.hit / n) * 100)}% through`);
}
