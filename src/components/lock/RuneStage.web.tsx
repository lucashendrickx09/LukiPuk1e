import React, { Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { View } from 'react-native';
import { RuneSpot, StageHandle } from '@/components/lock/stage';
import { RUNE_H, RUNE_W, RUNES } from '@/lib/runes';

// Everything behind and after the number pad, drawn on one canvas: the aurora
// while you type, and the way in once the passcode is right.
//
// One canvas rather than dozens of animated views because the finale is a lot
// of moving light (trails, embers, a widening gateway) and a phone redraws a
// single canvas far more smoothly than it restyles a page.

type RGB = readonly [number, number, number];
const BG: RGB = [11, 15, 20];
const GREEN: RGB = [64, 214, 130];
const BLUE: RGB = [70, 150, 255];
const PURPLE: RGB = [150, 100, 255];
const GOLD = '255, 201, 92';
const PALE = '255, 240, 208';

// ---- Timeline of the way in, in ms.
const GATHER = 640; // each rune's flight from the pad to the ring
const STAGGER = 24;
const SIGIL_FROM = 430; // the circles and compass draw themselves in
const SIGIL_FOR = 620;
const OPEN_AT = 1220; // the gateway opens
const OPEN_FOR = 820;
const END = OPEN_AT + OPEN_FOR + 120;

const TAU = Math.PI * 2;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (t: number, from: number, len: number) => clamp((t - from) / len);
const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const out = (p: number) => 1 - Math.pow(1 - p, 3);
/** The same angle, between -π and π. */
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  size: number;
}

interface Flight {
  index: number;
  delay: number;
  /** Start: polar around the centre, and the rune's height on the pad. */
  r0: number;
  a0: number;
  /** How far round it travels to its place in the ring. */
  turn: number;
  h: number;
  keyX: number;
  keyY: number;
  keyR: number;
}

const SPRITE_H = 192;
const SPRITE_PAD = 44;

/** One rune drawn ahead of time, so a frame only has to stamp it. */
function sprite(index: number, colour: string, glow: string | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const k = SPRITE_H / RUNE_H;
  c.width = Math.round(RUNE_W * k + SPRITE_PAD * 2);
  c.height = SPRITE_H + SPRITE_PAD * 2;
  const g = c.getContext('2d');
  if (!g) return c;
  g.translate(SPRITE_PAD, SPRITE_PAD);
  g.scale(k, k);
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  g.strokeStyle = colour;
  g.lineWidth = 2.3;
  const path = new Path2D(RUNES[index].path);
  if (glow) {
    g.shadowColor = glow;
    for (const blur of [34, 16]) {
      g.shadowBlur = blur;
      g.stroke(path);
    }
    g.shadowBlur = 0;
  }
  g.stroke(path);
  return c;
}

