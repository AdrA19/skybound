# flight-sim (on GitHub: AdrA19/skybound)

## Details
- Procedural flight sim: endless seeded world, random airports, 41 planes, dogfights. Three.js 0.188 and both fonts inlined.
- Deliverable: one file, `index.html`, works offline. Never edit it by hand.
- Build: `node build.mjs` (joins `vendor/` + `src/`, runs a syntax check). No npm packages.
- User doesn't want playtests: static checks only unless asked.

## Rules
- Metres, +Y up, north = -Z, east = +X, sea level 0. World positions are JS doubles; drawn position = world - `FS.origin`, set every frame.
- Each `src` file is a classic script that fills `FS.<name>`. Order: core, flight, sky, surfaces, models, terrain, airport, ground, plane, cockpit, cockpits, craft, hangar, arms, builder, damage, combat, eject, map, missions, sound, main.
- `core()` must stay self-contained: its text is sent to the workers.
- `FS.quality` (high/medium/low/potato) and `FS.fx` (Shaders switch) are read once at create; a change reloads the page. A new seed reloads too (seed is in the URL hash).
- Physics uses `W.ground`, the same 8 m triangles that are drawn.

## Key files
- `src/core.js`: seed, terrain height, airports and their layout, trees, houses
- `src/flight.js`: flight model, gear, crashes, landing grades (`SPECS[type][arcade]`; jets and Arcade use the flight computer `fbw()`)
- `src/sky.js`: light, haze, clouds, water, terrain material, `patchLit`, post pass, airport lights
- `src/surfaces.js`: textures, ground colours, trees, houses
- `src/terrain.js`: tile streaming, workers, quality table, `FS.perf` (adaptive resolution)
- `src/airport.js`, `src/plane.js`: runways and buildings; aircraft and cockpit
- `src/craft.js`: all planes except the first propeller plane, built from the tables in `D` (also the enemies).
- `src/cockpits.js`: what is inside each plane, one entry per plane (panel, dials, screens, frames, controls, colours); sources of the layouts in its head. New plane = one entry.
- `src/cockpit.js`: draws those entries (all planes except the first: that one is `cabin`, `furnish`, `panel` in plane.js): `tub` / `cabinRoom` = the room, `FIX` = fixed parts, `DIAL` / `SPECIAL` = round instruments, `PAGE` = screens, `LAMP` = warning lamps, `headUp` / `RING` = head-up display and gunsights. All pictures share one canvas (`pack`). `node tools/preview.cjs . f16 out.png [yaw] [pitch]` draws a cockpit to a PNG without opening the game (needs a built index.html; displays show as flat colours). `... out.png out [turn] [height]` draws the plane from outside.
- `src/models.js`: 29 planes are real models (CC0, mgg8), stored in `vendor/models/<key>.bin` + `.webp`, unpacked while loading (`FS.models`). `realBody`, `realShape`, `realBrakes` in craft.js use them; the other 12 planes and Potato use the shapes from the tables. Not on Potato.
- `tools/models/`: `node tools/models/convert.cjs <folder of glb> <key> [triangles]` makes these files (sort.cjs finds wheels, legs, flaps, rudder, canopy; pack.py the paint; thin.cjs fewer triangles). Needs Python with Pillow and a built index.html.
- `PLANES=f16,a320 node tools/shaders.cjs . medium out.png [turn] [height] [gear] [1 = flying]` draws planes as the game shows them, `IN=1` from the seat.
- `src/hangar.js`: the plane library. 32 of the 41 planes are one line of real measurements each (`fighter`, `liner`, `small`); shape (`FS.craft.D`), flight data (`SPECS`), legs and hit points are worked out from it. New plane = one line there plus its key in `GROUPS` and `ABOUT`. Check with preview.cjs, figures.cjs and `smoke.cjs . planes0-7`.
- `src/builder.js`: the plane builder (menu page, `FS.builder`). A plan (`KINDS` = sliders, `START` = ready-made planes) is turned into one line for `fighter` / `small` / `liner` in hangar.js; drag, least weight, propeller pull and top Mach are worked out here, impossible wishes are moved to the nearest possible one and said. Own planes have the keys own1..own12 (localStorage `flight-sim-own`, checked by `clean`), own0 is the one being drawn; `D[key].own` marks them and a changed one is thrown away by `craft()` in main.js. Check: `node tools/builder.cjs . [random planes] [seed]`, `node tools/smoke.cjs . builder`; `OWN='[{"id":"own1","kind":"small","name":"X"}]'` shows own planes in preview, shaders, figures and smoke.
- `src/ground.js`: everything built between the airports (worker makes one mesh per 4 km cell), cars, rotors, ships, anti-air units, and how things break (`MATTER`, `probe`, `hurt`, `blast`). What stands where is decided in core.js (`W.plan`, order: airport, town, road, power line, site, landmark, old farms, trees; `W.blocked` keeps trees off, `W.built` colours the ground under towns and sites). New landmark = one recipe in `MARK` (core.js), new part = one line in `C.PART` plus one shape in `MAKE` (ground.js), new target = `C.UNIT` + `LOOK`.
- `src/eject.js`: the pilot after ejecting (hold Backspace); mode `ejected` in main.js.
- `vendor/textures/`: photo textures (Poly Haven, CC0) made into 16 colour and 16 normal layers by `python tools/textures.py <folder with the 1k JPGs>`; `TILE` in surfaces.js is the order. Colours are deviations around 0.5, the palette in surfaces.js sets the mean.
- `src/damage.js`: breakable planes. Generic: the visible triangles are sorted into cells, hits wear cells out, what is cut off from the middle falls as a piece, lift/balance/control/thrust come from the cells left (`S.dmg`, used in flight.js). Inside are parts with a health (`R.inside`: engines, tanks, controls, instruments), fire and leaks (`run`, `suffer`). Nothing per plane is written by hand; `rigInfo()` only gives engines, eye, legs.
- `src/missions.js`: 46 missions as data (`LIST`) built from step types (`DO`); medals and logbook are in main.js (localStorage `flight-sim-log`)
- `src/combat.js`: gun (overheats), missiles (drop off `plane.arms`, then light), anti-air (`AIR`, `antiAir`, `guns`), flares, enemy pilots, waves, smoke, aiming marks
- `src/map.js`: explored squares (saved per world in localStorage), minimap (Z), big map (M, the flight waits)
- `src/main.js`, `src/sound.js`, `src/page.tpl` (page shell, not playable): loop, input, cameras, HUD, map, menu; sound

