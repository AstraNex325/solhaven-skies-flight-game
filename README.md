# Solhaven Skies — 6 modes · 12 campaign missions · 6 biomes · 5 aircraft · 15 achievements

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![live rank](https://make.fun/badge/best-flight-game-20261219-1200/AstraNex325/solhaven-skies-flight-game/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![live reward](https://make.fun/badge/best-flight-game-20261219-1200/AstraNex325/solhaven-skies-flight-game/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

A harbour-town flight game in true 3D, built for the
[make.fun best flight game competition](https://make.fun/c/best-flight-game-20261219-1200).
Thread amber rings over whitewashed rooftops, drop mail crates onto the quay,
slalom gates down a copper canyon, and fly the dusk approach to runway 27 with
the PAPI lights lit — all from static files, offline, with no build step.

![Ring Circuit over Solhaven Coast](screenshots/1-coast-ring-circuit.jpg)

## What is in the game

- **6 sortie modes** — Ring Circuit (12 rings), Parcel Post (6 crate drops with
  wind drift), Canyon Gates (10 slalom gates), Harbour Approach (landing scored
  out of 1000 with grade and notes), Tempest Run (8 beacon gates in rain,
  lightning and gusts), Orb Drift (14 sky orbs in free flight).
- **12 campaign missions** with par scores, 3-star grading and unlocks.
- **6 biomes** — Solhaven Coast, Copper Canyon, Emberlight Harbour (dusk),
  Frostpeak Alps, Tempest Isles (storm) and Verdant Vale, each with its own
  heightfield, palette, sky, sun and weather.
- **5 aircraft** — Pipit Trainer, Falconet Jet, Condor Glider, Packhorse Twin
  and Dragonfly Biplane, each modelled in 3D (canopy, cheatlines, navigation
  lights, prop blur or jet glow, landing gear) with distinct handling.
- **15 achievements** and a persistent logbook (sorties, stars, best scores)
  in `localStorage`.

## Flying

Starts airborne. Keyboard and mouse: arrow keys or WASD pitch and bank, the
mouse steers too, `Shift`/`Ctrl` throttle, `G` gear, `F` flaps, `Space` drops
a crate (or brakes on the ground), `C` toggles chase/cockpit camera, `P`
pauses, `M` mutes.

The flight model rewards discipline: throttle against drag, climbs bleed
speed, dives gain it, stalls drop the nose, banked turns pull G, fuel burns
down to a glide, and wind pushes crates and storm sorties alike. The HUD
carries an objective banner with progress pips, a compass tape with target
bug, digital SPD/ALT/HDG readouts, five round analog gauges (airspeed,
attitude, altimeter, vertical speed, throttle), a chart minimap, fuel/hull/
throttle bars, gear and flap chips, and score/combo popups.

## How it is built

Plain ES modules under `game/`, no library and no network request:

- `game/src/data.js` — modes, campaign, biomes, aircraft, achievements
  (every count in the title is derived from these tables)
- `game/src/flight-model.js` — pure flight physics and scoring rules
- `game/src/world-gen.js` — procedural heightfields, landmarks, course layouts
- `game/src/renderer-webgl.js` — WebGL renderer: shaded low-poly terrain,
  harbour town, runway, lighthouse, rings and weather
- `game/src/aircraft-model.js` — procedural aircraft models
- `game/src/hud.js` — flight instruments HUD
- `game/src/audio.js` — procedural WebAudio engine, wind and chimes
- `game/src/main.js` — menu, sortie loop, cameras, campaign and logbook

Serve it with `node serve.ts` and open http://localhost:8080, or open
`game/index.html` through any static file server. Screenshot staging poses
are built in: `?shot=coast`, `?shot=canyon`, `?shot=dusk`, `?shot=alpine`.

## License

MIT — see [LICENSE](LICENSE).
