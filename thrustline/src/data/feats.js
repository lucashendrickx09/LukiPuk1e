// Names, words and pictures for everything that rewards good flying: cloth
// patches, help over the radio, orders for the wing, and known enemy pilots.

/** Patches. g is the shape and colour group, i a line drawing on a 24 by 24 grid. */
export const FEATS = {
  first: { n: 'First one down', d: 'Shoot down the first aircraft of a battle', pts: 100, g: 'air', i: 'M12 4c3 4.400 5 7 5 9.800a5 5 0 0 1-10 0C7 11 9 8.400 12 4zM9.800 14a2.200 2.200 0 0 0 2.200 2.300' },
  pair: { n: 'A pair', d: 'Two aircraft within a quarter of a minute', pts: 100, g: 'air', i: 'M6 7l6 4.500L18 7M6 13l6 4.500L18 13' },
  three: { n: 'Three of a kind', d: 'Three aircraft in one go', pts: 200, g: 'air', i: 'M6 5l6 4 6-4M6 10l6 4 6-4M6 15l6 4 6-4' },
  four: { n: 'Full table', d: 'Four aircraft in one go', pts: 350, g: 'air', i: 'M6 6h4v4H6zM14 6h4v4h-4zM6 14h4v4H6zM14 14h4v4h-4z' },
  five: { n: 'Ace by lunchtime', d: 'Five aircraft without losing your own', pts: 400, g: 'air', i: 'M12 4l2.400 5.200 5.600.700-4.200 3.900 1.200 5.600-5-2.800-5 2.800 1.200-5.600L4 9.900l5.600-.700z' },
  long: { n: 'Long arm', d: 'A radar missile from beyond 28 km, or a heat seeker from beyond 6 km', pts: 120, g: 'air', i: 'M4 18C7 9 13 6 19 7M15.500 4L19 7l-2.500 4' },
  gun: { n: 'By hand', d: 'Shoot an aircraft down with the gun', pts: 80, g: 'gun', i: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 4v5M12 15v5M4 12h5M15 12h5' },
  close: { n: 'Close enough to wave', d: 'A gun kill from less than 230 m', pts: 140, g: 'gun', i: 'M12 4v4M12 16v4M4 12h4M16 12h4M6.300 6.300l2.800 2.800M14.900 14.900l2.800 2.800M17.700 6.300l-2.800 2.800M9.100 14.900l-2.800 2.800' },
  headon: { n: 'Neither blinked', d: 'Win a head-on pass with the gun', pts: 160, g: 'gun', i: 'M3.500 12H9M6.500 9l3 3-3 3M20.500 12H15M17.500 9l-3 3 3 3' },
  low: { n: 'Treetop', d: 'Bring one down with both of you below 160 m', pts: 100, g: 'gun', i: 'M12 4l4.500 6h-2.300l3.600 5.500H6.200L9.800 10H7.500zM12 15.500V20' },
  lucky: { n: 'Wrong tool', d: 'Destroy an aircraft with a bomb or a rocket', pts: 250, g: 'gun', i: 'M12 3.500v2.500M9.500 6h5l-1 2.500c2.600 3.600 1.800 8.400-1.500 11.500-3.300-3.100-4.100-7.900-1.500-11.500z' },
  earth: { n: 'Ran out of sky', d: 'Chase a damaged aircraft into the ground', pts: 90, g: 'gun', i: 'M12 4v10M8 10.500l4 4 4-4M4.500 19h15' },
  saved: { n: 'Off your tail', d: 'Stop an aircraft that is after one of your own', pts: 90, g: 'save', i: 'M12 4l6.500 2.500v5c0 4.300-2.700 7-6.500 8.700-3.800-1.700-6.500-4.400-6.500-8.700v-5zM9 11.800l2.200 2.200 4-4.200' },
  dodge: { n: 'Slipped it', d: 'Shake off a missile that came within 1200 m', pts: 30, g: 'save', i: 'M4 15.500c4 0 3.500-7 8-7s4 7 8 7M12 13v.010' },
  thread: { n: 'By a thread', d: 'Win a fight in a jet that is falling apart', pts: 130, g: 'save', i: 'M13.500 3.500L7.500 13H12l-1.500 7.500L17 10.500h-4.500z' },
  back: { n: 'Paid back', d: 'Shoot down whoever shot you down', pts: 110, g: 'save', i: 'M8 8.500h7a4 4 0 0 1 0 8H8M10.800 5.500l-3 3 3 3' },
  ended: { n: 'That’s enough', d: 'End the run of a pilot with three or more to their name', pts: 110, g: 'save', i: 'M6 7v10M10 7v10M14 7v10M18 7v10M4 16L20 8' },
  bounty: { n: 'Price paid', d: 'Shoot down a wanted ace', pts: 0, g: 'gold', i: 'M5 18.500h14M5 15.500L4 8l4.500 3.500L12 5.500l3.500 6L20 8l-1 7.500z' },
  raid: { n: 'Raid broken', d: 'Stop every bomber of a raid, with at least one of them yours', pts: 250, g: 'gold', i: 'M12 4v14M4 13.500l8-4.500 8 4.500M9 18.500l3-1.500 3 1.500M5 5l14 14' },
  atom: { n: 'Not today', d: 'Stop a nuclear bomber', pts: 500, g: 'gold', i: 'M12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM9.700 8L7.500 4.300a9 9 0 0 1 9 0L14.300 8M16.600 12h4.300a9 9 0 0 1-4.400 7.700L14.300 16M7.400 12H3.100a9 9 0 0 0 4.400 7.700L9.700 16' },
  escort: { n: 'Special delivery', d: 'See your bombers through to their target', pts: 220, g: 'gold', i: 'M12 4v13M5 13l7-4 7 4M9.500 17l2.500-1.200 2.500 1.200M3.500 20.500l2-2M20.500 20.500l-2-2' },
  sweep: { n: 'Spring cleaning', d: 'Five ground targets within fifteen seconds', pts: 150, g: 'land', i: 'M5 19h14M7 15.500h3v3H7zM14 15.500h3v3h-3zM10.500 11h3v3h-3zM12 4v3M9 5.500L10.500 8M15 5.500L13.500 8' },
  ship: { n: 'Big splash', d: 'Sink a warship', pts: 200, g: 'land', i: 'M12 8v12M8.500 11.500h7M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 14c0 4 3 6 7 6s7-2 7-6' },
  clean: { n: 'Not a scratch', d: 'Win without losing an aircraft, with two or more shot down', pts: 250, g: 'gold', i: 'M12 4l2 2.300 3-.500.500 3 2.500 1.700-1.500 2.500.700 3-3 .900L15 19.500l-3-1-3 1-1.200-2.600-3-.900.700-3L4 10.500 6.500 8.800l.500-3 3 .500zM8.800 12l2.300 2.300 4.200-4.500' },
  last: { n: 'Down to the last jet', d: 'Win with only one aircraft left', pts: 200, g: 'gold', i: 'M12 4v13M5.500 14l6.500-5 6.500 5M9.500 18l2.500-1.500L14.500 18M12 20v.010' },
  wave: { n: 'Held the line', d: 'Beat five waves on your own', pts: 300, g: 'gold', i: 'M4 8c2.700-2 5.300-2 8 0s5.300 2 8 0M4 13c2.700-2 5.300-2 8 0s5.300 2 8 0M4 18c2.700-2 5.300-2 8 0s5.300 2 8 0' },
};
/** Outline of a patch, its cloth, its border and its thread. */
export const CLOTH = {
  air: { p: 'M12 1.500l9 2.800v8.200c0 5.300-3.600 8.400-9 10.500-5.400-2.100-9-5.200-9-10.500V4.300z', a: '#1d4a6b', b: '#e8b70c', c: '#f6f1e3' },
  gun: { p: 'M7 2h10l5.500 10L17 22H7L1.500 12z', a: '#8c2f22', b: '#f0c9a0', c: '#fff4e4' },
  save: { p: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21z', a: '#2d5b45', b: '#d9e2b4', c: '#f3f7e6' },
  gold: { p: 'M12 .800l3.300 2.500 4.100-.200 1 4 3.200 2.700-1.700 3.700 1.300 3.900-3.800 1.600-1.700 3.700-4-.800L12 24l-2.700-2.100-4 .800-1.700-3.700-3.800-1.600 1.300-3.900L-.600 9.800l3.200-2.700 1-4 4.100.200z', a: '#a9791b', b: '#2a2015', c: '#fff8dc' },
  land: { p: 'M2.500 3.500h19v13.500L12 22.500 2.500 17z', a: '#6d6a3c', b: '#1f2a1c', c: '#fbf6dd' },
};

/** Help that can be called on the radio, and what it costs. An aircraft shot down is worth one, smaller things a part of it. */
export const CALLS = {
  sweep: { n: 'Radar picture', d: 'Every enemy aircraft on your scope for 45 seconds', cost: 1 },
  rearm: { n: 'Crew standing by', d: 'After your next landing the ground crew needs only three seconds', cost: 1 },
  flight: { n: 'Reinforcements', d: 'Two good pilots join your wing', cost: 3 },
  strike: { n: 'Missile strike', d: 'Six cruise missiles for the marked target, or the nearest', cost: 3 },
  atom: { n: 'Nuclear strike', d: 'One warhead for their busiest position. Keep away from it', cost: 7 },
};
export const CALL_MAX = 9;

/** What the wing can be told to do. Giving the same order again lets them go. */
export const ORDERS = {
  attack: { n: 'Attack my target', d: 'All of them on the one you have picked' },
  cover: { n: 'Cover me', d: 'Go for whoever goes for you' },
  ground: { n: 'Hit the ground targets', sea: 'Go for the ships', d: 'Bombs and missiles first, fighters later' },
  form: { n: 'Form up on me', d: 'Stay beside you and shoot only if attacked' },
};

/** Points pay more the longer you stay alive: [aircraft in a row, factor]. */
export const RUNS = [[3, 1.25], [5, 1.5], [8, 2]];

// Well-known opponents. Invented people; each has something to say on the open channel.
export const ACES = [
  { n: 'The Cartographer', in: 'I have drawn this sky a hundred times. You were never on it.', win: 'One small correction to the map.', out: 'Well. Here be dragons after all.' },
  { n: 'Glass Heron', in: 'Fly nicely, please. I am in no hurry.', win: 'You looked down. Everyone looks down.', out: 'Cracked, at last.' },
  { n: 'The Beekeeper', in: 'Slowly now. Sudden movements upset them.', win: 'Only a little sting.', out: 'Mind the hives for me.' },
  { n: 'Salt Widow', in: 'I have buried better pilots than you, and I sang at every service.', win: 'Another verse, then.', out: 'Leave out the flowers.' },
  { n: 'Old Thursday', in: 'Forty years up here. Show me something new.', win: 'Seen it.', out: 'Ha. That one was new.' },
  { n: 'The Clockmaker', in: 'You have about four minutes. I counted.', win: 'On time.', out: 'I must have wound it wrong.' },
  { n: 'Nine Lanterns', in: 'Eight are out already. Come and be the ninth.', win: 'Lights out.', out: 'So dark, suddenly.' },
  { n: 'Cold Postman', in: 'Delivery for you. No signature needed.', win: 'Thank you for using our service.', out: 'Return to sender.' },
  { n: 'Iron Lily', in: 'My mechanic painted a flower on this wing. Do not scratch it.', win: 'Not one petal.', out: 'My mechanic will never forgive me.' },
  { n: 'The Piano Tuner', in: 'Your engine is a quarter tone flat. Let me see to that.', win: 'Much better. Silence.', out: 'Oh, a wrong note.' },
  { n: 'Winter Magpie', in: 'Shiny aircraft. I think I will have it.', win: 'Mine.', out: 'Fine. Keep it.' },
  { n: 'Long Shadow', in: 'Look behind you. No, the other side.', win: 'I did tell you.', out: 'Sun must have moved.' },
];
