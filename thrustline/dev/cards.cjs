// Takes the small pictures of all aircraft for the cards of the campaign.
// node build.mjs --dev && node dev/cards.cjs            writes src/data/cards.js
// node dev/cards.cjs sheet.png f22a,b2a                 only looks: one sheet, nothing is written
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const [sheet, only, more] = process.argv.slice(2), open = async () => { const b = await chromium.launch({ args: ['--allow-file-access-from-files'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('[error]', e.stack.slice(0, 900))); await p.goto('file://' + path.resolve(__dirname, 'out/viewer.html')); await p.evaluate(() => window.ready); return p; };
  const P = await Promise.all([open(), open(), open()]), p = P[0], ids = only ? only.split(',') : await p.evaluate(() => window.types()), out = {}, left = [...ids]; await Promise.all(P.map(async (q) => { while (left.length) { const id = left.shift(); out[id] = await q.evaluate(([i, o]) => window.card(i, o), [id, more ? JSON.parse(more) : {}]); } }));
  const kb = Object.values(out).reduce((a, v) => a + v.length, 0) / 1024; console.log(`${ids.length} pictures, ${kb.toFixed(0)} KB`);
  if (sheet && sheet !== '-') { await p.setContent(`<body style="margin:0;background:#3a4134;display:grid;grid-template-columns:repeat(6,1fr);gap:6px;color:#fff;font:14px sans-serif">${ids.map((i) => `<div><img src="${out[i]}" style="width:100%">${i}</div>`).join('')}</body>`); await p.waitForTimeout(300); await p.screenshot({ path: sheet, fullPage: true }); }
  if (!only) fs.writeFileSync(path.resolve(__dirname, '../src/data/cards.js'), `// Small pictures of every aircraft, taken from the game's own models by dev/cards.cjs.\nexport const CARDS = {\n${ids.map((i) => `  ${i}: '${out[i]}',`).join('\n')}\n};\n`); await Promise.all(P.map((q) => q.context().browser().close()));
})();
