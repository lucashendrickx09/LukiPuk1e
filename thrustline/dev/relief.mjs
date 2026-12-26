// Heights of a map as raw numbers, for a quick look at its shape: node dev/relief.mjs id out.bin [n]
import fs from 'node:fs';
import { computeRows } from '../src/world/fields.js';
const [id, out, n = 1024] = process.argv.slice(2), t = performance.now(), { h } = computeRows(id, +n, 0, +n); let lo = 1e9, hi = -1e9, sea = 0; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); if (v < 0) sea++; } fs.writeFileSync(out, Buffer.from(h.buffer)); console.log(id, `${(performance.now() - t).toFixed(0)} ms`, `${lo.toFixed(0)} to ${hi.toFixed(0)} m, ${((sea / h.length) * 100).toFixed(0)}% sea`);
