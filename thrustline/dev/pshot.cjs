// node dev/pshot.cjs out.png '{"o":{...battle options},"q":"high","steps":[{"t":5,"n":2,"js":"..."}]}'
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const [out, json] = process.argv.slice(2), cfg = JSON.parse(json), W = cfg.W ?? 1280, H = cfg.H ?? 720; const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: !!cfg.touch }); p.setDefaultTimeout(240000); p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver Message/.test(t)) console.log('[page]', t.slice(0, 2500)); }); p.on('pageerror', (e) => console.log('[error]', e.stack.slice(0, 1500)));
  await p.goto('file://' + path.resolve(__dirname, 'out/play.html')); await p.evaluate(() => window.ready); console.log('start ms', await p.evaluate(([o, q, w, h]) => window.start(o, q, w, h), [cfg.o ?? {}, cfg.q ?? 'high', W, H]));
  const files = []; for (const [i, s] of cfg.steps.entries()) { console.log(i, JSON.stringify(await p.evaluate((x) => window.go(x.t ?? 0, x.n ?? 2, x.js ?? ''), s))); if (s.skip) continue; const f = `${out}.${i}.png`; await p.screenshot({ path: f }); files.push(f); }
  await b.close(); if (files.length > 1) execFileSync('montage', [...files, '-tile', `${cfg.cols ?? 2}x`, '-geometry', `${cfg.w ?? 960}x+4+4`, out]); else fs.copyFileSync(files[0], out); for (const f of files) fs.unlinkSync(f); execFileSync('convert', [out, '-quality', '86', out.replace('.png', '.jpg')]);
})();
