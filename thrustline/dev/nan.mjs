// Finds bad geometry in an airframe without a browser: node dev/nan.mjs f16c
import { Kit } from '../src/aircraft/kit.js';
const id = process.argv[2]; const def = (await import(`../src/aircraft/types/${id}.js`)).default;
const add = Kit.prototype.add; let n = 0;
Kit.prototype.add = function (pos, idx, ...r) { const bad = pos.findIndex((v) => !Number.isFinite(v)); if (bad >= 0 && n++ < 4) console.log('NaN in', this.cur.name, 'at', bad, new Error().stack.split('\n').slice(2, 6).join('\n')); return add.call(this, pos, idx, ...r); };
for (const lod of [0, 1]) { const k = new Kit({ lod }); def.build(k); console.log('lod', lod, 'nodes', Object.keys(k.nodes).length, 'parts', Object.values(k.nodes).reduce((s, x) => s + x.solid.length, 0)); }
