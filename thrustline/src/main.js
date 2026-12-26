// Starts the game and keeps it running.
import { Game } from './play/game.js';
import { PRESETS } from './world/gfx.js';
import { App } from './ui/app.js';
import { Flight } from './ui/flight.js';
import { Save } from './ui/save.js';
import { Touch } from './ui/touch.js';
import { Sound } from './audio/sound.js';
import { apply } from './ui/settings.js';
import { cloud } from './ui/cloud.js';
import { $ } from './ui/dom.js';
import { nextFrame } from './lib/util.js';

const boot = (f, t) => { $('boot').style.setProperty('--k', f); $('boot-t').textContent = t; };

/** A first guess at how much this device can draw; the frame rate corrects it later. */
function guess() {
  const small = matchMedia?.('(pointer: coarse)').matches; let name = ''; try { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'); name = g ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : 'none'; g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { name = ''; }
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low'; if (small) return (navigator.hardwareConcurrency ?? 4) >= 6 ? 'medium' : 'low'; if (/intel/i.test(name) && !/arc/i.test(name)) return 'medium'; if (/mali|adreno|powervr/i.test(name)) return 'medium'; return 'high';
}

async function start(data) {
  const save = new Save(data?.save); boot(0.35, 'Setting the type…'); await Promise.all(['500 20px "Barlow Condensed"', '700 20px "Barlow Condensed"', '400 13px "B612 Mono"', '700 13px "B612 Mono"', '400 16px "B612"', '700 16px "B612"'].map((f) => document.fonts.load(f).catch(() => {}))); boot(0.6, 'Starting the engines…'); await nextFrame();
  let game; try { game = new Game($('view'), $('hud'), {}); } catch (e) { console.error(e); boot(1, 'This page needs WebGL 2, which this browser or device does not offer. Try a current version of Chrome, Edge, Firefox or Safari.'); $('boot').classList.add('stuck'); return; }
  const gfx = game.world.gfx, touch = new Touch(game), app = new App(game, save); new Flight(app, touch); game.touchUI = touch; const sound = (game.sound = game.stage.sound = new Sound(game)); for (const n of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(n, () => sound.wake(), { capture: true, passive: true }); document.addEventListener('click', (e) => { if (e.target.closest?.('button,[role=radio],a')) sound.ui(e.target.closest('.main') ? 'select' : 'switch'); }, true); app.redraw = () => app.draw(); const auto = () => save.d.auto ?? guess();
  app.quality = (flying) => { const q = save.d.set.quality === 'auto' ? auto() : save.d.set.quality; if (flying) return; if (gfx.name !== q || !gfx.set) { gfx.set = true; gfx.setQuality(q); if (app.up) app.scene(); } }; app.quality(true); gfx.setQuality(save.d.set.quality === 'auto' ? auto() : save.d.set.quality); gfx.set = true;
  app.fullscreen = () => { try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); if (!p) app.toast('This browser has no full screen here'); p?.catch?.(() => app.toast('Full screen is not allowed here')); } catch { app.toast('Full screen is not allowed here'); } }; document.addEventListener('fullscreenchange', () => { if (app.up || app.flight.state === 'pause') app.redraw(); });
  let exact = null; const size = (force) => { const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), k = [w, h, devicePixelRatio, exact].join(); if (force !== true && k === size.k) return; size.k = k; const near = exact && Math.abs(exact[0] - w * devicePixelRatio) < 2 && Math.abs(exact[1] - h * devicePixelRatio) < 2; game.resize(w, h, near ? exact : null); const st = getComputedStyle(document.documentElement); game.safeTop = parseFloat(st.getPropertyValue('--safe-top')) || 0; }; addEventListener('resize', () => size()); app.resize = () => size(true); size(); try { new ResizeObserver((l) => { const b = l[l.length - 1].devicePixelContentBoxSize?.[0]; exact = b ? [b.inlineSize, b.blockSize] : null; size(); }).observe($('view'), { box: 'device-pixel-content-box' }); } catch { /* Safari: worked out from the pixel ratio instead */ } apply(app); window.claude?.hot?.snapshot?.(() => ({ save: save.d }));
  // the frame loop: full speed in flight, half speed in the hangar when nothing is moving
  let last = performance.now(), slow = 0, bad = 0; const loop = (t) => { requestAnimationFrame(loop); const ms = Math.min(200, t - last); size(); if (!game.battle && !app.hangar.busy && ms < 28) return; last = t; if (document.hidden || app.flight.state === 'load' || (!game.battle && !app.hangar.on)) return; const n = performance.now(); game.frame(ms / 1000); touch.tick(); if (app.flight.state === 'pause') { game.input.poll(); if (game.input.padHit?.pause) app.flight.resume(); } if (game.battle && !game.paused) { gfx.adapt(Math.min(ms, 60)); slow = slow * 0.985 + Math.min(ms, 60) * 0.015; if (save.d.set.quality === 'auto' && (gfx.res !== 'auto' || gfx.dyn < 0.62) && slow > 30) { if ((bad += ms) > 6000) { bad = -1e9; const L = Object.keys(PRESETS), i = L.indexOf(gfx.name); if (i > 0) { save.d.auto = L[i - 1]; save.keep(); gfx.later = L[i - 1]; } } } } void n; }; requestAnimationFrame(loop);
  boot(1, 'Ready'); app.open(app.camp ? 'base' : 'hangar'); if (gfx.later) gfx.later = null; $('boot').classList.add('gone'); setTimeout(() => $('boot').remove(), 700); window.game = game; window.app = app;
  const idle = () => app.flight.state === 'off' || app.flight.state === 'log', renew = () => { app.id = app.sel = app.mine; if (!app.up) return false; if (app.camp) app.open(app.tab); else { app.dress(); app.redraw(); } return true; };
  addEventListener('storage', () => { if (!idle() || !save.reread()) return; apply(app); app.quality(); renew(); }); // another window of the game has saved
  cloud(window.claude, { save, idle, joined: (n) => { if (renew() && n > 1) app.toast('Your progress from your account is here'); } }).then((c) => { app.cloud = c; if (c) addEventListener('visibilitychange', () => { if (document.hidden) c.flush(); }); }).catch(() => {});
}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
