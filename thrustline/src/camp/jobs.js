// Odd jobs: the work on the board between the missions of the story. A job is
// stored as a few numbers {k kind, s seed, r region, l difficulty 1–3, u last
// day, who} and written out in full from them, so it is the same every time.
import { AIRCRAFT } from '../data/aircraft.js';
import { clamp, hashStr, rng } from '../lib/util.js';
import { PILOTS, WANTED } from './people.js';
import { REGIONS } from './regions.js';
import { loadsFor } from './rules.js';

/** Who sends us work, region by region. */
const WHO = {
  sk: ['The fish auction', 'The lighthouse keeper', 'Tornes school', 'The harbour choir', 'The net makers'], os: ['The Grain Board', 'The brewery in Velden', 'The beekeepers’ union', 'A very polite miller', 'The tractor museum'],
  lu: ['The ferry company', 'The night market', 'Ban Sarai hospital', 'The opera on the pier', 'A hotel with forty floors'], co: ['The copper miners', 'The train that never arrives', 'The monastery on the rim', 'The dam engineers', 'A goat farmer with a radio'],
  da: ['The water company', 'The caravan drivers', 'The date growers', 'The observatory', 'A camel race'], me: ['The Seamen’s Guild', 'The pearl divers', 'The island post', 'The turtle station', 'A wedding on a sandbank'],
  is: ['The research station', 'The ice road drivers', 'The reindeer council', 'The hot spring', 'The northernmost bakery'], em: ['The people on the quay', 'The volcano watchers', 'The old harbour pilots', 'The salt workers', 'The last free printing press'],
};
/** What flies as freight: old bombers with the racks taken out carry more than anything else for sale. */
const FREIGHT = [['vulcan'], ['vulcan', 'b52h'], ['b52h'], ['b52h'], ['tu95ms', 'b52h'], ['tu95ms'], ['b52h', 'tu160'], ['tu160', 'b1b']];
const GO = ['Sign here, here and here. Off you go.', 'The client is watching from the roof with binoculars.', 'I have promised them we would be back for lunch.', 'Nobody has done this before. Somebody has to be the reference.', 'If anybody asks, we are a removal company.', 'Radio check. You sound expensive, Chief. Good.'], OK = ['Delivered. I am stamping it as we speak.', 'The client says thank you and is crying a little.', 'That is a tick on the form. I like ticks.', 'Done, and before the kettle boiled.', 'They have paid in advance for the next one.', 'Lovely. Come home before somebody asks for a receipt.'], FOE = ['This airspace has a tariff.', 'You are trading without a licence.', 'Turn around and we will forget the fine.', 'Freight company, you are overdue.', 'We have your number. It is painted on your tail.'];

