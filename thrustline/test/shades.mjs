// The graphics card may answer "not a number" where a formula gets something it is not made for: a power, root or logarithm of
// less than nothing. One such pixel in a jet pipe once spread through the glare into a black box over the whole jet. So every one of
// these formulas in the shaders has to guard what it is given, or stand below with the reason why it is safe.
import { readdirSync, readFileSync } from 'node:fs'; import { dirname, join, relative } from 'node:path'; import { fileURLToPath } from 'node:url'; import { count } from './kit.mjs';
const { ok, part, end } = count('shades'), src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.js') ? [join(d, e.name)] : []));
const arg = (t, i) => { let d = 0, j = i; for (; j < t.length; j++) { if ('([{'.includes(t[j])) d++; else if (')]}'.includes(t[j])) { if (!d) break; d--; } else if (t[j] === ',' && !d) break; } return t.slice(i, j).trim(); };
/** A whole expression that is one call to something that never goes below nothing, or a plain number. */
const guarded = (a) => { if (/^\d*\.?\d+$/.test(a)) return true; if (!/^(max|abs|saturate|clamp|smoothstep|length|exp|exp2|fract|step)\(/.test(a)) { const m = /^dot\(([\w.]+),([\w.]+)\)$/.exec(a); return !!m && m[1] === m[2]; } let d = 0; for (let i = a.indexOf('('); i < a.length; i++) { if (a[i] === '(') d++; else if (a[i] === ')' && !--d) return i === a.length - 1; } return false; };
const SAFE = {
  'world/atmo.js': { q: 'after if(q<0.) return', 'Rt*Rt-Rg*Rg': 'two radii, the first larger', 'rho*rho+Rg*Rg': 'sum of squares', '1.-c*c': 'c from -.875 to .875', az: 'from .04 to .96', 'el/(PI*.5)': 'from .06 to .94', 'abs(l)/1.5707963': 'size of an angle', 'acos(clamp(dot(a,b),-1.,1.))/3.14159265': 'arc cosine, never below 0' },
  'world/clouds.js': { k: 'at least 1e-4' }, 'world/fleet.js': { '1.+vW': 'distance in front of the eye' }, 'world/fx.js': { age: 'max(0., …)', h: 'after if(h<=0.) return, or beside it', z: 'max(p.z, 0.)' },
  'world/gfx.js': { '1.+lw': 'distance', v: 'at least 1e-10' }, 'world/ground.js': { 'float(i)/55.': 'a counter', l: 'at least 1', '1.+dot(g,g)': 'at least 1' }, 'world/scenery.js': { '1.+vW': 'distance in front of the eye' }, 'world/yard.js': { d2: 'a square plus .01', '1.+vDw': 'distance in front of the eye' },
};
part('Powers, roots and logarithms in the shaders');
let n = 0; for (const f of walk(src)) {
  const t = readFileSync(f, 'utf8'), name = relative(src, f).replaceAll('\\', '/');
  for (const m of t.matchAll(/(?<![\w.])(pow|sqrt|log2|log|inversesqrt|acos|asin)\(/g)) { const a = arg(t, m.index + m[0].length); n++; ok(`${name}:${t.slice(0, m.index).split('\n').length} ${m[1]}(${a.slice(0, 60)}) is guarded`, guarded(a) || SAFE[name]?.[a] !== undefined); }
}
ok('they were found at all', n > 60, n);

part('Nothing broken gets into the glare');
const g = readFileSync(join(src, 'world/gfx.js'), 'utf8'), c = readFileSync(join(src, 'world/clouds.js'), 'utf8'), down = /const DOWN = `[\s\S]*?`;/.exec(g)?.[0] ?? '', last = /const FINAL = `[\s\S]*?`;/.exec(g)?.[0] ?? '';
ok('the first step of the glare cleans what it reads at any brightness, night too', /if\(first>=0\.\) r=min\(sound\(r\),vec3\(60\.\)\)/.test(down) && /first\.value = i \? -1 : threshold/.test(g)); ok('the finished picture cleans what it reads', /sound\(texture\(tScene,u\)\.rgb\)\+sound\(texture\(tBloom,u\)\.rgb\)/.test(last)); ok('scene and clouds are joined clean', /o\.rgb=sound\(o\.rgb\)/.test(c));
end();
