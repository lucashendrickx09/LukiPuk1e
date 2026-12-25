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

- **21 aircraft** in three nations, each with its own model, cockpit, moving
  control surfaces, landing gear, weapons and flight characteristics.

  | | Start | Air combat | Multirole and attack |
  |---|---|---|---|
  | USA | F-5E | F-15A, F-14D, F-22A | A-10A, F-16C, F-35A |
  | Russia | MiG-23ML | MiG-29, Su-27S, Su-57 | Su-25, MiG-31, Su-35S |
  | Europe | Mirage F1 | Mirage 2000C, Gripen, Typhoon | Sea Harrier, Tornado F.3, Rafale |

- **Four kinds of flight:** team battle, strike, duel and free flight, plus a
  first lesson of seven short steps.
- **Four places** about 130 km across: a northern coast, farmland, a desert and
  an island chain, each at dawn, by day, in the evening or at night.
- Guns, heat-seeking and radar-guided missiles, bombs, rockets, guided weapons,
  flares and chaff, radar and warning receiver, damage by zone, blackouts,
  ejection, take-off, landing and rearming.
- Points that unlock the next aircraft, and levels that bring better loadouts,
  new paint and small improvements. Progress is kept in
  the browser, or with the player's account when the page is opened on claude.ai.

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
| Flares, chaff | F, X | B for both | Flares for both |
| View | V | Y | View |
| Gear, flaps, airbrake | G, B, H | D-pad up, down, left stick click | Gear, Flaps, Airbrake |
| Map, scores | M, Tab | Back | Map |
| Pause | Esc | Start | Pause |

The handbook in the game explains the weapons and how to land.

## Building

```bash
npm install
npm run build     # writes thrustline.html
npm test          # checks aircraft, progress and battles without a browser
```

`node build.mjs --dev` also builds the model and terrain viewers in `dev/`.

| Folder | What it holds |
|---|---|
| `src/data` | Aircraft, weapons, tree and prices |
| `src/aircraft` | The aircraft models and their paint |
| `src/sim` | Flight, sensors, weapons, damage, pilots and battles. No graphics, 60 steps a second |
| `src/world` | Terrain, sky, clouds, water, trees, buildings and effects |
| `src/view` | Draws what the simulation says |
| `src/play` | Input, cameras, flight display and the first lesson |
| `src/audio` | Engine, weapon and warning sounds, and the music, all generated |
| `src/ui` | Hangar, aircraft tree, planning, results, settings |

Libraries: [three.js](https://threejs.org) (MIT). Fonts: B612, B612 Mono and
Barlow Condensed (SIL Open Font License). All are built into the file.
