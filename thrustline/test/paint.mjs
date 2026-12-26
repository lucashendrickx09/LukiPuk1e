// Paint: every type has to look finished in the company's colours, in those of its friends and in the Cordon's.
import { AIRCRAFT } from '../src/data/aircraft.js';
import { SIZES } from '../src/data/shapes.js';
import { COLOURS, COLOUR_NAMES, CORDON, EMBLEM, inkOn } from '../src/data/emblems.js';
import { LIVERY_MARKS, LOOKS, liveryKey, schemeOf, toneOf } from '../src/aircraft/livery.js';
import { TYPES } from '../src/aircraft/index.js';
import { REGIONS, STORY } from '../src/camp/regions.js';
import { Camp, fresh } from '../src/camp/camp.js';
import { makeJob } from '../src/camp/jobs.js';
import { Mission } from '../src/sim/mission.js';
import { count } from './kit.mjs';
const { ok, part, end } = count('paint'), HEX = /^#[0-9a-f]{6}$/i, NO_FIN = ['b2a', 'neuron', 'pakda'];
/** Roughly what is measured from the finished model. */
const shape = (id) => { const s = SIZES[id], t = s.top; return { box: { x: s.span / 2, z0: s.z0, z1: s.z1, y1: t }, eye: s.eye, fin: NO_FIN.includes(id) ? null : { y0: t * 0.6, y1: t * 0.92, z0: s.z1 - s.len * 0.2, z1: s.z1 - 0.2, top: t - 0.05, zt: s.z1 - 1 } }; };
const whole = (o) => Object.values(o).every((v) => typeof v !== 'number' || Number.isFinite(v));

part('Emblems and colours');
ok('eight emblems, eight colours with names', EMBLEM.length === 8 && COLOURS.length === 8 && COLOUR_NAMES.length === 8); ok('emblems have names and parts', EMBLEM.every((e) => e.id && e.n && e.p.length && e.p.every(([k, d, w]) => 'fhsc'.includes(k) && d.length > 5 && (k === 'f' || k === 'h' || w > 0)))); ok('no emblem twice', new Set(EMBLEM.map((e) => e.id)).size === 8); ok('the Cordon has a sign', CORDON.length > 1);
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; }, contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const c of COLOURS) ok(`an emblem can be read on ${c}`, contrast(c, inkOn(c)) >= 3, contrast(c, inkOn(c)).toFixed(2));

part('Every type in every paint');
const paints = [...EMBLEM.map((_, e) => ({ own: 1, e, c: (e * 3) % 8, n: e * 11 + 1, t: 'The Ferrymen' })), 'freight', 'ally', 'luma', 'grain', ...LOOKS.map((l) => (l ? `cordon/${l}` : 'cordon'))];
for (const id in TYPES) for (const p of paints) {
  const q = schemeOf(TYPES[id], p, shape(id)), nm = `${id} in ${liveryKey(p)}`; ok(`${nm}: colours`, ['a', 'u', 'radome', 'ink'].every((k) => HEX.test(q[k])) && q.name && (q.type === 0 || HEX.test(q.b)));
  ok(`${nm}: marks`, q.only.length > 1 && q.only.every((m) => m.k && whole(m) && (m.s === undefined || m.s > 0))); ok(`${nm}: no national marks`, !q.only.some((m) => ['usaf', 'vvs', 'vks', 'france', 'raf', 'cross', 'sweden'].includes(m.k))); ok(`${nm}: a sign of its own`, q.only.some((m) => LIVERY_MARKS[m.k])); ok(`${nm}: one colour for flying pieces`, HEX.test(toneOf(TYPES[id], p)));
}
ok('own paint stays what it was', Object.values(TYPES).every((t) => schemeOf(t, 0) === t.schemes[0] && schemeOf(t, t.schemes.length) === t.schemes[0]));
ok('every look has its own key', new Set(paints.map(liveryKey)).size === paints.length); ok('number and name are part of the key', new Set([{ own: 1, e: 0, c: 0, n: 1, t: 'A' }, { own: 1, e: 0, c: 0, n: 2, t: 'A' }, { own: 1, e: 0, c: 0, n: 1, t: 'B' }, { own: 1, e: 1, c: 0, n: 1, t: 'A' }, { own: 1, e: 0, c: 1, n: 1, t: 'A' }].map(liveryKey)).size === 5);

part('Who wears what in the campaign');
const camp = new Camp(fresh({ name: 'The Ferrymen', e: 2, c: 5, diff: 1, seed: 7 }), () => true); const known = (s) => s === undefined || typeof s === 'number' || (typeof s === 'object' && s.own) || ['freight', 'ally', 'luma', 'grain'].includes(s) || (typeof s === 'string' && s.startsWith('cordon') && LOOKS.includes(s.split('/')[1] ?? ''));
for (const r of REGIONS) for (const m of r.list) { const l = Mission.cast(STORY[m.id]); ok(`${m.id}: known paint`, (l.length > 0 || !JSON.stringify(m).includes('foes')) && l.every((q) => AIRCRAFT[q.id] && known(q.scheme)), JSON.stringify(l)); }
for (const k of ['patrol', 'intercept', 'freight', 'road', 'bounty', 'runner', 'ship', 'courier']) { const m = makeJob({ k, s: 5, r: 3, l: 2, u: 9 }, camp), l = Mission.cast(m); ok(`${k}: known paint`, l.every((q) => AIRCRAFT[q.id] && known(q.scheme)), JSON.stringify(l)); }
const [a, b] = camp.d.craft; ok('company paint carries the number and the name', camp.paint(a).n === camp.num(a) && camp.paint(a).t === 'The Ferrymen' && camp.paint(a).c === 5); if (b) ok('no number twice', camp.num(a) !== camp.num(b)); a.sch = 2; ok('a chosen paint of the type', camp.paint(a) === 2);
end();