class Stage {
  private g: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private raf = 0;
  private drawnAt = 0;
  private sky = document.createElement('canvas');
  private skyPixels: ImageData | null = null;
  private pale: HTMLCanvasElement[] = [];
  private gold: HTMLCanvasElement[] = [];
  private flares: { x: number; y: number; r: number; born: number }[] = [];
  private embers: Particle[] = [];
  private opening: {
    from: number;
    flights: Flight[];
    revealed: boolean;
    reveal: () => void;
    done: () => void;
  } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
  ) {
    this.g = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.resize();
  }

  resize = () => {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = box.width;
    this.h = box.height;
    this.canvas.width = Math.round(box.width * dpr);
    this.canvas.height = Math.round(box.height * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The sky is worked out on a tiny grid and stretched: it is all soft light.
    const k = Math.sqrt(5200 / (box.width * box.height));
    this.sky.width = Math.max(24, Math.round(box.width * k));
    this.sky.height = Math.max(24, Math.round(box.height * k));
    this.skyPixels = this.sky.getContext('2d')?.createImageData(this.sky.width, this.sky.height) ?? null;
    this.paint(performance.now());
  };

  start() {
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      const busy = this.opening || this.flares.length || this.embers.length;
      // The aurora drifts slowly; it doesn't need every frame.
      if (!busy && (this.still || now - this.drawnAt < 40)) return;
      this.paint(now);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    const o = this.opening;
    this.opening = null;
    o?.done();
  }

  flare(el: Element | null) {
    if (this.still || !el) return;
    const b = el.getBoundingClientRect();
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    const r = b.width / 2;
    const now = performance.now();
    this.flares.push({ x, y, r, born: now });
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * TAU;
      const v = 40 + Math.random() * 90;
      this.embers.push({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        born: now,
        life: 320 + Math.random() * 380,
        size: 0.7 + Math.random() * 1.1,
      });
    }
  }

  enter(spots: RuneSpot[], reveal: () => void): Promise<boolean> {
    const cx = this.w / 2;
    const cy = this.h / 2;
    const at = spots.flatMap((s) => {
      const glyph = (s.glyph as unknown as Element | null)?.getBoundingClientRect();
      const key = (s.key as unknown as Element | null)?.getBoundingClientRect();
      if (!glyph || !key) return [];
      const x = glyph.x + glyph.width / 2;
      const y = glyph.y + glyph.height / 2;
      return [
        {
          index: s.index,
          a0: Math.atan2(y - cy, x - cx),
          r0: Math.hypot(x - cx, y - cy),
          h: glyph.height,
          keyX: key.x + key.width / 2,
          keyY: key.y + key.height / 2,
          keyR: key.width / 2,
        },
      ];
    });
    if (at.length === 0) return Promise.resolve(false);
    if (!this.gold.length) {
      this.gold = RUNES.map((_, i) => sprite(i, `rgb(${PALE})`, `rgba(${GOLD}, 0.95)`));
      this.pale = RUNES.map((_, i) => sprite(i, '#E6EDF3', null));
    }
    // Hand out places in the order the runes already lie around the centre,
    // so their paths sweep together instead of crossing.
    at.sort((a, b) => a.a0 - b.a0);
    const step = TAU / at.length;
    const flights: Flight[] = at.map((f, i) => ({
      ...f,
      delay: i * STAGGER,
      turn: wrap(at[0].a0 + i * step - f.a0) + Math.PI * 0.85,
    }));
    return new Promise((resolve) => {
      let over = false;
      const finish = () => {
        if (over) return;
        over = true;
        clearTimeout(late);
        if (this.opening && !this.opening.revealed) reveal();
        this.opening = null;
        resolve(true);
      };
      // Frames stop if the page is hidden midway; the app must still open.
      const late = setTimeout(finish, END + 900);
      this.opening = { from: performance.now(), flights, revealed: false, reveal, done: finish };
      this.paint(performance.now());
    });
  }

  // ---- Drawing

  private paint(now: number) {
    if (!this.w || !this.skyPixels) return;
    const { g, w, h } = this;
    this.drawnAt = now;
    const o = this.opening;
    const t = o ? now - o.from : 0;

    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    this.paintSky(now, o ? 1 + 0.9 * inOut(span(t, 250, 900)) : 1);

    this.flares = this.flares.filter((f) => now - f.born < 420);
    for (const f of this.flares) {
      const p = (now - f.born) / 420;
      this.ring(f.x, f.y, f.r * (1 + 0.32 * out(p)), 1.5, 0.55 * (1 - p));
    }

    if (o) this.paintEntry(now, t, o);
    this.paintEmbers(now);

    if (o && !o.revealed && t >= OPEN_AT) {
      o.revealed = true;
      this.burst(w / 2, h / 2, now);
      o.reveal();
    }
    if (o && t >= END) {
      g.clearRect(0, 0, w, h);
      o.done();
    }
  }

  /** Curtains of light: a sharp lower edge, with long rays fading upwards. */
  private paintSky(now: number, power: number) {
    const img = this.skyPixels as ImageData;
    const { width: W, height: H, data } = img;
    const s = this.still ? 20 : now / 1000;
    const wide = this.w / this.h;
    const curtains = [
      { base: 0.27, amp: 0.3, low: GREEN, high: BLUE, f: 1.1, d: 0.13, ph: 0.4 },
      { base: 0.19, amp: 0.2, low: GREEN, high: PURPLE, f: 1.7, d: -0.1, ph: 2.1 },
      { base: 0.35, amp: 0.13, low: BLUE, high: PURPLE, f: 0.8, d: 0.08, ph: 4.4 },
    ];
    for (let x = 0; x < W; x++) {
      const u = (x / W) * wide;
      const cols = curtains.map((c) => ({
        ...c,
        edge:
          c.base +
          0.05 * Math.sin(u * TAU * c.f + s * c.d * 2 + c.ph) +
          0.025 * Math.sin(u * TAU * c.f * 2.3 - s * 0.21 + c.ph * 2),
        ray:
          c.amp *
          power *
          (0.62 + 0.38 * Math.sin(u * 34 * c.f + 2.6 * Math.sin(u * 6 + s * 0.23 + c.ph) + s * 0.4)) *
          (0.65 + 0.35 * Math.sin(u * 4 + s * 0.17 + c.ph)),
      }));
      for (let y = 0; y < H; y++) {
        const v = y / H;
        let r = BG[0];
        let gr = BG[1];
        let b = BG[2];
        for (const c of cols) {
          const up = c.edge - v;
          const lit = c.ray * (up < 0 ? Math.exp(up * 26) : Math.exp(-up * 6.5));
          if (lit < 0.004) continue;
          const mix = clamp(up * 4.2);
          r += lit * (c.low[0] + (c.high[0] - c.low[0]) * mix);
          gr += lit * (c.low[1] + (c.high[1] - c.low[1]) * mix);
          b += lit * (c.low[2] + (c.high[2] - c.low[2]) * mix);
        }
        const i = (y * W + x) * 4;
        data[i] = r;
        data[i + 1] = gr;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
    this.sky.getContext('2d')?.putImageData(img, 0, 0);
    this.g.imageSmoothingEnabled = true;
    this.g.imageSmoothingQuality = 'high';
    this.g.drawImage(this.sky, 0, 0, this.w, this.h);
  }

  /** A glowing circle: a wide faint stroke under a thin bright one. */
  private ring(x: number, y: number, r: number, width: number, alpha: number, from = 0, sweep = TAU) {
    if (alpha <= 0.004 || r <= 0) return;
    const { g } = this;
    g.globalCompositeOperation = 'lighter';
    for (const [k, a] of [
      [10, 0.05],
      [6, 0.07],
      [3, 0.16],
      [1, 0.9],
    ]) {
      g.strokeStyle = `rgba(${GOLD}, ${alpha * a})`;
      g.lineWidth = width * k;
      g.beginPath();
      g.arc(x, y, r, from, from + sweep);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  private stamp(img: HTMLCanvasElement, x: number, y: number, height: number, angle: number, alpha: number) {
    if (alpha <= 0.004) return;
    const { g } = this;
    const k = height / SPRITE_H;
    g.save();
    g.globalAlpha = Math.min(1, alpha);
    g.translate(x, y);
    g.rotate(angle);
    g.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k);
    g.restore();
  }

  private paintEntry(now: number, t: number, o: NonNullable<Stage['opening']>) {
    const { g, w, h } = this;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w * 0.37, h * 0.27, 210);
    const runeH = Math.min(38, R * 0.26);
    const open = span(t, OPEN_AT, OPEN_FOR);
    const hole = (Math.hypot(cx, cy) + 70) * Math.pow(open, 2.3);

    // Turning: slow at first, then winding up into the opening.
    const spinAt = (at: number) => TAU * 1.15 * Math.pow(clamp((at - 260) / 1780), 2.4);
    // The ring draws in a little, like a held breath, then rides the gateway out.
    const ringAt = (at: number) => {
      const held = R * (1 - 0.13 * inOut(span(at, 780, 420)));
      const gate = (Math.hypot(cx, cy) + 70) * Math.pow(span(at, OPEN_AT, OPEN_FOR), 2.3);
      return Math.max(held, gate + runeH * 0.9);
    };
    const place = (f: Flight, at: number) => {
      const p = inOut(span(at, f.delay, GATHER));
      const a = f.a0 + f.turn * p + spinAt(at) * p;
      const r = f.r0 + (ringAt(at) - f.r0) * p;
      return { p, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, r };
    };

    // The pad's round keys let go of their runes.
    const keys = 1 - span(t, 0, 260);
    if (keys > 0) {
      for (const f of o.flights) {
        g.fillStyle = `rgba(230, 237, 243, ${0.09 * keys})`;
        g.beginPath();
        g.arc(f.keyX, f.keyY, f.keyR * (1 + 0.18 * (1 - keys)), 0, TAU);
        g.fill();
      }
    }

    // Two circles with the runes between them, and a compass inside.
    const drawn = inOut(span(t, SIGIL_FROM, SIGIL_FOR));
    if (drawn > 0) {
      const ring = ringAt(t);
      const spin = spinAt(t);
      const fade = 1 - span(t, OPEN_AT + 260, 420);
      const band = runeH * 0.86;
      this.ring(cx, cy, ring + band, 1.4, 0.75 * fade, -Math.PI / 2 + spin, TAU * drawn);
      this.ring(cx, cy, ring - band, 1.4, 0.75 * fade, Math.PI / 2 - spin, TAU * drawn);
      this.compass(cx, cy, ring - band, drawn, -spin * 0.45, fade);
    }

    // The runes, each with a short tail of where it has just been.
    g.globalCompositeOperation = 'lighter';
    for (const f of o.flights) {
      for (let k = 6; k >= 0; k--) {
        const at = t - k * 15;
        if (at < 0) continue;
        const s = place(f, at);
        const heat = clamp(s.p * 2.4);
        const grow = Math.min(3.2, Math.max(1, s.r / R));
        const height = (f.h + (runeH - f.h) * s.p) * grow;
        // Upright on the pad; standing outwards on the ring.
        const outward = wrap(f.a0 + f.turn + Math.PI / 2);
        const angle = (outward + spinAt(at)) * s.p;
        const gone = 1 - span(at, OPEN_AT + 380, 340);
        if (k === 0) {
          g.globalCompositeOperation = 'source-over';
          this.stamp(this.pale[f.index], s.x, s.y, height, angle, (1 - heat) * gone);
          g.globalCompositeOperation = 'lighter';
        }
        this.stamp(this.gold[f.index], s.x, s.y, height, angle, heat * gone * (k === 0 ? 1 : 0.2 * (1 - k / 7)));
      }
    }
    g.globalAlpha = 1;

    // Sparks thrown off the turning ring.
    if (t > 420 && t < OPEN_AT + 160 && !this.still) {
      const ring = ringAt(t);
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * TAU;
        const v = 60 + 200 * span(t, 420, 800) * Math.random();
        this.embers.push({
          x: cx + Math.cos(a) * ring,
          y: cy + Math.sin(a) * ring,
          vx: -Math.sin(a) * v + Math.cos(a) * 26,
          vy: Math.cos(a) * v + Math.sin(a) * 26,
          born: now,
          life: 300 + Math.random() * 420,
          size: 0.8 + Math.random() * 1.3,
        });
      }
    }

    // Light gathers in the middle…
    const charge = Math.pow(span(t, 720, OPEN_AT - 720), 2) * (1 - open);
    if (charge > 0) this.glow(cx, cy, R * (0.45 + 0.9 * charge), 0.95 * charge);

    // …and the gateway opens: a hole is cut through everything drawn so far,
    // and the app is behind it.
    if (open > 0) {
      g.globalCompositeOperation = 'destination-out';
      const edge = g.createRadialGradient(cx, cy, Math.max(0, hole - 16), cx, cy, hole + 4);
      edge.addColorStop(0, 'rgba(0, 0, 0, 1)');
      edge.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = edge;
      g.beginPath();
      g.arc(cx, cy, hole + 4, 0, TAU);
      g.fill();
      g.globalCompositeOperation = 'source-over';
      // The app comes out of the light rather than snapping in.
      const flood = 1 - inOut(span(t, OPEN_AT + 60, 400));
      if (flood > 0) {
        const lit = g.createRadialGradient(cx, cy, 0, cx, cy, hole + 40);
        lit.addColorStop(0, `rgba(255, 233, 180, ${flood})`);
        lit.addColorStop(0.7, `rgba(${GOLD}, ${0.85 * flood})`);
        lit.addColorStop(1, `rgba(${GOLD}, 0)`);
        g.fillStyle = lit;
        g.beginPath();
        g.arc(cx, cy, hole + 40, 0, TAU);
        g.fill();
      }
      this.ring(cx, cy, hole, 3 + 3 * open, 1 - span(t, OPEN_AT + 420, 360));
    }
  }

  /** An eight-armed compass of plain cut lines, drawn from the middle outwards. */
  private compass(cx: number, cy: number, r: number, drawn: number, angle: number, alpha: number) {
    const { g } = this;
    if (alpha <= 0.004 || r < 10) return;
    const path = new Path2D();
    const reach = r * 0.86 * drawn;
    const from = r * 0.17;
    for (let i = 0; i < 8; i++) {
      const a = angle + (i * TAU) / 8;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const line = (d1: number, s1: number, d2: number, s2: number) => {
        path.moveTo(cx + ux * d1 - uy * s1, cy + uy * d1 + ux * s1);
        path.lineTo(cx + ux * d2 - uy * s2, cy + uy * d2 + ux * s2);
      };
      if (reach > from) line(from, 0, reach, 0);
      const bar = r * 0.075;
      for (const d of i % 2 ? [0.5] : [0.4, 0.52]) {
        if (reach > r * d) line(r * d, -bar, r * d, bar);
      }
      // A fork at the tip, opening as the arm arrives.
      const tip = clamp((drawn - 0.8) / 0.2);
      if (tip > 0) {
        line(r * 0.7, 0, r * (0.7 + 0.14 * tip), bar * 1.7 * tip);
        line(r * 0.7, 0, r * (0.7 + 0.14 * tip), -bar * 1.7 * tip);
      }
    }
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const [width, a] of [
      [11, 0.035],
      [7, 0.05],
      [4, 0.09],
    ]) {
      g.strokeStyle = `rgba(${GOLD}, ${a * alpha})`;
      g.lineWidth = width;
      g.stroke(path);
    }
    g.lineCap = 'butt';
    g.strokeStyle = `rgba(${PALE}, ${0.85 * alpha})`;
    g.lineWidth = 1.5;
    g.stroke(path);
    g.globalCompositeOperation = 'source-over';
    this.ring(cx, cy, from * out(drawn), 1.2, 0.8 * alpha);
  }

  private glow(x: number, y: number, r: number, alpha: number) {
    const { g } = this;
    const lit = g.createRadialGradient(x, y, 0, x, y, r);
    lit.addColorStop(0, `rgba(255, 226, 160, ${alpha})`);
    lit.addColorStop(0.35, `rgba(${GOLD}, ${0.5 * alpha})`);
    lit.addColorStop(1, `rgba(${GOLD}, 0)`);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = lit;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  }

  private burst(x: number, y: number, now: number) {
    const reach = Math.hypot(this.w, this.h);
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * TAU;
      const v = reach * (0.25 + 0.75 * Math.random());
      this.embers.push({
        x: x + Math.cos(a) * 12,
        y: y + Math.sin(a) * 12,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        born: now,
        life: 420 + Math.random() * 430,
        size: 0.5 + Math.random() * 1.1,
      });
    }
  }

  private paintEmbers(now: number) {
    const { g } = this;
    this.embers = this.embers.filter((e) => now - e.born < e.life);
    if (!this.embers.length) return;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const e of this.embers) {
      const s = (now - e.born) / 1000;
      const p = (now - e.born) / e.life;
      // Quick off the mark, then slowing and sinking.
      const d = (1 - Math.exp(-2.2 * s)) / 2.2;
      const x = e.x + e.vx * d;
      const y = e.y + e.vy * d + 60 * s * s;
      const drag = Math.min(s, Math.exp(-2.2 * s) * 0.036);
      g.strokeStyle = `rgba(255, ${Math.round(215 - 95 * p)}, ${Math.round(130 - 90 * p)}, ${1 - p})`;
      g.lineWidth = e.size * (1 - 0.6 * p) * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - e.vx * drag - 0.1, y - e.vy * drag);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }
}

export function RuneStage({ ref, still }: { ref: Ref<StageHandle>; still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const s = new Stage(canvas.current, still);
    stage.current = s;
    s.start();
    window.addEventListener('resize', s.resize);
    return () => {
      window.removeEventListener('resize', s.resize);
      s.stop();
      stage.current = null;
    };
  }, [still]);

  useImperativeHandle(
    ref,
    () => ({
      spark: (key: View | null) => stage.current?.flare(key as unknown as Element | null),
      enter: (spots: RuneSpot[], onReveal: () => void) =>
        stage.current ? stage.current.enter(spots, onReveal) : Promise.resolve(false),
    }),
    [],
  );

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    />
  );
}
