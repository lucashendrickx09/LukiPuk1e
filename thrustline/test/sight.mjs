// Every pilot can see where the aircraft is going: rays from the eye must reach the sky through the windscreen.
import { readdir } from 'node:fs/promises'; import { view } from '../dev/sight.mjs'; import { count } from './kit.mjs';
const { ok, end } = count('sight');
const ids = (await readdir(new URL('../src/aircraft/types', import.meta.url))).map((f) => f.replace('.js', '')).sort();
for (const id of ids) {
  const V = await view(id); let open = 0, all = 0, wide = 0, w = 0; 
  for (let y = -12; y <= 12; y += 4) for (let p = -6; p <= 10; p += 2) { all++; const r = V.cast(y, p); if (!r.hit || r.hit.s > 14) open++; }
  for (let y = -60; y <= 60; y += 10) for (let p = -10; p <= 20; p += 5) { w++; const r = V.cast(y, p); if (!r.hit || r.hit.s > 14) wide++; }
  ok(`${id}: open view ahead`, open / all >= 0.7, `${Math.round((open / all) * 100)}%`); ok(`${id}: open view to the sides`, wide / w >= 0.5, `${Math.round((wide / w) * 100)}%`); if (process.argv.includes('--show')) console.log(id.padEnd(14), `ahead ${Math.round((open / all) * 100)}%  wide ${Math.round((wide / w) * 100)}%`);
}
end();
