// Draws a theatre the way a printed flying chart shows it: height tints,
// contours, shoreline, rivers, roads, towns and airfields.
import { SIZE } from '../world/maps.js';
import { clamp, hashStr, rng } from '../lib/util.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const ramp = (l) => l.map(([h, c]) => [h, hex(c)]);
const GREEN = ramp([[0, '#cfe2b6'], [120, '#dde9bd'], [260, '#eee9bf'], [480, '#eedcaa'], [800, '#e2c491'], [1200, '#d2ab7b'], [1800, '#c4986c'], [2600, '#d9c3ae']]);
const SAND = ramp([[0, '#f0e9c6'], [90, '#f4e6bb'], [240, '#efd7a3'], [420, '#e4c18b'], [800, '#d6a975'], [1400, '#c49566'], [2400, '#b38560']]);
const ICE = ramp([[0, '#dfe8ea'], [90, '#eaf1f3'], [260, '#f3f8fa'], [600, '#e6eef4'], [1100, '#cfdce8'], [1700, '#b7c8da'], [2400, '#a3b7ce']]);
const INK = '#17222c', MAG = '#a3246b', BLUE = '#1e5a9c';

/** Invented place names, the same every time for the same town. */
const PARTS = {
  conifer: [['Hav', 'Skarn', 'Bjor', 'Tind', 'Fjell', 'Elv', 'Sol', 'Grim', 'Ram', 'Lang', 'Kald', 'Stor'], ['vik', 'nes', 'dal', 'sund', 'heim', 'stad', 'fjord', 'berg', 'holm']],
  broad: [['Alt', 'Brun', 'Grun', 'Hohen', 'Linden', 'Roten', 'Stein', 'Wald', 'Eichen', 'Korn', 'Weiden'], ['dorf', 'feld', 'heim', 'burg', 'bach', 'hagen', 'au', 'furt']],
  scrub: [['Al ', 'Bir ', 'Wadi ', 'Ras ', 'Ain ', 'Tell '], ['Harun', 'Safra', 'Nakhl', 'Zahir', 'Murra', 'Samar', 'Qadir', 'Hamra', 'Dahr', 'Sidra']],
  palm: [['Port ', 'Cala ', 'Punta ', 'Baia ', 'San '], ['Lanu', 'Corva', 'Tavo', 'Serena', 'Oromi', 'Palmar', 'Velho', 'Ilhéu', 'Marea']],
  bay: [['Ban ', 'Koh ', 'Ao ', 'Nam '], ['Luma', 'Sarai', 'Mirin', 'Kesai', 'Daro', 'Pelai', 'Ranu', 'Velai', 'Thien', 'Osan']],
  ice: [['Is', 'Kvit', 'Bre', 'Snø', 'Hval', 'Blå', 'Stille', 'Frost'], ['fall', 'odden', 'neset', 'bukta', 'havn', 'dalen', 'tangen']],
  mesa: [['Piedra ', 'Agua ', 'Mesa ', 'Peña ', 'Punta '], ['Roja', 'Honda', 'Vieja', 'Alta', 'Seca', 'Brava', 'Larga', 'Corrada']],
  ember: [['Ash', 'Cinder', 'Black', 'Soot', 'Flint', 'Kettle', 'Ember'], ['haven', 'ness', 'mouth', 'cove', 'head', 'wick', 'stone']],
};
export function placeNames(T) { const [a, b] = PARTS[T.map.names ?? T.map.tree], used = new Set(); return T.towns.map((t) => { const r = rng(t.seed); let n; do n = a[(r() * a.length) | 0] + b[(r() * b.length) | 0]; while (used.has(n)); used.add(n); return n; }); }
export const FIELDS = { skarnvik: ['Skarnvik', 'Tornes'], ostermark: ['Ostermark', 'Velden'], dahrat: ['Dahrat', 'Qasr Amun'], meridian: ['Meridian', 'Port Lanu'], luma: ['Luma', 'Ban Sarai'], isfall: ['Isfall', 'Kvithavn'], corrada: ['Corrada', 'Agua Honda'], ember: ['Ember Head', 'Ashhaven'] };

