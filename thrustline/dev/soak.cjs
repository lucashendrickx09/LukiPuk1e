// Plays whole battles in the finished page with an AI at the player's controls. Frames are drawn all along, views change, lost aircraft are replaced; every error is reported.
// node dev/soak.cjs '[["hunt","meridian","day","fa18e",1],["story","me5","fa18e,fa18e,f14d"],…]' [minutes of battle = 5]
// A "story" entry is a mission of the campaign, with the aircraft the company owns.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const list = JSON.parse(process.argv[2]), min = +(process.argv[3] ?? 5), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.setDefaultTimeout(90000); let bad = 0, now = 'menu'; const seen = new Map();
  const report = (t) => { bad++; const k = t.slice(0, 160); seen.set(k, (seen.get(k) ?? 0) + 1); if (seen.get(k) === 1) console.log(`[${now}] ${t.slice(0, 900)}`); };
  p.on('console', (m) => { if (m.type() === 'error') report(m.text()); }); p.on('pageerror', (e) => report(e.stack || String(e)));
  await p.addInitScript(() => localStorage.setItem('thrustline.1', JSON.stringify({ v: 1, set: { quality: 'low' }, seen: { lesson: 1 } }))); await p.goto('file://' + path.resolve(__dirname, '..', 'thrustline.html')); await p.waitForFunction(() => window.app);
  for (const [mode, map, when, id, load = 0, extra = {}] of list) {
    now = `${mode} ${map} ${mode === 'story' ? when : id}`; const t0 = Date.now(); await p.waitForFunction(() => app.hangar.on || app.flight.state === 'off');
    if (mode === 'story') await p.evaluate(([id, own]) => {
      app.save.found({ name: 'The Ferrymen', e: 0, c: 0, diff: 1, seed: 5 }); const c = app.save.camp, m = c.mission(id), d = c.d; d.open = m.r; for (const k in d.base) d.base[k] = 5; d.craft = own.split(',').map((q, i) => ({ k: `c${i}`, id: q, hp: 1, up: {}, kills: 0, buy: 1 }));
      const L = c.suggest(m); app.flight.launch({ ...c.orders(m, L), bill: { m, L }, tally: 0 });
    }, [map, when]); else await p.evaluate(([mode, map, when, id, load, extra]) => { const o = app.orders({}), n = window.NATION_OF?.(id) ?? o.nation; app.flight.launch({ ...o, mode, map, when, nation: n, enemy: n === 'ru' ? 'us' : 'ru', player: { id, load }, seed: 7, level: 2, skill: 0.6, ...extra }); }, [mode, map, when, id, load, extra]);
    await p.waitForFunction(() => app.flight.state !== 'load'); if ((await p.evaluate(() => app.flight.state)) !== 'fly') { report('did not start'); continue; }
    const r = await p.evaluate(async (T) => {
      const g = game, b = g.battle, n = {}, errs = []; b.on((e) => { n[e] = (n[e] ?? 0) + 1; }); const Pilot = b.planes.find((q) => q.pilot)?.pilot.constructor; let ai = null; b.control = (q, dt) => { if (!Pilot) { q.f.ctl.thr = 0.9; return; } if (ai?.p !== q) { ai = new Pilot(q, b, 0.75); ai.p ??= q; } ai.step(dt); };
      const frame = () => new Promise((r) => { let k = 0; const f = () => (++k > 1 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }); let i = 0, lives = 1, nan = 0; const t0 = b.time;
      while (!b.over && b.time - t0 < T && !(b.mission?.phase === 'won' && b.time - t0 > 20)) { try { for (let k = 0; k < 150 && !b.over; k++) { g.stage.snap(); b.step(1 / 60); } if (b.me.ready && !b.over && !b.mission) { lives++; g.respawn({}); } } catch (e) { errs.push(e.stack); if (errs.length > 3) break; }
        for (const q of b.planes) if (!Number.isFinite(q.pos.x + q.pos.y + q.pos.z)) nan++; if (++i % 7 === 0) g.cam.view = (g.cam.view + 1) % 3; const u = i % 11 > 7 ? b.units.find((u) => u.brr) ?? b.units.find((u) => u.vessel && u.dead && u.pos.y > -30) ?? b.units[i % b.units.length] : null; const c = g.cam.update; if (u) g.cam.update = () => { const C = g.world.camera; C.position.set(u.pos.x + 260, Math.max(60, u.pos.y + 90), u.pos.z + 220); C.lookAt(u.pos); C.userData.inside = false; C.updateProjectionMatrix(); }; await frame(); if (u) { if (Object.hasOwn(g.cam, 'update')) delete g.cam.update; void c; } }
      return { t: Math.round(b.time), over: b.over ? (['won', 'lost', 'draw'][b.over.win] ?? 'over') : b.mission?.phase === 'won' ? 'won' : `time up${b.mission ? ` at "${b.mission.view()?.title ?? ''}"` : ''}`, lives, nan, errs, n: Object.fromEntries(Object.entries(n).filter(([k]) => /^(launch|kill|mhit|unitdead|shiphit|aagun|intercept|ciws|bomb|crash|nuke|rocket|eject|flak|burn|drop)$/.test(k))) };
    }, min * 60);
    for (const e of r.errs) report(e); if (r.nan) report(`${r.nan} positions that are no numbers`); await p.evaluate(() => { if (app.flight.state === 'fly') app.flight.finish(true); }); await p.waitForFunction(() => document.querySelector('#home')); await p.click('#home'); await p.waitForFunction(() => app.flight.state === 'off');
    console.log(`${now}: ${r.over} after ${r.t} s, ${r.lives} aircraft used, ${JSON.stringify(r.n).replace(/"/g, '')} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  await b.close(); console.log(bad ? `${bad} errors` : 'no errors'); process.exitCode = bad ? 1 : 0;
})();
