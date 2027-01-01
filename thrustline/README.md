# Thrustline

A jet combat game that runs in the browser, from 1975 to today. Everything is in
one file: open `thrustline.html` in a current version of Chrome, Edge, Firefox or
Safari. No installation, no account, nothing downloaded while you play.

Thrustline is an original game. Its name, maps, aircraft models, paint, interface,
sounds and music were all made for it. The aircraft and weapons are real types,
modelled from their published dimensions; the callsigns, places and battles are
invented. It is not connected with any other game or with any manufacturer or
air force.

## What is in it

- **34 aircraft** in three nations, each with its own model, cockpit, moving
  control surfaces, landing gear, weapons and flight characteristics.

  | | Start | Air combat | Multirole and attack | Bombers | Carrier |
  |---|---|---|---|---|---|
  | USA | F-5E | F-15A, F-14D, F-22A | A-10A, F-16C, F-35A | B-52H, B-1B, B-2A | F/A-18E, F-35B |
  | Russia | MiG-23ML | MiG-29, Su-27S, Su-57 | Su-25, MiG-31, Su-35S | Tu-95MS, Tu-160, PAK DA | Su-33 |
  | Europe | Mirage F1 | Mirage 2000C, Gripen, Typhoon | Sea Harrier, Tornado F.3, Rafale | Vulcan, Mirage IVP, nEUROn | Super Étendard, Rafale M |

  The PAK DA has never been shown or flown, so its shape and figures are a guess, and
  the nEUROn is a demonstrator that never carried nuclear weapons. The game says so.

- **Two games in one.**
  - *Battles*: team battle, strike, waves, duel, fleet battle, carrier command,
    fleet defence, sea strike, stealth strike, free flight and a first lesson. Points unlock the
    next aircraft; levels bring better loadouts, new paint and a tougher airframe. A jet
    reaches its best level at about the time the next one in its line arrives.
  - *Campaign*: you run The Ferrymen, a small air freight company. Forty-six
    missions in eight regions, odd jobs that each bring something extra, a squadron
    of pilots who learn and tire, and a market for aircraft. Missions begin close to
    the action, named opponents fight in stages, bombers cross in front of you instead
    of coming head-on, and the empty stretches can be skipped. The base is a real place
    on the airfield: six buildings that grow through five levels, your own aircraft on
    the apron, and the company's sign over the door. Four difficulties, from easy to
    brutal, can be changed at any time; the harder ones pay more.
- **Eight places** about 130 km across: a northern coast, farmland, a desert, an
  island chain, a bay full of limestone towers, the Arctic, a canyon country and
  volcanic islands, each at dawn, by day, in the evening or at night.
- **Manual, hybrid or assisted** flying, chosen before a flight or in the pause menu.
  Manual does nothing for you, hybrid a little. Fully assisted, you hold one
  key and the jet flies after its target, the gun steadies on the mark, the display says
  when a missile will hit, flares go out in time, take-off, wheels and flaps look
  after themselves, and opponents take turns. New players start with full help; good
  opponents hold less back.
- **Two cameras for weapons.** Follow a missile from the rail to its target, or look
  down through the bombing camera, which lines the jet up, counts down to the drop and
  goes down with the bombs.
- **Ships.** 22 classes. Put together your own fleet and take off from and land on
  the carriers: catapult and wires, ski-jump, or straight up with the F-35B and
  the Sea Harrier.
- **Carrier command.** You are the captain: steer the ship and her fleet, send flights
  of two on patrol, after a raid or against the enemy's ships, take them back, rearm
  them, and climb into any of them to fly it yourself. Six carriers, each with her own
  aircraft.
- **Stealth missions.** Slip through the radar net to a bunker, a silo or a base
  inside a mountain, with bunker busters or nuclear bombs. Nuclear weapons are game
  effects scaled from published yields; the campaign has none.
- Guns, heat-seeking and radar-guided missiles, bombs, rockets, guided weapons,
  cruise missiles, flares and chaff, radar and warning receiver, damage by zone,
  blackouts, ejection, wingmen you can call by radio, and
  opponents with names.
- Ammunition is what you took off with. To reload, refuel or repair you land at
  your base or on the carrier, by hand or with the automatic landing, and the
  computer pilots have to do the same.
- Progress is kept in the browser, or with the player's account when the page is
  opened on claude.ai.

Opponents and wingmen are flown by the computer. There are no online matches.

## Controls

Every key can be changed under Settings.

| | Keyboard and mouse | Gamepad | Phone or tablet |
|---|---|---|---|
| Steer | Mouse | Left stick | Left thumb |
| Throttle | W, S | Triggers | Slider |
| Gun | Left click | Right shoulder | Gun |
| Fire weapon | Space | Left shoulder | Missile |
| Change weapon | R, wheel, 1 to 9 | X | Weapon |
| Lock target | T | A | Lock |
| Fly after the target | Hold left Shift | Hold A | Chase |
| Flares, chaff | F, X | B for both | Flares for both |
| View | V | Y | View |
| Gear, flaps, airbrake | G, B, H | D-pad up, down, left stick click | Gear, Flaps, Airbrake |
| Map, scores | M, Tab | Back | Map |
| Follow your missile | Z, tap or hold | Hold Y | Follow |
| Bombing camera | U | Y with bombs chosen | Bombs |
| Radio | Y | Hold Back | Radio |
| Skip ahead to the next goal (campaign) | P | Hold D-pad up | Skip |
| End a finished mission (campaign) | Enter | Hold D-pad down | End |
| Pause | Esc | Start | Pause |

The handbook in the game explains the weapons and how to land.

## Building

```bash
npm install
npm run build     # writes thrustline.html
npm test          # checks aircraft, battles, missions, the campaign and its pages without a browser
```

`node build.mjs --dev` also builds the model and terrain viewers in `dev/`. `node dev/cards.cjs` takes the small aircraft pictures in `src/data/cards.js` again after a model has changed.

`node dev/chief.mjs '{"id":"sk1,sk5","who":"new"}'` lets a simulated person fly missions of the campaign and prints how long it takes until something happens, how long it is quiet, and how often the mission is won. `node dev/camp.mjs` and `node dev/pace.mjs` do the same with a computer pilot, `node dev/economy.mjs` plays the book-keeping of a whole campaign. `node dev/captain.mjs '{"nation":"us","carrier":"cvn","n":2}'` lets a simulated captain lead a carrier through whole battles.

A graphics card may answer "not a number" where a formula gets something it is not made for, and one such pixel can spread through the glare into a black box. `node dev/strict.cjs` starts scenes in a browser made as strict as such a card and reports every broken pixel; `npm test shades` checks the formulas themselves.

| Folder | What it holds |
|---|---|
| `src/data` | Aircraft, weapons, ships, tree and prices |
| `src/camp` | The campaign: story, people, jobs, money and base |
| `src/aircraft` | The aircraft models and their paint |
| `src/sim` | Flight, sensors, weapons, damage, pilots and battles. No graphics, 60 steps a second |
| `src/world` | Terrain, sky, clouds, water, trees, buildings and effects |
| `src/view` | Draws what the simulation says |
| `src/play` | Input, cameras, flight display, mission goals, carrier flying and the first lesson |
| `src/audio` | Engine, weapon and warning sounds, and the music, all generated |
| `src/ui` | Hangar, aircraft tree, planning, results, settings, and the campaign's base, map and cards |

Libraries: [three.js](https://threejs.org) (MIT). Fonts: B612, B612 Mono and
Barlow Condensed (SIL Open Font License). All are built into the file.
