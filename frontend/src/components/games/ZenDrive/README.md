# ZenDrive

A coastal driving game at `/games/zendrive`. Rebuilt from scratch in December 2026.

## Layout

- `sim/` is pure and has no graphics: road, terrain, car, handling. Tests run it in Node.
- `gfx/` draws it: `atmosphere` (sky, clouds, reflections), `post` (HDR pipeline), `world`
  (64 m slices), `ground` (materials and headlights), `vegetation`, `carModel`, `cameraRig`.
- `audio/` synthesises every sound, including the engine (an AudioWorklet flat-six).
- `ui/` is React. It talks only to the object `engine.js` returns.

## Handling

`sim/arcade.js` is deliberately not a tyre simulation. The driver controls the car's path and its
slide angle directly; drifting is a mode. Weight belongs in the body and camera, never in the
steering. Tune with numbers: `HANDLING` holds them, and the tests check response time, cornering,
drift speed and clean exits as a keyboard player would feel them.

## Weather and traffic

`sim/weather.js` eases a few numbers (cloud, overcast, fog, rain, wind, wetness) that the sky, road,
sound and tyres all read. Lightning is limited to two soft pulses, five seconds apart. The road
material writes alpha above 1 where it is wet, which asks the image pass for reflections.

`sim/traffic.js` keeps cars in road coordinates and drives them with a following model.
`gfx/trafficModel.js` draws them, one instanced mesh per model, and loads after the game is playable.
Rebuild the cars with `zendrive-tools/assets/build-traffic.mjs`.

## HUD

One strip of the real road (`ui/hudRoad.js`), drawn from eased values in `ui/hudModel.js`. The speed
is the only permanent text: revs are the glowing edges, gears the kerb stones, braking the stop line,
cruise the bracket, overlooks the sun, and the car shows its true position and slide. Before adding a
label, find a way to show it. Clock, distance and controls live on the pause screen.

## Rules worth keeping

- The world is a pure function of seed and position. Never store generated state.
- Render space is world space minus a multiple of 1024 m, so texture periods must divide 1024.
- GLSL leaves `smoothstep(a, b, x)` undefined for a > b. `SAFE_STEP` in `shared.js` redefines it.
- Car materials write alpha 0. The motion-blur pass uses that to keep the car sharp.
- The sea is always on the right. Lateral offset is positive toward it.

## Work on it

`npm run dev`, then `/zendrive-dev.html?s=3000&h=22&auto=90&cam=cockpit` for a scene without
the interface: `s` distance, `h` hour, `auto` autopilot km/h, `cam`, `shot`, `seed`, `curves`, `q`.
`npm test` runs the simulation tests. Art is built by the scripts in `/zendrive-tools/assets`.

## Credits

Car: "Car Concept" (Khronos glTF Sample Assets, CC BY 4.0, after Unity Fan's CC0 model), logos
removed and simplified. Textures: Poly Haven, CC0. Trees: ez-tree, MIT. Type: Overpass, OFL.
Traffic: Daniel Zhabotinsky (Sketchfab), CC BY 4.0, simplified and stripped of badges: Sialia SW '68,
Conquer '89, Fairheaven LT '80, LCT 3000 '95, Urban '10, Kiri '10, Bokaroo '67, Miner W4 '70, Lasley '67.
