// Models of everything that hangs under a wing. Built with the same kit as the
// jets, one shared mesh per type, centred on the middle of the body.
import * as THREE from 'three';
import { Kit, MAT, tint } from './kit.js';
import { SHARED, WEAR_GLSL } from './paint.js';
import { grain } from './skin.js';
import { WEAPONS } from '../data/weapons.js';

const W = tint(MAT.gear, '#d9dbd9', 0.5), LG = tint(MAT.gear, '#a9b0b3', 0.55), GR = tint(MAT.gear, '#7f878b', 0.6), OL = tint(MAT.gear, '#4b5138', 0.75), GREEN = tint(MAT.gear, '#5d6a4a', 0.75), DK = tint(MAT.black, '#26292c', 0.6), BLUE = tint(MAT.gear, '#5f7f9e', 0.6), CER = tint(MAT.gear, '#c9c6bb', 0.4), SEEK = tint(MAT.lens, '#1b1512', 0.06, 0.4), GOLDY = tint(MAT.gold, '#4a3517', 0.12, 0.6), YEL = tint(MAT.gear, '#c2a22a', 0.6), BRN = tint(MAT.gear, '#7a4a2b', 0.6), RED = tint(MAT.gear, '#a23a2c', 0.6), BARE = tint(MAT.steel, '#9ea1a3', 0.35);

/** A finned body. o: r radius, L length, nose [kind, length, material], fins [[zFraction, rootChord, tipChord, span, sweep, material, turn]], bands [[zFraction, width, material]] */
function body(k, { L, r, nose = ['ogive', 3], c = W, fins = [], bands = [], tail = 0.92, nozzle = true, boat = 0, wide = null }) {
  const z0 = -L / 2, z1 = L / 2, [kind, nl, nm] = nose, n = nl * r * 2, seg = r > 0.17 ? 16 : 12, pr = [];
  if (kind === 'dome') for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; pr.push([z0 + r * 0.72 * (1 - Math.cos(a)), Math.max(0.002, r * 0.72 * Math.sin(a))]); }
  const np = kind === 'dome' ? [[z0 + r * 0.72, r * 0.72], [z0 + n * 0.55, r * 0.93], [z0 + n, r]] : kind === 'cone' ? [[z0, 0.004], [z0 + n, r]] : kind === 'blunt' ? [[z0, 0.004], [z0 + 0.01, r * 0.55], [z0 + n * 0.4, r * 0.86], [z0 + n, r]] : [0, 0.08, 0.22, 0.42, 0.68, 1].map((t) => [z0 + n * t, Math.max(0.003, r * Math.sqrt(1 - (1 - t) ** 2) ** 1.25)]);
  if (kind === 'dome') { k.rev(pr, { m: SEEK, seg }); k.rev(np, { m: nm ?? c, seg }); } else k.rev(np, { m: nm ?? c, seg });
  const zb = z1 - boat * r * 2; k.rev([[z0 + n, r], ...(wide ? [[z0 + L * wide[0], r], [z0 + L * wide[0] + r * 1.5, r * wide[1]]] : []), [zb, r * (wide?.[1] ?? 1)], [z1, r * (wide?.[1] ?? 1) * (boat ? tail * 0.75 : tail)]], { m: c, seg });
  k.disc([0, 0, z1], r * (wide?.[1] ?? 1) * (boat ? tail * 0.75 : tail), DK, seg, true); if (nozzle) k.rev([[z1 - 0.02, r * 0.5], [z1 + r * 0.25, r * 0.66]], { m: MAT.burnt, seg: 12, inside: true });
  for (const [f, w, m] of bands) k.rev([[z0 + L * f, r * 1.006], [z0 + L * f + w, r * 1.006]], { m, seg });
  for (const [f, rc, tc, sp, sw, m = c, turn = 45, num = 4, th = 0.012] of fins) { const z = z0 + L * f, R = r * (wide && f > wide[0] ? wide[1] : 1) * 0.97; for (let i = 0; i < num; i++) { const a = ((turn + (360 / num) * i) * Math.PI) / 180, x = Math.cos(a), y = Math.sin(a), q = (d, zz) => [x * d, y * d, zz]; k.plate([q(R, z), q(R + sp, z + sw), q(R + sp, z + sw + tc), q(R, z + rc)], th, m); } }
}
const rail = (k, L, r, col = LG) => k.box([0, r + 0.045, 0.05], [0.07, 0.07, L * 0.72], col);

