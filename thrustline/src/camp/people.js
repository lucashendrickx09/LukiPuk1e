// Everybody the campaign knows by name.

/** The people at home, and the voices on the other side. */
export const PEOPLE = {
  ines: { n: 'Ines Okafor', r: 'Operations', d: 'Ran the dispatch desk for eleven years. Now she dispatches fighters, on the same forms.' },
  mats: { n: 'Mats Lindqvist', r: 'Chief mechanic', d: 'Can hear a loose bolt from the canteen. Speaks to engines more than to people.' },
  yusra: { n: 'Yusra Haddad', r: 'Broker', d: 'Knows somebody who knows somebody with a fighter in a barn.' },
  toll: { n: 'Cordon', r: 'The other side', foe: 1 },
};

/** What each pilot is good at. Every one of these does something. */
export const TRAITS = {
  night: { n: 'Night eyes', d: 'Flies much better in the evening and at night' },
  steady: { n: 'Steady', d: 'Tires half as fast as anybody else' },
  salvage: { n: 'Collector', d: 'Finds a buyer for the wrecks: 150 cr for every aircraft this pilot shoots down' },
  ground: { n: 'Heavy hand', d: 'Better against anything on the ground' },
  light: { n: 'Light touch', d: 'Brings the aircraft home with a third less damage' },
  teacher: { n: 'Teacher', d: 'Everybody on the same flight learns half as fast again' },
  decoys: { n: 'Decoys', d: 'Carries half as many flares and chaff again' },
  star: { n: 'Front page', d: 'Clients pay 6% more when this pilot flies' },
  mechanic: { n: 'Own toolbox', d: 'Repairs on this pilot’s aircraft cost half' },
  trade: { n: 'Good with numbers', d: 'Aircraft cost 5% less while this pilot is on the books' },
  eyes: { n: 'Long sight', d: 'Sees further on radar than the maker promised' },
  lucky: { n: 'Lucky', d: 'Always walks away from it' },
  sea: { n: 'Salt water', d: 'Flies much better from a carrier and over ships' },
  hot: { n: 'Hot head', d: 'Goes in closer than anybody, and it shows on the aircraft' },
  gun: { n: 'Sharpshooter', d: 'Carries more rounds for the gun and wastes fewer' },
  tough: { n: 'Stubborn', d: 'Flies on when others turn for home' },
};

