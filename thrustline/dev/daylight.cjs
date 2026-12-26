// Looks for daylight through open bays and hover doors: renders each jet shut and open from the same place and counts
// the spots where metal turned into sky.   node dev/daylight.cjs [--sheet out.jpg] [ids…]   (needs node build.mjs --dev)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
const args = process.argv.slice(2), si = args.indexOf('--sheet'), sheet = si >= 0 ? args.splice(si, 2)[1] : null;
const REAL = { f35b: ['60/35', '89.5/180'] }; // light round a nozzle that hangs out of an open end is as it should be
const VIEWS = [[-89.5, 180], [-50, 215], [-50, 145], [-50, 35], [-50, 325], [60, 215], [60, 35], [89.5, 180]];
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0, n = 0; const files = [];
  p.on('pageerror', (e) => { console.log('[error]', e.message); bad++; });
  await p.goto('file://' + path.resolve(__dirname, 'out/viewer.html')); await p.evaluate(() => window.ready);
  await p.evaluate(() => {
    window.small(); const cv = document.getElementById('c'), c2 = document.createElement('canvas'), W = (c2.width = 640), H = (c2.height = 360), x = c2.getContext('2d', { willReadFrequently: true });
    const grab = () => { x.drawImage(cv, 0, 0, W, H); return x.getImageData(0, 0, W, H); };
    window.daylight = (id, views) => {
      const o = { once: 1, rel: true, dist: 1.15, ground: false, px: 512, gear: 0 }, all = (q) => views.map(([el, az], i) => { const v = { ...o, ...q, el, az }; if (i) window.aim(v); else window.show(id, v); return grab(); }); // the nozzle that turns down leaves its place, so it does not count as shut
      const shut = all({ hide: 'swv' }), open = all({ set: { bay: 88 }, conv: 1 }); return views.map((_, i) => spots(shut[i], open[i]));
    };
    const spots = (A, B) => {
      const sky = [A.data[0], A.data[1], A.data[2]], is = (d, i) => Math.abs(d[i] - sky[0]) + Math.abs(d[i + 1] - sky[1]) + Math.abs(d[i + 2] - sky[2]) < 9, solid = (X, Y) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (is(A.data, ((Y + v) * W + X + u) * 4)) return false; return true; }; let n = 0, box = [W, H, 0, 0];
      for (let Y = 3; Y < H - 3; Y++) for (let X = 3; X < W - 3; X++) { const i = (Y * W + X) * 4; if (is(B.data, i) && solid(X, Y)) { n++; box = [Math.min(box[0], X), Math.min(box[1], Y), Math.max(box[2], X), Math.max(box[3], Y)]; B.data[i] = 255; B.data[i + 1] = 0; B.data[i + 2] = 40; } }
      if (n) x.putImageData(B, 0, 0); return { n, box, pic: n ? c2.toDataURL('image/jpeg', 0.85) : null };
    };
  });
  const ids = args.length ? args : await p.evaluate(() => window.withBays);
  for (const id of ids) { const out = []; const R = await p.evaluate(([i, v]) => window.daylight(i, v), [id, VIEWS]); for (const [i, r] of R.entries()) { const [el, az] = VIEWS[i]; n++; if (r.n > 3 && !REAL[id]?.includes(`${el}/${az}`)) { out.push(`${el}/${az}: ${r.n} px at ${r.box.join(',')}`); if (sheet) { const f = `${sheet}.${files.length}.jpg`; fs.writeFileSync(f, Buffer.from(r.pic.split(',')[1], 'base64')); files.push(f); } } } if (out.length) bad++; console.log(id.padEnd(12), out.length ? out.join('  ') : 'closed all round'); }
  await b.close(); if (files.length) { execFileSync('montage', [...files, '-tile', '3x', '-geometry', '640x+3+3', sheet]); for (const f of files) fs.unlinkSync(f); }
  console.log(bad ? `${bad} with daylight` : `No daylight in ${n} views`); process.exit(bad ? 1 : 0);
})();
