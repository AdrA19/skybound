# Skybound

A flight simulator that is one single HTML file. No install, no internet: download `index.html` and open it in Chrome or Edge.

- 43 planes, 29 of them real models: fighters, attack planes, warbirds, airliners and small planes, each with its own cockpit, weapons and flight data
- An endless world made from a word: airports, cities, roads, forests, mountains, sea, weather, night, and regions: desert, snow land, ocean with islands
- 46 missions, dogfights, bombing, anti-air sites that shoot back, craters, planes and buildings that break apart
- B-2 and B-52 with nuclear bombs, F-35B with vertical landing, SR-71 with a spy camera, a plane builder, liveries, a route planner with autopilot
- Mouse, keyboard (every key can be changed) and gamepad; Normal and Arcade; four graphics levels and a pixel mode

## Building

`index.html` is made from `src/` and `vendor/`. With [Node.js](https://nodejs.org) and no packages:

    node build.mjs

`tools/` holds the checks (`node tools/smoke.cjs . menu`, `node tools/figures.cjs . f16`, ...) and the converters for models and textures. `CLAUDE.md` explains the code.

## Credits

- Music: Carefree, Voxel Revolution, Floating Cities, Exhilarate, Movement Proposition, Volatile Reaction by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/)
- Plane models: mgg8 ([airmuseums.co.uk](https://airmuseums.co.uk)), CC0; small planes and airliners by helijah ("SF.260, Cessna 421, SR22, Caravan, ERJ 145"), manilov.ap ("747, PC-12"), sousinho ("Cessna 172"), jeel4554productions ("Extra 330SC"), AirplaneChef ("ATR 72-600"), RBG_illustrations ("Gulfstream G600"), Sketchfab, CC BY 4.0, changed for the game (links in vendor/models/CREDITS.txt)
- Textures: [Poly Haven](https://polyhaven.com), CC0
- Sound effects: [OpenGameArt](https://opengameart.org), CC0
- Fonts: Source Serif 4 and JetBrains Mono, SIL Open Font License
- 3D: [Three.js](https://threejs.org), MIT License

The planes, airlines and air forces shown belong to their owners. This is a hobby project and not connected with any of them.
