// What the Cordon sends about without an escort. k: how it travels; v: what it is worth,
// as a share of the region's pay. What happens to it in the air is in sim/prize.js.
import { hashStr, rng } from '../lib/util.js';
import { round } from './rules.js';

const ines = (t) => [['ines', t]];
export const LOOT = {
  wages: { k: 'air', v: 0.24, n: 'The pay plane', say: ines('That is the Cordon’s pay plane, crossing in front of you, all on its own. I am only mentioning it.'), got: ines('It is raining envelopes. The fish market is delighted.'), gone: ines('There goes the pay plane. Never mind. We have work to do.'), bill: 'Wages, found floating' },
  fines: { k: 'air', v: 0.22, n: 'The auditor', say: ines('The jet ahead is their auditor, with a month of fines on the back seat. Nobody has ever audited him.'), got: ines('Audit complete. He has come down by parachute and is asking for a receipt.'), gone: ines('The auditor got away. They always do.'), bill: 'Fines, returned to sender' },
  post: { k: 'air', v: 0.2, n: 'The courier', say: ines('A Cordon courier, going the other way. He is carrying next week’s price list. I would love to see it first.'), got: ines('Got it. The prices are outrageous. I am taking notes.'), gone: ines('The courier is gone. We will hear the new prices soon enough.'), bill: 'One price list, sold twice' },
  scrap: { k: 'heavy', v: 0.3, n: 'The limping bomber', say: ines('One of their bombers is limping home ahead of you, one engine out, nobody beside it. Magpie says scrap is paid by the tonne.'), got: ines('Forty tonnes, delivered to the ground. Magpie is already looking for a lorry.'), gone: ines('It limped away. Slowly. I am not saying anything.'), bill: 'Scrap metal, by the tonne' },
  safe: { k: 'ground', v: 0.2, n: 'The cash lorry', say: ines('There is a lorry on its own near the target, with two locks on the back. Nobody puts two locks on potatoes.'), got: ines('Those were not potatoes.'), bill: 'Two locks and one cash box' },
  petrol: { k: 'ground', v: 0.18, n: 'The hidden lorry', say: ines('Somebody has parked a lorry behind the trees and put a net over it. The net is the wrong green.'), got: ines('Spare engines, Mats says. Were spare engines. He can still use some of it.'), bill: 'Parts from under the wrong net' },
  launch: { k: 'sea', v: 0.24, n: 'The customs launch', say: ines('A customs launch, well away from the others, with the takings of the day on board.'), got: ines('The takings are floating. We have a man with a net.'), bill: 'The takings of the day, slightly wet' },
};
const FOR = { air: ['wages', 'fines', 'post', 'scrap'], low: ['wages', 'fines', 'post'], ground: ['safe', 'petrol'], sea: ['launch'] };

/**
 * The extra target of a mission, with what it pays, or null. Story missions name theirs (m.loot: a key, or
 * [key, from which goal on]); about every second odd job has one. pay: the region's pay with everything
 * that raises or lowers it; reg: the region, for the kinds of aircraft it knows.
 */
export function lootOf(m, reg, pay) {
  let k = null, step = 0; const R = rng(hashStr(`loot/${m.id}`)); if (m.loot) [k, step = 0] = [m.loot].flat(); else if (m.odd && !['raid', 'intercept', 'courier', 'quiet', 'rescue', 'ship'].includes(m.kind) && R() < 0.5) k = R.pick(FOR[m.kit] ?? FOR.air); const L = LOOT[k]; if (!L) return null; const id = L.k === 'heavy' ? R.pick(reg.heavy) : L.k === 'air' ? R.pick(reg.foes.slice(0, 2)) : undefined; return { ...L, key: k, step, id, cash: round(pay * L.v, 100) };
}