/** Pilots. k: skill from 0 to 1; at: region from which they look for work; lid: helmet, [colour, second colour, pattern]. */
export const PILOTS = {
  aas: { n: 'Tove Aas', c: 'Lantern', q: 'night', k: 0.42, at: 0, lid: ['#1d2b45', '#f2c14e', 'moon'], d: 'Flew the night mail along the coast. Has never been afraid of the dark, only of the coffee.' },
  nassar: { n: 'Bashir Nassar', c: 'Quiet', q: 'steady', k: 0.47, at: 0, lid: ['#e9e4d6', '#3f6b5a', 'band'], d: 'Twenty years of ferry flights. Says about four words a day, and one of them is his call sign.' },
  wells: { n: 'Corin Wells', c: 'Magpie', q: 'salvage', k: 0.38, at: 0, lid: ['#15171c', '#f4f1e8', 'split'], d: 'Collects things that shine. Some of them belonged to other people.' },
  novak: { n: 'Petra Novak', c: 'Anvil', q: 'ground', k: 0.45, at: 0, cost: 7000, lid: ['#5b5f45', '#d9772b', 'chevron'], d: 'Used to blast tunnels for a living. Prefers targets that hold still.' },
  linh: { n: 'Dao Linh', c: 'Sparrow', q: 'light', k: 0.4, at: 1, cost: 9000, lid: ['#c9d8e4', '#b23a48', 'wing'], d: 'Taught aerobatics to people who were sick afterwards. Never bent an aircraft.' },
  strand: { n: 'Emil Strand', c: 'Deacon', q: 'teacher', k: 0.56, at: 1, cost: 14000, lid: ['#26262b', '#e9e4d6', 'cross'], d: 'Has trained half the pilots on this coast, on both sides. Apologises before he shoots.' },
  rahimi: { n: 'Noor Rahimi', c: 'Switch', q: 'decoys', k: 0.5, at: 2, cost: 12500, lid: ['#0f5c63', '#f4f1e8', 'bolt'], d: 'Built radios, then built things that ruin radios.' },
  moretti: { n: 'Luca Moretti', c: 'Fable', q: 'star', k: 0.52, at: 2, cost: 16000, lid: ['#b9202e', '#f2c14e', 'star'], d: 'Has been in two films and says it was five.' },
  orlova: { n: 'Katya Orlova', c: 'Tin', q: 'mechanic', k: 0.55, at: 9, lid: ['#8b9299', '#2f3a4a', 'rivet'], d: 'Flew for the Cordon until they asked her to shoot at a village.' },
  pryce: { n: 'Owen Pryce', c: 'Ledger', q: 'trade', k: 0.43, at: 3, cost: 11000, lid: ['#274b3b', '#e9e4d6', 'stripe'], d: 'An accountant with a pilot’s licence. Reads the small print at eight hundred kilometres an hour.' },
  diallo: { n: 'Amara Diallo', c: 'Rook', q: 'eyes', k: 0.61, at: 4, cost: 26000, lid: ['#3b2a4d', '#e6e0f0', 'check'], d: 'Chess in the mornings, interceptions after lunch. Thinks four turns ahead in both.' },
  beck: { n: 'Jonas Beck', c: 'Halfmoon', q: 'lucky', k: 0.55, at: 4, cost: 20000, lid: ['#f4f1e8', '#1c4f8a', 'moon'], d: 'Has walked home from six crashes. Always brings back the seat.' },
  holm: { n: 'Sunniva Holm', c: 'Gale', q: 'sea', k: 0.62, at: 9, lid: ['#0b3a5b', '#f4f1e8', 'wave'], d: 'Nineteen years of island mail. Lands on anything that floats and some things that do not.' },
  vargas: { n: 'Teo Vargas', c: 'Cinder', q: 'hot', k: 0.68, at: 5, cost: 30000, lid: ['#1a1a1a', '#e2571f', 'flame'], d: 'Thrown out of three air forces, once in the middle of a parade.' },
  popa: { n: 'Mirela Popa', c: 'Needle', q: 'gun', k: 0.7, at: 6, cost: 36000, lid: ['#d8d3c4', '#7a1f3d', 'dot'], d: 'Olympic silver with an air rifle. Still talks about the gold.' },
  kane: { n: 'Idris Kane', c: 'Weld', q: 'tough', k: 0.66, at: 6, cost: 32000, lid: ['#6a4a2f', '#f2c14e', 'bar'], d: 'Once landed a jet with no wheels and one opinion about it.' },
};
export const FIRST = ['aas', 'nassar'];
/** What somebody is called on the radio. who: a key from the lists above, or a name as it is. */
export const voice = (who) => (PEOPLE[who] ? (PEOPLE[who].foe ? PEOPLE[who].n : PEOPLE[who].n.split(' ')[0]) : PILOTS[who]?.c ?? who);

/** Pilots of the Cordon with a price on their head, for the odd jobs. */
export const WANTED = [
  { n: 'Old Varnish', in: 'They still pay me by the hour.', mid: ['Careful. That was the original paint.', 'Now you are just being thorough.'], win: 'That took nine minutes.', out: 'Well. Pension, then.' },
  { n: 'The Auctioneer', in: 'Going once.', mid: ['Going twice.', 'Do I hear a better offer? Anybody?'], win: 'Sold.', out: 'Withdrawn from sale!' },
  { n: 'Corporal Sleet', in: 'It is always me they send in bad weather.', mid: ['There goes the heating.', 'I knew I should have swapped shifts.'], win: 'Mind the ice.', out: 'I should have called in sick.' },
  { n: 'Mister Nine', in: 'Eight before you. Let us round it up.', mid: ['That does not count.', 'Let us call it eight and a half.'], win: 'Nine.', out: 'Eight it is, then.' },
  { n: 'The Understudy', in: 'The others were busy. This is my chance.', mid: ['Nobody mentioned this part at rehearsal.', 'Is there an interval?'], win: 'Did you see that? Did anybody see that?', out: 'Nobody will believe I was even here.' },
  { n: 'Brass Kettle', in: 'I make a lot of noise before I boil.', mid: ['Now I am warming up.', 'Right. Boiling.'], win: 'There is the whistle.', out: 'Off the stove, off the stove.' },
  { n: 'Lady Ballast', in: 'You look heavy. Let me help you down.', mid: ['Oh, that took some weight off.', 'I am down to the good china now.'], win: 'Lighter already.', out: 'Now I am the weight. Charming.' },
  { n: 'Half Past', in: 'You are late.', mid: ['A quarter to. Plenty of time.', 'Is that clock right?'], win: 'Right on time.', out: 'Is it that late already?' },
  { n: 'The Verger', in: 'Please take a seat. It will not be long.', mid: ['No running in here, please.', 'We appear to have lost a window.'], win: 'Thank you for coming.', out: 'I shall see myself out.' },
  { n: 'Two Coats', in: 'First coat: smoke.', mid: ['You have chipped it.', 'That will need sanding down.'], win: 'Second coat: fire.', out: 'It is not even dry yet!' },
];
