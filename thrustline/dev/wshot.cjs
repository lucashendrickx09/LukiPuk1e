// node dev/wshot.cjs out.png '{"map":"skarnvik","when":"day","q":"high","views":[...]}'
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const [out, json] = process.argv.slice(2), cfg = JSON.parse(json), W = cfg.W ?? 1280, H = cfg.H ?? 720;
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(240000);
  p.on('console', (m) => { const t = m.text(); if (/Shader Error/.test(t)) { console.log('[page]', (t.match(/ERROR: .*/g) ?? []).slice(0, 4).join('\n'), (t.match(/^> .*/m) ?? [''])[0].slice(0, 700)); process.exit(1); } if (!/GPU stall|GL Driver Message/.test(t)) console.log('[page]', t.slice(0, 2500)); }); p.on('pageerror', (e) => console.log('[error]', e.stack.slice(0, 1500)));
  await p.goto('file://' + path.resolve(__dirname, 'out/world.html')); await p.evaluate(() => window.ready);
  const files = []; let cur = '';
  for (const [i, v] of cfg.views.entries()) {
    const m = v.map ?? cfg.map, t = v.when ?? cfg.when ?? 'day', k = m + t; if (k !== cur) { console.log(m, t, JSON.stringify(await p.evaluate(([a, b, c, d, e]) => window.load(a, b, c, d, e), [m, t, cfg.q ?? 'high', W, H]))); cur = k; }
    console.log(i, JSON.stringify(await p.evaluate((o) => window.shot(o), v)));
    const f = `${out}.${i}.png`; await p.screenshot({ path: f }); files.push(f);
  }
  await b.close();
  if (files.length > 1) execFileSync('montage', [...files, '-tile', `${cfg.cols ?? 2}x`, '-geometry', `${cfg.w ?? 960}x+4+4`, out]); else fs.copyFileSync(files[0], out);
  for (const f of files) fs.unlinkSync(f);
})();
