// The northern lights, as pixels. The passcode screen and the sky behind the
// app both paint with this, on a tiny grid that is then stretched: it is all
// soft light, so nothing is lost and a frame costs next to nothing.

type RGB = readonly [number, number, number];
const BG: RGB = [11, 15, 20];
const GREEN: RGB = [64, 214, 130];
const BLUE: RGB = [70, 150, 255];
const PURPLE: RGB = [150, 100, 255];

const TAU = Math.PI * 2;

const CURTAINS = [
  { base: 0.27, amp: 0.3, low: GREEN, high: BLUE, f: 1.1, d: 0.13, ph: 0.4 },
  { base: 0.19, amp: 0.2, low: GREEN, high: PURPLE, f: 1.7, d: -0.1, ph: 2.1 },
  { base: 0.35, amp: 0.13, low: BLUE, high: PURPLE, f: 0.8, d: 0.08, ph: 4.4 },
];

/** Grid size for a box, about 5,200 cells whatever its shape. */
export function auroraGrid(width: number, height: number): { w: number; h: number } {
  const k = Math.sqrt(5200 / (width * height));
  return { w: Math.max(24, Math.round(width * k)), h: Math.max(24, Math.round(height * k)) };
}

/**
 * Curtains of light: a sharp lower edge, with long rays fading upwards.
 * `wide` is the box's width over its height, `s` the time in seconds. `soft`
 * holds the brightest rays down and leaves the faint ones, for an even glow
 * that text can sit on.
 */
export function paintAurora(img: ImageData, wide: number, s: number, power: number, soft = 0) {
  const { width: W, height: H, data } = img;
  for (let x = 0; x < W; x++) {
    const u = (x / W) * wide;
    const cols = CURTAINS.map((c) => ({
      low: c.low,
      high: c.high,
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
      let g = BG[1];
      let b = BG[2];
      for (const c of cols) {
        const up = c.edge - v;
        let lit = c.ray * (up < 0 ? Math.exp(up * 26) : Math.exp(-up * 6.5));
        if (lit < 0.004) continue;
        lit /= 1 + lit * soft;
        const mix = Math.max(0, Math.min(1, up * 4.2));
        r += lit * (c.low[0] + (c.high[0] - c.low[0]) * mix);
        g += lit * (c.low[1] + (c.high[1] - c.low[1]) * mix);
        b += lit * (c.low[2] + (c.high[2] - c.low[2]) * mix);
      }
      const i = (y * W + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
}
