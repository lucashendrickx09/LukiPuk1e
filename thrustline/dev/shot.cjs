// node dev/shot.cjs out.png '{"id":"f16c","views":[{...}]}' - contact sheet of viewer angles
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const [out, json] = process.argv.slice(2), cfg = JSON.parse(json);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('console', (m) => { const t = m.text(); if (/Shader Error/.test(t)) { console.log('[page]', (t.match(/ERROR: .*/g) ?? []).slice(0, 4).join('\n'), (t.match(/^> .*/m) ?? [''])[0].slice(0, 700)); process.exit(1); } if (!/GPU stall|GL Driver/.test(t)) console.log('[page]', t.slice(0, 1500)); }); p.on('pageerror', (e) => console.log('[error]', e.stack));
  await p.goto('file://' + path.resolve(__dirname, 'out/viewer.html')); await p.evaluate(() => window.ready);
  const files = [];
  if (cfg.sheet) cfg.views = [{ az: 218, el: 16, dist: 1.28, gear: false, ground: false, load: 0 }, { az: 32, el: 22, dist: 1.28, gear: false, ground: false, burn: 0.6 }, { az: 270, el: 0, ortho: true, gear: true, ground: false }, { az: 180, el: 90, ortho: true, gear: false, ground: false }, { az: 212, el: 5, dist: 1.28, gear: true, load: 1 }, { az: 180, el: 1, ortho: true, gear: true, ground: false, load: 0 }].map((v) => ({ ...v, rel: true, ...(cfg.sheet[0] ?? {}) }));
  for (const [q, f0] of (cfg.stores ?? []).entries()) { console.log(JSON.stringify(await p.evaluate((f) => window.stores(f), f0))); const f = `${out}.s${q}.png`; await p.screenshot({ path: f }); files.push(f); }
  for (const [i, v] of (cfg.views ?? []).entries()) {
    const r = await p.evaluate(([id, o]) => window.show(id, o), [v.id ?? cfg.id, v]); if (i === 0 || v.id) console.log(JSON.stringify(r));
    const f = `${out}.${i}.png`; await p.screenshot({ path: f }); files.push(f);
  }
  for (const [i, a] of (cfg.atlas ?? []).entries()) { console.log(JSON.stringify(await p.evaluate((a) => window.atlas(a), a))); const f = `${out}.a${i}.png`; await p.screenshot({ path: f }); files.push(f); }
  await b.close();
  const cols = cfg.cols ?? 2, w = cfg.w ?? 960;
  if (files.length > 1) execFileSync('montage', [...files, '-tile', `${cols}x`, '-geometry', `${w}x+4+4`, out]); else fs.copyFileSync(files[0], out);
  for (const f of files) fs.unlinkSync(f);
})();
