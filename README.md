# Cinder Coast Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/vivcupu21/cinder-coast-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/vivcupu21/cinder-coast-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github)

An original offline flight game for desktop Chrome. Pilot a little mail plane
out of Lantern Field at sunset, thread six glowing parcel rings over the
volcanic Ember Archipelago, and land back on the runway before the fuel runs
dry.

## Play

Open `game/index.html` in a desktop browser — no server, no network, no build.

- **W / S** or mouse wheel: throttle
- **Mouse**: steer (bank and pitch)
- **A / D / ← / →**: bank · **↑ / ↓**: pitch
- **C**: chase / cockpit view · **P**: pause · **R**: restart · **M**: sound

The HUD shows a compass ribbon, speed and altitude tapes, heading, vertical
speed, throttle, fuel, route progress, a guidance arrow to the next ring, and
a live archipelago minimap. The cockpit view adds lit gauges: airspeed,
altimeter, heading, vertical speed, fuel, attitude, and a throttle quadrant.

Take off near 75 kt, mind the stall below about 60 kt, and land gently on the
strip — ditch in the lagoon or arrive hard and the flight is over.

## Entry

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory
(`MAKEFUN_OUTPUT_DIR`, or `/output` in the grader) and writes `dossier.json`
with `buildDossier` from the vendored `vendor/makefun-game.ts`.

MIT licensed — see `LICENSE`.
