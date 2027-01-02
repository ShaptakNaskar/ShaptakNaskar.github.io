# ZenDrive rebuild (from 2026-12-25)

The game was rebuilt from scratch on branch `zendrive-premium`. See
`frontend/src/components/games/ZenDrive/README.md`. Everything below the line is the log of the
original prototype, kept for history. An untouched copy of its last version is in
`~/Projects/zendrive-legacy`.

- Gate 1, released 2026-12-25: coast, one car, any hour, free drive, photo mode.
- Gate 2, in progress.
  - Done: 9 vehicles, one of them a motorcycle with a rider, weather, traffic, garage, overlooks with a coin viewer, gearboxes, a dash for every car,
    phone buttons for reset and cruise, tilt steering, a radio with eight songs.
  - Not started: Night City and other landscapes, races and leaderboard, journal, key bindings.
  - To check: whether the odometer is shared with the rest of the site.
- Gate 3: sweep every combination.

**Paused 2026-12-25.** Everything up to and including the radio is live. Start again with item 1 below.
Waiting on: the friend with the iPhone (does Detail: Low help, does it stutter at once or after minutes), tilt
steering on a real iPhone, the blind gearbox test (`?box=a` is new, `?box=b` is old), and which songs do not fit.

Asked for by players (2026-12-25), deferred, suggested order:

**2026-12-27, live** (with the five landscapes): mist rebuilt (covers the sky too, drifts in banks, lights glow in it);
solid sea wall and pass stones; light under the town's street lamps; the filler sea now reaches inland, which had cut the
horizon on the pass; Continue / New drive on the menu; Landscape test in Settings.
Deepwood speed, High, uncapped at 1920x936 on the Ally at night: 85 fps before, 108 after; the others 110 to 131 before,
143 to 157 after. What did it: 2 edge samples instead of 4. What did NOT help, so do not try again: drawing trees nearest
first, and drawing leaves in two passes. Next lever if needed: a 1024 shadow map (0.9 ms in the woods, softer shadows).

**THE VISION: an unpredictable world you steer through** ("yes, keep the vision in the plan too", 2026-12-27).
This replaces the fixed order of landscapes in item 0. The player drives each step before the next; no push until told.
The player's own words: "in games such as minecraft there lives templates, that a village would look like this, a ravine
like this [...] a game i play slow roads, also have these features. our poi's have names, remove them first. second,
randomise the placement, like ik rn that first comes carnival then deepwood, then the town, then the mountain and then it
repeats. so we need not predictibility but randomess + a few more POI's. ANd tbh according to our plans, we was planning on
adding night city and stuff. In temple run wizard of oz, when there was a location change we can go another direction to go
to the new location, or go the opposite to stay. [...] our biomes will be interconnected randomly, on rng it will show Left
for biome 2, after a while right for biome 3 [...] when in overlook add an option to change car bla bla withut going to
escape menu to do that. and when clicking on go back to overlook, it will not reset the game, it will take back to the last
overlook we passed".
- STEP 1 (done and live 2026-12-27). No place names anywhere (pop-up, Continue, test labels: plain words). At an overlook: change car, paint, weather
  and time on the spot, trip kept. "Back to overlook" goes to the last one passed (the first if none), trip, distance and
  time carry on; only New drive resets.
- STEP 2a (done and live 2026-12-27): random order, several carnivals, a new world per
  drive. 1,000 worlds x 100 km break no rule; a guesser knowing the last three beats one knowing only the current by 3 points
  (100 % on the old loop). 
- STEP 2b (done and live 2026-12-27): harbour, drive-in, lodge, sawmill, filling
  station, and thirteen small kinds; never more than 830 m between two. The player on the first harbour: "smoothen the
  cliffs and ground, so it looks natural": done, for all of them. Cost at 6x slowdown, three rounds in two worlds: usual frame Lite +3 and +6 %, Low +1 and -4 %, Medium +3 and -1 %;
  slowest 5 % within 4 % everywhere. Medium's peak was really 262 draws (an earlier 245 missed the worst spots); now 221 at
  most: far overlook furniture and needless car shadows are skipped, and the Halcyon's four wheels are one mesh per
  material. Tools: `peak.mjs`, `cost3.mjs`. Left over from item 0: chance moments.