const down = (t, foes, o = {}) => ({ k: 'down', t, foes, ...o }), strike = (from) => ({ job: 'strike', from });
/** q: {j, R, reg, who (the client), l, foe(), side()} → the mission, without what all of them share. */
/** Seconds for the extra goal of being quick, before the level is added: about twice what somebody needs who knows the job. */
const HASTE = { patrol: 120, bounty: 120, warehouse: 120, ears: 120, rescue: 150, ship: 270, postcards: 330 };
const KINDS = {
  patrol: {
    w: 3, texts: [['Noise Complaint', '{c} has sent us a noise complaint about the Cordon. It is nice to be the right department for once.'], ['Window Shopping', '{c} says the same jets have been circling since Tuesday and never buy anything. Ask them to leave.'], ['Lane Closure', 'The Cordon has closed a corridor that we happen to be using. Open it.'], ['Empty Sky, Please', '{c} is moving something fragile tomorrow and would like the sky empty first.'], ['Spring Cleaning', 'There are Cordon fighters over the valley again. {c} asks if we could do the corners as well this time.']],
    make: (q) => ({ kit: 'air', from: [0.12, q.side(1500), 3400], steps: [down('Shoot down the patrol', [[q.foe(), 2]], { more: [{ left: q.l > 2 ? 0 : 1, foes: [[q.foe(), q.l > 1 ? 2 : 1]], say: [q.toll()] }, ...(q.l > 2 ? [{ left: 0, foes: [[q.foe(), 1]] }] : [])] })], bonus: q.two('whole', 'self', 'kills', 'gun', 'time') }),
  },
  intercept: {
    w: 2, press: 1, texts: [['Unwanted Post', 'Bombers on their way to us with a delivery that nobody has ordered. Return to sender.'], ['Early Birds', '{c} heard heavy engines before dawn. They are heading for our runway.'], ['Addressee Unknown', 'Something large is coming straight for the airfield and does not answer the telephone. Neither would I.']],
    make: (q) => ({ kit: 'air', from: [0.1, 0, 3300], tip: 'They cross in front of you. Fly straight at them and you arrive at their side.', steps: [{ k: 'raid', t: 'Stop the bombers', site: 'home', bombers: [q.R.pick(q.reg.heavy), 2], far: 160, foes: [[q.foe(), Math.min(2, q.l)]], say: [q.go()], done: [q.l > 1 ? ['ines', 'Two down. And a third one, very late and in a hurry.'] : q.ok()] }, ...(q.l > 1 ? [{ k: 'raid', t: 'Stop the late one', site: 'home', bombers: [q.R.pick(q.reg.heavy), 1], far: 118, foes: q.l > 2 ? [[q.foe(), 1]] : [], done: [q.ok()] }] : [])], bonus: q.two('none', 'whole', 'kills') }),
  },
  freight: {
    w: 3, texts: [['Fragile, This Way Up', '{c} is having a hospital scanner delivered. It must not be dropped, and certainly not shot. It flies in an old bomber, because nothing else is wide enough.'], ['Eggs', 'Nine tonnes of eggs for {c}. Do not ask why they go by air. Do ask the pilot not to turn hard.'], ['The Youth Orchestra', 'A youth orchestra is flying home from a competition. They came last. Let that be the worst thing that happens to them today.'], ['Insured Value', '{c} is sending a crate by air and will not say what is in it. The insurance form just says “yes”.'], ['Forty Pianos', 'Forty pianos and one very nervous tuner, in one very old bomber. They would like company.']],
    make: (q) => { const w = q.side(1800); return { kit: 'air', from: [0.09, 0, 3700], steps: [{ k: 'escort', t: 'See the freight through', name: 'The freight', who: [q.R.pick(FREIGHT[q.j.r]), 1], hp: 3.8, route: [[0.12, w, 3500], [0.45, -w], [0.84, w]], foes: [[q.foe(), 1, { from: [0.98, q.side(3500), 4600], ir: 1 }]], more: [{ at: 60, foes: [[q.foe(), Math.min(3, q.l + 1), { ir: 1, skill: -0.04 }]], say: [q.toll()] }], say: [q.go()], done: [q.ok()] }], bonus: q.two('whole', 'kills', 'ward', 'none') }; },
  },
  road: {
    w: 3, ground: 1, texts: [['Toll Booth on Wheels', 'A Cordon column has parked across the road and charges by the axle. {c} has eleven lorries with six axles each.'], ['Slow Vehicles', 'A convoy with the Cordon’s stamp on every door is blocking the only road. {c} has been hooting for two days.'], ['Traffic News', 'Expect delays on the main road, because of us. The Cordon is moving armour, and {c} would like it to stop moving.'], ['Weigh Station', 'They stop every lorry, weigh it and keep a tenth. {c} is tired of arriving with nine tenths.']],
    make: (q) => ({ kit: 'ground', from: [0.14, 0, 2400], steps: [{ k: 'hit', t: 'Break up the column', need: 3 + (q.l > 2 ? 1 : 0), goals: ['truck', 'tank', 'flak', 'gun', 'sam', 'post', 'fuel'], area: 'The column', sites: [[q.l > 2 ? 'armor' : 'column', q.at(0.38, 0.56), q.side(3800), { n: 'the column' }]], more: q.guests(), say: [q.go()], done: [q.ok()] }], bonus: q.two('ground', 'whole', 'time', 'self') }),
  },
  warehouse: {
    w: 3, ground: 1, texts: [['Lost Property', 'The Cordon keeps what it takes in a depot behind the hill. {c} has given up hope of seeing any of it again, and would now prefer that nobody does.'], ['Stocktaking', 'Fuel, shells and about two hundred stolen bicycles. {c} asks us to reduce the inventory.'], ['Closing Down Sale', 'A Cordon depot is open for business in the wrong place. Everything must go.'], ['The Wrong Kind of Smoke', '{c} can smell the depot from here. After today it will be a different smell.']],
    make: (q) => ({ kit: 'ground', from: [0.14, 0, 2600], steps: [{ k: 'hit', t: 'Destroy the depot', need: 3, goals: ['depot', 'fuel', 'post'], area: 'The depot', sites: [['depot', q.at(0.42, 0.6), q.side(4200), { n: 'the depot' }]], more: q.guests(), say: [q.go()], done: [q.ok()] }], bonus: q.two('ground', 'whole', 'time', 'none') }),
  },
  ears: {
    w: 2, at: 1, ground: 1, texts: [['Hearing Test', 'The Cordon has put up a radar that hears us taxi. {c} heard us as well, but {c} is not the problem.'], ['Eavesdropping', 'There is a new aerial on the ridge, and since it went up they are always there before us.'], ['Do Not Disturb', 'One radar, one crew, one night with a good view. Spoil it.']],
    make: (q) => ({ kit: 'ground', from: [0.13, 0, 2200], steps: [{ k: 'hit', t: 'Knock out the radar', need: 2, goals: ['radar', 'watch', 'post', 'truck'], area: 'The radar', sites: [['ear', q.at(0.42, 0.56), q.side(4200), { n: 'the radar' }]], more: q.guests(), say: [q.go()], done: [q.ok()] }], bonus: q.two('time', 'whole', 'self', 'none') }),
  },
  boats: {
    w: 2, sea: 1, ground: 1, texts: [['Harbour Dues', 'Boats under the Cordon’s flag are stopping everything that floats. {c} would like them to stop floating.'], ['Under Another Flag', 'They have repainted three freighters and think that nobody can read the old names underneath. {c} can.'], ['Man the Pumps', 'Supply ships for the Cordon, at anchor and very low in the water. They could be lower.']],
    make: (q) => ({ kit: 'sea', from: [0.12, 2500, 2600], steps: [{ k: 'hit', t: 'Sink two of the ships', need: 2, area: 'The ships', sites: [['convoy', q.at(0.34, 0.46), 7000, { ships: q.l > 2 ? ['cargo', 'tanker', 'frigate'] : q.v === 0 ? ['toll', 'toll', 'cargo'] : ['cargo', 'cargo', 'tanker'], n: 'the ships', hp: 0.55 + 0.1 * q.j.r / 7, still: 1 }]], more: q.guests(), say: [q.go()], done: [q.ok()] }], bonus: q.two('ground', 'whole', 'time') }),
  },
  guard: {
    w: 2, texts: [['Night Watchman', '{c} has bought a warehouse and cannot sleep. Neither could I, with those jets on the way to it.'], ['Roof Repairs', '{c} has just had the roof done. Keep it that way.'], ['Harvest Insurance', 'Everything {c} has made this year is in one building. The Cordon has heard about it.']],
    make: (q) => ({ kit: 'air', from: [0.15, 0, 3000], steps: [{ k: 'hold', t: 'Protect the warehouse', site: ['depot', q.at(0.2, 0.28), q.side(2200), { n: 'the warehouse' }], hp: 3, lose: 0.5, foes: [[q.R.pick(q.reg.low), 2, strike([0.95, q.side(3500), 2200])]], more: [{ at: 80, foes: [[q.R.pick(q.reg.low), 1, strike([0.95, q.side(5000), 2200])], ...(q.l > 1 ? [[q.foe(), q.l - 1]] : [])], say: [q.toll()] }], say: [q.go()], done: [q.ok()] }], bonus: q.two('ward', 'whole', 'kills', 'gun') }),
  },
  postcards: {
    w: 2, texts: [['Holiday Pictures', '{c} would like to know what the Cordon has built over there. Smile, and stay low.'], ['Estate Agent', 'Three properties, recently taken over, in need of some work. {c} wants pictures before anything else happens to them.'], ['Before and After', 'These are the “before” pictures. {c} did not say what comes after. I can guess.']],
    make: (q) => { const a = q.side(3600); return { kit: 'low', from: [0.12, 0, 1100], steps: [{ k: 'photo', t: 'Photograph the three places', r: 950, top: 900, at: [[q.at(0.34, 0.42), a, 'The first address', 'camp'], [q.at(0.48, 0.56), -a, 'The second address', 'depot'], [q.at(0.62, 0.7), a * 0.4, 'The third address', 'camp']], more: q.l > 1 ? [{ at: 60, foes: [[q.foe(), 1]], say: [q.toll()] }] : [], say: [q.go()], done: q.l > 1 ? [] : [q.ok()] }, ...(q.l > 1 ? [{ k: 'dash', t: 'Bring the pictures home', to: [0.24, 0], n: 'Our side of the lines', foes: [[q.foe(), Math.min(2, q.l), { ir: 1 }]], say: [['ines', 'Got them. So have they. Low and fast, Chief.']], done: [q.ok()] }] : [])], bonus: q.two('none', 'time', 'whole', 'self') }; },
  },
  courier: {
    w: 2, texts: [['Same-Day Service', '{c} needs a small box on the other side of the lines before tonight. Below their radar, please, and the right way up.'], ['The Ring', 'The groom is over there, the ring is over here, and the wedding is at five. {c} says the priest does not wait.'], ['Keep Refrigerated', 'Vaccine for {c}. The cold box lasts twenty minutes. The road takes nine hours.'], ['Return of the Manuscript', 'A writer has left the only copy of a novel on our counter. {c} calls it the best thing ever written. I found it a bit long.']],
    make: (q) => ({ kit: 'low', from: [0.1, 0, 750], steps: [{ k: 'run', t: 'Deliver it below their radar', from: [0.13, 0], to: [q.at(0.7, 0.8), q.side(2200)], h: 280, limit: 275, late: 'It arrived after closing time', foes: q.l > 1 ? [[q.foe(), q.l - 1, { from: [0.8, q.side(5000), 3500] }]] : [], say: [q.go()], done: [q.ok()] }], bonus: q.two('low', 'none', 'time', 'whole') }),
  },
  runner: {
    w: 2, texts: [['The Accountant', 'The Cordon’s accountant is leaving with the books, and with two friends. {c} would love to see those books.'], ['Absconding', 'Somebody has emptied the till in {c}’s name and is flying it out. He has a lead of about nine kilometres.'], ['Exit Interview', 'A Cordon officer is on his way to a very quiet island with everybody’s wages. Interview him before he arrives.']],
    make: (q) => { const id = q.foe(); return { kit: 'air', from: [0.36, 0, 3600], steps: [down('Catch the runaway', [[id, 1, { name: 'The runaway', job: 'flee', from: [0.5, q.side(1500), 3900], to: [1.35, q.side(5000)], v: Math.min(262, AIRCRAFT[id].vsl * 218), hp: 1.2 }], [q.foe(), Math.min(2, q.l), { from: [0.56, q.side(2600), 4300] }]], { slip: 0, lost: 'The runaway got away', say: [q.go()], done: [q.ok()] })], bonus: q.two('time', 'self', 'whole', 'gun') }; },
  },
  bounty: {
    w: 2, ace: 1, texts: [['Wanted: {a}', '{c} has put up a reward for {a}, who flies for the Cordon and signs the damage. They want the aircraft down and the signature back.'], ['A Word With {a}', '{a} has been bothering {c} for a month. Go and have a word.'], ['Final Notice for {a}', '{a} owes half the coast money and shoots at anybody who mentions it. {c} is mentioning it.']],
    make: (q) => { const A = q.ace, l = q.l, best = q.reg.foes[Math.min(q.reg.foes.length - 1, l)]; return { kit: 'air', from: [0.12, 0, 3700], boss: A.n, steps: [{ k: 'ace', t: `Beat ${A.n}`, id: best, scheme: `cordon/w${q.j.s % 5}`, ace: { n: A.n, in: A.in, win: A.win, out: A.out, mid: A.mid, bounty: 500, skill: clamp(q.reg.k + 0.14 + l * 0.05, 0.3, 0.8) }, hp: 1.35 + 0.15 * l, foes: l > 1 ? [[q.foe(), l - 1]] : [], say: [q.go()], done: [q.ok()] }], bonus: q.two('self', 'gun', 'whole', 'time') }; },
  },
  ship: {
    w: 2, at: 5, sea: 1, naval: 1, texts: [['Fleet Discount', 'A Cordon warship and its supply ship lie off the coast. {c} asks for a price for both.'], ['Unregistered Vessel', 'It has no name, no port and forty guns. {c} would like it off the register altogether.'], ['Salvage Rights', '{c} has already bought the salvage rights. Now there only has to be some salvage.']],
    make: (q) => ({ kit: 'sea', naval: true, start: 'deck', when: q.R.pick(['day', 'day', 'evening']), fleet: { ships: { burke: 1 } }, foeFleet: { carrier: null, ships: q.l > 2 ? { sovr: 1, udaloy: 1, chilikin: 1 } : { sovr: 1, chilikin: 2 } }, steps: [{ k: 'sink', t: q.l > 2 ? 'Sink two of the marked ships' : 'Sink a marked ship', n: 2, need: q.l > 2 ? 2 : 1, foes: [['su33', q.l === 2 ? 2 : 1]], say: [q.go()], done: [q.ok()] }], bonus: q.two('whole', 'self', 'time', 'kills') }),
  },
  deck: {
    w: 1, at: 5, sea: 1, naval: 1, texts: [['Borrowed Ship, Again', 'The Seamen’s Guild lets us have the carrier for an afternoon, if we keep the holes out of it.'], ['Regatta', '{c} is sailing past the Cordon’s coast and would like a carrier beside it. The carrier would like fighters.']],
    make: (q) => ({ kit: 'air', naval: true, start: 'deck', fleet: { ships: { burke: 1, tico: 1 } }, steps: [{ k: 'guard', t: 'Protect the carrier', waves: q.l > 1 ? [[['superetendard', 2]], [['superetendard', 2], ['su33', 1, { fight: 1 }]]] : [[['superetendard', 2]], [['superetendard', 1], ['su33', 1, { fight: 1 }]]], say: [q.go()], done: [q.ok()] }], bonus: q.two('whole', 'kills', 'none') }),
  },
  quiet: {
    w: 2, at: 4, covert: 1, texts: [['After Hours', 'A place that is not on any map, and a client who is not in any telephone book. In at night, out at night.'], ['Lights Out', '{c} says that the Cordon keeps something behind the hills that hums all night. It would be nice if it stopped humming.'], ['A Visit Nobody Made', 'If this goes well, there will be no pictures, no story and no invoice. Well. One invoice.']],
    make: (q) => ({ kit: 'covert', covert: true, when: 'night', watch: q.l > 2 ? 1 : 0, guards: 0, ease: 0.45, solo: 1, pool: q.reg.foes, steps: [{ k: 'covert', t: 'Destroy the target unseen', say: [['ines', 'I have not seen you, and I have not said that.']] }], bonus: [{ k: 'ghost' }, { k: 'time', t: 450 }] }),
  },
  rescue: {
    w: 0, texts: [['Walking Home', '{p} came down behind the lines and has not phoned. Find the smoke, and keep the Cordon busy until the boat is there.']],
    make: (q) => { const w = q.side(3800); return { kit: 'air', from: [0.12, 0, 1500], steps: [{ k: 'find', t: `Find ${q.lost} by the smoke`, name: q.lost, at: [[q.at(0.3, 0.38), w], [q.at(0.42, 0.5), -w]], r: 950, top: 800, say: [['ines', 'Two columns of smoke, and the Cordon can light a fire too. Low and slow, Chief.']], done: [[q.j.who, 'I can see you! Do that again, but lower!']] }, down('Keep them away', [[q.foe(), 2, { to: 'spot' }]], { say: [['ines', 'They have seen the smoke as well.']], done: [['ines', 'Picked up, wrapped in a blanket and complaining. All is well.']] })], bonus: q.two('time', 'self', 'whole') }; },
  },
};
/** What everybody wants to read on a job card: hard numbers instead of poetry. */
export const LEVEL = ['', 'Easy', 'Normal', 'Hard'];
const VALUE = [0, 0.8, 1.05, 1.35];

