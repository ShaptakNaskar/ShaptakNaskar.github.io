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

## Garage

`sim/vehicles.js` is the whole definition of a car: handling overrides, size, seat, sound. Handling
starts from `HANDLING` in `sim/arcade.js`. `gfx/garageModel.js` draws every car except the Halcyon and
loads it on first visit. Rebuild models with `zendrive-tools/assets/build-garage.mjs`. The showroom
bars come from the same numbers the car drives with.

## Weather and traffic

`sim/weather.js` eases a few numbers (cloud, overcast, fog, rain, wind, wetness) that the sky, road,
sound and tyres all read. Lightning is limited to two soft pulses, five seconds apart. The road
material writes alpha above 1 where it is wet, which asks the image pass for reflections.

`sim/traffic.js` keeps cars in road coordinates and drives them with a following model.
`gfx/trafficModel.js` draws them, one instanced mesh per model, and loads after the game is playable.
Rebuild the cars with `zendrive-tools/assets/build-traffic.mjs`.

## HUD

Two styles, chosen in Settings. Both read the eased values in `ui/hudModel.js`.

The road strip (`ui/hudRoad.js`, the default) shows revs as glowing edges, gears as kerb stones, braking
as the stop line and cruise as a bracket. Beside it are two numbers that stay on: road distance to the
next overlook, because that is where the drive is going, and distance driven. The overlook's sign also
appears on the strip once it is within 340 m, where it really stands.

The analogue dash: `ui/dashModel.js` holds the scales and needles and is pure; `ui/dashes.js` holds one
face per car. To add a car, give it an entry in `CLUSTERS` and in `FACES`. Faces are painted once for day
and once for night and cached, so a frame only draws needles and readings. Every car has one.
They start from the dash modelled inside the car where there is one; the MV6 and the bus have none and the
Lasley's faces are blank, so those are drawn from the period. An amber marker on the scale shows a held speed.

Nothing in the HUD may cover the car or the road. The CSS widths come from how far the car swings right on
a hard bend: 30 vh from the centre.

## Overlooks

`terrain.viewpoint(n)` tries nine places around each planned stop and keeps the best view: mostly sea,
framed by headlands, close to the edge. `sim/overlooks.js` decides what is out there and checks a clear
line down to the waterline. `gfx/overlooks.js` draws the signs, rail, viewer, vane and sight. The vane has
the shape of the thing to find. All six sights appear before any repeats. Nothing is counted or saved.
The viewer must work for someone who has never seen it: it opens wide and facing roughly the right way, says what
to look for, points an arrow at it after two seconds, and closes in once found. Test it as that person, with the
keys and only what is on the screen; aiming straight at the sight proves nothing. Grass near the glass is hidden
by `uClear`, never by the camera's near plane, which would cut holes in the ground.
The stop after next is planned and its props are built in small steps, frame by frame (`prepare` in `sim/overlooks.js`, then in
`gfx/overlooks.js`). Its ground asks where the stop beyond it is, so that one is scouted first. A kit stays with its stop.
While scouting, `pulloff()` returns 0 and sea stacks ignore other stops; otherwise each stop would scout
the next one for ever.

## Gears

`sim/drivetrain.js` is engine, clutch, gears, wheels, in that order: torque curve times ratio, a clutch that
slips at low speed, closed-throttle friction, and a fuel cut at the redline. Bogging, engine braking and the
rev limit all fall out of `push()`, so do not add rules per gear. Specs are in `BOXES` in `sim/vehicles.js`,
marked real or estimate. `force` and `launch` are tuned so each car keeps its arcade 0-100 and top speed; if a
spec changes, tune them again. Tyres, steering and drifting are untouched by any of this. Every value the car
keeps between steps must start in `createMotion`; a missing one becomes NaN and silently disables a rule.

`sim/boxTest.js` is temporary: `?box=b` drives the older gearbox for a blind comparison by players.

HUD size: about a sixth of the width and a fifth of the height, the middle of seven games measured in
December 2026 (1.8 to 5.2 % of the screen). Draw a new dash for that size; do not scale a big one down.

