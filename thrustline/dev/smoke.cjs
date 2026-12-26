// Starts flights in the finished page, one after the other, flies a little, opens map and scores, changes views, ends them and reports every error.
// node dev/smoke.cjs '[["battle","skarnvik","day","f16c",0],["fleet","meridian","dawn","fa18e",1]]' [outprefix]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const list = JSON.parse(process.argv[2]), out = process.argv[3], b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 506 } }); p.setDefaultTimeout(90000); let bad = 0, now = 'menu';
  p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver Message|Automatic fallback/.test(t)) { if (m.type() === 'error') bad++; console.log(`[${now}]`, t.slice(0, 900)); } }); p.on('pageerror', (e) => { bad++; console.log(`[error ${now}]`, (e.stack || String(e)).slice(0, 1200)); });
  await p.addInitScript(() => { if (!localStorage.getItem('thrustline.1')) localStorage.setItem('thrustline.1', JSON.stringify({ v: 1, set: { quality: 'low' }, seen: { lesson: 1 } })); }); await p.goto('file://' + path.resolve(__dirname, '..', 'thrustline.html')); await p.waitForFunction(() => window.app);
  for (const [mode, map, when, id, load = 0, story] of list) {
    now = `${mode} ${map} ${id}`; const t0 = Date.now(); await p.waitForFunction(() => app.hangar.on || app.flight.state === 'off');
    await p.evaluate(([mode, map, when, id, load]) => { const nat = { f: 'us' }; void nat; const o = app.orders({}); const n = window.NATION_OF?.(id) ?? null; app.flight.launch({ ...o, mode, map, when, nation: n ?? o.nation, enemy: (n ?? o.nation) === 'ru' ? 'us' : 'ru', player: { id, load }, seed: 11, level: 1, skill: 0.45 }); }, [mode, map, when, id, load, story]);
    await p.waitForFunction(() => app.flight.state !== 'load'); const st = await p.evaluate(() => app.flight.state); if (st !== 'fly') { bad++; console.log(`[${now}] did not start: ${st}`); continue; } const t1 = Date.now();
    const run = (s) => p.evaluate((s) => { const b = game.battle; let n = Math.round(s * 60); while (n-- > 0 && !b.over) { game.stage.snap(); b.step(1 / 60); } return new Promise((r) => { let k = 0; const f = () => (++k > 2 ? r(+b.time.toFixed(1)) : requestAnimationFrame(f)); requestAnimationFrame(f); }); }, s);
    await run(4); await p.keyboard.press('KeyV'); await run(3); if (out) await p.screenshot({ path: `${out}-${mode}-${map}-${id}.png` }); await p.keyboard.press('KeyM'); await run(1); if (out && mode === 'stealth') await p.screenshot({ path: `${out}-${mode}-map.png` }); await p.keyboard.press('KeyM'); await p.keyboard.press('KeyV'); await p.keyboard.down('Tab'); await run(1); await p.keyboard.up('Tab'); await p.keyboard.press('KeyV'); const t = await run(25);
    const s = await p.evaluate(() => { const b = game.battle, me = b.me; return `${b.planes.length} aircraft, ${b.units.length} on the ground, alive ${!!me?.plane?.alive}, frame ${Math.round(performance.now() * 0)}`; }); await p.evaluate(() => app.flight.finish(true)); await p.waitForFunction(() => document.querySelector('#home')); if (out) await p.screenshot({ path: `${out}-${mode}-${map}-${id}-end.png` }); await p.click('#home'); await p.waitForFunction(() => app.flight.state === 'off');
    console.log(`${now}: ok, start ${((t1 - t0) / 1000).toFixed(1)} s, flown ${t} s, ${s.replace(/, frame.*/, '')}, all ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  await b.close(); console.log(bad ? `${bad} errors` : 'no errors'); process.exitCode = bad ? 1 : 0;
})();
