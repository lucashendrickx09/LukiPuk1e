// Kinds of work: every mission belongs to one, with a name and a sign on the
// map, and most odd jobs bring something besides money. Only tables and small
// sums; camp.js hands the extra out, the screens show it.
import { PILOTS } from './people.js';
import { REGIONS } from './regions.js';
import { round } from './rules.js';

export const WORK = {
  air: { n: 'Air fight', sign: 'jet' }, intercept: { n: 'Intercept', sign: 'bomber' }, duel: { n: 'Wanted pilot', sign: 'duel' }, chase: { n: 'Chase', sign: 'chase' }, escort: { n: 'Escort', sign: 'crate' }, road: { n: 'Road attack', sign: 'truck' }, depot: { n: 'Ground attack', sign: 'depot' }, radar: { n: 'Radar hunt', sign: 'dish' },
  sea: { n: 'Ship attack', sign: 'ship' }, fleet: { n: 'Fleet defence', sign: 'deck' }, guard: { n: 'Defence', sign: 'shield' }, photo: { n: 'Reconnaissance', sign: 'camera' }, courier: { n: 'Low delivery', sign: 'letter' }, rescue: { n: 'Rescue', sign: 'buoy' }, quiet: { n: 'Stealth strike', sign: 'hush' }, raid: { n: 'Air raid', sign: 'siren' }, land: { n: 'Landing', sign: 'strip' },
};
const ODD = { patrol: 'air', intercept: 'intercept', freight: 'escort', road: 'road', warehouse: 'depot', ears: 'radar', boats: 'sea', guard: 'guard', postcards: 'photo', courier: 'courier', runner: 'chase', bounty: 'duel', ship: 'sea', deck: 'fleet', quiet: 'quiet', rescue: 'rescue', raid: 'raid' };
const STEP = { down: 'air', ace: 'duel', raid: 'intercept', escort: 'escort', hold: 'guard', photo: 'photo', run: 'courier', dash: 'courier', find: 'rescue', sink: 'sea', guard: 'fleet', covert: 'quiet', land: 'land' };
/** What sort of mission this is: a key of WORK. */
export function kindOf(m) {
  if (m.odd) return ODD[m.kind] ?? 'air'; const l = m.steps, k = l.find((q) => q.k !== 'down' && q.k !== 'wait' && q.k !== 'land') ?? l.find((q) => q.k === 'land' && l.length < 3) ?? l[0]; if (k.k !== 'hit') return STEP[k.k] ?? 'air'; if (m.kit === 'sea' || (k.sites ?? []).some((q) => q[3]?.ships)) return 'sea'; const g = (k.sites ?? []).map((q) => q[0]).join(); return /ear|radar/.test(g) ? 'radar' : /column|armor|road/.test(g) ? 'road' : 'depot';
}
export const workOf = (m) => WORK[kindOf(m)];

