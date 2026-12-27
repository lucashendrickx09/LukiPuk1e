// Flies a short scripted scene in the finished page and takes pictures of it.
// node dev/fly.cjs out '{"W":1280,"H":720,"o":{"mode":"strike","map":"ember","player":{"id":"f5e","load":1}},"set":{},"steps":[{"js":"…","go":5,"hold":["fire"],"tap":["sight"],"until":"js","shot":"name"}]}'
// go: seconds of battle without drawing · tap/hold: actions as in input.js · js: runs in the page with g, p, b, P
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const [out, json] = process.argv.slice(2), c = JSON.parse(json), W = c.W ?? 1280, H = c.H ?? 720, B = await chromium.launch(), x = await B.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: c.dpr ?? 1, hasTouch: !!c.touch, isMobile: !!c.touch }), p = await x.newPage(); p.setDefaultTimeout(100000); let bad = 0; const t0 = Date.now();
  p.on('console', (m) => { if (m.type() === 'error') console.log('[page]', m.text().slice(0, 900)); }); p.on('pageerror', (e) => { bad++; console.log('[error]', (e.stack || String(e)).slice(0, 1200)); });
  await x.addInitScript((s) => localStorage.setItem('thrustline.1', JSON.stringify(s)), { v: 1, seen: { lesson: 1 }, ...c.save, set: { quality: 'low', ...c.set } }); await p.goto('file://' + path.resolve(__dirname, '..', 'thrustline.html')); await p.waitForFunction(() => window.app);
  await p.evaluate((o) => { const d = app.orders({}), n = o.nation ?? d.nation; app.flight.launch({ ...d, map: 'ember', when: 'day', nation: n, enemy: n === 'ru' ? 'us' : 'ru', seed: 7, level: 2, skill: 0.45, start: 'air', ...o }); }, c.o); await p.waitForFunction(() => app.flight.state === 'fly'); console.log('in the air after', Date.now() - t0, 'ms');
  await p.evaluate(() => { // the scene stands still between the steps
    const g = game, I = g.input, F = g.frame.bind(g), R = g.world.render.bind(g.world), held = new Set(), hit = new Set(), h0 = I.held.bind(I), p0 = I.pressed.bind(I); I.held = (a) => held.has(a) || h0(a); I.pressed = (a) => hit.has(a) || p0(a); let halt = true; g.frame = (dt) => { if (halt) return; F(dt); };
    window.goes = (sec, hold = [], tap = [], until = null) => { halt = false; g.world.render = () => {}; held.clear(); for (const a of hold) held.add(a); for (const a of tap) hit.add(a); let n = 0; const N = Math.round(sec * 60), u = until && new Function('g', 'p', 'b', 'P', `return ${until}`); try { for (; n < N; n++) { F(1 / 60); hit.clear(); if (u && u(g, g.player.p, g.battle, g.player)) break; } } finally { g.world.render = R; halt = true; } return +(n / 60).toFixed(1); };
    window.shows = () => new Promise((r) => { held.clear(); const s = g.frame; let k = 0; const f = () => { F(k ? 1e-4 : 1 / 60); if (++k < 3) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); void s; });
  });
  for (const s of c.steps) {
    if (s.js) { const r = await p.evaluate((js) => new Function('g', 'p', 'b', 'P', js)(game, game.player.p, game.battle, game.player), s.js); if (r !== undefined && r !== null) console.log('js', JSON.stringify(r).slice(0, 1500)); } if (s.go || s.until || s.tap) { const n = await p.evaluate((q) => goes(...q), [s.go ?? 60, s.hold, s.tap, s.until]); if (s.until || s.say) console.log('after', n, 's'); }
    if (s.shot) { await p.evaluate(() => shows()); await p.screenshot({ path: `${out}-${s.shot}.png` }); console.log(s.shot, Date.now() - t0, 'ms', await p.evaluate(() => JSON.stringify(game.hud.log?.slice?.(-3) ?? ''))); }
  }
  await B.close(); if (bad) process.exitCode = 1;
})();
