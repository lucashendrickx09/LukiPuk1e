// node dev/fire.cjs out.jpg '{"cols":2,"w":960,"views":[{"az":90,"ab":1}]}' - flames and explosions against the sky, in seconds
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const [out, json] = process.argv.slice(2), cfg = JSON.parse(fs.existsSync(json) ? fs.readFileSync(json, 'utf8') : json), b = await chromium.launch({ args: ['--allow-file-access-from-files'] }), p = await b.newPage({ viewport: { width: cfg.W ?? 1280, height: cfg.H ?? 720 } }); p.setDefaultTimeout(90000);
  p.on('console', (m) => { const t = m.text(); if (/Shader Error/.test(t)) { console.log('[page]', (t.match(/ERROR: .*/g) ?? []).slice(0, 4).join('\n'), (t.match(/^> .*/m) ?? [''])[0].slice(0, 700)); process.exit(1); } if (!/GPU stall|GL Driver/.test(t)) console.log('[page]', t.slice(0, 2500)); }); p.on('pageerror', (e) => console.log('[error]', e.stack.slice(0, 1500)));
  await p.goto('file://' + path.resolve(__dirname, 'out/fire.html')); await p.evaluate(() => window.ready); const files = [];
  for (const [i, v] of cfg.views.entries()) { await p.evaluate((o) => window.shot(o), { W: cfg.W, H: cfg.H, ...(cfg.all ?? {}), ...v }); const f = `${out}.${i}.png`; await p.screenshot({ path: f }); files.push(f); }
  await b.close(); if (files.length > 1) execFileSync('montage', [...files, '-tile', `${cfg.cols ?? 2}x`, '-geometry', `${cfg.w ?? 960}x+4+4`, out]); else execFileSync('convert', [files[0], '-quality', '92', out]); for (const f of files) fs.unlinkSync(f);
})();