- STEP 2. Seeded random order of biomes with rules: never the same twice in a row, varied lengths, only joins that make
  sense, none missing for too long. POIs are templates with variable parts, placed at random in biomes that suit them; the
  carnival is one of them and not always first. New: harbour, drive-in cinema, mountain lodge, sawmill, petrol station.
  Something new at least every 900 m. Same seed, same world. Old Continue saves load safely. (Item 0's chance moments stay.)
- STEP 3a (done and live 2026-12-27): one plain fork every 6 to 10 km. The player's own
  idea: "go into a tunnel [...] until the next part is loaded, cant we just stay on the forked road, driving infinitely
  [...] and as soon as the game loads, the infinite road will end". Robot: 800 runs (200 forks, both ways, 100 and 230 km/h),
  0 failures. 68 trips with a slow loader: the picture changes no more at the exchange than between ordinary frames. 4,569
  worlds after a turn: none hangs. Still plain: sign, no tunnel sound, no traffic on the side road, forks only on cliffs.
  Friends' blind test still to do. Tools: workshop `forkbot.mjs`, `swaps.mjs`, `tripcost.mjs`, `turnhang.mjs`.
- STEP 3b (done and live 2026-12-27; the player: "its perfect"): the tunnel answers the car (echo, a low hum,
  sea, birds and rain fall away); picture signs, no words: two boards 420 m before the split and a gantry 100 m before it,
  one picture per landscape, lit at night; traffic turns off into the tunnel, comes out of it, waits for a gap and is let in,
  and goes through the endless part with the player. Also fixed: ordinary cars could drive through each other when one
  arrived fast behind a slow one. A left fork crosses the oncoming lane, so look before you turn: the robot, which does not,
  was hit once. Not checked by ear, nor on a phone. Tools: workshop `merge.mjs`, `trip4.mjs`, `signs.mjs`, `echo.mjs`.
- STEP 3. Forks, grey boxes first. A picture sign shows left and right: one side a new biome, the other stays. Random sides,
  irregular distances. Sign readable 4 s ahead at 230 km/h. Doing nothing or cruise stays safely on the staying road.
  Traffic copes. Say first how two roads exist at once (today: one road, sea always on one side) and what it costs; if a true
  fork cannot meet the budgets, show the measured limit and the nearest thing. Never fake it quietly.
- STEP 4. Night City: SHELVED by the player on 2026-12-27, together with the forks ("Shelve the fork and night city. keep the
  cliffs [...] MAKE THIS MORE VARIED"). All of it is on the local branch `night-city`. Known fault there: at the edge
  of the skyway a car rolls up to 82 degrees, its outer wheels feel the ground far below (the player's "crumpled car" picture). Forks and tunnels still work in code, under
  `layout: 'forks'`; ordinary worlds have none.
- PAUSED 2026-12-27 by the player, with 5.1 to 5.3 live. NEXT: 5.4, the other 25 surprises and, more important for the 61 %
  repeats, many more kinds of roadside places (what returns most: chapel, mast, turbines, tank, camp, farm). Open questions to the
  player: is one surprise every three minutes right, which feel weak, do the sounds work? Then the robot over 1,000 worlds and the
  friends' 30-minute test. Night City waits on the local branch `night-city`, which is on this computer only.
- STEP 5. A COAST THAT HARDLY REPEATS. Asked for: repeats under 7 % in 50 km (was 70 %), countryside with villages, a bridge after
  a good stretch (6 kinds), 40 surprises (was 0; a train that races you, birds, balloon launch, broken-down car, sheep...), plain
  cliffs under 25 % (was 48 %), nothing new for 900 m at most. Another colour or size is still a repeat. The player drives each step.
  Proof at the end: robot over 1,000 worlds x 100 km; every surprise forced 20 times at 100 and 230 km/h; three friends, 30 minutes.
  - 5.1 (done and live 2026-12-27): countryside 4 to 7.6 km at a time, 13 crops, hedges, walls,
    animals; villages from 7 centres, 7 churches, 8 centrepieces, 5 walls, 4 roofs, none twice in a world; six new country places.
    Now: repeats 63 % (middle of 60 worlds), plain cliffs 15 %, longest empty stretch 0.9 km in the middle world, 1.6 km in the worst.
    A frame costs no more than the cliffs. What still repeats: chapel, turbines, mast, camp, bridge.
  - 5.2 (done and live 2026-12-27): six kinds of bridge, dealt like cards: hanging, stone
    arch, steel truss, causeway through the sea, covered wooden, viaduct with a railway and its two tunnels (no train yet: 5.3).
    About 14 km of road between two. Sea now also inland of a bridge (it was bare seabed, on the live site too). The truss's
    steel throws no shadow: its bars made the road flash (47 %, now 15 %). Repeats 61 % (middle of 60 worlds, worst 65 %).
    Longest empty stretch 0.8 km in the middle world, 1.2 km in the worst. Quick way in: `?bridge=arch`, then Drive.
  - 5.3 (done and live 2026-12-27): 15 surprises: the train that races you over every
    viaduct, birds, balloon launch, broken-down car, sheep, deer, crop duster, whale, dolphins, wedding, ship in the fog, shooting
    stars, lanterns, air display, kites. About one every three minutes (7 to 12 in 30 minutes), quiet gaps of 0 to 9 minutes.
    Forced 20 times each at 100 and 230 km/h, 600 runs a round: first 67 failures, then 26, then 14, at last none (logs
    `workshop/surprises-*.txt`). The robot was made stricter twice on the way: first hills, then cliff edges and walls hide
    things. With traffic the animals at first hardly crossed at all; now at 100 km/h all deer and half the flock do; sheep in
    busy traffic at 230 mostly wait. Nothing is on the tarmac nearer than the slowest vehicle needs to stop, plus a second.
    Sounds were never checked by ear.
  - 5.4a (done and live 2026-12-28): 59 new kinds of roadside places, 83 in all (`gfx/moreSites.js`, table in `sim/sites.js`),
    all built in code, no download. Whatever has not been seen yet comes first, and of that what fits nowhere else. Repeats in 50 km
    61 % -> 2 % (middle of 60 worlds, worst 14 %). Same frame time and draw commands. All 83 driven into (`allsites.mjs`), pictures
    `workshop/places-*.jpg`. Nobody has driven past them yet; the longest empty stretch is unchanged (0.8 km, worst 1.2).
  - 5.4b (built 2026-12-28, committed, not pushed yet): the other 25 surprises, 40 in all (`sim/moreMoments.js`, `gfx/moreMoments.js`): yachts,
    water-skier, tall ship, submarine, trawler, kite surfers; geese, paragliders, airship, parachutes, helicopter with a piano, banner,
    starlings (dusk), drones (night), a visitor (night, rare); horses, marathon, band, skiers, avalanche, bears, bale, beacons (night),
    dust devil, film crew. None crosses the road. Rule added: whatever is big is refused where it would appear in plain sight.
    Robot, 20 times each at 100 and 230 km/h: all but the tall ship clean (one spot where it is hardly seen). Lesson: "in view" for the
    robot is not "worth seeing": look at pictures (`see25.mjs`, `avseq.mjs`). In play: `?surprise=<name>`. Sounds never heard by anyone.
    40 drives of 30 minutes in the computer (`rate.mjs`): 8 to 12 surprises, middle 11, none twice in a middle drive, longest wait 5.6 min.
  - NEXT: the robot over 1,000 worlds and the friends' 30-minute test.
  Tools: workshop `variety.mjs`, `farm.mjs`, `vdrive.mjs`, `fcost.mjs`.
- MUST NOT CHANGE: tarmac handling bit-identical, no camera shake, 240 draws on Medium, phones and Lite within 10 % of
  2026-12-27's frame time, 8 MB extra download at most and only when needed, free licences only.
- PROOF: 1,000 seeds x 100 km without a rule broken or a gap over 900 m; a predictor knowing the last three biomes beats the
  best guess the rules allow by at most 5 points (and scores about 100 % on the old loop); a robot takes 200 forks both ways
  at 100 and 230 km/h, really driving from a fresh load; 50 returns to an overlook with car changes lose no trip; the
  landscape test per biome plus a fork, with the player's game closed; three friends, told nothing, drive 15 minutes: each
  takes a fork on purpose and none can say what comes next. Show every failure.

0. **A living coast** (asked for 2026-12-26, "go" given; each step is driven by the player before the next):
   something new every 30 s at 100 km/h (gap at most 900 m) over 60 km, nothing repeated within 20 km.
   The player's own words: "this map feels empty. like its the same road same stuff there is no variability, no poi [...]
   i was thinking about some distant island, a carnival happening, some fireworks, some other typa think that makes
   this map come alive [...] i wanted a little bit of realism. like the car as soon as i begin offroading. it slows
   down immediately, like the car is very static. it needs a little bit of pzazz".
   What was agreed ("go", 2026-12-26), in full:
   - MAP. Five stretches that look different at a glance: cliffs, deep forest, a beach town, a long bridge, a high
     mountain pass (the road climbs to 150 m or more, not 45). Six places to drive INTO. First a carnival on a pier: a
     turning Ferris wheel, lights, music that gets louder as you come close, people; its glow seen from 3 km at night.
     An island on the horizon with a lighthouse, really reachable by a causeway. Things that HAPPEN: fireworks over
     the pier at night, reflected in the sea and lighting the car, the bang arriving late as in life; at least eight
     smaller moments (a train alongside, birds taking off, a balloon launch, a broken-down car, a village market...),
     not on a fixed loop: two drives must never feel the same.
   - CAR. No on/off grass switch: grass, gravel, sand and mud each with their own grip and drag, wheel by wheel.
     Leaving the road at 180 never slows harder than half the brakes. The body lives. Heavy cars wallow, the Lasley
     skips, the Bokaroo and MV6 love it.
   - MUST NOT BREAK. Tarmac handling exactly as it is for all nine vehicles. No camera shake. Phones and Lite within
     10 % of today's frame time, 240 draw commands on Medium, 8 MB more at most, loaded only when needed. Free
     licences, credited. All tests pass.
   - PROOF. A robot drives 60 km and lists every place, moment and the longest gap; fails over 900 m or on a repeat
     within 20 km. Pictures every 2 km: two stretches that could be mistaken for each other are a failure. If a phone
     cannot take it, show the measured limit and cut the least noticeable thing first; never shrink the plan quietly.
   - Raised while driving step 1 (2026-12-26): detailed trees and cars popped in instead of blending, and oncoming
     traffic snapped back to its lane. Both to be fixed before step 2.
   Step 1, done, driven and followed by "go": off-road feel. `sim/ground.js` gives each wheel its own soil; the
   body rides on `pose.jolt*`, which the camera must never read. Tarmac proved identical to the last bit
   (`rec.mjs` and `before.json` in `~/Music/zendrive-engines/workshop`). Anything paved away from the road (pier,
   causeway) counts as paved when `surface.offroad` is false.
   The player drove it and asked for step 2. Pop-in and snapping traffic are fixed (one tree: 18 to 22 times the usual
   change at the switch, now 1.5 to 2.2; worst turn in one frame 21.5 degrees, now 0.6).
   Step 2, built, driven and approved ("it is perfect", 2026-12-27): the pier, causeway, island and fireworks, 1.7 to 2.3 km from the start.
   Still thin: the people are simple and stand about, nothing on the pier can be ridden, the island is bare.
   Step 2 as planned: a carnival on a pier to drive into, with a wheel, music and people; fireworks at night, with late bangs and
   reflections; an island with a lighthouse, reached by a causeway.
   Step 3, first half built 2026-12-27, waiting for the player's verdict: the five stretches, from km 7.4 to 23, with
   names shown on arrival. Still to do: places 2 to 6 to drive into (ideas: a harbour in the town, a drive-in cinema, a
   mountain lodge at the top of the pass, a sawmill in the woods, a fuel stop), the chance moments, and the 900 m robot.
   Step 3 as planned: five stretches that look different (cliffs, deep forest, beach town, long bridge, mountain pass to 150 m),
   six places to drive into in all, and at least eight chance moments.
   Budget: phones and Lite within 10 % of today's frame time, 240 draw commands on Medium, 8 MB more to download,
   loaded when needed; free licences, credited; no camera shake. A robot drives 60 km to prove the gaps.
1. iPhone frame drops. Get a report from the phone first: Settings, Picture, Run a performance test, Copy. On the
   ROG Ally half of every frame is simply the number of pixels, so resolution is the first suspect. Also look at the
   fine cross-hatch over dark areas seen on a real iPhone (2026-12-25); its cause is not known.
   Before that: iPhone 15 Pro Max drops frames. Not measured on a real iPhone. Ask whether Detail: Low helps, and whether it
   starts at once or after a few minutes (heat). Phones start on Medium at up to 2.2 million pixels.
   **First real report** (2026-12-25, iPhone with a 390 x 844 screen, Saba, Medium, drawing 663 x 1355):
   - Steady 55 fps by day and in a night storm, no frame over 23 ms. Too slow by a little all the time, not in jerks.
   - Graphics time per frame 12.0 ms when the trials began, 20.3 ms when they ended; 16.7 is the limit. Heat, most likely.
   - Scripts are not the problem: about 2 ms in all.
   - A quarter of the pixels saves 40 %. MSAA about 15 %, land about 13 %, everything else 5 % or less. The control
     line read 21 %, so only resolution and the start-to-end drift are solid; run it again before trusting the rest.
   - Automatic resolution was switched off by the player, so this says nothing about whether it works. It does wait
     for frames over 18.4 ms, though, and these averaged 18.1; check that it would react.
   - Nine dips of 37 to 95 ms in the first 26 seconds, then none noted: probably shaders and models arriving.
   Do, in this order: make the automatic resolution act on a steady 55 fps, and recover; drop MSAA on phones, since
   FXAA already runs; find the half of the frame that does not depend on pixels; load everything before Drive.
   - The player feels stutters at high speed. The first test only drove at 90 km/h. Suspects: building road, trees
     and grass, which happens far more often at speed.
   That was report 1; its test took the player's own settings and its "logic" dips at 102 s are not real. Report 2
   (quick, 2 to 3 minutes) fixes the settings and covers Low, Medium and High at 90 and 230 km/h, straight and
   through bends (the car is carried along its lane, so it does not test drifting or crashing); the heat test (5
   minutes) times the same work every lap, since no browser gives a temperature. **Get both from the phone first.**
   **Second reports** (2026-12-25, two iPhones, 390 and 402 wide; both all Halcyon, fixed settings):
   - fps at 90 / 230 / 230 in bends. Phone A: Low 56 / 54 / 57, Medium 54 / 51 / 49, High 31 / 32 / 22, then Medium in
     a storm 21. Phone B: Low 60 / 54 / 57, Medium 36 / 38 / 38, High 27 / 25 / 26, Medium in a storm 30.
   - Heat test (B): the same work took 6.4 ms at first, 11.7 a lap later, about 14 from lap 3 on. Lap fps 36, then 32.
   - Runs go Low, Medium, High, so later ones are also hotter; do not read the gaps as detail alone.
   - No stutter had new road, shaders or textures with it, slow or fast. Speed itself costs 0 to 6 fps. So the
     stutters look like an overloaded, hot graphics chip, not loading. The suspicion above was wrong.
   - A quarter of the pixels saves about 40 %, land 14 to 23 %, MSAA 10 to 12 %, the rest little. Control 0 to 2 %.
   - "played" and "stutters while playing" in B's second report are really the heat test before it. Fixed in report 3.
   **Android** (2026-12-25, Adreno 660, 496 x 960 screen, frame times in steps of 8.3 ms so 120 Hz; heat test, Medium,
   845 x 1632, old version, battery 21 %): 50 fps on lap 1, 32 to 34 on laps 6 to 8. Same work 22 ms, then 55.
   - Unlike the iPhones, scripts matter: draw took 8.9 ms on lap 1 and about 19 on laps 6 to 8 (iPhones 1 to 6). About
     340 draw calls; fewer calls is the thing to try. New road came with some hitches of 58 to 99 ms.
   - Its count of 80 stutters was the list's limit, not a total. Report 3 counts them all.
   - Phones with a 120 Hz screen are now held to 60 (`tooSoon` in `governor.js`).
   **Android, report 3** (battery 6 %, so it may have been slowed by the phone): Low 60 / 57 / 57, Medium 46 / 41 / 42,
   High 34 / 33 / 34, storm 31, Medium again 43, Automatic 40 at scale 0.50 (but on another stretch of road).
   - A quarter of the pixels bought nothing in fps once hot: the processor is a limit there. Draw calls next: of about
     260 to 380, the land and road pieces are 90 to 190, the car 77 (33 of them for its shadow), traffic 38.
   - Its "saved by switching off" list is worthless: traffic pulled up behind the parked car during the trials (the
     player saw it). Reports 1 to 3 all have this risk, also those of the iPhones; their control lines were near zero.
     Report 4 freezes traffic, repeats it exactly, and says if the picture changed.
   - The governor now gives the pixels back when far fewer of them bring less than 8 %.
   Done since: `governor.js` (reacts under 57 fps, recovers, floor 0.5 on phones), no MSAA on phones, report 3 with
   "Medium, again" and "Automatic" at the end. Next suspects: the land shader, then full-size half-float passes.
   **iPhone, report 4, heat** (2026-12-26, 15 Pro Max, Chrome on iOS 27.2, Medium without MSAA): laps 60 59 59 52 58 58 59
   59 fps. Same work 5.7 5.9 5.9 10.1 9.9 10.7 6.5 6.6 ms. Draw script about 2 ms, so the processor is no limit here.
   - The phone was turned sideways during lap 2 and back during lap 6 (1369 x 626 and 731 x 1277), hence "IT CHANGED".
     Turning rebuilds the picture, and those two laps have most of the long stutters (102 and 139 ms worst).
   - The rise to 10 ms and the recovery are not explained: sideways has fewer pixels, and lap 3 was sideways at 5.9.
   - A different phone from the 402 wide one (36 to 32 fps, with MSAA), so not a before and after.
   - To do: have the test notice a turned phone and say so, instead of only "IT CHANGED".
   **iPhone 16e, report 4** (2026-12-26; the 390 wide phone of reports 1 and 2, called phone A there). Picture steady.
   - Heat laps: 54 48 39 29 48 39 46 38 fps. Same work 5.7 5.3 10.6 13.9 5.4 10.2 9.1 10.0 ms: it swings, it does not climb.
   - Quick test five minutes later, already warm, at 90 km/h, report 2 then report 4: Low 56 52, Medium 54 49,
     High 31 42, Medium in a storm 21 41. Same work 20 to 25 ms, now 10 to 12.
   - Medium again 48, Automatic 47 with the scale back at 1.00: no help on this phone either.
   - The puzzle: about 10 ms of graphics work, 3 ms of scripts, yet 20 ms a frame. Low to High doubles the pixels and
     adds only 4 to 5 ms; about 15 ms does not depend on them. The timing stops before the last pass (smoothing and
     sharpening, `screenP`), which always runs at full screen size whatever the scale, and never sees the browser
     laying the HUD over the game. Those two are suspects, not findings. So is iOS lowering the chip's speed.
   - To do first: driving runs with the last pass simplified, with a smaller canvas, and with the HUD hidden; write
     down every step the automatic resolution takes.
   **Done 2026-12-26, not yet tried on a real phone or the work PC:** the Lite level (second goal: some playable rate on
   an i5 of the 5th or 6th generation, 8 GB, no graphics card); joined slices and one car shadow, 289 to 190 and 412 to
   226 draw commands with the same picture; road built in steps. Processor slowed 6 times, 230 km/h, Low: 34 to 45 fps,
   hitches over 40 ms 16 to 1. The cross-hatch was the film grain's patterned noise; it is random now. Report 5 has
   driving runs for what timing cannot see. So of the list below, item 2 and the road half of item 3 are done.
   **The work PC, report 7** (2026-12-28: i5-6400, 8 GB, HD Graphics 530, 1366x768, Chrome on Windows), fps at 90 and 230 km/h:
   Lite 58 56, Low 30 46 (the 30 has a 5 s freeze in it), Medium 29 29, High 23 23. Places on Lite, day and night: cliffs 54 52,
   forest 48 45, town 56 53, bridge 52 50, pass 59 57. A finished frame on Lite: 15.5 ms (pass) to 21.8 (forest); 16.7 is needed.
   - The graphics are the limit, not the processor: scripts take 4 to 5 ms. On Medium a quarter of the pixels saves 54 %.
   - Nearly every late frame is one missed screen refresh (34 ms), not a hitch. New road and shaders are hardly to blame.
   - Automatic resolution was off for these runs, and the player had not driven yet. Expected, not measured: 0.8 on Lite holds 60.
   - Suspect, not a finding: switching quality compiles shaders again, slow on Direct3D: 4951 ms once, 234 ms of drawing once.
   - The test drives the old loop: countryside, villages, new bridges and surprises are not in it. To do in 5.4: put them in,
     bring the forest on Lite under 16 ms, and find the 5 s freeze.

### Friends' eight complaints (2026-12-28, in progress, NOT pushed)
Order agreed: car physics first, the player drives it, only then the rest.
The player wants ALL eight added (said 2026-12-28). What the friends said, and where each stands:

| # | Feedback | Status |
|---|---|---|
| 1 | "when my speed goes low for that gear, it should switch like an automatic, your game is switching it like a sequential" | built, player happy |
| 2 | Most surprises and places are on one side of the road; "there are plenty good spots" on the other for POIs too. Goal: 45-55 % each side, with real sea-side spots (cliff tops, piers, beaches, lay-bys), repeats under 7 % | built, waiting for the player to look: places 50/50 over 1,000 worlds (each world 47-53 %), surprises 46 % sea side |
| 3 | Analogue dials are cool but "too analogue", make the game look old; "research how stuff used to look in that era, keep the modern hud". Goal: real dashboards of each era incl. early digital, show references and 3 directions BEFORE building | TO DO |
| 4 | "Why is braking with handbrake so slow than normal brake" | built, player happy |
| 5 | Mountains: at the peak the car "goes insane", jumps around, scales cliffs, forces itself level; on the plain it "does not have any weight", jumps "once or twice or thrice" | built, player happy; the flat-ground bounce was never reproduced exactly, ask the friend to retry |
| 6 | Holding a drift one way "will not let me face" the other | built, player happy |
| 7 | Barriers: from the outside "i touch it and i snap to road", bridges too, "i was going to fall and instead i just get snapped" | built, player happy |
| 8 | Drones should write text, "Welcome to Sappy's Zendrive"; and funny fake adverts, later real sponsors. **The adverts belong on billboards and roadside signs, not in the sky** (user, 2026-12-29) | COMMITTED 2026-12-29, not pushed |
| 9 | (added later the same day) "when I even touch the barriers or something my car just bounces, even traffic I get bounced, is it a car or a jelly"; "I can't back up and fix my orientation, I have to press R"; "when I strike a traffic car it just Tokyo drifts straight ... at least it should stop after a distance" | built, waiting for the player to drive it |
| 10 | "Lookouts are nice, but make some rest stops as well"; "why do you have lookouts in the middle of the countryside with a patch of ocean, looks odd, make it a rest stop"; every lookout different, each with its own purpose. Measured: 149 of 600 stand in farmland where `bay()` in `sim/terrain.js` cuts a fake cove; 1 layout, 6 sights. Goal: 24 kinds with one unique thing to do each, no fake coves, no repeat in 100 km | built with 19 kinds (player said go to the cut list), waiting for the player to try them |
| 11 | "Is it possible to add some interiors to the cars, it looks empty, has no HUD, and sometimes speeding up and turning have so much suspension travel I can't see through the windshield" (screenshot: inside view at night, 134 km/h, portrait window; cabin almost black, the dash covers over half the picture, only a slice of road at the side). Causes measured: the body leans 2.8-5.2 degrees in a bend and dips 2.1-3.2 under braking, but the driver's head takes only 12 % of the lean and 35 % of the dip (`gfx/cameraRig.js`, headRoll/headPitch), so the cabin swings across the view; the gaze turns with the slide, towards the windscreen pillar; the Halcyon's cabin is one near-black material (0x0a0a0b) and the dash light drops to 0.10 at night (`engine.js` view.dash); a tall window narrows the view. Rally has no inside view at all. Same body movement in the live game, so not from the new physics. | view FIXED (the cabin and head now move together, gaze stops before the pillar); interiors, instruments and night light TO DO together with 3 |
| 12 | Real engine sounds exist for only one car. Confirmed: only the Tiara GT has a recording (`recording: 'tiara'` in `sim/vehicles.js`, a Honda F20C); the other 8 (Halcyon, Phoenix 455, Saba V12, Lasley, Bokaroo, MV6 Rallye, Town Bus, Scrambler 19) are synthesised. Goal: a real recording for each, free licence only and credited, fetched only when that car is first heard. Earlier findings are in the engine-sound entry under "Current State" | BUILT, committed 2026-12-30 |
| 13 | The player on the new stops (2026-12-28): sheep sound like "electronic garbage", use real recordings and fade the radio; stones skip on past the pond; bell sticks at full swing; foghorn and hydrophone inaudible over the waves; campfire logs look odd; coffee hatch closed and cup floating; car-wash brushes attached to nothing; rain inside the barn; barrier, panorama pedestal and tripod floating (31, 35); spring half in the grass; "whale does not float like that"; stars link: bright fog at night for a while | fixed, waiting for the player to look and listen |

Last check for all of it: the same friends drive 20 minutes, told nothing, and none of these comes back.

- **1. Car physics: built, player drove it and is happy (2026-12-28), committed locally as d4fe6cd.** `sim/contact.js` is the body off the tarmac (gravity, paid-for lifts, tyres that let go on slopes, one landing); `sim/lattice.js` is the *drawn* ground, shared with `gfx/world.js`, because the car used to drive on exact ground up to 8 m off the picture. One two-sided `barrier()` for rails, walls and parapets; `ground(x, z, out, y)` knows a car below a deck is not on it. Rolling over (`pose.tumble`) always ends on the wheels, by choice. `surface.wild` switches it on; on tarmac nothing runs and drives replay bit-identical.
- Automatic skips gears; handbrake 78 % of the brakes; near-full opposite lock (>0.85) on the gas swings a drift over, less ends it.
- Tools in `workshop/tools/`: `fuzz.mjs` (the laws; `ONLY=seed:drive AT=t` traces one), `replay.mjs` (old against new), `phys.mjs` (pictures). Look at pictures too: they found the drawn-ground fault, the numbers did not.
- **9. Crashes: built, live since 2026-12-29 (4d47bc6).** Rebound 3-5 % (was ~20 %). A struck car is a free body (`c.free`, `roll()` in `sim/traffic.js`): skids to a stop, stays as a wreck, others stop for it; a light nudge and it drives on. Holding S reverses after 0.3 s. Found on the way: d4fe6cd alone has a fault where weak cars cannot pull away from rest on grass (each step's gravity sag was charged as a climb); fixed in the next commit, so never release d4fe6cd by itself. `free.mjs` crashes and drives away again; `fuzz.mjs` now has a law for it.
- **3 and 11. Dials and interiors: three directions drawn, waiting for the player's choice.** Pictures in `~/Music/zendrive-engines/dash-directions/` (A true to its year, B one line of light, C it lives in the car); drawn by `work/draw.html` through `workshop/tools/dirs.mjs`. Suggested: A's instruments, placed as in C when seen from the seat.
- Million-drive run (`fuzz.mjs`, 8 processes, about 40 min): stopped on the player's word; run it at the END of the sprint, on the final code.
- **10. Stops: built, live since 2026-12-29 (4d47bc6).** `sim/stops.js`: 19 kinds, `createStopPlan` (which one where), `createPlay` (one small play each, pure, for a robot). `gfx/stopProps.js` what is built, `gfx/stopShapes.js` creatures, `ui/stopIcon.js` sign, HUD and dash icon, `ui/Stop.jsx` the screen, state `stop` in `engine.js`. New with it: horn (F, or press the left stick), `car.grime`, the coffee cup (`game.cup`, metres left). First repeat over 1,000 worlds: middle 59 km, worst 34 (asked: 100; 80 is the most 19 kinds can give). Sounds never heard by anyone.
- **13. Stops, second round.** A stop is one plane now (`pad`, `levelled`, `bare` in `sim/terrain.js`; `STOP_WATER`, `STOP_BARE` in `sim/stops.js`); fence and props are pitched with it. Recordings in `public/zendrive/sounds` (credits in SettingsDialog), hush table `HUSH` in `audio/audio.js`. `hear.mjs` measures in the running game how far a sound stands above the waves. LESSON: look at stops full size (`stops.mjs big ...`), thumbnails hid every one of these faults; and draw every part in a test, the campfire crashed the game while the logic robot passed. Try links: `?stop=`, `?place=`, `?scene=crash|mountain`, `&hour=`, `&inside` (local only).
- **2. Both sides: built, live since 2026-12-29 (4d47bc6).** `gfx/coastSites.js` has 13 sea-side places; `land` / `coast` in `sim/sites.js` say which side a kind may take. `EITHER` in `sim/moments.js` lists surprises that can be mirrored. The benchmark world is still 156; its `WHEN` times come from `newtour.mjs`. **3. Dials**: research, show 3 directions BEFORE building. **4. Drones** that write text and 40 invented adverts in one file.

### Lite on weak graphics chips (2026-12-28, done, live)
Measured on the work PC itself (i5-6400, HD 530, 956x465), live against new, in turn, day / night, ms for a finished frame:
forest 23.2/23.1 -> 14.0/14.8, cliffs 18.7/19.5 -> 11.9/13.0, town 16.0/17.5 -> 10.4/11.5, bridge 18.8/19.8 -> 11.0/12.0,
pass 16.1/16.9 -> 10.3/11.5, countryside 17.5/16.4 -> 10.6/11.4, village 16.7/19.4 -> 11.3/12.9.
The game's own places test, with traffic, by day: cliffs 22.1 -> 11.7, forest 26.3 -> 14.4, town 18.7 -> 10.8, bridge 18.6 -> 10.4, pass 16.3 -> 10.5.
- Main cause: Direct3D does a whole `if` or loop for every pixel when it holds a texture read without a given mip level. The haze
  pass did the corner shading and wet mirror that way with both off (4.0 -> 1.0 ms). Also in the sky, rock and road rain.
- Same fault fixed on Low, Medium and High (live), picture nearly the same with the clock held (`same.mjs`; rain rings on the far road were busier, put right afterwards). Work PC, day / night:
  cliffs Low 20.4/21.2 -> 16.9/18.2, Medium 32.4/34.4 -> 28.2/30.4, High 43.3/45.9 -> 36.7/39.5; forest Low 30.5/32.1 -> 27.4/28.8,
  Medium by day 48.0 -> 44.8. The sky still has it on those levels.
- Cloud loop, Direct3D warning X3595 (live): early exit below the horizon removed, result cleared at the end. Warning gone,
  sky the same on all four levels, no time saved. Giving the slopes instead cost 0.16 to 0.19 ms more on Lite. One sky pass on the work
  PC: Lite 0.5 (day) 0.9 (night), Low 1.1, Medium 1.3 to 1.6, High 1.7 to 2.2 ms.
- Comparing pictures: ImageMagick 7's AE here does not count pixels. Use `count.py` / `cmp.py`, and always a control (live against live).
- Lite only: land drawn last (all levels, same picture), one shadow sample except on road and land, lower texture filtering,
  headlights and leaf glow worked out per corner, middle tree model up close while the finest one still throws the leaf shadow.
- Tried and dropped: middle model's leaf shadow (light flickers over the road), one shadow sample on the road (stepped car shadow),
  leaving out shadows that cannot be seen (no gain).
- Second PC, GT 710 (report before): cliffs 27.7, forest 27.5, town 21.3, bridge 22.5, pass 25.8. Not measured since.
- The freeze when a level is first used (live): 4983 ms on the work PC, 4978 of them waiting for 30 shaders at the change between Lite
  and the rest. `gfx/ready.js` has them made from twins of the materials while the old level goes on; `applySettings()` resolves when the new one is on.
- Full test, report 8 (live), `sim/tour.js`: the five old countries, then world 156 with countryside, village, six bridges, carnival,
  weather, busy traffic and all 15 surprises, 46 scenes in about 6 minutes. A timed frame is drawn beside the canvas, which could wait for the
  screen. It found a 200 ms stall at the wedding: confetti's shader was not made beforehand. Fixed. Work PC, Lite: 10.4 to 16.3 ms a frame, the
  storm in the forest the heaviest.
- GT 710 with an FX-6300 (report after): Lite 44 fps at 230 km/h (24.9 before) but about 30 at 90 km/h; there the processor is the limit, 17 ms of
  scripts and draw commands, and a quarter of the pixels gains nothing. Fewer draw commands is what would help it.
   **iPhone 16e, report 5** (2026-12-26, with Lite and the joined slices), fps at 90 and 230 km/h: Lite 59 60, Low 59 59,
   Medium 57 58, High 58 44. In report 4, already warm: Low 52 51, Medium 49 47, High 42 42.
   - Then it slowed: plain Medium 48 49 50, in the storm 44, and 28.5 at the end, after the trials that push the chip.
   - Neither suspect was right. Instruments hidden 43, canvas at full size 49, both no better than plain. A quarter of
     the pixels 60. Scripts slowed in the same moments (draw 1.1, then up to 4.7 ms), so the whole phone slows down.
   - Automatic works on it: 28.5 to 51.8 fps, but only at scale 0.50 (332 x 677), which is soft.
   - High at 230: 8 of 10 stutters came with new road although scripts took 3 ms at most, so probably the upload to
     the graphics chip. Not seen on Lite, Low or Medium. To try: spread the uploads, or join later.
   - Not known: how Lite and Low do on a phone that is already hot. The test only runs them first, while it is cool.
   **Android, report 5** (battery 100 %; report 4 was never run on it, report 3 was at 6 %), fps at 90 and 230: Lite 60 61,
   Low 60 60, Medium 56 54, High 44 43. Later plain Medium 51 to 53, instruments hidden 51, canvas at full size 51,
   a quarter of the pixels 59, shadows still 57, Medium again 55, Automatic 59 at 0.50. Control line -12 %.
   - The user saw the picture flash during Automatic and the pixel trials: the canvas was resized after the frame was
     drawn. Reproduced (4 changes, 4 blank frames) and fixed. The canvas no longer follows automatic resolution.
   - Phones and Lite no longer draw traffic into the shadow map. Report 6 adds "Low, hot" and "Lite, hot".
   **Start here next time** (paused 2026-12-26): 1. a clean report 4 from the Android (above 50 % battery, unplugged,
   cool) and from the iPhones, as the "before". 2. Fewer draw commands: join the land and road pieces, one simple
   shadow shape for the car. Must look the same. 3. Then the land shader, and road built in smaller steps.
   4. Perhaps a "Cool and quiet" setting that holds 30 fps; offered, not decided.
2. Engine sounds from real recordings, with a free licence. (Songs are done.) Tiara done 2026-12-26 (Honda F20C), the
   player chose it by ear. Candidates for the others, from Wikimedia Commons, are in `~/Music/zendrive-engines`
   with `sources.txt`; the player still has to pick. Freesound does not allow bots like me: do not fetch from it, and
   ask Wikimedia for one file a minute at most.
3. Tunnel with echo, and a six-lane highway: planned together with Night City.

Temporary: `?box=b` drives the old gearbox for the blind test. Delete `sim/boxTest.js` when that is over.

---

# ZenDrive — Implementation Progress

> Gitignored working log. Updated after every sprint. Source of truth for "where are we"
> if context is lost. Sprint specs live in `zendrive-sprints/`, design in `ZENDRIVE_MASTER.md`.

## Current State

- **Currently on:** Sprint 8.2 (session stats screen + journey log map) next
- **Phases 1–6 complete** — living world + 7 vehicles + full HUD + cockpit +
  records; traffic (instanced + reactive) + ambient life + scenic-layby menu;
  full procedural audio (engines/ambience/weather/horns/music, Howler.js);
  unified InputManager: keyboard + gamepad (rumble) + gyro + touch, one
  keydown listener, normalised getState()
- **Note:** SPRINT_INDEX.md had Phases 1–2 pre-marked `[x]` but NO code existed in the repo
  when this run started (2026-07-05). Statuses there were stale/aspirational. Implementation
  starts from scratch at Sprint 1.1.

## Environment / Decisions Log

- 2026-07-05: Installed `three` + `simplex-noise` into `frontend/`.
- Engine lives at `frontend/src/components/games/ZenDrive/engine/` per master doc.
- Progress tracked here + Claude task list (9 phase-level tasks) + SPRINT_INDEX.md checkboxes.
- Commit convention: `feat(zendrive): Sprint X.Y — <title>` after each sprint, no push.

## Sprint Log

| Sprint | Status | Commit | Notes |
|--------|--------|--------|-------|
| 1.1 | done | 74e332a | scaffold, WebGL, loading, fallback; verified headless-chromium screenshot |
| 1.2 | done | 67f81f9 | chunked infinite road, 12 chunks constant |
| 1.3 | done | 65c9fb2 | box vehicle, WASD, chase cam; DEV debug hook `window.__ZD_DEBUG` |
| 1.4 | done | 61f2731 | arcade physics, VEHICLE_CONFIGS, drift model |
| 2.1 | done | c1279ae | spline road x(z), arc-length table, lateral-offset steering, ?turn= |
| 2.2 | done | 2734d0d | heightmap terrain (road-pinned), trees/walls, per-chunk PRNG |
| 2.3 | done | ddc0ea8 | biome.js system + City/Desert/Coastal, ocean shader, crossfades |
| 2.4 | done | cebc91e | Mountain (WINDY override via road.setTurnModifier) + Industrial (smoke) |
| 2.5 | done | 1a5f886 | Sky shader, 10min=24h clock, sun keyframes, hud.js clock, ?time= |
| 2.6 | done | 46ec310 | streetlight PointLight pool, headlight SpotLights, star field |
| 2.7 | done | 29c9ea4 | weather.js: 7 states + DYNAMIC, particles, wet road, lightning, ?weather= |
| 3.1 | done | 2976872 | vehicleFactory.js: procedural geometry for all 7 vehicles, KeyV cycler |
| 3.2 | done | 9883924 | per-vehicle physics (understeer, lean, wobble, trailer lag, terrain drag) |
| 3.3 | done | b929878 | idle animations per vehicle (exhaust puffs, wobble, indicator blink) |
| 3.4 | done | 4d6fa8d | HUD: SVG speedo dial w/ spring needle, LCD, gear, rolling ODO + lifetime (localStorage `zendrive_odo`), biome toast, weather icon, night mode |
| 3.5 | done | 03ad079 | tach: TACH_CONFIG, manual gears formula/bike (Q/E, gate >75% redline), auto D1–D4 bands, redline glow, shift hint ▲ |
| 3.6 | done | 4166cb1 | cockpit cam (C), 0.5s eased blend, body hidden in cockpit (opaque windscreens!), CSS dash skins, __ZD_SCENE |
| 3.7 | done | 74ec4a5 | records.js localStorage `zendrive_records`, speed toast (5s cooldown, +5km/h margin), distance at session end |
| 4.1 | done | 1646693 | traffic.js instanced cars + truck/bus pools, 4 lanes (±1.5/±4.5), biome density, follow-the-leader |
| 4.2 | done | 4957ec0 | traffic reactivity: tailgate brake, cut-off honk, slow-crawl flash; shared light-bar InstancedMeshes; setOnHonk hook |
| 4.3 | done | 90c3a8f | ambience.js: birds/gulls/dust-devil/peak-snow/pedestrians, canvas textures, crossfade-weighted |
| 4.4 | done | 90f1f87 | menu.js scenic layby + orbit cam + ZENDRIVE overlay; vehicle park/unpark; MENU→DRIVING sweep; ?drive=1 skips menu |
| 5.1 | done | f93f3ba | audio.js Howler engines, pitch by RPM, vol by throttle; procedural WAV loops (generate.mjs); computeTarget pure/tested |
| 5.2 | done | ef64bc2 | biome ambient beds (5s xfade), weather rain/storm/wind (speed-reactive), thunder (dist delay), positional horns; weather.setOnLightning, traffic.setOnHonk |
| 5.3 | done | 8e00128 | 5 music loops, biome→genre map, genre override dropdown, speed low-pass (node-patch), RPM duck |
| 6.1 | done | f80e7d7 | input.js InputManager (only key listener), normalised getState, vehicle uses {throttle,brake,steer}, menu kbd nav |
| 6.2 | done | 9f6484f | gamepad poll/merge (idle doesn't block kbd), button edges, rumble, HUD device indicator |
| 6.3 | done | a8a7679 | gyro detect/permission prompt, gamma→steer (deadzone/sens), ?gyro=1 test |
| 6.4 | done | 81cb372 | touch joystick + gas/brake, touchState override, pinch→camera.adjustZoom, ?touch=1 test |
| 7.1 | done | fc61387 | race.js seeded circuits (FNV seedToInt + mulberry32), URL hash #seed=X&length=Y shareable, RACE_LENGTHS, start/finish gates |
| 7.2 | done | 56d3813 | AI opponents: AI_DIFFICULTY tiers (beginner→elite), 11 AI colours, lane-offset racing lines, menu pickers (length/rivals/difficulty) |
| 7.3 | done | 5ff00c7 | race timing: live timer, P{n}/{field} position, ±s gaps, progress bar w/ AI dots, sector splits, personal best (localStorage per seed+length), countdown |
| 7.4 | done | 510bb33 | results.js slide-up screen: standings (seeded AI names, projected* times), PB delta, top speed, sanitised name entry + submit stub (localStorage `zendrive_race_pending` until 7.6), Race Again (same seed), Exit→menu (rebuilds layby); gameplay HUD hidden under results |
| 7.5 | done | 91a8dd8 | road-space player↔AI collisions (impulse, restitution 0.5, cooldown), camera.shake, collision rumble, synthesised thud (audio.playCollision), dent marks on hit face (vehicleFactory.addDamageMark, cap 5/3, cleared on reset); race-only |
| 7.6 | done | 3976536 | ZenDriveRace model + GET/POST /api/zendrive/leaderboard (top-5 per seed+length, sanitize/qualify/trim like GameScore); race.fetchLeaderboard/submitScore; BEST TIMES block on results screen, live re-fetch after submit; verified vs live Atlas, test docs removed |
| 8.1 | done | d54827b | stats.js sessions (road-distance deltas, top speed, biomes/weather sets, wrap-aware game clock); ODO → structured {total,zen,race,perVehicle} w/ legacy-float migration + 5s crash-safe commits; sessions start/end wired in index.js; __ZD_STATS hooks |

## Performance (player-reported 3fps → fixed 2026-07-05)

- **Root cause: fragment/fill-bound.** fps scaled with viewport pixel count
  (confirmed by the user and by a headless viewport-sweep probe). NOT geometry
  (37K tris / ~100 draw calls are trivial) and NOT the lights or Sky
  specifically (removing either didn't move fps).
- **The fix that mattered: MeshStandardMaterial → MeshLambertMaterial everywhere.**
  Full PBR shading is pure per-fragment cost for a flat-shaded low-poly game.
  Measured 3.4× headless fill speedup; larger on a real GPU. **RULE: never use
  MeshStandardMaterial in ZenDrive — always MeshLambert (or MeshBasic for
  unlit). Lambert has no roughness/metalness.** vehicleFactory `mat()` strips
  those keys; wet-road look is carried by colour darkening, not specular.
- Also capped `renderer.setPixelRatio` at 1.5 (was 2) — retina renders 4×
  fragments at DPR 2. A future quality setting (9.4) can expose this.
- If still slow on weak hardware, next levers: disable `antialias` (MSAA),
  cut the 12-light streetlight pool, reduce chunk view distance.
- DEV perf hooks: `window.__ZD_PERF` (draw calls/tris/lights/DPR), `__ZD_THREE`,
  `__ZD_RENDERER`; `scratchpad/perfprobe.js` sweeps fps across viewport sizes.

## Other fixes (2026-07-05)

- Acceleration was absurd (formula 55 m/s² = 0–100km/h in 0.5s). Tuned formula
  20, bike 18, scooty 12; braking eased on formula/bike. Others were realistic.
- Neck-snapping turns: camera used `lerp * frames` which clamps to 1 on slow
  frames (instant teleport). Replaced with framerate-independent exponential
  smoothing `1-(1-k)^frames` in camera.js.
- 2026-07-06: the "3fps on real hardware" turned out to be the player's
  chromium having hw-accel disabled — but the Lambert/DPR perf work stands.

## Player-reported fixes round 2 (2026-07-06, commit 3303625)

- **Inverted steering** ("screen yanks left, car goes right"): road.js `side`
  was `(tangent.z, 0, -tangent.x)` — documented as road-RIGHT but geometrically
  screen-LEFT (chase cam faces +Z ⇒ screen-right = −X). vehicle.js yaw/lean
  were written to the true screen convention, so nose and slide disagreed.
  Fixed at source: `side = (-tangent.z, 0, tangent.x)` (= tangent × up). All
  consumers (traffic lanes, biome setbacks, layby, race grid) use symmetric ±
  offsets, so the world mirrors consistently — no other changes needed.
- **Night pitch-black**: ambient 0.15 × colour 0x223355 (~22% luma) + moon
  0.25, all crushed by ACES tone mapping at 0.6 exposure → mean screen
  luminance 0.016. Fix bundle in sky.js + vehicle.js: moon 0.9, ambient night
  floor 0.32 with brighter moonlit-blue AMBIENT_COLOR_STOPS (0x5c6c96 /
  0x4d5c85), headlights 60→150cd (range 60→90, cone 0.4→0.5rad), and
  night-adapted `toneMappingExposure` lerp 0.6 (day) → 1.0 (night). Result:
  midnight mean luminance 0.047, terrain/trees/headlight pool readable;
  daytime pixel-identical intent (0.46 mean, exposure still 0.6 at daylight 1).
- **RULE:** any new night-time material/colour must survive ACES @ night
  exposure — check with `zendrive-tools/shot.mjs '?drive=1&time=0'` + magick
  mean luminance (target ≳0.04).
- Regression seam note: frontend has NO test framework (no vitest/jest), so
  these are locked by probe scripts instead: `zendrive-tools/steerprobe.mjs`
  (asserts key → camera-relative displacement sign) and shot.mjs + ImageMagick
  luminance. Tools dir is gitignored; needs `npm i puppeteer-core` inside it.

## Known notes / deviations

- Coastal road is NOT elevated (spec suggested +2 spline Y); instead terrain
  drops to sea level on the ocean side — same visual read, no road-Y plumbing.
- Headless chromium (swiftshader) renders ~3fps since the Sky shader landed —
  fine for screenshots; sim time just advances slowly in tests. Real GPUs OK.
- Tree LOD placeholder skipped (full LOD in 9.1).
- Lightning audio hook (weather.onLightning) wired for Sprint 5.2.
- Weather dropdown in HUD is temporary (debug only); full settings in 8.5.
- Game now boots to the scenic-layby MENU. For screenshot/harness tests that
  need to drive immediately, append `?drive=1` to skip straight to DRIVING_ZEN.
- Traffic lanes are ±1.5/±4.5 (spec said ±2.5/±5.5, which overhang the 12m road).
- Menu default start time is golden hour (0.74); `?time=HH` still overrides.
- Layby geometry persists in the scene after driving off (reads as a pull-off).
- Audio: spec said download CC0 files from freesound; instead ALL sounds are
  procedurally synthesised in `public/audio/zendrive/generate.mjs` (engines,
  ambience, weather, thunder, horns, music) — fits the no-external-assets ethos,
  ~2.1MB total, reproducible via `node generate.mjs`.
- Music low-pass reaches into Howler internals (`howl._sounds[]._node`) to
  filter only the music bus; wrapped in try/catch — plays unfiltered if the
  internal shape ever changes.
- Audio-context unlock is handled by Howler autoUnlock + explicit unlock on
  the Start click / first keydown, so ZenDrive.jsx needs no audio changes.
- DEV audio hooks: `window.__ZD_AUDIO` (per-frame getDebug snapshot) and
  `window.__ZD_AUDIO_API` (the module, for calling setGenre/onLightning/etc.).
- shot.js now passes `--autoplay-policy=no-user-gesture-required` so audio
  runs in headless tests.
- Input test params: `?gyro=1` forces the gyro prompt, `?touch=1` forces the
  on-screen touch controls (both otherwise gated on device heuristics).
- DEV `window.__ZD_INPUT` exposes the InputManager for tests (getState,
  enableGyro, isGyroEnabled, etc.).
- Gyro/touch permission + control DOM live in the engine (hud/input), not
  ZenDrive.jsx, keeping React to just the canvas + HUD container.
- justPressed edge detection needs one frame; at headless ~3fps, brief
  (<300ms) synthetic key taps can fall between frames — hold keys longer or
  drive edges via `__ZD_INPUT` when testing.

## Test harness

- Puppeteer script: `$SCRATCHPAD/shot.js <url> <out.png> [waitMs] [keys "KeyW:3000,KeyD:800"] [evalJs]`
  (uses system chromium + swiftshader; captures console errors; keys held sequentially)
- Vite dev server runs in background task on http://localhost:5173
- `window.__ZD_DEBUG` (DEV only): { state, x, z, speed(m/s), yaw, chunks }

## The Tiara's cabin (feedback 3 + 11), 2026-12-29: built, waiting for the user's drive
- `gfx/cabin.js` is the kit (shapes, one material with grain / cloth / leather / metal, night light, instrument screen); `gfx/cabins/<car>.js` is one car. Add a car: write its file, list it in `CABINS`, give it `gone` (old parts to hide), `pillar`, `screen`, `radio`, `glow`, `lower`.
- One cluster face, two layouts: the corner one, and `seat` set out for the opening of the wheel (`ui/dashes.js`).
- The contact-shadow pass blackens anything at arm's length: `post.near` leaves it out for cars with a cabin. The eight others are still dark because of it.
- An opening in `frame()` must lie inside the frame or it is silently filled in; it now throws.
- Try: `?inside&car=tiara`, `&hour=22`.

## All nine cabins (feedback 3 + 11), 2026-12-29: built, the user drives them next
- Tiara committed locally as 8f8b55c, not pushed. The other eight are not committed.
- `gfx/cabins/parts.js`: bezels, plates, doors, wheels, levers. `screens` cuts discs and plates out of one drawn sheet (`clocks()` in `ui/dashes.js`). `room` dims the cabin light, `level` the instruments [day, night], `sill` is where the car's own cowl ends.
- The rally car had no seat view and no wheel; it has both now (`eye` in `sim/vehicles.js`, `steer` in its cabin). Bike clocks hang on the steering head.
- One test walks all nine: road in view, every dial uncovered, triangle limits.
- Seats, roofs and most pillars are still the original models'; mirrors do not reflect.
- After the user's first drive of the cabins: the car changes for the seat only when the camera is under the roof (`rig.within`, `headroom` in `sim/vehicles.js`), instruments are sampled four times and left alone by the edge smoothing (alpha -1), labels thinned out, the Halcyon has its own wheel. `workshop/tools/fit.mjs` finds numbers that touch on any dial (0 now); it also caught a crash with a held speed in the Halcyon's seat.
- Roadside places hung in the air near the road (29.7 % of all feet by more than 15 cm, up to 1.8 m of gap in the ground): `sites.hold` makes the forecourt level 6 m from the tarmac. Now 0.02 %, worst 27 cm (one snow plough). Test: "nothing at a roadside place hangs in the air".

## Drones that write, adverts beside the road (feedback 8), 2026-12-29: committed, not pushed
- `sim/adverts.js`: 40 invented adverts (26 billboards with a picture, 14 rows of small signs, one line each), the drones' welcome and 12 greetings. A real sponsor is one line there, with its own three colours if wanted; a real logo picture is not supported yet (two colours only).
- `sim/boards.js`: one advert every 4.4 km or so, never closer than 3.3 km (it was one every 800 m; the user met three in 3 km and found that too many), both sides, every country, none twice before all 40 have been. A board only stands where it is in view for 56 m of road or more (2 s at 100 km/h). Trees, rocks, crops, lamps and snow poles keep out of the way; surprises on the ground keep 16 m off. The classic performance road has none.
- `gfx/boards.js`: one 2048 x 2048 two-channel sheet, drawn once at loading; three fonts, 33 kB. Faces carry alpha 1.01, which tells post.js to leave the lettering alone.
- Drones: 640 lights, one draw, night only, `often` 0.8 -> 2.4: the welcome, then three greetings. No adverts any more.
- Checked: 60 fps on Lite, Medium and High at 100 km/h, worst frame 16.8 ms, at most 161 / 190 / 203 draws; placing costs at most 4 ms per 256 m. Not checked: work PC, phones.
- Car wash rebuilt (user: "illegal brush position"; the roller overlapped the upright brushes, and one size went through the bus). `gfx/outline.js` measures the parked car, `follow` in `sim/stops.js` keeps each brush on its outline, the roller runs 1.24 m behind the upright pair, the frame grows with the roof, and the car is set straight between the rails during the blink. Test: "the car wash". Pictures: `workshop/tools/wash.mjs 13 bus scrambler:back`.
- Try: `?advert=billboard`, `?advert=signs`, `?advert=duck` (any word of an advert), with `&hour=22`; `?surprise=drones`.

## Lag spikes from the seat, 2026-12-29: committed, not pushed
- The user at 120 Hz, High, 1920 x 1080: 68 to 84 fps with a bar of 25 to 40 ms every few frames. The seat cost 8.4 ms of graphics time against 7.2 from behind, and a frame has 8.3. The browser then queues frames until it has to stop. The governor only looks at the average and is content above 60.
- `createQueue` in `governor.js` leaves a turn out when four frames are still waiting. Own car drawn before the world (`inFront`, -0.6 ms). Instruments painted in main memory. The Halcyon's old dashboard was painted every frame though hidden; gone.
- Uncapped at 1920 x 1080: worst frame 85 to 240 ms before, about 15 (once 33) after. `workshop/tools/pace.mjs`, `queue.mjs`; the ordinary 60 Hz tests cannot see this.

## The million drives, 2026-12-29: run, faults fixed, committed
- 1,000,668 drives in 1,076 worlds, 1,609 hours of driving, 38 minutes: 293 broke (1 in 3,400).
- Fixed: a hidden 30 cm kerb beside every harbour ramp (`sites.edge`, and a bank one can see in `gfx/sites.js`); a car pinched between two posts could not even back out (`collideSolids`: pinched it does not turn, and moves along itself only if that leads no deeper); the reset key is shown after 2.5 s on the pedal going nowhere (`game.stuck`).
- Found by the second run: a long car spinning fast swung its nose up to 70 cm into a post, because `noSnap` pushes no faster than the car moves. `collideSolids` now works out where the car will really be and never accepts a place deeper in a post than before. Among posts only, 8,500 drives each: 25 inside a post and 8 stuck before, none after. The old check looked at the middle of the car only; it now flags anything 25 cm deep.
- Left as they are: ravines steeper than the car can climb, cars boxed in nose and tail, a bus square across a bridge, hops of 10 to 20 cm up very steep banks (paid for in speed), and "through a parapet", which starts inside or under the deck and cannot happen in the game.
- Tools: `workshop/tools/fuzz.mjs <sim> <seconds> <first world> <worlds> <drives per world>`; `ONLY=world:drive AT=seconds` replays one.
- Final physics, 472,176 drives in 504 new worlds, stricter check: 66 broke (1 in 7,150). None inside a post, no energy from nowhere, none wedged. 28 cannot pull away (ravines, boxed in), 28 hops of 9 to 20 cm on steep banks or a bridge's edge, 9 "through a parapet" that started outside or inside the deck in mid-air, 1 graze of a crest at 180 km/h.

## Real engine sounds for every car, 2026-12-29: rebuilt from verified CC0 / first-party CC BY sources, committed 2026-12-30
- Replaced all YouTube-scraped Wikimedia Commons clips with verified first-party Freesound (CC0 1.0 / CC BY 3.0 / CC BY 4.0) and original Wikimedia Commons recordings; removed `*2` runner-up files. Every car now has a real recorded idle (including Rallye and Scrambler) and all 9 banks were rendered through the game's worklet and audited by ear.
- Tiara GT: Honda F20C by Tyler Riddle (Wikimedia Commons, CC BY 3.0). Saba V12: cheesepuff, Heigh-hoo, victormalloy (Freesound, CC0 1.0). Halcyon: Porsche 911 boxer by jerry.berumen + BMW M3 by ikbenraar (Freesound, CC BY 4.0). Phoenix 455: Mustang V8 by pastori666 (CC BY 4.0), VacekH (CC0 1.0), and clean V8 accel by FFKoenigsegg20012017 (CC0 1.0). MV6 Rallye: DeLorean DMC-12 PRV V6 by SkyernAklea (Freesound, CC BY 4.0). Bokaroo: 1965 Jeep CJ-5 by deleted_user_1995570 + truck drive by jodybruchon (Freesound, CC0 1.0). Lasley: Renault 19 by lovretta (Freesound, CC0 1.0). Scrambler 19: Harley RoadKing by valeriocn + Sportster by demodave + 250cc scrambler by martian (Freesound, CC0 1.0). Town Bus: MAN SG 220 by Work With Sounds / Technical Museum of Slovenia (Wikimedia Commons, CC BY 4.0).
- Workshop: `build_clean.py` cuts cycle-aligned loops using `ridge.py`, `tools/engrender.mjs` renders 26 s drives through the worklet, and full provenance URLs are logged in `~/Music/zendrive-engines/sources_clean.txt`.

## The pause every 4 km, 2026-12-30: fixed, committed
- Report 8 on Lite, 2026-12-30: HD 530 on Linux about 60 fps in 69 of 71 scenes; GT 710 on Windows (6 cores) 36 to 60, mostly 43 to 50 (report cut off at Air show, no finished-frame table).
- Both paused at Bridge, day and Hanging bridge, day (GT 710: 485 and 301 ms). Halfway between two stops the stop after next was planned in one frame. Players met it too, once per stop.
- Now `overlooks.prepare` / `terrain.prepare` do it in small steps, two a frame; same result (36,168 comparisons with the old code, 0 different). Processor slowed 4 times: 121 -> 34 ms driving, 195 -> 82 ms after the test's jump. What is left is `lay` in `gfx/overlooks.js` building the stop's props.
- GT 710 is limited by scripts (about 16 ms of 16.7) and, at night, by the graphics as well.

## GT 710 report, the Lite test and the rest of the pause, 2026-12-31: committed
- Full report 8 on Lite, GT 710 on Windows: 22 of 71 scenes at about 60 fps, 15 under 50 (forest storm 40, starlings 44, forest night 44). Scripts 8 to 12 ms a frame, a finished frame 14.1 to 22.8. Night is slower with the same draws and scripts, so the graphics look like the limit now, not the scripts as noted above. Not proven: driver work on the processor is not in the script time.
- Bridge, day still paused 67 ms. Cause: the ground at the stop being planned asks where the stop beyond it is, and that one was scouted in one frame (17 of 25 ms). It is scouted in steps first now; props are built in steps too, and half way only one of the two kits is laid. Processor slowed 4 times: 22 to 57 ms at six of seven midpoints before, 3 to 7.5 after (random worlds, so not the same stops). Props: 760 compared with the old code, 0 different.
- New: "What is slow on Lite" in Settings (`lite` in `perf.js`). Next: run it on the GT 710, then cut what costs most.
- Tools: `workshop/tools/midstop.mjs` (the pause), `midprof.mjs` (who causes it), `litetest.mjs` (the test itself).

## GT 710 at 60 fps, 2026-12-31: committed, measured there 2027-01-02 (below)
- Asked for: 60 fps without stutters there on Lite, resolution and content kept, other levels unchanged. Target 12 ms a finished frame in all 71 scenes.
- Lite test before: forest night 22.4 ms, storm 24.4, cliffs night 20.1, forest day 20.0; about 15 ms of it not pixels. It is triangles as well as changes of material: "triangles are free" (from the sea) was wrong.
- True graphics time here (`each.mjs`, last pass = 30), old -> new: forest night 488 -> 311, storm 463 -> 321, cliffs 320 -> 215. Triangles in the forest 880k -> 443k, draws 132 -> 94, page script a picture 0.62 -> 0.50 ms, GL calls 1059 -> 735. By proportion about 14 ms in the forest, 17 in the storm: the storm may miss 60 without automatic resolution.
- Driving with the processor slowed 6 times: script median 11.4 -> 8.5 ms, frames over 16 ms 52 -> 14 of about 1320.
- Shaders made while driving: 15 -> 0 (one is left when a new world is built). Lamps, fires, smoke, film screen and carnival lights each stopped the game at the first meeting, and again in every new world.
- Tried and undone because measured worse or wrong: haze and tone in one pass (56 against 30), lamps of cars worked out at the corners of far trees (glowed green) and of grass (no gain). The car as one mesh with all its triangles was twice as dear for the graphics chip; only the lighter shape made it pay.
- Fixed on the way: choosing another car and going back within 2.6 s made the car invisible.
- Left if the GT 710 still misses: leaves of near trees (94 of 311), far trees (61), land in the cliffs; joining road slices in smaller steps.
- Tools: `each.mjs` (graphics time of each thing), `gt.mjs` (page and graphics process), `stut.mjs` (heavy frames), `late.mjs` (shaders made too late), `ab.pics.mjs`, `nine.mjs`, `lamps.mjs`, `levels.mjs` (pictures), `play.mjs` (every car and camera).

## The handheld's four faults, 2026-12-31: fixed, committed
- Menus (`ui/menuNav.js`): arrows, WASD, Enter, Space and gamepads all move to the nearest thing that way. Steam on the desktop types keys for a gamepad (stick and D-pad arrows, A Enter, B Space), so one press can arrive twice; the second is dropped (`createEcho`, `typed` in `input.js`).
- Full screen button in the main and pause menus (`ui/FullScreen.jsx`). Hidden where the browser has none (iPhone). Browsers refuse it from a gamepad button alone; the button then says to tap it or press F11.
- Touch controls come from a touch on the road, or from a tap in a menu only on phones and tablets (`finger` in `input.js`).
- The stick itself: on the ROG Ally Chrome and Thorium open only Steam's virtual pad (28de:11ff), which stays silent under Steam's desktop layout. Not something a page can change. Settings > Controls says whether a controller is seen and what to do.
- Time of day was below the screen on phones lying down up to 820 px wide (one-column layout). Checked at nine sizes. The pause menu lying down now shows every item.

## GT 710, full report 9 on Lite, 2027-01-02 (not committed)
- 56 of 71 scenes at 59 fps or more (22 at about 60 before), 3 under 50 (15 before): forest storm 46.4, starlings 48.8, forest night 49.4. Also short: lanterns and ship in the mist 52.4, drone show 52.8, visitor 53.0, stars 55.0, forest day 56.2, marathon and beacons 56.8.
- Scripts about 5 to 7 ms a frame, was 8 to 12: no longer the limit. The pauses at Bridge, day and Hanging bridge, day are gone (worst frame 17 ms in both).
- A finished frame: 11.9 to 13.5 ms in most places, cliffs 16.0, carnival 16.7, mist 17.3, forest 18.0, storm 21.2. The 12 ms target is met only at the pass; my estimate (forest 14, storm 17) was too hopeful. The graphics are the limit.
- Automatic resolution was off. After the test, at 1370 and 1373 s, pauses of 1.4 and 1.8 s: cause not looked into, probably putting the player's own world back.
- The user drove it on 2027-01-02: fine as it is. The stick on the ROG Ally works too. No more work on either. If ever wanted: leaves of near trees and far trees in the forest.

## Sprint races, step 1, 2027-01-02: committed, the user said "works perfect"
- Agreed prompt: real cars for everyone, no catch-up, free drive untouched. Step 1 is one race: 5 km, three others, one level ("steady"), all in the player's own vehicle, on a twisty road. Step 2 only if it is fun: 2/5/10 km, 3/6/11 others, four levels, link, 100,000 simulated races, a race scene in the performance test. Not in it: laps, online board, damage marks.
- `race/line.js` (best way and speeds), `driver.js` (only pedals and wheel), `bump.js` (two real cars touching), `race.js` (grid, places, gaps, result), all pure; `session.js`, `gate.js` draw it; `ui/Race.jsx`. Loaded only when Race is opened. `startRace` / `leaveRace` in `engine.js` keep the drive that was going on.
- The others use the player's model in its lighter shape. Same recording for the nearest one's engine.
- Tools: `rsim.mjs` (races without a picture), `ceil.mjs` (how fast is possible), `race.mjs`, `rlook.mjs` (in the game).

## Sprint races, step 2, 2027-01-02: live at 806f563
- 2, 5, 10 km; 3, 6, 11 others; gentle, steady, quick, fearless (`SKILL` in `race/driver.js`); any vehicle; `?race=road-km-others-level-vehicle` opens the same race (`race/plan.js`); best times on the device. Slow vehicles (under 187 km/h) race on `tight` roads: on the others the Lasley was flat out 94 % of the time and skill did not count.
- Levels: 648 duels, two against two in equal cars, the better level won all. Halcyon alone over 5 km: 122 / 112 / 107 / 101 s.
- What made them race: own line and its honest speed for each driver, close up before pulling out, look ahead when choosing a side, lift at the edge instead of braking. Bridges: stay in and slower before them. First home parks furthest. After 6 s beside the road they use the player's "back on the road".
- 100,000 races: `~/Music/zendrive-engines/workshop/race100k-final/`, `python3 sum.py` there shows how far. A third have a distracted driver in them. Trees, houses and posts are not in these races, only rails, walls and bridges.
- FOUND, free drive too: on a steep downhill with a banked bend the bounce rule at the end of `sim/arcade.js` takes the road for level and throws the car up at 6 m/s, about once in 7 km flat out, up to 2.9 s in the air. Fixed in races first; the user said yes to free drive as well (2027-01-02), so there is one rule now. Flat out: 0 in 504 km. Old against new over 1,827 clumsy drives: equal to the last bit until a car touches too deep on a falling road, 0 exceptions; thrown up 103 times before, 27 after (those come from knocks and landings).
- Drawing: `race/weld.js` joins each opponent's parts. Twelve cars on Medium 206 to 239 draw commands (345 before), twelve motorcycles 335, over the limit of 240. Lite 150 to 204. Processor slowed 6 times, Lite: free drive 9 ms of script and drawing, 12 cars 16.
- Full performance test is report 10 and ends with a race of 4 and of 12 cars.
- After the release: the first 37,200 of the 100,000 races found 5 faults with 2 causes. A car facing backwards beside the rail turned into the rail and slid along it the wrong way (`driver.js`: turn to the open side). Two vehicles crossed like an X were pushed to and fro and stayed inside each other (`bump.js`: sideways then). Directly tested: turning round over 15 s 16 of 270 before, 0 now (worst 10.5 s); inside each other over 1 s 1,210 of 4,500 before, 0 now (worst 0.53 s). Two permanent tests. All 100,000 run again on the fixed code: `workshop/race100k-fixed/`, `python3 sum.py`.
- Also (user's reports, 2027-01-02): tilt, once allowed in a browser, kept steering behind a gamepad or keyboard on the ROG Ally, with the off button only on the touch screen; now it steers only while `device` is touch. D-pad down in a menu no longer skips the song (`input.inMenu`). Handling in races: the same car; 16 runs each for nine vehicles, race against driving alone, equal to the last digit without opponents, and until a touch with them. What differs: `windy`/`tight` roads and being bumped.
