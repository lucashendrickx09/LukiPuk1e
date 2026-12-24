import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { auroraGrid, paintAurora } from '@/lib/aurora';

/** Screens are see-through, so the one sky behind them all shows. */
export const SCENE_BG = 'transparent';
export const LIVE_SKY = true;

/**
 * Below the passcode screen's 1, with its brightest rays held down: this one
 * sits behind numbers. At its very brightest the palest grey text on bare sky
 * still clears 4.5:1, so check that again before turning either up.
 */
const POWER = 0.7;
const SOFT = 4;
/** It drifts slowly, so 20 frames a second is plenty. */
const FRAME_MS = 50;

/** A few faint stars, always in the same places, only where the sky is dark enough to have them. */
function paintStars(canvas: HTMLCanvasElement, width: number, height: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const g = canvas.getContext('2d');
  if (!g) return;
  g.scale(dpr, dpr);
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = Math.min(90, Math.round((width * height) / 9000));
  for (let i = 0; i < count; i++) {
    const x = next() * width;
    const y = next() * next() * height * 0.8;
    const a = 0.1 + next() * 0.3;
    const r = 0.4 + next() * 0.5;
    g.fillStyle = `rgba(230, 237, 243, ${a})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * The sky behind the whole app: slow northern lights and a few stars. There is
 * one of it, mounted once behind every screen, so it carries on undisturbed as
 * you move around. It stands still with Reduce Motion on, and stops working
 * while the passcode screen, which has its own, covers it.
 */
export function Sky() {
  const lights = useRef<HTMLCanvasElement>(null);
  const stars = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const canvas = lights.current;
    const g = canvas?.getContext('2d');
    const sky = canvas?.parentElement;
    if (!canvas || !sky || !g) return;
    let img: ImageData | null = null;
    let wide = 1;
    let drawn = 0;
    let raf = 0;
    const paint = (now: number) => {
      if (!img) return;
      drawn = now;
      paintAurora(img, wide, still ? 20 : now / 1000, POWER, SOFT);
      g.putImageData(img, 0, 0);
    };
    const resize = () => {
      const width = sky.clientWidth;
      const height = sky.clientHeight;
      if (!width || !height) return;
      const grid = auroraGrid(width, height);
      canvas.width = grid.w;
      canvas.height = grid.h;
      wide = width / height;
      img = g.createImageData(grid.w, grid.h);
      paint(performance.now());
      if (stars.current) paintStars(stars.current, width, height);
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - drawn < FRAME_MS || document.getElementById('lock-layer')?.style.pointerEvents === '') return;
      paint(now);
    };
    resize();
    // Its own size, not the window's: the two can differ (see app/+html.tsx).
    const watch = new ResizeObserver(resize);
    watch.observe(sky);
    if (!still) raf = requestAnimationFrame(tick);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [still]);

  const fill: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' };
  return (
    <div id="sky" aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}>
      <canvas ref={lights} style={fill} />
      <canvas ref={stars} style={fill} />
    </div>
  );
}
