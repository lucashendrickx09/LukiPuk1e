// Finds formulas that only work by luck. Real graphics cards answer the power,
// root or logarithm of a number below zero, and the direction of nothing, with
// "not a number"; the software renderer used for tests is kinder. Here every
// shader gets the strict version, a few scenes are drawn, and every pixel that
// is not a number is counted. One of them is enough to put a black box on the
// screen, because the glare spreads it.
// node dev/strict.cjs '[{"map":"isfall","when":"night","player":{"id":"mig29","load":0}},...]' [page.html] [picture prefix]
// {"camp":"skarnvik","when":"night","lv":5} looks at the campaign's base, its hangar page and its map instead.
const { chromium } = require('playwright'), path = require('path');
const strict = () => {
  const F = { float: 1, vec2: 2, vec3: 3, vec4: 4 }, bad = 'uintBitsToFloat(0x7fc00000u)', el = 'xyzw', V = Object.entries(F), one = (T, n, f) => (n === 1 ? f('') : `${T}(${[...Array(n)].map((_, i) => f('.' + el[i])).join()})`);
  const lib = 'float tl_bad(){ return ' + bad + '; }\n' + V.map(([T, n]) => `${T} tl_pow(${T} x,${T} y){ return ${one(T, n, (e) => `(x${e}<0.||(x${e}==0.&&y${e}<=0.)?tl_bad():pow(x${e},y${e}))`)}; }\n` + ['sqrt', 'log', 'log2'].map((k) => `${T} tl_${k}(${T} x){ return ${one(T, n, (e) => `(x${e}<${k === 'sqrt' ? '0.' : '0.'}?tl_bad():${k}(x${e}))`)}; }\n`).join('') + (n > 1 ? `${T} tl_normalize(${T} x){ float l=dot(x,x); return l>0.?x/sqrt(l):${T}(tl_bad()); }\n` : 'float tl_normalize(float x){ return sign(x); }\nfloat tl_acos(float x){ return abs(x)>1.?tl_bad():acos(x); }\nfloat tl_asin(float x){ return abs(x)>1.?tl_bad():asin(x); }\nfloat tl_inversesqrt(float x){ return x<=0.?tl_bad():inversesqrt(x); }\n')).join('');
  const P = WebGL2RenderingContext.prototype, was = P.shaderSource; P.shaderSource = function (s, t) {
    if (/^#version 300 es/.test(t.trim())) { t = t.trim(); const L = t.split('\n'); let at = 0; for (let i = 0; i < L.length; i++) if (/^\s*(#version|#extension|precision\s)/.test(L[i])) at = i + 1; else if (/^\s*(#|$|\/\/)/.test(L[i])) { if (/#if/.test(L[i])) break; } else break; const head = L.slice(0, at), body = L.slice(at).join('\n').replace(/\b(pow|sqrt|log|log2|normalize|acos|asin|inversesqrt)\s*\(/g, 'tl_$1('); if (!head.some((q) => /precision\s+highp\s+float/.test(q))) head.push('precision highp float;'); t = head.join('\n') + '\n' + lib + body; } return was.call(this, s, t); };
};
/** Counts broken pixels in the finished light of the scene and in the glare. */
const count = () => {
  const g = game.world.gfx, r = g.r, look = (t) => { const w = t.width, h = t.height, a = new Uint16Array(w * h * 4); r.readRenderTargetPixels(t, 0, 0, w, h, a); let nan = 0, inf = 0, X0 = w, X1 = 0, Y0 = h, Y1 = 0; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) { const v = a[i + k]; if ((v & 0x7c00) !== 0x7c00) continue; if (v & 0x3ff) nan++; else inf++; const x = (i / 4) % w, y = Math.floor(i / 4 / w); X0 = Math.min(X0, x); X1 = Math.max(X1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); break; } return { nan, inf, at: nan + inf ? [X0, X1, Y0, Y1] : null, of: [w, h] }; }; return { light: look(g.comp), glare: look(g.mips[0]) };
};
module.exports = { strict, count };
if (require.main === module) (async () => {
  const list = JSON.parse(process.argv[2] ?? '[{"mode":"free","map":"isfall","when":"night","player":{"id":"mig29","load":0},"start":"runway"}]'), page = path.resolve(process.argv[3] ?? path.resolve(__dirname, '..', 'thrustline.html')), out = process.argv[4], kind = process.argv[5] !== 'kind', b = await chromium.launch(), x = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await x.newPage(); p.setDefaultTimeout(110000); let bad = 0; if (kind) await x.addInitScript(strict);
  await x.addInitScript(() => localStorage.setItem('thrustline.1', JSON.stringify({ v: 1, seen: { lesson: 1 }, set: { quality: 'medium' } }))); const t0 = Date.now();
  p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver|Automatic fallback/.test(t)) console.log('[page]', t.slice(0, 1500)); }); p.on('pageerror', (e) => { bad++; console.log('[error]', String(e.stack || e).slice(0, 900)); });
  await p.goto('file://' + page); await p.waitForFunction(() => window.app);
  for (const [n, o] of list.entries()) {
    if (o.camp) {
      await p.evaluate((o) => { const c = app.save.camp ?? app.save.found({ name: 'Night Heron', e: 3, c: 2, diff: 1, seed: 5 }); c.d.cash = 9e5; for (const k in c.d.base) c.d.base[k] = o.lv ?? 3; app.side('camp'); app.company.want = () => ({ map: o.camp, when: o.when ?? 'day', key: `camp/${o.camp}/${o.when}` }); document.body.dataset.scene = 'wait'; app.scene(); }, o); await p.waitForFunction(() => document.body.dataset.scene === 'on');
      for (const t of ['base', 'planes', 'jobs']) { await p.evaluate((t) => { app.go(t); app.layout(); app.hangar.place(0, true); for (let i = 0; i < 2; i++) game.frame(1 / 60); }, t); const q = await p.evaluate(count), wrong = q.light.nan || q.light.inf || q.glare.nan || q.glare.inf; if (wrong) bad++; console.log(`camp ${o.camp} ${o.when ?? 'day'} ${t}: ${wrong ? 'BROKEN ' + JSON.stringify(q) : 'clean'} (${Date.now() - t0} ms)`); if (out) await p.screenshot({ path: `${out}-${n}-${t}.png` }); } continue;
    }
    await p.evaluate((o) => { const d = app.orders({}), nat = o.nation ?? d.nation; app.flight.launch({ ...d, map: 'ember', when: 'day', nation: nat, enemy: nat === 'ru' ? 'us' : 'ru', seed: 7, level: 2, skill: 0.45, start: 'air', ...o }); }, o); await p.waitForFunction(() => app.flight.state === 'fly');
    await p.evaluate(() => { const g = game, F = (window.F0 ??= g.frame.bind(g)), I = g.input, h0 = (window.H0 ??= I.held.bind(I)), held = new Set(); I.held = (a) => held.has(a) || h0(a); let halt = true; g.frame = (dt) => { if (!halt) F(dt); }; const R = (window.R0 ??= g.world.render.bind(g.world)); window.goes = (sec, hold = []) => { halt = false; g.world.render = () => {}; held.clear(); for (const a of hold) held.add(a); for (let i = 0; i < sec * 60; i++) F(1 / 60); g.world.render = R; F(1 / 60); F(1e-4); halt = true; held.clear(); }; });
    for (const [i, s] of (o.do ?? [[0.5, ['up']], [6, ['up']], [6, ['up']]]).entries()) { if (s[2]) await p.evaluate((js) => new Function('g', 'p', 'b', 'P', js)(game, game.player.p, game.battle, game.player), s[2]); await p.evaluate((q) => goes(...q), [s[0], s[1] ?? []]); const q = await p.evaluate(count), wrong = q.light.nan || q.light.inf || q.glare.nan || q.glare.inf; if (wrong) bad++; console.log(`${o.map} ${o.when ?? 'day'} ${o.player.id} ${i}: ${wrong ? 'BROKEN ' + JSON.stringify(q) : 'clean'} (${Date.now() - t0} ms)`); if (out) await p.screenshot({ path: `${out}-${n}-${i}.png` }); }
    await p.evaluate(() => { game.frame = F0; });
  }
  await b.close(); if (bad) process.exitCode = 1;
})();