const MAKE = {
  sidewinder: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.1, DK], c: LG, bands: [[0.27, 0.05, YEL], [0.52, 0.05, BRN]], fins: [[0.1, 0.2, 0.05, 0.13, 0.12, DK], [0.79, 0.5, 0.42, 0.19, 0.2, LG]] }),
  aim9x: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.2, DK], c: LG, bands: [[0.3, 0.05, YEL], [0.5, 0.05, BRN]], fins: [[0.36, 0.4, 0.16, 0.05, 0.12, LG], [0.9, 0.24, 0.13, 0.1, 0.1, DK]] }),
  r60: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.2, DK], c: W, bands: [[0.38, 0.04, RED]], fins: [[0.05, 0.07, 0.03, 0.05, 0.03, DK], [0.13, 0.14, 0.06, 0.09, 0.07, W], [0.66, 0.6, 0.18, 0.14, 0.36, W]] }),
  r73: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.4, W], c: W, bands: [[0.42, 0.05, DK]], fins: [[0.1, 0.12, 0.05, 0.08, 0.05, W], [0.17, 0.2, 0.08, 0.13, 0.12, W], [0.8, 0.46, 0.2, 0.17, 0.2, W], [0.965, 0.1, 0.09, 0.05, 0.0, DK]] }),
  r23t: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.5, W], c: W, fins: [[0.05, 0.14, 0.05, 0.1, 0.06, W], [0.48, 1.05, 0.18, 0.4, 0.84, W], [0.92, 0.32, 0.2, 0.22, 0.12, W]] }),
  r27t: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.6, W], c: W, bands: [[0.6, 0.05, DK]], fins: [[0.1, 0.12, 0.06, 0.08, 0.05, W], [0.36, 0.42, 0.34, 0.26, -0.12, W], [0.87, 0.42, 0.24, 0.2, 0.16, W]] }),
  magic: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1, DK], c: W, bands: [[0.4, 0.05, YEL]], fins: [[0.07, 0.14, 0.09, 0.09, 0.03, DK], [0.14, 0.2, 0.1, 0.13, 0.11, W], [0.87, 0.33, 0.2, 0.2, 0.13, W]] }),
  mica: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.4, CER], c: LG, bands: [[0.42, 0.04, YEL], [0.6, 0.04, BRN]], fins: [[0.24, 0.12, 0.05, 0.09, 0.07, LG], [0.36, 1.2, 1.05, 0.06, 0.12, LG], [0.89, 0.3, 0.14, 0.15, 0.17, LG]] }),
  asraam: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1, LG], c: LG, bands: [[0.4, 0.05, YEL]], fins: [[0.9, 0.24, 0.12, 0.13, 0.11, LG]] }),
  irist: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.2, LG], c: LG, bands: [[0.32, 0.05, YEL]], fins: [[0.4, 1.0, 0.75, 0.06, 0.16, LG], [0.88, 0.32, 0.17, 0.15, 0.14, LG]] }),
  sparrow: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.6, CER], c: W, bands: [[0.36, 0.06, YEL], [0.55, 0.06, BRN]], fins: [[0.42, 0.46, 0.08, 0.38, 0.36, W], [0.89, 0.32, 0.1, 0.25, 0.22, W]] }),
  amraam: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 3, CER], c: LG, bands: [[0.42, 0.05, YEL], [0.62, 0.05, BRN]], fins: [[0.45, 0.33, 0.03, 0.17, 0.29, LG], [0.89, 0.29, 0.12, 0.2, 0.15, LG]] }),
  amraamc: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 3, CER], c: LG, bands: [[0.42, 0.05, YEL], [0.62, 0.05, BRN]], fins: [[0.45, 0.33, 0.06, 0.12, 0.25, LG], [0.89, 0.29, 0.14, 0.14, 0.14, LG]] }),
  phoenix: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 1.7, CER], c: W, bands: [[0.4, 0.08, YEL], [0.6, 0.08, BRN]], fins: [[0.5, 1.4, 0.55, 0.23, 0.85, W], [0.92, 0.3, 0.26, 0.24, 0.03, W]] }),
  r23r: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.6, CER], c: W, fins: [[0.12, 0.16, 0.06, 0.11, 0.08, W], [0.5, 1.05, 0.18, 0.4, 0.84, W], [0.92, 0.32, 0.2, 0.22, 0.12, W]] }),
  r27: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.7, CER], c: W, bands: [[0.6, 0.05, DK]], fins: [[0.17, 0.12, 0.06, 0.08, 0.05, W], [0.36, 0.42, 0.34, 0.26, -0.12, W], [0.89, 0.42, 0.24, 0.2, 0.16, W]] }),
  r27e: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.7, CER], c: W, wide: [0.55, 1.13], bands: [[0.5, 0.05, DK]], fins: [[0.14, 0.12, 0.06, 0.08, 0.05, W], [0.3, 0.42, 0.34, 0.26, -0.12, W], [0.9, 0.42, 0.24, 0.2, 0.16, W]] }),
  r77: (k, w) => grid(k, w), r77m: (k, w) => grid(k, w, true),
  r37: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.2, CER], c: W, bands: [[0.5, 0.06, DK]], fins: [[0.4, 1.7, 1.2, 0.13, 0.36, W], [0.92, 0.32, 0.22, 0.3, 0.1, W]] }),
  s530: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.6, CER], c: W, bands: [[0.42, 0.06, YEL]], fins: [[0.34, 1.6, 0.95, 0.12, 0.6, W], [0.91, 0.32, 0.14, 0.2, 0.19, W]] }),
  meteor: (k, w) => { body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 3, CER], c: LG, bands: [[0.36, 0.05, YEL]], fins: [[0.9, 0.3, 0.13, 0.16, 0.16, LG]] }); for (const s of [1, -1]) { k.loft([[0.0, 0.02, -0.02, -0.06, -0.04, 3, 3, s * 0.1], [0.08, 0.055, 0.02, -0.1, -0.04, 4, 4, s * 0.105], [w.L / 2 - 0.05, 0.055, 0.02, -0.1, -0.04, 4, 4, s * 0.105]], { n: 8, m: LG, lines: false, capB: true, capF: true }); } },
  mk: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 2.2, OL], c: OL, boat: 1.6, tail: 0.75, nozzle: false, bands: [[0.2, 0.06, YEL]], fins: [[0.8, 0.42, 0.24, w.d * 0.32, 0.18, OL]] }),
  fab: (k, w) => { body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 1.6, GR], c: GR, boat: 1.8, tail: 0.6, nozzle: false, fins: [[0.8, 0.4, 0.32, w.d * 0.3, 0.1, GR]] }); k.rev([[w.L * 0.36, w.d * 0.5], [w.L * 0.47, w.d * 0.5]], { m: GR, seg: 14 }); },
  lgb: (k, w) => { const r = w.d / 2, z = -w.L / 2; k.rev([[z, 0.02], [z + 0.03, 0.05], [z + 0.12, 0.055]], { m: SEEK, seg: 10 }); k.rev([[z + 0.1, 0.075], [z + 0.16, 0.085], [z + 0.3, 0.06]], { m: OL, seg: 10 }); k.rev([[z + 0.28, 0.06], [z + 0.34, 0.1], [z + 0.72, 0.1], [z + 0.86, r * 0.62], [z + 1.25, r], [w.L / 2 - 0.75, r], [w.L / 2 - 0.05, r * 0.6]], { m: OL, seg: 14 }); k.disc([0, 0, w.L / 2 - 0.05], r * 0.6, DK, 12, true); fins(k, z + 0.42, [0.28, 0.1, 0.24, 0.14], 0.1, OL); fins(k, w.L / 2 - 0.72, [0.62, 0.3, r * 1.35, 0.3], r * 0.72, OL); },
  jdam: (k, w) => { body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 1.9, OL], c: OL, boat: 1.4, tail: 0.78, nozzle: false, bands: [[0.16, 0.06, YEL]], fins: [[0.82, 0.4, 0.26, w.d * 0.3, 0.16, GR], [0.4, 0.9, 0.7, w.d * 0.09, 0.14, GR]] }); k.rev([[w.L * 0.24, w.d * 0.505], [w.L * 0.36, w.d * 0.47], [w.L * 0.49, w.d * 0.36]], { m: GR, seg: 14 }); },
  sdb: (k, w) => { body(k, { L: w.L, r: w.d / 2, nose: ['cone', 2.2, GR], c: GR, nozzle: false, fins: [[0.9, 0.12, 0.1, 0.09, 0.03, DK]] }); k.box([0, w.d * 0.5 + 0.03, 0.05], [0.1, 0.05, w.L * 0.66], GR); },
  kab: (k, w) => { const r = w.d / 2, z = -w.L / 2; k.rev([[z, 0.03], [z + 0.04, 0.09], [z + 0.2, 0.13], [z + 0.55, 0.16], [z + 0.75, r * 0.95], [z + 1.0, r], [w.L / 2 - 0.7, r], [w.L / 2, r * 0.62]], { m: GR, seg: 16 }); k.ball([0, 0, z + 0.05], 0.085, SEEK, 10); fins(k, z + 0.28, [0.3, 0.16, 0.16, 0.1], 0.14, GR); fins(k, w.L / 2 - 0.85, [0.75, 0.6, r * 1.0, 0.18], r * 0.8, GR); },
  aasm: (k, w) => { body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 1.5, LG], c: OL, nozzle: true, fins: [[0.08, 0.2, 0.1, 0.17, 0.1, LG], [0.78, 0.5, 0.3, 0.24, 0.2, LG]] }); k.rev([[w.L * 0.2, w.d * 0.51], [w.L * 0.48, w.d * 0.51]], { m: LG, seg: 14 }); k.rev([[-w.L * 0.42, w.d * 0.42], [-w.L * 0.24, w.d * 0.51]], { m: LG, seg: 14 }); },
  maverick: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 0.9, W], c: W, bands: [[0.45, 0.06, BRN]], fins: [[0.32, 1.35, 0.42, 0.2, 0.92, W], [0.9, 0.2, 0.2, 0.2, 0, W]] }),
  kh25: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['blunt', 1.6, LG], c: W, fins: [[0.08, 0.3, 0.12, 0.16, 0.16, W], [0.5, 1.4, 0.7, 0.22, 0.7, W]] }),
  kh29: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['blunt', 1.4, LG], c: W, wide: [0.2, 1.05], fins: [[0.07, 0.3, 0.18, 0.2, 0.1, W], [0.5, 1.5, 0.75, 0.34, 0.6, W]] }),
  kh38: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['blunt', 1.4, CER], c: W, fins: [[0.12, 0.26, 0.14, 0.2, 0.12, W], [0.88, 0.36, 0.22, 0.24, 0.16, W]] }),
  brim: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['dome', 1.1, OL], c: OL, bands: [[0.3, 0.04, YEL]], fins: [[0.16, 0.12, 0.08, 0.07, 0.04, OL], [0.76, 0.34, 0.2, 0.08, 0.1, OL]] }),
  exocet: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 1.7, CER], c: W, bands: [[0.4, 0.08, YEL]], fins: [[0.42, 1.0, 0.55, 0.36, 0.42, W], [0.9, 0.36, 0.2, 0.22, 0.15, W]] }),
  seaeagle: (k, w) => { body(k, { L: w.L, r: w.d / 2, nose: ['ogive', 1.5, CER], c: tint(MAT.gear, '#5d7f93', 0.55), fins: [[0.42, 0.95, 0.5, 0.38, 0.42, LG], [0.89, 0.4, 0.22, 0.25, 0.17, LG]] }); k.box([0, -w.d * 0.55, 0.4], [0.2, 0.14, 0.9], LG, { taper: 0.8 }); },
  pod: (k, w) => rocketPod(k, w, 19), pod5: (k, w) => rocketPod(k, w, 5),
  tank: (k, w) => { const r = w.d / 2, L = w.L; k.rev([0, 0.03, 0.1, 0.22, 0.36, 0.62, 0.78, 0.92, 1].map((t) => [L * (t - 0.5), Math.max(0.01, r * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t < 0.36 ? t / 0.72 : t > 0.62 ? 0.5 + (t - 0.62) / 0.76 : 0.5))), 0.72))]), { m: LG, seg: 18 }); fins(k, L * 0.3, [0.6, 0.34, 0.26, 0.24], r * 0.62, LG, [0, 180]); },
  ltp: (k, w) => { const r = w.d / 2, L = w.L; k.rev([[-L / 2 + r * 1.2, r], [L / 2 - 0.2, r], [L / 2, r * 0.7]], { m: GR, seg: 14 }); k.ball([0, 0, -L / 2 + r * 1.1], r * 0.98, DK, 14); k.ball([0, -r * 0.35, -L / 2 + r * 0.7], r * 0.6, SEEK, 10); k.disc([0, 0, L / 2], r * 0.7, DK, 12, true); },
  gsam: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['cone', 3.2, CER], c: W, fins: [[0.4, 1.1, 0.4, 0.24, 0.6, W], [0.88, 0.5, 0.3, 0.3, 0.16, W]] }),
  glr: (k, w) => body(k, { L: w.L, r: w.d / 2, nose: ['cone', 2.8, CER], c: GREEN, fins: [[0.92, 0.5, 0.3, 0.3, 0.18, GREEN]] }),
};
MAKE.r77m ??= MAKE.r77; const fins = (k, z, [rc, tc, sp, sw], r, m, at = [45, 135, 225, 315]) => { for (const d of at) { const a = (d * Math.PI) / 180, x = Math.cos(a), y = Math.sin(a), q = (l, zz) => [x * l, y * l, zz]; k.plate([q(r * 0.9, z), q(r + sp, z + sw), q(r + sp, z + sw + tc), q(r * 0.9, z + rc)], 0.014, m); } };
function grid(k, w, m = false) { // lattice tail fins
  const r = w.d / 2; body(k, { L: w.L, r, nose: ['ogive', 2.8, CER], c: W, bands: [[0.45, 0.05, DK]], fins: [[0.36, m ? 1.1 : 1.25, m ? 0.8 : 1.0, 0.1, 0.16, W]] }); const z = w.L / 2 - 0.22; for (let i = 0; i < 4; i++) { const a = ((45 + 90 * i) * Math.PI) / 180, x = Math.cos(a), y = Math.sin(a), tx = -y, ty = x; const P = (l, s, zz) => [x * l + tx * s, y * l + ty * s, zz]; for (const s of [-0.1, 0.1]) k.plate([P(r, s, z), P(r + 0.27, s, z), P(r + 0.27, s, z + 0.05), P(r, s, z + 0.05)], 0.008, LG); for (let j = 0; j < 5; j++) { const l = r + 0.03 + j * 0.06; k.plate([P(l, -0.1, z), P(l, 0.1, z), P(l, 0.1, z + 0.05), P(l, -0.1, z + 0.05)], 0.006, LG); } }
}
function rocketPod(k, w, n) { const r = (w.podd ?? (n > 10 ? 0.4 : 0.34)) / 2, L = w.podL ?? 1.7; k.rev([[-L / 2, r * 0.9], [-L / 2 + 0.06, r], [L / 2 - 0.35, r], [L / 2, r * 0.72]], { m: LG, seg: 16 }); k.disc([0, 0, -L / 2 + 0.01], r * 0.9, DK, 16); k.disc([0, 0, L / 2], r * 0.72, DK, 16, true); const spots = n > 10 ? [[0, 0], ...Array.from({ length: 6 }, (_, i) => [0.42, i * 60]), ...Array.from({ length: 12 }, (_, i) => [0.76, i * 30])] : Array.from({ length: 5 }, (_, i) => [0.56, i * 72 + 90]); const q = n > 10 ? 0.036 : 0.06; for (const [d, a] of spots) { const g = (a * Math.PI) / 180, x = Math.cos(g) * d * r, y = Math.sin(g) * d * r; k.rev([[-L / 2 - 0.004, q * 1.15], [-L / 2 + 0.004, q * 1.15]], { at: [x, y, 0], m: BARE, seg: 8 }); k.disc([x, y, -L / 2 - 0.006], q, DK, 8); } }