/** The extra of each kind of odd job. t: what the card says; d: a little more; give(c, m, inv, L): hands it out and says what came of it. */
const EXTRA = {
  calm: (n) => ({ sign: 'siren', t: `Threat −${n}%`, d: 'It takes them longer to find the airfield', give: (c) => { c.d.press = Math.max(0, c.d.press - n); return `The threat falls by another ${n}%`; } }),
  parts: () => ({ sign: 'shop', t: 'Spare parts', d: 'Your most damaged aircraft is mended by 40%', give: (c, m) => { const q = c.d.craft.filter((x) => !x.wreck && !x.build && x.hp < 0.995).sort((x, y) => x.hp - y.hp)[0]; if (q) { q.hp = Math.min(1, q.hp + 0.4); return `Spare parts for the ${c.name(q)}: ${Math.round(q.hp * 100)}%`; } const v = round(REGIONS[m.r].pay * 0.12); c.pay(v, 'Spare parts, sold'); return `Nothing was broken. The spare parts brought ${v.toLocaleString('en-US')} cr`; } }),
  stores: () => ({ sign: 'depot', t: 'Building material', d: 'The next building costs 20% less', give: (c) => { c.d.flags.off = 0.2; return 'Building material: the next building costs 20% less'; } }),
  drill: () => ({ sign: 'medal', t: 'Experience', d: 'Everybody who flies along learns twice as much', give: (c, m, inv, L) => { const l = L.wing.map((w) => w.p).filter((id) => c.d.pilots[id]); if (!l.length) { const id = Object.keys(c.d.pilots).sort((x, y) => c.d.pilots[x].k - c.d.pilots[y].k)[0]; if (!id) return null; l.push(id); } for (const id of l) c.d.pilots[id].k = Math.min(0.95, c.d.pilots[id].k + 0.014); return `${l.map((id) => PILOTS[id].c).join(', ')}: more experience`; } }),
  rest: () => ({ sign: 'rooms', t: 'A good dinner', d: 'All pilots recover by 35%', give: (c) => { for (const p of Object.values(c.d.pilots)) p.tired = Math.max(0, p.tired - 35); return 'A good dinner: all pilots recover by 35%'; } }),
  chest: () => ({ sign: 'cash', t: 'Their cash box', d: 'A quarter more pay', give: (c, m, inv) => { const v = round(c.worthOf(m, 2) * 0.25); c.pay(v, 'One cash box'); inv.more = (inv.more ?? 0) + v; return `Their cash box: ${v.toLocaleString('en-US')} cr`; } }),
  trophy: () => ({ sign: 'engine', t: 'A trophy', d: 'One free improvement for your aircraft', give: (c, m, inv, L) => { const q = c.craft(L.lead?.c), l = q && !q.wreck ? ['thr', 'gun', 'radar', 'hp', 'cm'].filter((k) => (q.up[k] ?? 0) < Math.max(1, c.upLimit())) : []; if (!l.length) { const v = round(REGIONS[m.r].pay * 0.2); c.pay(v, 'A trophy, sold'); inv.more = (inv.more ?? 0) + v; return `A trophy, sold for ${v.toLocaleString('en-US')} cr`; } const k = l[inv.day % l.length]; q.up[k] = (q.up[k] ?? 0) + 1; return `${{ thr: 'A better engine', gun: 'A better gun', radar: 'A better radar', hp: 'A stronger airframe', cm: 'More decoys' }[k]} for the ${c.name(q)}`; } }),
  back: () => ({ sign: 'helmet', t: 'The pilot comes home', d: 'And is glad to see you' }),
};
const BRINGS = { patrol: ['calm', 6], intercept: ['calm', 14], ears: ['calm', 18], freight: ['parts'], road: ['stores'], warehouse: ['stores'], boats: ['chest'], ship: ['chest'], runner: ['chest'], guard: ['rest'], courier: ['rest'], postcards: ['drill'], deck: ['drill'], quiet: ['stores'], bounty: ['trophy'], rescue: ['back'] };
/** What a mission brings besides money: { sign, t, d, give }, or null. */
export function extraOf(m, done) {
  if (m.odd) { const [k, ...o] = BRINGS[m.kind] ?? []; return k ? EXTRA[k](...o) : null; } const g = done ? null : m.gain; if (!g) return null;
  return g.pilot ? { sign: 'helmet', t: 'Somebody may join you', d: 'A pilot, if all goes well' } : g.craft ? { sign: 'jet', t: 'An aircraft', d: 'To keep, if it is still in one piece' } : { sign: 'shop', t: 'A wreck', d: 'For Mats to build up again' };
}
export const kinds = () => Object.keys(ODD);
/** Everything that flies for the other side in this mission: { heavy: [ids of bombers], list: [all ids] }, and who flies on ours and has to be looked after. */
export function foesOf(m) {
  const heavy = [], list = [], put = (id) => { if (id && !list.includes(id)) list.push(id); }; let friend = null;
  for (const q of m.steps) { if (q.bombers) { heavy.push(q.bombers[0]); put(q.bombers[0]); } if (q.k === 'ace') put(q.id); if (q.k === 'escort') friend = q.who?.[0] ?? null; for (const f of [...(q.foes ?? []), ...(q.more ?? []).flatMap((x) => x.foes ?? []), ...(q.waves ?? []).flat(), ...(q.calls ?? []).flatMap((x) => x?.foes ?? (Array.isArray(x) ? x : []))]) put(f[0]); } return { heavy, list, friend, ace: m.steps.find((q) => q.k === 'ace')?.id ?? null };
}
/** How hard it will be, from 1 to 5. */
export const hardness = (m, up = 0) => Math.max(1, Math.min(5, up + (m.odd ? Math.floor(m.r / 2) + (m.lv ?? 1) : 1 + Math.floor((m.r + 1) / 2) + (m.boss ? 1 : 0))));
export const HARD = ['Easy', 'Fair', 'Hard', 'Very hard', 'For the best'];