## Summary
- Open (2026-12-25): 15 bombers (B-2, B-52 ... CC0, airmuseums.co.uk; the user has not said yes to the download), F-35B hover, Concorde nose, arresting hook. Exact places of the cockpit dials are mostly from memory; which instruments exist is sourced.
- Real data (2026-12-25, checked by a subagent against public sources): gun muzzles and weapon places in arms.js (`at`, the 5th field of `load`), weights and thrust (`tune` in hangar.js for the hand-made planes), air brakes per plane (`BRAKES` in craft.js), brake parachute (`CHUTE`), F-14 wings swing with Mach (kind `sweep`), 737-200 and 777-200ER because the models are those, SR-71 only fast up high (`RAM`).
- Weapons: `src/arms.js` says what each plane really carries (sources in its head); combat.js `STORE` how each kind works. Tab changes weapon, bombs have a landing circle, SR-71 has a jammer, F-117 only two guided bombs. Keys can be changed (Controls page, `ACTIONS`, `cfg.binds` in main.js; texts use {KeyU}). Cobra at any speed, all fighter jets, also Normal. No redout; a blackout is black, then blinks and ringing. Mouse stays in charge while keys are used.
- Flames: `FLAME`, `GLOW` in craft.js (afterburner), fire and smoke in the particle shader in combat.js (colour red 1..7.5 = fire).
- Ground (2026-12-25): towns, roads, anti-air (menu switch "Anti-air", only at armed planes), destruction, 5 ground missions. Checks: `node tools/ground.cjs . [plan|places|air|kill|drop|break|heat|fly|draw]`, `node tools/smoke.cjs . ground`.
- State (2026-12-25): 41 planes (29 real models), 46 missions, cobra, gamepad, breakable planes, faster mouse steering while the hand is steady (`still` in `steerFast`). All only checked by Claude with the Node tools, never seen on screen. Gun kills in Normal are rare for the test pilot (about 1 in 5); missiles hit 29 of 32.
- Wobble (user reported twice): cause was mouse steering that chased the nose; at high speed the nose sits below the flight path, so each roll fed back. `steerFast` now follows the flight path, with soft small corrections. Measured in Node with `node tools/wobble.cjs . f16,prop` (needs a built index.html); run it after any change to steering or `fbw`. User has not confirmed yet. All 6 songs and 6 effects are embedded (index.html about 48 MB); not listened to by Claude.
- Tools (Node, no browser): `figures.cjs` (performance of each plane against reality), `fight.cjs` (missiles, guns, flying damaged), `break.cjs` (shoot parts off, picture), `smoke.cjs` (whole game loop, menu, all missions with a stand-in page). Run smoke after changes to main.js, missions.js or page.tpl.
- Physics (2026-12-25): Mach-based sound barrier, fan thrust lapse, engine spool-up, windmilling propellers, spoilers and reversers, shells with drop and drag, proportional navigation, blackout in Normal only (`S.dim`).
- User wants a full library of planes (first misread as missions; missions stayed).
- Keys (2026-12-25, user's wish): WASD pitch and bank, arrows throttle and turn.
- Wheel wells, weapon bays, air brakes: `doors`, `swing`, `brakePanels` in craft.js, cut to the skin by `under`.
- Blackout: `S.dim`, `S.out` (unconscious); the same in Arcade, only at more g.
- `node tools/shaders.cjs . medium out.png [height] [pitch] [km east] [km south]` compiles all shaders in a hidden browser and draws one still of the ground. Run it after any GLSL change.
- `node tools/fight.cjs . systems` shows what each kind of damage does.
- Cobra: hold U, `S.cob`/`K.COBRA` in flight.js; all fighter jets, at any speed.
- Guns (2026-12-26): `SHELL` in arms.js (weight, speed, drag, tracer per real gun), `parts` = each kind of gun of a plane with its own rate, rounds and muzzles; `barrels` in combat.js fires every single round; `FS.sound.gun` loops shots at the real rate. `NEAR=gun|jet` with shaders.cjs marks muzzles or shows exhausts.
- Keys: 1-6 weapon boxes, Tab next weapon box, Left Shift reverse thrust (`REV`, `S.rev`; `tools/stop.cjs`), H hover, `,` fighting on/off (`FS.combat.fight`), `/` autopilot, `.` time, Enter spy camera. Left click fires the chosen weapon, right click looks.
- F-35B: `vtol`, `jets` in flight.js (`S.hov`, `S.jv`), `nozzle`, `liftFan` in craft.js; `tools/hover.cjs`.
- `src/rubble.js`: craters (real holes through `FS.sky.PIT`, dent in `world.ground`) and collapsing buildings; `tools/rubble.cjs`. `PIT=26` with shaders.cjs draws craters.
- Weapons: `STORES` in craft.js has true sizes; stations are spaced in `create`; `tools/racks.cjs` must show no problems. Inventory is drawn in 3D by `drawShelf` in main.js (`SHELF=1`).
- Planes rolling onto their back (user report): mouse steering rolled over to pull toward points below. Now `upright` in main.js limits the bank; `node tools/smoke.cjs . flip-f16` must show 0 %. No delays inside the steering loop.
- Mouse wheel = keys `WheelUp` / `WheelDown` in `ACTIONS`.
- B-52 (`liner('b52'...)` in hangar.js, `bomber` = has weapons and seats although a liner) and `src/nuke.js` (B61: flash, front, cloud, `FS.sky.BURN` burnt land; `ground.flatten` clears 950 m). `node tools/nuke.cjs .`; `NUKE=5500 T=25` with shaders.cjs draws it. The 15 downloaded bomber models still wait for the user's yes.
- Mouse aim (`setAim`, `moveAim`, `pushAim`, `levelAim` in main.js): `aim.p` runs past 90 degrees for loops; `upright` only holds the plane upright while the point is near the nose. `smoke.cjs . loop-f16` (figures), `rise-b52` (climb), `flip-f16` (0 %).
- B-2: own block in hangar.js (shape and flight data), liner spec with `bomber`. Folder was renamed by the user from flight-sim to skybound.
- Missile camera: `shotCam`, `shotView` in main.js (key O; frame rate moved to `]`). Visible gun barrels are built at every muzzle in craft.js `create`.
- User wants only the HTML file in the folder: src, tools, vendor are hidden with git sparse-checkout, not deleted. `git sparse-checkout disable` brings them back for work; afterwards `git sparse-checkout set --no-cone /index.html /CLAUDE.md`.
- View distance: `cfg.sight` / `FS.sight` (1, 1.5, 2.2; standard 1.5) stretches terrain.js `settings()` and ground.js. Cockpit near plane 0.1 in the wide view.
- `loft()` in the mesh builder always faces outward: walls seen from inside need `innerWall` (craft.js).
- Combat has two different calls: `choose(kind)` (missions) and `equip(index)` (inventory). Never add a method with a name that exists.
- Route on the map (`FS.map.route`), autopilot `fly2`, spy camera `spyView`, liveries `LIVERIES` in craft.js (`cfg.paint`), time passes by itself (`cfg.flow`), hands weaken with the sight (`grip`), display fades in a blackout (`seenWas`), sounds get later, quieter and duller with distance (`from` in sound.js).
- Not checked with the last version (2026-12-26, user said no more tests): planes 23-41 in smoke.cjs; nothing was flown.
- Bombs and circle use the same exact fall (`fallTo`, `rackOf`); `tools/bombs.cjs` must show 0 m.
- Controls list at the right side while flying: `helpList` in main.js (I hides it); shows only keys that work in the current plane.
- Gamepad: `readPad` in main.js. Tail wheel planes: `TAILW`, `PITCH0`.
- Mouse: `cfg.control` = mouse (fly to the point) | stick | keys; wheel zooms, middle button or B looks around. `settleAim` separates following (`vh`, `vp`) from tremble (`busy`).
- Wiggly controls (third report): a real hand made the jets reverse roll 100 times a minute. Now: mouse speed halved (slider), aim point smoothed (`settleAim`), gentle bank for small errors (`soft`), eased roll. `node tools/hand.cjs . f16,prop .0011` measures it; keep jets near 54 deg/s roll rms. Not confirmed by the user yet.
- Graphics: Medium now also uses the HDR step (2 samples), the wide shadow map and foam. If Medium is too slow on the Iris Xe, turn `post` and `wide` off for it in `LEVELS` (sky.js) first.
- A / D with mouse steering move the aim point (as plain rudder they made the plane roll the wrong way).
- Changing plane or mode in the pause menu restarts the flight.
- Audio: `vendor/audio/manifest.json` lists songs (Kevin MacLeod, CC BY 4.0, credit shown in the menu) and CC0 effects from opengameart.org; build embeds the files that are present, sound.js has stand-ins for missing effects.
- Decisions: main font Source Serif 4 (user wrote "sans serif 4", no Source Sans 4 exists), pixel mode font JetBrains Mono, everything offline. Dogfight in Normal always uses the F-16. Changing pixel mode is live; graphics and shaders reload.
- Shader or script errors show in a red box at the bottom of the page: fix from that text.
- Known gaps: trees just across a 1 km cell border can't be hit; clouds may cut hard into mountain tops.
- Next: user's first run, then tune look (numbers in `DAY`, `makeClouds`, `drawPost` in sky.js), speed on Iris Xe, flight feel, dogfight balance (`PILOT` in combat.js).
