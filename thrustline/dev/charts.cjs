// Paints the small charts shown when choosing a theatre and writes src/data/charts.js. Needs node build.mjs --dev first.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const ids = ['skarnvik', 'ostermark', 'dahrat', 'meridian', 'luma', 'isfall', 'corrada', 'ember'], b = await chromium.launch({ args: ['--allow-file-access-from-files'] }), out = {}, SPAN = 54000, PX = 340;
  for (let i = 0; i < ids.length; i += 3) await Promise.all(ids.slice(i, i + 3).map(async (id) => { const p = await b.newPage({ viewport: { width: 200, height: 200 } }); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log(id, e.message)); await p.goto('file://' + path.resolve(__dirname, 'out/world.html')); await p.evaluate(() => window.ready); out[id] = await p.evaluate(async ([m, px, span]) => { const { T, paint } = await window.chart(m); return paint(T, px * 2, span, 0, 0, { labels: 1.5 }); }, [id, PX, SPAN]); await p.close(); }));
  await b.close(); fs.writeFileSync(path.resolve(__dirname, '../src/data/charts.js'), `// Small charts of the theatres, painted by dev/charts.cjs.\nexport const CHARTS = ${JSON.stringify(Object.fromEntries(ids.map((k) => [k, out[k]])), null, 1)};\n`);
  for (const k of ids) { console.log(k, Math.round(out[k].length / 1024) + ' KB'); if (process.argv[2]) fs.writeFileSync(`${process.argv[2]}/chart-${k}.webp`, Buffer.from(out[k].split(',')[1], 'base64')); }
})();