## The motorcycle

`gfx/bikeModel.js`, built by `zendrive-tools/assets/build-bike.mjs`. `sim/car.js` works out the lean from the
cornering force, so the model and the riding camera share it. The rider came as a standing figure with no
skeleton; the build script gives it bones and weights, and `pose()` places them every frame: hands to the bars
as they turn, boots to the pegs, one boot down at rest, head level and turned to where the road goes. Anything
new that rides should set `bike: true` in `sim/vehicles.js`.

## Music

`audio/radio.js` plays the songs in `public/zendrive/music`, picked by the hour, streamed only once driving. If
three in a row fail, the generated score in `audio.js` takes over; it also plays in the menu, or by choice. To
add a song: a licence that allows redistribution (CC0 or CC BY, not Pixabay's, since this repository is public),
level it with `ffmpeg -af loudnorm=I=-18:TP=-2:LRA=9 -b:a 112k`, list it in `SONGS`, and credit it in Settings.

## Lite, and keeping draw commands down

Detail has four levels (`QUALITY` in `engine.js`). Lite is for old computers without a graphics card and for hot phones:
half a million pixels at most, a smaller canvas, a 1.6 km view, no sharp reflections on land
(`LITE` in `gfx/shared.js` compiles shorter shaders). `suggestQuality` picks the first level from the chip's name.

What Lite does differently, all of it invisible at its size (compare pictures full size after any change; small ones hid smeared bark):
- `gfx/thin.js`: lighter shapes of cars, traffic and bark. The files in `public/zendrive/lod` only list which of the model's own corners
  to join, so they must be rebuilt with `zendrive-tools/assets/build-lods.mjs` whenever a model changes; a file that does not fit is ignored.
  From the seat, in the menu and in photos the full car is shown. `gfx/oneMesh.js` makes the Halcyon one mesh with one material.
- `gfx/easy.js`: no land under deep water, rough land and sea beyond 430 m, and houses, rails, posts and poles as one material. It repeats
  what `dress`, `props` and `metal` do, so change them together.
- `gfx/stack.js`: pictures as layers of one texture, so all trees share a material, and all traffic (on every level).
- Clouds are kept in one picture and painted afresh a sixteenth a frame (`keepClouds`); far trees are cut to their outline.

No shader may be made while driving. `showUnseen` and `shadowCast` in `gfx/ready.js` draw everything once behind the loading screen, and
`createKeeper` stops the renderer from throwing shaders away. A `ShaderMaterial` that can come and go must never be disposed of.

For every level: slices of road are built over about ten frames while driving, then joined in fours (`join` in
`gfx/world.js`), and the parts of a car cast one shadow (`gfx/oneShadow.js`). The picture must not change by it.

## The countries along the road

`createRegions(seed)` in `sim/regions.js` draws the order of cliffs, forest, town, bridge and pass from the seed, stretch by
stretch, and hangs on the road as `road.regions`. The rules are written there (`NEXT`, `LENGTH`, `OVERDUE`, `FAIR_GAP`) and
tested on 400 worlds, along with a guesser that must not be able to learn the order. The old fixed loop of 21 km is still
there as `layout: 'classic'`; only the performance test drives it, so that reports stay comparable.

`road.js` takes its height from the plan, `terrain.js` shapes the land by the same shares, `gfx/dress.js` builds houses,
bridge and walls. Overlooks look for a spot with a view that is not in the woods, on a bridge or at a carnival. Carnivals
stand 9 to 45 km apart, each in a low bay made for it; `terrain.pier` answers for the nearest one, and the next is built one
small step a frame, half way between two. A new drive, or a visit with nothing to continue, picks a new seed.

Snow is a negative second value of the land's `aMask`. Slices of road are built, and later joined in sixes, a step per
frame; keep each step short for slow processors.

## Places, and things that happen

`sim/places.js` says where a place is, how high it stands and what stops a car there; `gfx/places.js` builds it at the same
spots, so change both together. The pier sits where the road is low and near its cliff, between km 3.4 and 5.0. Paving
away from the road counts as paving (`surface.offroad` false). `terrain.top` is what a camera must stay above. Lamps are
points, drawn a second time where the eye would see them in the water. `gfx/fireworks.js` runs shows at random at night;
sounds take distance / 343 seconds (`audio.shell`). The carousel's waltz is written in `audio.js`, so it needs no licence.

Trees and traffic change their level of detail by melting (`MELT` in `gfx/shared.js`): both levels are drawn for a few
metres and share the pixels between them. Traffic steers with `base`, `baseV` and `nose`; never set a car's place at once.

## Recorded engines

A car whose `engine.recording` is set plays loops of a real engine (`public/zendrive/engines/<name>.flac` and `.json`)
through the same worklet as the synthesised one. The loops are held at exact revs and locked to the firing beat, and the
player jumps at random between joints worked out beforehand; a plain loop is heard as a thump every second. Below and
above the recorded revs the synthesised engine blends in, matched in loudness to within about 1 dB. FLAC, because its
length is exact in every browser. The scripts and the original recordings are not in the repository: they are in
`~/Music/zendrive-engines/workshop` (`export.py` writes the two files). Always credit the recording in Settings.

## Performance

`perf.js`. Settings, Picture: a frame rate, or everything (F3 steps through them). The quick test
drives the same road on Lite, Low, Medium and High, at 90 and at 230 km/h, then a set of short runs on Medium with one
thing changed in each (instruments hidden, canvas size, pixels, shadows), then a night storm, then switches one thing off at a
time. The heat test times the same work at the start of eight equal laps: pages cannot read a temperature, but a hot
chip takes longer. Both use the fixed settings in `BENCH`, never the player's, and put the player's back afterwards;
add any new setting that affects speed to `BENCH`. They end with a report to copy; nothing is sent.
Three things make its numbers trustworthy, each found the hard way: it reads an internal image back to know when the
graphics chip is done, it draws every frame several times so the chip cannot idle at a low speed, and it compares each
effect only with its neighbours in time. "Nothing" is a control: if that line is not near zero, do not believe the rest.

The Lite test (`lite`, three minutes) is for weak computers: Lite in four heavy scenes, first driven whole and with a quarter
of the pixels, then standing still with one thing off at a time. "Scripts asking for it" is the page's own share of a frame; the
rest is the graphics chip, its driver and the browser. Hiding a thing shows what was behind it, so read the savings as net.

Automatic resolution is `governor.js`: whole seconds, not frames, decide; down below 57 fps, up a step after 20 good
seconds, and twice as patient each time a step up fails. It gives the pixels back when
fewer of them do not help: a busy processor, or a screen held at 30 by Low Power Mode. It is off during tests, except in the run called "Automatic".

The canvas may only be resized just before drawing (`resize` asks, `applySize` does it): setting its size wipes it.

## Phones

The speed goes in the top left corner: top centre is where the road ahead and oncoming cars are. Upright, one band
at the top and one at the bottom, about 15 % and 21 % of the height on a usual phone; do not stack a third. When
moving anything on screen, check the oncoming lane as well as your own.

Any touch switches to touch controls. `tilt.js` turns the motion sensor into steering: it measures how far the
right edge of the screen dips, so it works upright, laid back and in any rotation, and whatever pose the phone
is in when tilt starts counts as straight ahead. iPhones grant the sensor only from a tap and forget it between
visits, so Drive asks again. Handhelds such as the ROG Ally have a real sensor: block trusted
`deviceorientation` events when testing with simulated ones.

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
Conquer '89, Fairheaven LT '80, LCT 3000 '95, Urban '10, Kiri '10, Bokaroo '67, Miner W4 '70, Lasley '67. Garage, same artist and licence: Tiara GT '83 Tuned, Phoenix 455 '71,
Saba V12 '95, Lasley '67, Bokaroo '67, Placeholder MV6 '83. Town Bus: "Generic Town Bus" by own.guest, CC BY 4.0.
Sights, CC BY 4.0, simplified: "Humpback Whale (Swimming)" by Connlan_Immure, "Sailboat" by JinnMx, "Hot Air
Balloon" by cddtreborn, "Fishing Boat" by masterjack20 (repainted), "shipwreck low poly" by compost the second,
"Biplane" by naticelliers, "Classic Park Bench" by Berk Gedik. Dash lettering: Jost, Michroma, Barlow, OFL. Billboard lettering: Anton, Alfa Slab One and Lobster, OFL, cut down to the letters used.
Scrambler: "Motorcycle - Custom Bike" by kreems, badge removed. Rider: "Wayne Thief" by savounited, given a
skeleton, gloves and a helmet, jacket print removed. Both CC BY 4.0. More dash lettering, OFL: Chakra Petch,
Josefin Sans, Oswald, Saira, B612.
Songs: Kevin MacLeod (incompetech.com), CC BY 4.0, http://creativecommons.org/licenses/by/4.0/ : "Chill Wave",
"Newer Wave", "I Feel You", "Cold Funk", "Dream Culture", "Space 1990-B", "Night in Venice", "Ethernight Club".
Levelled and compressed.
Engines (all first-party CC0 or CC BY 3.0/4.0, cut into cycle-aligned loops and levelled):
- Tiara GT: "2002-Honda-F20C.ogg" by Tyler Riddle (Wikimedia Commons, CC BY 3.0).
- Saba V12: Lamborghini Murciélago LP640 V12 preset generated with engine-sound-synth by RawCommit (github.com/rawcommit-dev/engine-sound-synth, MIT).
- Halcyon: jerry.berumen (freesound.org/s/772802/), ikbenraar (freesound.org/s/415276/) — CC BY 4.0.
- Phoenix 455: Ford Mustang GT (5.0 Coyote V8) preset generated with engine-sound-synth by RawCommit (github.com/rawcommit-dev/engine-sound-synth, MIT).
- MV6 Rallye: SkyernAklea (freesound.org/s/623436/) — CC BY 4.0.
- Bokaroo: deleted_user_1995570 (freesound.org/s/234902/), jodybruchon (freesound.org/s/519577/) — CC0 1.0.
- Lasley: lovretta (freesound.org/s/141240/) — CC0 1.0.
- Scrambler 19: valeriocn (freesound.org/s/869327/), demodave (freesound.org/s/502690/), martian (freesound.org/s/148868/) — CC0 1.0.
- Town Bus: "WWS CityBusMANSG220engine.ogg" by Work With Sounds / Technical Museum of Slovenia (Wikimedia Commons, CC BY 4.0).

## Taking up a drive again

Passing an overlook, either way, notes it with the trip as it stood there (`game.mark`). That is saved in `zendrive_drive`,
and the next visit opens with the car parked at that overlook and the trip wound back to it. The hour is the latest one. The
lifetime distance is never wound back. Only offered for the same seed and curves; a performance test never writes it.

## The landscape test

Settings has a two-minute test that drives all five landscapes by day and night on the player's own level. Read
"a finished frame" first: the frame rate stops at the screen's own rate and hides which place is heavy.

## At an overlook

`game.midway` means the main menu is open in the middle of a drive: G (D-pad left, or Garage on a phone) when parked, or
"Back to the last overlook" from the pause screen. Trip, distance and hour carry on; only New drive resets them.
Places are never named on screen. `NAMES` in `sim/regions.js` is for the performance report.

## Places beside the road

`sim/sites.js` decides what stands where, from the seed: something new at most every 830 m, a kind not again for 6 km if the
landscape has others left, a big one (filling station, harbour, drive-in, lodge, sawmill) not for 18 km. It also levels the
ground (`level`, a wide bank into the hill), says what is gravel, and keeps trees, houses, posts and rails away. A site fits
between two telegraph poles. `gfx/sites.js` holds a template per kind; each builds from its own seed in local measure and
becomes part of the mesh of its slice of road, so it costs no draw commands. What moves (turbine blades, the film, fire,
smoke) is instanced and animated in its shader.

To add a kind: a line in `KINDS`, a function of the same name in `BUILD`. The tests then drive into it by themselves.
`layout: 'bare'` gives the same world without places, to measure what they cost.

## Forks and tunnels

A world is a seed and its `turns` (0 stay, 1 through the tunnel, one per fork). `createRoad({ seed, turns })` gives a whole
road; two roads that differ in the last turn are the same to the centimetre until that split. Forks come every 6 to 10 km,
on calm, level cliffs (`FORK` in `sim/regions.js` has the distances). Where the main road stays, `terrain.spur(s)` is the
other road as far as its tunnel, and the land is shaped for both.

`sim/tunnel.js`: in the middle of the tunnel the car moves into a straight that never ends (`createShaft`). There the old
land is taken down, then the new one put up in small steps (`raise` in `engine.js`), as long as it takes. When it is ready
the car is moved back into the real straight, from whose middle neither end can be seen, and render space moves along with
it, so nothing changes on screen (`origin.phase` keeps textures in step). Whichever way the car faces is the way that is
built, so turning round works too. If loading fails or takes 90 s, the car comes out on the old road.

Two traps: whatever stands on the hill is no obstacle under it, and nothing may search the road for a position that is not
a number.

`sim/adverts.js` holds every advert beside the road and what the drones say; a sponsor is one line there. `sim/boards.js`
decides where a board can stand and be read for two seconds at 100 km/h, `gfx/boards.js` draws them, `gfx/boardArt.js` has
the pictures. All lettering shares one two-channel picture; the colours come with each board.

`gfx/signs.js` draws the signs from flat shapes: a picture of the landscape each way leads to, found by asking the road plan
behind the tunnel. Adding a landscape means adding a picture to `PICTURE`. Adding 4 to a vertex colour's red makes a sign face,
which its own lamps light after dark (`gfx/dress.js`).

`sim/turning.js` is the traffic of the side road. While the player is on the main road, cars leave it (right forks) or come out
and join (left forks), stopping for a gap; after 3 s someone lets them in. When the player turns off, this traffic goes through
the tunnel with them and becomes the traffic of the new country. `game.nearby` lists every car around the player on either road.

The echo in `audio/audio.js` follows `game.deep` and is only connected near a tunnel, since it costs processor time even in silence.

## The countryside

`sim/fields.js` knows what is where: `plot(s, d)` is the field at a spot (its crop, bounds and borders), `villages` the villages,
`layout(v)` everything in one of them. `gfx/farmland.js` builds hedges, crops and animals near the road, `gfx/village.js` the
buildings, and `gfx/world.js` paints the crops onto the ground (`aField`: colour, and in alpha how much of it is field and
furrow). A new crop goes into `CROPS`, a new building into `BUILD`. Forks are shelved: only `layout: 'forks'` has them.

## Bridges

`sim/bridges.js` holds the six kinds (length, height) and deals them out; a stretch of type `bridge` in the plan has its `kind`.
`gfx/bridges.js` builds all but the hanging one, which is in `gfx/dress.js`. Steelwork over the road goes into the `open` mesh,
which throws no shadow. The viaduct's railway lies `TRACK.d` metres beside the road, from tunnel to tunnel. With the dev server,
`/games/zendrive?bridge=viaduct` starts a drive just before one (or `hanging`, `arch`, `truss`, `causeway`, `covered`).

## Surprises

`sim/moments.js` decides when and where one happens and moves everything in it (`parts`); `gfx/moments.js` draws the parts, and
`audio/audio.js` (`surprises`, `moment`) makes the sounds. A new one needs an entry in `MOMENTS` (how often, where it fits), a
builder in `build`, and a shape in `SHAPES` for any new part. The rules at the top of the file are checked by the tests. While
animals cross, `moments.block()` stops the traffic. With the dev server, `/games/zendrive?surprise=whale` starts a drive where
that one comes (any key of `MOMENTS`).
