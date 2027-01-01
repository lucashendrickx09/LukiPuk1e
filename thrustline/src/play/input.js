// Keyboard, mouse, gamepad and touch, all reduced to named actions.
import { clamp } from '../lib/util.js';

/** Default keys. Every action can be changed in Settings. */
export const KEYS = {
  thrUp: ['KeyW', 'Throttle up'], thrDn: ['KeyS', 'Throttle down, wheel brakes'], rollL: ['KeyA', 'Roll left'], rollR: ['KeyD', 'Roll right'], yawL: ['KeyQ', 'Rudder left'], yawR: ['KeyE', 'Rudder right'], pitchUp: ['ArrowDown', 'Pull up'], pitchDn: ['ArrowUp', 'Push down'],
  chase: ['ShiftLeft', 'Hold to fly after the target'], gun: ['Mouse0', 'Fire gun'], fire: ['Space', 'Fire selected weapon'], zoom: ['Mouse2', 'Zoom'], lock: ['KeyT', 'Lock target near the aim point'], next: ['KeyR', 'Next weapon'], flare: ['KeyF', 'Flares'], chaff: ['KeyX', 'Chaff'],
  gear: ['KeyG', 'Landing gear'], brake: ['KeyH', 'Airbrake'], flap: ['KeyB', 'Flaps'], nozzle: ['KeyN', 'Swivel nozzles, or lower the hook'], auto: ['KeyI', 'Fly home and land by itself'], radio: ['KeyY', 'Radio: orders and support'], ride: ['KeyZ', 'Follow your missile, tap or hold'], sight: ['KeyU', 'Bombing camera'], look: ['KeyC', 'Hold to look around'], cam: ['KeyV', 'Change view'], padlock: ['KeyL', 'Keep target in view'],
  radar: ['KeyO', 'Radar on or off'], tanks: ['KeyK', 'Drop fuel tanks'], map: ['KeyM', 'Map'], skip: ['KeyP', 'Skip ahead to the next goal, in the campaign'], done: ['Enter', 'End a finished campaign mission, or go back to the bridge'], score: ['Tab', 'Scores'], pause: ['Escape', 'Pause'], eject: ['KeyJ', 'Hold to eject'],
};
export const keyLabel = (c) => ({ Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Escape: 'Esc', ShiftLeft: 'Left Shift', ControlLeft: 'Left Ctrl', AltLeft: 'Left Alt', BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`', Minus: '-', Equal: '=' })[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.hit = new Set(); this.mx = 0; this.my = 0; this.cx = 0; this.cy = 0; this.wheel = 0; this.map = {}; for (const k in KEYS) this.map[k] = KEYS[k][0]; this.on = false; this.locked = false; this.touch = null; this.pad = null; this.padWas = []; this.seenMouse = false; this.last = 'mouse';
    const kd = (e) => { if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; } if (!this.on || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return; if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Quote' || e.code === 'Slash') e.preventDefault(); if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code); this.last = 'mouse'; } };
    // while a key is being chosen, any mouse button counts wherever it is pressed; a left click elsewhere means never mind
    addEventListener('mousedown', (e) => { const f = this.capture; if (!f) return; this.capture = null; if (e.button === 0 && !f.el?.contains(e.target)) { f(null); return; } e.preventDefault(); e.stopPropagation(); const stop = (c) => { c.preventDefault(); c.stopPropagation(); }; for (const n of e.button === 0 ? ['click'] : e.button === 2 ? ['auxclick', 'contextmenu'] : ['auxclick']) { addEventListener(n, stop, { capture: true, once: true }); setTimeout(() => removeEventListener(n, stop, true), 400); } f('Mouse' + e.button); }, true);
    addEventListener('keydown', kd); addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => this.down.clear());
    el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('mousedown', (e) => { if (!this.on || this.fromTouch(e)) return; e.preventDefault(); if (!document.hasFocus() || document.activeElement !== el) { window.focus(); el.focus({ preventScroll: true }); } this.last = 'mouse'; this.seenMouse = true; if (!this.locked && this.wantLock) { const f = this.refused; this.grab(); if (!f) return; } this.down.add('Mouse' + e.button); this.hit.add('Mouse' + e.button); });
    addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button)); addEventListener('mousemove', (e) => { if (this.fromTouch(e)) return; if (this.locked) { this.mx += clamp(e.movementX, -300, 300); this.my += clamp(e.movementY, -300, 300); } const r = el.getBoundingClientRect(); this.cx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); this.cy = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1); this.seenMouse = true; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.last = 'mouse'; });
    el.addEventListener('wheel', (e) => { if (this.on) { e.preventDefault(); this.wheel += Math.sign(e.deltaY); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (this.locked) { this.ever = true; this.refused = false; } if (was && !this.locked) { this.down.clear(); if (this.on && this.wantLock) this.onUnlock?.(); } });
    document.addEventListener('pointerlockerror', () => { if (!this.vows) this.no(); });
  }
  fromTouch(e) { return e.sourceCapabilities?.firesTouchEvents || (this.touch && performance.now() - (this.touch.t ?? -1e9) < 800); }
  no() { if (this.ever) return; this.refused = true; this.noes = (this.noes ?? 0) + 1; }
  /** Asks for the mouse. If the viewer refuses, the cursor position steers instead, and the next two clicks may ask again. */
  grab() {
    if (this.locked || this.noes > 2) return; this.wantLock = true; if (!this.el.requestPointerLock) { this.refused = true; this.noes = 3; return; }
    // a refusal right after Esc is only the browser's short pause, so it does not count once the mouse has been held
    const no = () => this.no(); this.vows = false; try { const r = this.el.requestPointerLock({ unadjustedMovement: true }); if (r?.catch) { this.vows = true; r.catch((e) => { if (e.name !== 'NotSupportedError') return no(); try { this.el.requestPointerLock()?.catch?.(no); } catch { no(); } }); } } catch { no(); }
  }
  release() { if (document.pointerLockElement) { this.wantLock = false; document.exitPointerLock(); } }

  held(a) { return this.down.has(this.map[a]) || !!this.touch?.held?.[a] || !!this.padHeld?.[a]; }
  pressed(a) { return this.hit.has(this.map[a]) || !!this.touch?.hit?.[a] || !!this.padHit?.[a]; }
  digit() { for (let i = 1; i <= 9; i++) if (this.hit.has('Digit' + i)) return i; return this.touch?.digit ?? 0; }
  axis(neg, pos, k1, k2) { return (this.held(pos) || this.down.has(k2) ? 1 : 0) - (this.held(neg) || this.down.has(k1) ? 1 : 0); }

  poll() {
    const P = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === 'standard') : null; this.pad = null; this.padHeld = this.padHit = this.menu = null; if (!P) return; const dz = (v) => { const a = Math.abs(v); return a < 0.12 ? 0 : (Math.sign(v) * (a - 0.12)) / 0.88; }, b = (i) => P.buttons[i]?.pressed, v = (i) => P.buttons[i]?.value ?? 0;
    const A = { x: dz(P.axes[0]), y: dz(P.axes[1]), lx: dz(P.axes[2] ?? 0), ly: dz(P.axes[3] ?? 0), thr: v(7) - v(6) }; const used = A.x || A.y || A.lx || A.ly || P.buttons.some((x) => x.pressed); if (used) this.last = 'pad'; if (this.last !== 'pad') return; this.pad = A;
    const map = { gun: 5, fire: 4, flare: 1, chaff: 1, next: 2, yawL: 14, yawR: 15, brake: 10, padlock: 11, pause: 9 }, M = this.modal, was = this.padWas, now = performance.now(), T = (this.padT ??= {}); this.padHeld = {}; this.padHit = {};
    // while a list is open, four of the buttons work in the list
    if (M) this.menu = { d: (b(13) && !was[13] ? 1 : 0) - (b(12) && !was[12] ? 1 : 0), ok: b(0) && !was[0], no: b(1) && !was[1] }; for (const k in map) { const d = b(map[k]); if (M && [0, 1, 12, 13].includes(map[k])) continue; this.padHeld[k] = d; if (d && !was[map[k]]) this.padHit[k] = true; }
    // some buttons do one thing when tapped and another when held
    for (const [i, tap, hold] of [[0, 'lock', 'chase'], [3, 'cam', 'ride'], [8, 'map', 'radio'], [12, 'gear', 'skip'], [13, 'flap', 'done']]) { if (M && (!i || i > 11)) continue; const t = (T[i] ??= { at: 0, long: false }); if (b(i)) { if (!was[i]) { t.at = now; t.long = false; } if (now - t.at > 320) { this.padHeld[hold] = true; if (!t.long) this.padHit[hold] = true; t.long = true; } } else if (was[i] && !t.long) this.padHit[tap] = true; } this.padWas = P.buttons.map((x) => x.pressed);
  }
  /** Clears one-shot input after a frame has used it. */
  flush() { this.hit.clear(); this.mx = this.my = 0; this.wheel = 0; if (this.touch) { this.touch.hit = {}; this.touch.digit = 0; } }
}