function helper(j, camp) {
  const R = rng(hashStr(`${j.k}/${j.s}/${j.r}`)), reg = REGIONS[j.r], who = R.pick(WHO[reg.id]), q = {
    j, R, reg, who, l: j.l, foe: () => R.pick(reg.foes), side: (w) => Math.round((R() < 0.5 ? -1 : 1) * w * (0.6 + 0.4 * R())), at: (a, b) => Math.round((a + (b - a) * R()) * 100) / 100, go: () => ['ines', R.pick(GO)], ok: () => ['ines', R.pick(OK)], toll: () => ['toll', R.pick(FOE), 1],
    guests: () => [{ hit: 1, at: 70, foes: [[q.foe(), Math.min(2, j.l), { skill: -0.03 }]], say: [q.toll()] }, ...(j.l > 2 ? [{ at: 170, foes: [[q.foe(), 1]] }] : [])], ace: WANTED[Math.floor(R() * WANTED.length)], lost: j.who ? PILOTS[j.who].c : 'the pilot',
    two: (...k) => { const N = { kills: { n: Math.min(3, j.l + 1) }, gun: { n: 1 }, ground: { n: 2 }, time: { t: (HASTE[j.k] ?? 180) + 30 * j.l }, low: { n: 1 } }, l = [...k].sort(() => R() - 0.5).slice(0, 2); return l.map((e) => ({ k: e, ...(N[e] ?? {}) })); },
  }; return q;
}
/** Writes a job out in full. */
export function makeJob(j, camp) {
  const K = KINDS[j.k] ?? KINDS.patrol, q = helper(j, camp), [n, brief] = K.texts[(q.v = Math.floor(q.R() * K.texts.length))], fill = (t) => t.replaceAll('{c}', q.who).replaceAll('{a}', q.ace.n).replaceAll('{p}', q.lost.charAt(0).toUpperCase() + q.lost.slice(1)), when = q.R.pick(['day', 'day', 'day', 'evening', 'dawn', 'night']), m = K.make(q);
  return { when, ...m, id: `odd-${j.k}-${j.s}`, odd: 1, kind: j.k, r: j.r, map: q.reg.map, n: fill(n), title: fill(n), brief: fill(brief), lv: j.l, until: j.u, who: j.who, client: q.who, x: Math.round(VALUE[j.l] * (0.93 + 0.14 * q.R()) * 100) / 100, k: (j.l - 2) * 0.05, ...(q.reg.ir ? { ir: 1 } : {}) };
}
/** Puts new jobs on the board until there are n, each of a different kind. */
export function pickJobs(camp, n) {
  const d = camp.d, R = camp.luck(`jobs${d.jobs.length}`), have = () => d.jobs.filter((j) => j.k !== 'rescue'); for (let i = 0; i < 12 && have().length < n; i++) {
    const r = R() < 0.72 || d.open === 0 ? d.open : Math.max(0, d.open - 1 - Math.floor(R() * 2)), reg = REGIONS[r], used = new Set(d.jobs.map((j) => j.k)), sea = !['ostermark', 'corrada'].includes(reg.map), quiet = d.craft.some((c) => !c.wreck && AIRCRAFT[c.id].rcs < 0.05 && loadsFor(c.id, 'ground', camp.arms()).length), deck = d.craft.some((c) => !c.wreck && AIRCRAFT[c.id].cv);
    const list = Object.entries(KINDS).filter(([k, K]) => K.w && !used.has(k) && (K.at ?? 0) <= r && (!K.sea || sea) && (!K.naval || deck) && (!K.covert || quiet) && !(K.press && d.press < 45)); let t = R() * list.reduce((a, [, K]) => a + K.w, 0), k = list[0]?.[0]; for (const [key, K] of list) if ((t -= K.w) <= 0) { k = key; break; } if (!k) return;
    d.jobs.push({ k, s: Math.floor(R() * 1e6), r, l: 1 + Math.floor(R() * (r === d.open ? 2.99 : 3.4)) % 3, u: d.day + 3 + Math.floor(R() * 4) });
  }
}
/** The Cordon has found the field: everybody up. */
export function scramble(camp) {
  const d = camp.d, reg = camp.region, R = camp.luck('scramble'), foe = () => R.pick(reg.foes); return { id: 'raid', odd: 1, kind: 'raid', day: d.day, r: d.open, map: reg.map, when: R.pick(['day', 'dawn', 'evening']), kit: 'air', start: 'runway', n: 'Scramble', title: 'Scramble', client: 'Ourselves', x: 0.8, k: -0.02, lv: 2, ...(reg.ir ? { ir: 1 } : {}),
    brief: 'They have found the airfield. Bombers in front, fighters above, about two minutes out. Whoever has boots on goes now.', tip: 'Take off and point your nose at the bombers. They come round one side, so you meet them from the flank. The fighters only want to keep you busy.',
    steps: [{ k: 'raid', t: 'Stop the bombers', site: 'home', bombers: [R.pick(reg.heavy), 2], far: 145, foes: [[foe(), 2, { skill: -0.04 }]], say: [['ines', 'This is not a drill. We do not do drills. Go!']], done: [['ines', 'The runway is still a runway. I need to sit down.']] }], bonus: [{ k: 'none' }, { k: 'whole' }] };
}
export { KINDS };