const cache = new Map(); let mat;
/** Painted metal that has been handled: scuffs, brushed bare parts and grime come from the same grain as the jets. */
export function storeMaterial() {
  if (mat) return mat; if (SHARED.r) SHARED.uGrain.value ??= grain(SHARED.r, 512); mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    SHARED.hook?.(s); s.uniforms.uGrain = SHARED.uGrain; s.uniforms.uWearK = SHARED.uWearK;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec2 vRM; varying vec3 vP,vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM=aMat.xy/255.; vP=position; vN0=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vRM; varying vec3 vP,vN0; uniform mat3 normalMatrix; ${WEAR_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float sMet=vRM.x, sRgh=vRM.y; vec3 sN=normalize(vN0);
{ vec3 px=dFdx(vP), py=dFdy(vP); float fp=max(length(px),length(py)); bool sd=abs(sN.y)<.7; vec2 g=(sd?vP.zy:vP.zx)*1.3, gx=(sd?px.zy:px.zx)*1.3, gy=(sd?py.zy:py.zx)*1.3; vec4 d=textureGrad(uGrain,g,gx,gy);
  if(sMet>.35){ diffuseColor.rgb*=1.+(d.b-.5)*.5+(d.a-.5)*.3; sRgh=clamp(sRgh+(d.b-.5)*.25,.1,1.); sN=normalize(sN+vec3(0.,1.,0.)*(d.b-.5)*.12); }
  else { float lit=step(.03,dot(diffuseColor.rgb,vec3(.33))), worn=max(d.a-.4,0.)*1.7, k=tlPick(d.r,.07*uWearK*worn*lit,fp), sc=smoothstep(.5,.9,d.g)*.35*uWearK*lit*worn*(1.-smoothstep(.003,.015,fp)); diffuseColor.rgb*=1.+(d.a-.5)*.2+(d.b-.5)*.07; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.5,.45,.4),smoothstep(.55,1.,d.a)*.4*min(uWearK,1.5)*lit); k=max(k,sc); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.55,.54),k); sMet=mix(sMet,1.,k); sRgh=mix(sRgh+(d.a-.5)*.2,.4,k); } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sRgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sMet;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normalMatrix*sN)*faceDirection;');
  };
  mat.customProgramCacheKey = () => 'store'; return mat;
}
/** Shared geometry for a weapon, by its id. */
export function storeGeo(id) {
  const w = WEAPONS[id], key = `${w.look}/${w.L}/${w.d}`; if (cache.has(key)) return cache.get(key); const k = new Kit({ lod: 0 }); (MAKE[w.look] ?? MAKE.sidewinder)(k, w); const m = new THREE.MeshBasicMaterial(), g = k.finish([0, 0, 0], { material: m, glass: m, ao: false, merge: true }).group.children[0].geometry; cache.set(key, g); return g;
}
/** Adapter shoe or rail between a pylon and its store. */
export function shoe() { if (cache.has('shoe')) return cache.get('shoe'); const k = new Kit({ lod: 0 }); k.box([0, 0, 0], [0.08, 0.1, 1.5], LG, { taper: 0.9 }); k.box([0, 0, 0], [0.36, 0.07, 0.9], LG); const m = new THREE.MeshBasicMaterial(), g = k.finish([0, 0, 0], { material: m, glass: m, ao: false, merge: true }).group.children[0].geometry; cache.set('shoe', g); return g; }
export { rail };
