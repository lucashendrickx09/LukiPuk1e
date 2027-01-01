// Getting away from missiles: flying straight on never helps, a hard pull at the right moment does, and more so in a jet that pulls nine g
import { AIRCRAFT } from '../src/data/aircraft.js';
import { WEAPONS } from '../src/data/weapons.js';
import { Battle } from '../src/sim/battle.js';
import { away } from '../dev/dodge.mjs';
import { flat } from '../dev/fake.mjs';
import { count, same } from './kit.mjs';

const { ok, part, end } = count('dodge'), pc = (x) => `${Math.round(x * 100)}%`; same();
const mean = (id, arms, how, o) => arms.reduce((s, a) => s + away(id, a, how, o).ok, 0) / arms.length, OLD = ['aim9l', 'r60m', 'r27r'], NEW = ['r73', 'r77'];

part('With and without a dodge');
const s0 = mean('f16c', ['aim9l', 'r73'], 'none', { n: 12 }); ok('flying straight on is the end', s0 < 0.1, pc(s0));
const k0 = mean('f16c', OLD, 'break', { n: 18, at: 1.5 }); ok('a hard break alone beats many older missiles', k0 > 0.5, pc(k0));
const k1 = mean('f16c', NEW, 'break', { n: 18, at: 1.5 }); ok('and some of the newer ones', k1 > 0.3 && k1 < 0.9, pc(k1));
const k2 = mean('f16c', NEW, 'turn', { n: 18, at: 1.5 }); ok('decoys on top are better still', k2 > 0.55, pc(k2));
const k3 = mean('f5e', OLD.concat('r77'), 'break', { n: 18, at: 1.5 }), k4 = mean('f16c', OLD.concat('r77'), 'break', { n: 18, at: 1.5 }); ok('nine g help more than five', k4 > k3, `${pc(k4)} against ${pc(k3)}`);

part('Who carries what');
ok('every air-to-air missile has its delay', Object.values(WEAPONS).every((w) => w.kind !== 'aam' || (w.slow > 0.2 && w.slow < 0.8))); ok('newer ones answer faster', WEAPONS.r73.slow < WEAPONS.r60.slow && WEAPONS.aim120c.slow < WEAPONS.aim7f.slow);
{ const b = new Battle({ mode: 'battle', terrain: flat(), clouds: { at: () => 0 }, player: { id: 'f16c', load: 0 }, nation: 'us', enemy: 'ru', size: 4, skill: 0.9, seed: 2, start: 'air' }), seen = new Set(); for (let i = 0; i < 400; i++) for (const id of ['su27', 'mig31', 'su33', 'su35', 'su57']) for (const [w] of AIRCRAFT[id].loads[b.bestLoad(id, 1, false)].it) seen.add(w); ok('the longest arms stay away from an F-16', !seen.has('r37m') && !seen.has('r77m') && seen.has('r27er'), [...seen].join(' ')); }
end();