/** Paints a square of the map, north up. px pixels across, span metres across, centred on x, z. */
export function paintChart(T, px, span, cx = 0, cz = 0, { labels = 1, lines = 1 } = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'), im = g.createImageData(px, px), D = im.data, S = px + 1, h = new Float32Array(S * S), n = Math.sqrt(T.h.length), at = (i) => i, mpp = span / px, x0 = cx - span / 2, z0 = cz - span / 2, tints = T.map.chart === 'ice' ? ICE : T.map.tree === 'scrub' ? SAND : GREEN; void at;
  for (let j = 0; j < S; j++) { const gz = ((z0 + j * mpp) / SIZE + 0.5) * n, b = Math.floor(gz), v = gz - b, r0 = (b & (n - 1)) * n, r1 = ((b + 1) & (n - 1)) * n; for (let i = 0; i < S; i++) { const gx = ((x0 + i * mpp) / SIZE + 0.5) * n, a = Math.floor(gx), u = gx - a, a0 = a & (n - 1), a1 = (a + 1) & (n - 1); h[j * S + i] = (T.h[r0 + a0] * (1 - u) + T.h[r0 + a1] * u) * (1 - v) + (T.h[r1 + a0] * (1 - u) + T.h[r1 + a1] * u) * v; } }
  const mix = (o, c, k) => { o[0] += (c[0] - o[0]) * k; o[1] += (c[1] - o[1]) * k; o[2] += (c[2] - o[2]) * k; }, sea = hex('#b5dbee'), deep = hex('#93c6e2'), shore = hex(BLUE), brown = hex('#8a5b36'), road = hex('#7d5f5a'), town = hex('#f3d558'), blue = hex('#3f86bd'), snow = hex('#ffffff'), c = [0, 0, 0], step = span > 50000 ? 100 : 50, rw = Math.max(45, mpp * 0.62);
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const k = j * S + i, y = h[k], e = h[k + 1], s = h[k + S], o = (j * px + i) * 4, wet = y < 0;
    if (wet) { const q = clamp(-y / 60); for (let t = 0; t < 3; t++) c[t] = sea[t] + (deep[t] - sea[t]) * q; } else { let t = 1; while (t < tints.length - 1 && y > tints[t][0]) t++; const [h0, c0] = tints[t - 1], [h1, c1] = tints[t], q = clamp((y - h0) / (h1 - h0)); for (let w = 0; w < 3; w++) c[w] = c0[w] + (c1[w] - c0[w]) * q; if (T.map.snow > 0 && y > T.map.snow * 1.15) mix(c, snow, clamp((y - T.map.snow * 1.15) / 400) * 0.6); const sh = clamp(1 + ((e - y) + (s - y)) / mpp * 0.34, 0.68, 1.22); c[0] *= sh; c[1] *= sh; c[2] *= sh; if (lines) { const a = Math.floor(y / step), b1 = Math.floor(e / step), b2 = Math.floor(s / step); if (a !== b1 || a !== b2) mix(c, brown, Math.max(a, b1, b2) % 5 ? 0.24 : 0.5); } }
    if (lines && !wet) { const x = x0 + i * mpp, z = z0 + j * mpp; if (T.sampleL(x, z, 1) > 0.5) mix(c, town, 0.85); else { if (Math.abs(T.sampleD(x, z, 0)) < rw && y < T.map.riverMax) mix(c, T.map.dryRiver ? brown : blue, T.map.dryRiver ? 0.4 : 0.8); if (y < 700 && (Math.abs(T.sampleD(x, z, 1)) < rw * 0.7 || Math.abs(T.sampleD(x, z, 2)) < rw * 0.7) && Math.hypot(e - y, s - y) / mpp < 0.12) mix(c, road, 0.6); } }
    if (wet !== e < 0 || wet !== s < 0) mix(c, shore, 0.75); D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); if (!labels) return cv; const P = (x, z) => [(x - x0) / mpp, (z - z0) / mpp], f = px / 900 * labels; g.lineJoin = 'round';
  // graticule every ten kilometres
  g.strokeStyle = 'rgba(23,34,44,.2)'; g.lineWidth = 0.8 * f; for (let v = Math.ceil(x0 / 10000) * 10000; v < x0 + span; v += 10000) { const X = Math.round(P(v, 0)[0]) + 0.5; g.beginPath(); g.moveTo(X, 0); g.lineTo(X, px); g.stroke(); } for (let v = Math.ceil(z0 / 10000) * 10000; v < z0 + span; v += 10000) { const Y = Math.round(P(0, v)[1]) + 0.5; g.beginPath(); g.moveTo(0, Y); g.lineTo(px, Y); g.stroke(); }
  const word = (t, x, y, s, col, w = 500, it = '') => { g.font = `${it} ${w} ${s * f}px "Barlow Condensed",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.4 * f; g.strokeStyle = 'rgba(255,255,255,.82)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
  const nm = placeNames(T); T.towns.forEach((t, i) => { const [x, y] = P(t.x, t.z); if (x > 20 && y > 20 && x < px - 20 && y < px - 20) word(nm[i], x, y - (t.r / mpp + 9 * f), 15, INK); });
  T.bases.forEach((b, i) => { const [x, y] = P(b.x, b.z), col = i ? MAG : BLUE; g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, 12 * f, 0, 7); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(); g.strokeStyle = col; g.lineWidth = 2.6 * f; g.stroke(); g.rotate(b.heading); g.beginPath(); g.moveTo(0, -17 * f); g.lineTo(0, 17 * f); g.lineWidth = 5 * f; g.stroke(); g.restore(); word(FIELDS[T.id][i], x, y + 27 * f, 19, col, 700); });
  return cv;
}
export { INK, MAG, BLUE, hashStr };
