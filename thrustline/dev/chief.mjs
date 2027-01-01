// An ordinary person leading the squadron through the air missions of the campaign:
// how long until something happens, how long it is quiet, and who gets the kills.
//   node dev/chief.mjs '{"id":"sk1,sk6","n":3,"who":"new","help":2,"diff":3}' or '{"r":"sk,os"}'
import * as THREE from 'three';
import { Battle, DT } from '../src/sim/battle.js';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { REGIONS, STORY } from '../src/camp/regions.js';
import { DIFF } from '../src/camp/rules.js';
import { loadFor } from '../src/sim/mission.js';
import { warnings } from '../src/play/warn.js';
import { rng } from '../src/lib/util.js';
import { mapTerrain } from './fake.mjs';
import { lootOf } from '../src/camp/loot.js';
import { LINES } from './camp.mjs';
import { Person, table, trips } from './human.mjs';
import { busy } from './pace.mjs';

const _n = new THREE.Vector3(0, 0, -1), _t = new THREE.Vector3();
export const AIRY = ['down', 'raid', 'escort', 'hold', 'ace', 'guard'];
/** One mission with a person in the seat. */
export function lead(m, o = {}) {
  Math.random = rng((o.seed ?? 1) * 101 + 7); const L = LINES[m.r], R = REGIONS[m.r], [id, load] = o.lead ?? L.air, wing = L.wing.map((w, i) => ({ craft: `c${i + 1}`, mate: `m${i + 1}`, id: w, load: loadFor(w, false), skill: L.k, name: `Wing ${i + 1}`, scheme: 0 })).slice(0, o.wing ?? 9);
  const b = new Battle({ mode: 'mission', mission: m, terrain: mapTerrain(m.map), clouds: { at: () => 0 }, player: { id, load, craft: 'c0', scheme: 0, ups: L.ups }, squad: wing, nation: AIRCRAFT[id].nation, enemy: AIRCRAFT[id].nation === 'ru' ? 'us' : 'ru', when: m.when ?? 'day', skill: Math.min(0.95, Math.max(0.05, R.k + (o.diff === undefined ? 0 : DIFF[o.diff].k) + (m.k ?? 0))), ...(o.diff === undefined ? {} : { soft: DIFF[o.diff].soft, care: DIFF[o.diff].care, crowd: DIFF[o.diff].crowd }), seed: o.seed ?? 1, start: m.start ?? 'air', prize: o.plain ? null : lootOf(m, R, R.pay), help: o.help ?? 2 }), M = b.mission, g = table(b, { help: o.help ?? 2 }), who = new Person(g, o.who ?? 'usual', o.seed ?? 1); who.useChase = !!o.chase; const T = trips(b, g);
  who.idle = () => { const v = M.view(), k = v.marks?.find((q) => q.go) ?? v.marks?.[0], q = k ? k.pos.pos ?? k.pos : M.cur?.vip?.find((s) => s.plane?.alive)?.plane.pos ?? b.mid; return { x: q.x, z: q.z, high: 2600 }; };
  const r = { first: null, quiet: 0, all: 0, gap: 0, run: 0, mine: 0, theirs: 0, fell: 0, shot: 0, loot: 0 }; let up = 0; b.on((e, d) => { if (e === 'takeover') g.player.take(d.p); if (e === 'loot' && d.what === 'got') r.loot = 1; if (e === 'kill' && d.p.team === 1) { if (d.by === g.player.p) r.mine++; else r.theirs++; } if (o.v && ['kill', 'step', 'stepdone', 'won', 'lost', 'more', 'takeover', 'loot'].includes(e)) console.log(b.time.toFixed(0).padStart(4), e, d.p?.name ?? d.s?.t ?? d.why ?? '', d.by?.name ?? ''); });
  g.player.take(b.me.plane); g.focus = b.me.plane; g.cam.fresh = true; let n = 0; while (b.time < (o.t ?? 600) && !b.over) {
    const p = g.player.p, me = b.me; if (me.out && me.ready && M.phase === 'on') M.takeOver(M.heirs()[0]); g.focus = p; if (T.L) { who.t += DT; who.mark = null; g.input.down.clear(); } else if (p.f.onGround || p.rail || (p.f.agl ?? 99) < 60) { const h = Math.atan2(p.f.fwd.x, -p.f.fwd.z), s = p.f.speed > 78 || (b.naval && !p.rail) ? 0.2 : 0.02; who.t += DT; g.input.hold('thrUp', true); g.player.aimQ.setFromUnitVectors(_n, _t.set(Math.sin(h), s, -Math.cos(h)).normalize()); if (p.f.agl > 14) p.f.gearT = 0; } else { if (!up) { up = 1; p.f.gearT = 0; } who.step(DT); }
    g.player.frame(DT); b.step(DT); warnings(g, DT); g.input.flush(); g.hud.t += DT; g.cam.update(DT); if (M.phase === 'won' && M.stays()) M.close(); if (o.w && n % (60 * o.w) === 0) { const e = b.planes.filter((q) => q.team && q.alive && !q.out).map((q) => [q.name, Math.round(q.pos.distanceTo(p.pos)), Math.round(q.pos.y), q.pilot?.mode ?? '', q.groups?.reduce((t, G) => t + G.n, 0) ?? '']).sort((x, y) => x[1] - y[1]).slice(0, 3); console.log(`  ${b.time.toFixed(0).padStart(4)} ${p.name ?? ''} ${p.spec.name ?? p.id} h ${Math.round(p.pos.y)} v ${Math.round(p.f.speed)} hp ${Math.round(p.hp)} thr ${p.f.ctl.thr?.toFixed(2)} ${p.rail ? p.rail.phase : p.f.onGround ? 'ground' : ''} arms ${(p.groups ?? []).map((G) => `${G.w.k ?? G.w.kind}${G.n}`).join(' ')} gun ${p.ammo ?? ''} | ${e.map((q) => q.join(' ')).join(' | ')} | mark ${who.mark ? `${who.mark.t.name} ${Math.round(who.mark.d)}` : '-'} sol ${g.player.sol?.shot} ${g.player.sol?.can} ${g.warn.say ?? ''}`); } if (++n % 30 || M.phase !== 'on') continue; r.all += 0.5; if (busy(b, M)) { if (r.first === null) r.first = b.time; else r.gap = Math.max(r.gap, r.run); r.run = 0; } else { r.quiet += 0.5; if (r.first !== null) r.run += 0.5; } }
  const x = M.result(); return { ...r, trips: T.n, away: T.t, first: r.first ?? 999, win: x.win, why: x.why, time: b.time, fell: x.fell, lost: x.lost.length, stars: x.stars };
}
if (process.argv[1].endsWith('dev/chief.mjs')) {
  const o = JSON.parse(process.argv[2] ?? '{}'), n = o.n ?? 2, rows = []; for (const id of o.id ? o.id.split(',') : Object.keys(STORY).filter((k) => !o.r || o.r.split(',').some((r) => k.startsWith(r)))) { const m = STORY[id]; if (m.covert || !m.steps.every((s) => AIRY.includes(s.k))) continue; const l = []; for (let s = 1; s <= n; s++) l.push(lead(m, { ...o, seed: s })); const a = (k) => l.reduce((t, q) => t + q[k], 0) / n; rows.push(l); console.log(`${id} ${m.n.padEnd(24)} first ${a('first').toFixed(0).padStart(3)} s  longest quiet ${a('gap').toFixed(0).padStart(3)} s  quiet ${((a('quiet') / Math.max(1, a('all'))) * 100).toFixed(0).padStart(3)}%  length ${a('time').toFixed(0).padStart(3)} s  won ${l.filter((q) => q.win).length}/${n}  kills me ${a('mine').toFixed(1)} wing ${a('theirs').toFixed(1)}  shot down ${a('fell').toFixed(1)}  aircraft lost ${a('lost').toFixed(1)}  trips home ${a('trips').toFixed(1)} (${a('away').toFixed(0)} s)  extra target ${l.filter((q) => q.loot).length}/${n}  ${[...new Set(l.map((q) => q.why).filter(Boolean))].join('; ')}`); }
}
