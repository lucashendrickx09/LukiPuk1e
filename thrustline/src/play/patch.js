// Cloth patches, sewn on a canvas: twill, a thick stitched border and a picture in thread.
import { CLOTH, FEATS } from '../data/feats.js';

const made = new Map();
/** Lighter (k > 0) or darker (k < 0) than a colour written as #rrggbb. */
const shade = (hex, k, a = 1) => { const n = parseInt(hex.slice(1), 16), c = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return `rgba(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)},${a})`; };

/** One patch as a square canvas, px wide. Sewn once, then kept. */
export function patch(id, px = 96) {
  px = Math.max(24, Math.round(px)); const key = `${id}/${px}`; let cv = made.get(key); if (cv) return cv; const F = FEATS[id], C = CLOTH[F.g], k = px / 29, o = new Path2D(C.p), i = new Path2D(F.i); cv = document.createElement('canvas'); cv.width = cv.height = px; const x = cv.getContext('2d'); x.scale(k, k); x.translate(2.5, 2.2); x.lineJoin = 'round';
  x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = px * 0.035; x.shadowOffsetY = px * 0.018; x.fillStyle = C.b; x.fill(o); x.lineWidth = 2.1; x.strokeStyle = C.b; x.stroke(o); x.restore();
  // the cloth, with its diagonal weave and a little unevenness
  x.fillStyle = C.a; x.fill(o); x.save(); x.clip(o); x.lineWidth = 0.22; for (let d = -26, n = 0; d < 28; d += 0.55, n++) { x.beginPath(); x.moveTo(d, -2); x.lineTo(d + 28, 26); x.strokeStyle = n % 2 ? shade(C.a, 0.3, 0.34) : shade(C.a, -0.5, 0.42); x.stroke(); }
  const g = x.createLinearGradient(3, 0, 20, 24); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.26)'); x.fillStyle = g; x.fillRect(-3, -3, 30, 30); x.lineWidth = 2.9; x.strokeStyle = 'rgba(0,0,0,.3)'; x.stroke(o); x.restore();
  // the border: threads side by side, rounded by a light along the middle
  x.lineCap = 'butt'; x.lineWidth = 2; x.strokeStyle = shade(C.b, -0.4); x.stroke(o); x.setLineDash([0.36, 0.17]); x.lineWidth = 1.95; x.strokeStyle = C.b; x.stroke(o); x.lineWidth = 0.7; x.strokeStyle = shade(C.b, 0.45, 0.85); x.stroke(o); x.setLineDash([]);
  // the picture, standing a little above the cloth
  x.translate(12, 12); x.scale(0.87, 0.87); x.translate(-12, -12); x.lineCap = 'round'; x.save(); x.translate(0.2, 0.42); x.lineWidth = 2.35; x.strokeStyle = 'rgba(0,0,0,.36)'; x.stroke(i); x.restore(); x.lineWidth = 2.1; x.strokeStyle = shade(C.c, -0.3); x.stroke(i); x.lineWidth = 1.8; x.strokeStyle = C.c; x.stroke(i); x.lineCap = 'butt'; x.setLineDash([0.16, 0.3]); x.lineWidth = 1.7; x.strokeStyle = shade(C.c, -0.42, 0.5); x.stroke(i); x.setLineDash([]); made.set(key, cv); return cv;
}

/** The same patch for a page, as a picture with its name. */
export function sewn(id, css, dim = false) { const c = document.createElement('canvas'), px = Math.round(css * Math.min(2, globalThis.devicePixelRatio || 1)); c.width = c.height = px; c.style.width = c.style.height = `${css}px`; c.setAttribute('role', 'img'); c.setAttribute('aria-label', FEATS[id].n); const x = c.getContext('2d'); if (dim) { const C = CLOTH[FEATS[id].g], k = px / 29; x.scale(k, k); x.translate(2.5, 2.2); x.setLineDash([1.1, 1]); x.lineWidth = 0.7; x.strokeStyle = 'rgba(23,34,44,.42)'; x.stroke(new Path2D(C.p)); x.setLineDash([]); x.translate(12, 12); x.scale(0.87, 0.87); x.translate(-12, -12); x.lineWidth = 1.1; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = 'rgba(23,34,44,.2)'; x.stroke(new Path2D(FEATS[id].i)); } else x.drawImage(patch(id, px), 0, 0); return c; }
