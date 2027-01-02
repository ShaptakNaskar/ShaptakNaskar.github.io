// Owns the loop and the game state. React and the interface only talk to the
// object returned here.
import * as THREE from 'three';
import { U, origin, ORIGIN_STEP, makeNoiseTexture, LITE } from './gfx/shared.js';
import { inFront, oneShadow } from './gfx/oneShadow.js';
import { thin } from './gfx/thin.js';
import { createAtmosphere } from './gfx/atmosphere.js';
import { createPost } from './gfx/post.js';
import { loadAssets } from './gfx/assets.js';
import { readyBoards } from './gfx/boards.js';
import { createGroundMaterials } from './gfx/ground.js';
import { createWorld } from './gfx/world.js';
import { createVegetation } from './gfx/vegetation.js';
import { createCarModel } from './gfx/carModel.js';
import { createCameraRig, DRIVE_CAMS } from './gfx/cameraRig.js';
import { createRain } from './gfx/rain.js';
import { createTrafficModel } from './gfx/trafficModel.js';
import { createWeather } from './sim/weather.js';
import { createTraffic } from './sim/traffic.js';
import { createTurning } from './sim/turning.js';
import { createMoments, skyFor } from './sim/moments.js';
import { createMomentModels } from './gfx/moments.js';
import { outlineOf } from './gfx/outline.js';
import { loadGarageModel } from './gfx/garageModel.js';
import { createRecorder, runTest } from './perf.js';
import { loadBikeModel } from './gfx/bikeModel.js';
import { VEHICLES } from './sim/vehicles.js';
import { createEffects } from './gfx/effects.js';
import { createOverlookModel } from './gfx/overlooks.js';
import { createOverlooks, SIGHTS, STORM_LINE } from './sim/overlooks.js';
import { createPlay, STOPS, WASH } from './sim/stops.js';
import { setAhead } from './ui/dashes.js';
import { createLandmarks } from './gfx/landmarks.js';
import { buildPlaces } from './gfx/places.js';
import { createFireworks } from './gfx/fireworks.js';
import { createTube } from './gfx/tube.js';
import { createPassage, SHAFT } from './sim/tunnel.js';
import { FORK } from './sim/regions.js';
import { createRoad } from './sim/road.js';
import { createTerrain, START_S } from './sim/terrain.js';
import { ADVERTS } from './sim/adverts.js';
import { createCar } from './sim/car.js';
import { clamp, damp, lerp, smoothstep } from './sim/noise.js';
import { createGovernor, createQueue, tooSoon } from './governor.js';
import { createKeeper, readyShaders, shadowCast, showUnseen } from './gfx/ready.js';

// lite is for phones that get hot and for computers with only the graphics built into the processor.
// match: the canvas is as small as the picture, so the last pass and the browser have less to do as well. It does not
// follow the automatic resolution: phones gained nothing from that.
export const QUALITY = {
  lite: { scale: 0.7, cap: 0.5e6, samples: 0, ao: false, shadow: 768, reach: 32, grass: 0.15, trees: 0.5, view: 1600, texture: 512, blur: false, mips: 4, match: true, lite: true, trafficShadows: false },
  low: { scale: 0.7, samples: 0, ao: false, shadow: 1024, grass: 0.45, view: 2200, texture: 512, blur: false },
  medium: { scale: 0.85, samples: 2, ao: true, shadow: 1536, grass: 0.7, view: 2800, texture: 1024, blur: true },
  // Two samples, not four: in the woods, which are all edges, four cost 1.4 ms of 10.4, and FXAA hides the difference.
  high: { scale: 1, samples: 2, ao: true, shadow: 2048, grass: 1, view: 3200, texture: 1024, blur: true },
};
/** A phone, not a handheld or a tablet: small, and used with a finger. */
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 500;
// Phones go without multisampling: it cost 10 to 16 % of a frame on real iPhones, and FXAA smooths edges anyway.
const tier = name => { const q = QUALITY[name] ?? QUALITY.high; return { reach: 58, trees: 1, mips: 6, cap: 2.2e6, match: false, lite: false, trafficShadows: !PHONE, ...q, ...(PHONE ? { samples: 0 } : null) }; };
const PARK = { lateral: 10.6, yaw: 0.10 };

export async function createEngine(canvas, { settings, hour = settings.hour, earlier = null, input, audio, onProgress, onError }) {
  const quality = tier(settings.quality);
  LITE.on = quality.lite;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  let disposed = false; const cleanup = [() => renderer.dispose()];
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.25, 15000); scene.matrixWorldAutoUpdate = true;
  U.uNoise.value = makeNoiseTexture(512); cleanup.push(() => U.uNoise.value?.dispose()); onProgress?.(0.05, 'Surveying the coast');
  const lettering = readyBoards(), assets = await loadAssets(renderer, { textureSize: quality.texture, onProgress: p => onProgress?.(0.05 + p * 0.55, 'Unloading the car') }); cleanup.push(() => assets.dispose()); await lettering;
  if (disposed) return null;

  const atmosphere = createAtmosphere(renderer), post = createPost(renderer), materials = createGroundMaterials(assets); scene.add(atmosphere.dome); cleanup.push(() => atmosphere.dispose(), () => post.dispose(), () => materials.dispose());
  const probe = {}, rain = createRain(), weather = createWeather({ mode: settings.weather, seed: settings.seed }), contact = (m, spec) => { if (game.race) { const hit = game.race.touch(m, spec); contact.side = game.race.side; return hit; } if (game.testing) return 0; let hit = 0; contact.side = 1; for (const t of [passage?.shaft ? null : traffic, turning]) { const h = t?.collide(m, spec.halfWidth, spec.reach, spec.mass) ?? 0; if (h > hit) { hit = h; contact.side = t.hitSide; } } return hit; }; scene.add(rain.mesh); cleanup.push(() => rain.dispose());
  let traffic = null, moments = null, turning = null, trafficModel = null, overlooks = null, overlookModel = null; let obstacles = [], sinking = 0, blinking = null, road, terrain, vegetation, world, landmarks, places, fireworks, car;
  // The garage: the Halcyon is always here, everything else loads on first visit.
  const keepShaders = createKeeper(renderer);
  const garage = new Map([['halcyon', (async () => { const m = thin(inFront(oneShadow(createCarModel(assets))), 'halcyon'); if (quality.lite) await m.lite(); return m; })()]]), loadModel = id => (VEHICLES[id].bike ? loadBikeModel : loadGarageModel)(id, VEHICLES[id]), fetchModel = id => { if (!garage.has(id)) garage.set(id, loadModel(id).then(oneShadow).then(inFront).then(async m => { thin(m, id); if (quality.lite) await m.lite(); return m; }).catch(e => { garage.delete(id); throw e; })); return garage.get(id); }; cleanup.push(() => garage.forEach(p => p.then(m => m.dispose(), () => {})));
  let vehicle = settings.vehicle, model = await fetchModel(vehicle).catch(() => { vehicle = 'halcyon'; return fetchModel(vehicle); }), leaving = null, arriving = 1, swap = 0, swapping = null; scene.add(model.root); model.setPaint(settings.paint, true); if (disposed) return null;
  const key = new THREE.DirectionalLight(0xffffff, 1); key.castShadow = true; key.shadow.mapSize.set(quality.shadow, quality.shadow); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.05; key.shadow.radius = 1.6; scene.add(key, key.target);
  const shadowCam = key.shadow.camera; shadowCam.near = 1; shadowCam.far = 420;

  const launchPad = P => P.world(P.back + 60, 0);
  /** The carnival nearest the car is the one that is built. They lie ten kilometres apart or more, so it changes out of sight. */
  let fairJob = null;
  function nextFair(s, now) {
    const P = terrain.pier.nearest(s); if (P === places.pier) { fairJob = null; return; } if (fairJob?.P !== P) fairJob = { P, steps: buildPlaces({ terrain, road, materials, pier: P }) };
    let at = fairJob.steps.next(); while (now && !at.done) at = fairJob.steps.next(); if (!at.done) return;
    fairJob = null; const old = places; places = game.places = at.value; scene.remove(old.group); old.dispose(); scene.add(places.group); fireworks.move(launchPad(P));
  }
  const momentModels = createMomentModels(scene); cleanup.push(() => momentModels.dispose());
  const NEXT = Symbol('next frame'), tube = createTube(scene); cleanup.push(() => tube.dispose());
  /** Everything outside, one small step at a time: `exit` is where the car will come out, for a land behind a tunnel. */
  function* raise(seed, curves, layout, turns, exit) {
    const made = { road: createRoad({ seed, curves, layout, turns }) }; made.terrain = createTerrain(made.road, seed); yield made; made.vegetation = createVegetation({ road: made.road, terrain: made.terrain, assets, seed }); made.vegetation.setQuality(quality); yield made;
    const start = exit?.s ?? START_S, out = exit && made.road.at(exit.s, {}); made.world = createWorld({ road: made.road, terrain: made.terrain, materials, seed, vegetation: made.vegetation, first: exit?.through ? made.road.at(exit.s - 420, {}).z : 0 }); made.world.setLite(quality.lite); yield made; made.landmarks = createLandmarks({ terrain: made.terrain, road: made.road, materials }); made.overlooks = createOverlooks({ road: made.road, terrain: made.terrain, seed });
    if (exit) { yield made; const n = Math.max(0, Math.round((exit.s - START_S) / 4200)); for (let i = Math.max(0, n - 1); i <= n + 2; i++) { made.terrain.viewpoint(i); yield made; } for (let i = Math.max(0, n - 1); i <= n + 2; i++) { made.overlooks.get(i); yield made; } } // finding a view takes a moment; better in here than on the way out
    const steps = buildPlaces({ terrain: made.terrain, road: made.road, materials, pier: made.terrain.pier.nearest(start) }); let at = steps.next(); while (!at.done) { yield made; at = steps.next(); } made.places = at.value; made.fireworks = createFireworks({ centre: launchPad(made.places.pier), emit: (t, d) => emit(t, d) });
    made.moments = createMoments({ road: made.road, terrain: made.terrain, seed: seed + (game.testing ? 0 : Math.floor(Math.random() * 1e6)) }); made.traffic = createTraffic({ road: made.road, village: made.terrain.fields.village, seed, level: settings.traffic, from: exit?.through ? exit.s - 12 : 40 }); yield made; if (!exit) return made;
    let still = 0; while (still < 3) { still = made.world.update(out.z, { ahead: quality.view, behind: 640, budget: 1 }) || made.world.busy ? 0 : still + 1; yield made; }
    for (let k = -80; k <= 80; k += 16) { made.vegetation.update(out.x, out.z + k, 0, 1); yield made; } made.vegetation.update(out.x, out.z, 0, exit.through ? 1 : -1, true); yield made;
    // The first time something is drawn it is sent to the graphics chip. All at once at the mouth of the tunnel that would be one
    // long frame, so it is drawn beforehand, a few things a frame, kilometres under the road where nobody looks.
    const cellar = new THREE.Group(); cellar.position.y = -6000; made.cellar = cellar; scene.add(cellar); const goods = [...made.world.pieces(), ...made.vegetation.group.children, ...made.places.group.children];
    for (let i = 0; i < goods.length; i += 5) { const few = goods.slice(i, i + 5), was = few.map(o => [o, o.parent, o.visible]); few.forEach(o => { o.visible = true; cellar.add(o); o.traverse(q => { q.userData.cull = q.frustumCulled; q.frustumCulled = false; }); }); cellar.updateMatrixWorld(true); yield NEXT; was.forEach(([o, home, seen]) => { home.add(o); o.visible = seen; o.traverse(q => { q.frustumCulled = q.userData.cull; }); }); }
    scene.remove(cellar); renderer.compile(made.world.root, camera, scene); yield made; renderer.compile(made.vegetation.group, camera, scene); yield made; renderer.compile(made.places.group, camera, scene); return made;
  }
  const drawn = o => [o.world?.root, o.vegetation?.group, o.landmarks?.group, o.places?.group, o.fireworks?.group].filter(Boolean), raze = o => { scene.remove(...drawn(o)); o.places?.dispose(); o.fireworks?.dispose(); o.world?.dispose(); o.vegetation?.dispose(); o.landmarks?.dispose(); }, current = () => ({ road, terrain, vegetation, world, landmarks, overlooks, places, fireworks, traffic, moments });
  function settleIn(made) { ({ road, terrain, vegetation, world, landmarks, overlooks, places, fireworks, traffic, moments } = made); scene.add(...drawn(made)); Object.assign(game, { road, terrain, world, overlooks, places, fireworks, traffic, moments }); }
  // --- Through a tunnel. While the car is in its endless shaft the old land is taken down and the next put up, as fast as a
  // steady picture allows: there is little to draw in there.
  let husk = null, passage = null; const PATIENCE = 90; // seconds in a tunnel before something must be wrong
  const newPassage = () => createPassage({
    leave(shaft) { fairJob = null; tube.shaft(shaft); scene.remove(...drawn(current())); if (overlookModel) overlookModel.group.visible = false; traffic.clear(); turning?.use(shaft.road); husk = current(); game.path = shaft.road; emit('tunnel', true); },
    loader(turns, want) {
      const { fork } = passage.shaft, exit = { s: fork.s + (want > 0 ? FORK.exit : FORK.portal), through: want > 0 }, steps = (function* () { const old = husk; if (old && !old.gone) { yield* old.world.clear(); old.vegetation.clear(); old.gone = true; yield; } return yield* raise(road.options.seed, road.options.curves, road.options.layout, turns, exit); })(); let made = null, done = false, steps_ = 0;
      return { get stage() { return made; }, ready: () => done && !rig.lookBack, work(until) { while (!done && performance.now() < until) { const at = steps.next(); steps_++; if (at.value === NEXT) break; made = at.value ?? made; done = at.done; } game.loading = { steps: steps_, done }; }, cancel() { if (made) { if (made.cellar) { scene.remove(made.cellar); made.cellar.traverse(o => o.geometry?.dispose()); } raze(made); } made = null; } };
    },
    arrive(made, dz, shaft) {
      origin.z += dz; origin.phase = ((origin.phase + dz) % ORIGIN_STEP + ORIGIN_STEP) % ORIGIN_STEP; const back = passage.want < 0; settleIn(made); made.world.settle(); vegetation.rebase(); landmarks.rebase(); places.rebase(); if (overlookModel) overlookModel.group.visible = true;
      const way = back ? terrain.spur(shaft.fork.s + 10).road : road; if (back) tube.entry(way, shaft.fork); else tube.exit(way, shaft.fork, -dz); game.last = overlooks.passed(shaft.fork.s + (back ? 0 : FORK.exit)); game.path = null; turning?.use(way, dz); if (!back && turning) { traffic = game.traffic = turning; turning.quiet = false; turning.share = 1; turning.from = shaft.fork.s + FORK.straight; turning = null; } game.seen = { time: passage.time, dz }; const old = husk; husk = null; setTimeout(() => { if (!disposed && old) raze(old); }, 1500); emit('tunnel', false);
    },
  });
  /** The road the car is on: the main one, the one that parts from it, or the shaft. */
  const pathNow = () => passage?.shaft?.road ?? (car.surface.side ? terrain.spur(car.surface.s)?.road : null) ?? road;
  const land = () => passage?.shaft?.terrain ?? terrain;
  /** 0 outside, 1 well inside a tunnel. */
  function depthIn(near = -2, far = 26) { const q = car.surface; if (passage?.shaft) return 1; if (!q.tunnel) return 0; const k = road.tunnel(q.s) ?? terrain.spur(q.s)?.fork; return k ? smoothstep(near, far, Math.min(q.s - k.s - FORK.portal, FORK.exit - q.s + k.s)) : 0; }

  function buildWorld(seed, curves, layout, turns = []) {
    fairJob = null; if (passage?.shaft) { passage.job?.cancel?.(); if (overlookModel) overlookModel.group.visible = true; } if (husk) { raze(husk); husk = null; } else if (world) raze(current()); tube.clear(); turning = null; origin.phase = 0; game.path = null; passage = game.passage = newPassage();
    const steps = raise(seed, curves, layout, turns); let at = steps.next(); while (!at.done) at = steps.next(); settleIn(at.value);
    const distance = car?.motion.distance ?? 0; car = createCar({ road, terrain, hasRail: terrain.hasRail, solids: () => obstacles, contact, vehicle }); car.motion.distance = distance; car.transmission = settings.transmission; game.car = car;
  }

  const game = { state: 'loading', camera: Math.max(0, DRIVE_CAMS.indexOf(settings.camera)), hour, timeFlow: settings.timeFlow, listeners: new Set(), stats: { trip: 0, top: 0, time: 0 }, fps: 60, frameMs: 16, idle: 0, cruise: 0 };
  const emit = (type, data) => { for (const l of game.listeners) l(type, data); };
  const groundAt = (x, z) => land().top(x + origin.x, z + origin.z), rig = createCameraRig(camera, groundAt); rig.motionScale = settings.cameraMotion;
  const effects = createEffects({ groundAt: (x, z) => land().surface(x + origin.x, z + origin.z, probe).height }); scene.add(effects.group); cleanup.push(() => effects.dispose());

  function applyTime(hour, force) { atmosphere.weather.over = weather.over; atmosphere.weather.cloud = weather.cloud; atmosphere.setTime(hour); game.hour = atmosphere.hour; atmosphere.refresh(); if (force) atmosphere.updateEnv(scene); }
  function parkAt(s) { car.place(s, PARK.lateral, PARK.yaw); rig.reset(car.motion.yaw); }
  const blink = change => { if (sinking || (blinking && !blinking.done)) return false; blinking = { t: 0.18 * (1 - post.fade), done: false, change }; return true; };
  // Setting the size of a canvas wipes it, so that may only happen right before a frame is drawn. Everything that wants
  // a new size only asks for it here. Doing it at once, after a frame, showed as a black flash.
  let stale = false; const resize = () => { stale = true; };
  const applySize = () => {
    stale = false;
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), k = dpr * Math.min(quality.scale * Math.min(1, Math.sqrt(2.2e6 / (w * h * dpr * dpr))), Math.sqrt(quality.cap / (w * h * dpr * dpr))), n = quality.match ? k : dpr, cw = Math.round(w * n), ch = Math.round(h * n);
    post.samples = quality.samples; post.ao = quality.ao; post.mirror = quality.ao; post.mips = quality.mips; post.setSize(w * k * game.dynamicScale, h * k * game.dynamicScale);
    if (canvas.width !== cw || canvas.height !== ch) { renderer.setPixelRatio(1); renderer.setSize(cw, ch, false); } camera.aspect = w / h; camera.updateProjectionMatrix(); post.cut();
  };
  const governor = game.governor = createGovernor({ floor: PHONE ? 0.5 : 0.6 }); game.phone = PHONE;
  game.dynamicScale = 1; game.recorder = createRecorder(); game.cost = { logic: 0, draw: 0, sound: 0, hud: 0 };

  buildWorld(settings.seed, settings.curves, undefined, earlier?.turns);
  /** The overlook this drive will start from next time: the last one passed, with the trip as it stood there. */
  const mark = n => { game.last = n; game.mark = { n, s: Math.round(terrain.viewpoint(n).s), trip: game.stats.trip, top: game.stats.top, time: game.stats.time, turns: road.options.turns.slice() }; };
  { const n = earlier ? overlooks.passed(earlier.s) : 0, { s } = terrain.viewpoint(n); if (earlier) { game.stats = { trip: Math.max(0, earlier.trip - Math.max(0, earlier.s - s)), top: earlier.top, time: earlier.time }; game.midway = true; } mark(n); parkAt(s); applyTime(hour, true); } // older saves hold a point between two overlooks
  const span = () => ({ ahead: quality.view, behind: game.viewing == null ? 640 : 1900 });
  // Build the visible world in slices so the loading screen keeps moving.
  { const total = Math.ceil((quality.view + 640) / 64); let n = 0; world.rebase(car.motion.x, car.motion.z); while (world.update(car.motion.z, { ...span(), budget: 3 })) { n += 3; onProgress?.(0.6 + 0.28 * Math.min(1, n / total), 'Laying the road'); await new Promise(r => setTimeout(r)); if (disposed) return null; } }
  applySize(); onProgress?.(0.9, 'Waiting for the light');

  const view = { x: 0, y: 0, z: 0, lights: 0, glow: 1, dash: 1, contact: 0.8, cockpit: false, clock: '' }, forward = new THREE.Vector3(), snap = new THREE.Vector3(), idleInput = { throttle: 0, brake: 0, steer: 0, handbrake: true };
  let shoreClock = 1, fairClock = 0, last = performance.now(), envClock = 0, skyClock = 0, rebased = false, raf = 0;

  // --- A stop at work: what its play asks for beyond moving its own things -------------------------------------------------
  const cup = Object.assign([{ k: 'cup', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, s: 1, hidden: false }], { on: null, spot: new THREE.Vector3(), at: new THREE.Vector3() }), ray = new THREE.Raycaster();
  /** The coffee from the van, on top of the dashboard for the next ten kilometres. Seen from the seat only. */
  function cupAt() {
    if (!(game.cup > 0) || !rig.within || !car.spec.eye) return undefined;
    if (cup.on !== model) { cup.on = model; const e = car.spec.eye, side = e[0] > 0.05 ? -1 : 1; let best = null; model.root.updateMatrixWorld(true); for (const out of [0.75, 0.62, 0.88]) for (const across of [0.42, 0.32, 0.52]) { const from = model.body.localToWorld(new THREE.Vector3(e[0] + side * across, e[1] + 0.02, e[2] + out)), down = new THREE.Vector3(0, -1, 0).transformDirection(model.body.matrixWorld); ray.set(from, down); ray.far = 0.6; const hit = ray.intersectObjects(model.body.children, true).find(h => h.object.visible && !/glass/.test(h.object.name)); if (hit && hit.distance > 0.1 && (!best || hit.distance < best.distance)) best = hit; } cup.none = !best; if (best) cup.spot.copy(model.body.worldToLocal(best.point.clone())); }
    if (cup.none) return undefined; model.root.updateMatrixWorld(true); model.body.localToWorld(cup.at.copy(cup.spot)); const c = cup[0]; c.x = cup.at.x + origin.x; c.y = cup.at.y; c.z = cup.at.z + origin.z; c.yaw = car.pose.yaw; c.pitch = car.pose.groundPitch; c.roll = car.pose.groundRoll; return cup;
  }
  /** Is the camera under the roof of a barn one can park in? */
  function sheltered() { const n = overlooks.nearest(car.surface.s ?? 0), o = overlooks.plan(n) === 'rainbarn' ? overlooks.get(n) : null; if (!o) return false; const dx = camera.position.x + origin.x - o.pad.x, dz = camera.position.z + origin.z - o.pad.z, out = dz * o.pad.sin - dx * o.pad.cos, along = dx * o.pad.sin + dz * o.pad.cos; return out > 6.8 && out < 17.8 && Math.abs(along) < 8.6; }
  const playInput = { tap: false, held: false, steer: 0, y: 0 }, usual = () => settings.weather; let skyAsked = null;
  function playOn(dt) {
    const p = game.play, i = input.state, w = p.want; p.env.night = U.uNight.value; p.env.rain = weather.rain; p.env.hour = game.hour;
    playInput.held = !!i.act || !!p.pressed; playInput.tap = p.tapNext; p.tapNext = false; playInput.steer = clamp(i.steer + (i.lookX || 0) + (p.nudge?.x ?? 0), -3, 3); playInput.y = clamp(-(i.lookY || 0) + (p.nudge?.y ?? 0), -3, 3); if (p.nudge) p.nudge.x = p.nudge.y = 0;
    p.update(dt, playInput); for (const s of p.said) emit('moment', s); rig.stop = p;
    if (w.hours) game.hour = (game.hour + dt * w.hours) % 24; if (w.sky && w.sky !== skyAsked) { skyAsked = w.sky; weather.set(w.sky); } if (w.rush > 1) for (let k = 1; k < w.rush; k++) weather.update(dt);
    if (w.clean) car.grime = Math.min(car.grime, 1 - w.clean); if (w.cup) { w.cup = false; game.cup = 10000; } if (w.song) { w.song = false; emit('song'); } if (w.horn) { w.horn = false; emit('horn'); } if (w.photo) { w.photo = false; emit('snap'); }
    if (i.throttle > 0.3 || i.brake > 0.3) game.leaveStop();
  }

  function frame(dt) {
    U.uTime.value = (U.uTime.value + dt) % 3600;
    const driving = game.state === 'drive', live = game.state !== 'pause' && game.state !== 'photo', controls = driving ? input.state : idleInput;
    if (live && game.timeFlow > 0 && driving) { game.hour = (game.hour + dt * game.timeFlow / 60) % 24; }
    // Weather first: light, road and tyres all follow it.
    if (live) weather.update(dt); car.wetness = weather.wet * (1 - (game.deep ?? 0)); U.uWet.value = weather.wet; U.uRain.value = weather.rain; U.uGust.value = weather.wind; U.uFlash.value = weather.flash * (settings.cameraMotion < 0.3 ? 0.35 : 1); U.uBolt.value.set(weather.boltAt, weather.boltSeed); scene.environmentIntensity = 1 + U.uFlash.value * lerp(0.6, 2.4, U.uNight.value); if (weather.thunder && live) emit('thunder', weather.thunder);
    if (live) {
      let c = game.autopilot ? game.autopilot() : controls;
      if (driving && game.cruise) { if (c.brake > 0.05 || c.handbrake) { game.cruise = 0; emit('cruise', 0); } else if (c.throttle < 0.05) c = { ...c, throttle: clamp((game.cruise - car.motion.speed) * 0.6 + 0.22, 0, 1) }; }
      if (game.state === 'stop' && game.play) playOn(dt);
      if (game.race) c = game.race.controls(c, dt);
      const away = !!passage.shaft; obstacles = away || car.surface.tunnel ? [] : terrain.pier.solids(car.motion.x, car.motion.z, 14, overlooks.solids(car.motion.x, car.motion.z, car.surface.s, world.near(car.motion.x, car.motion.z, 14, vegetation.trunks(car.motion.x, car.motion.z, 14, moments.solids(car.motion.x, car.motion.z, [])))));
      const before = car.motion.distance; car.update(dt, c); game.race?.update(dt); game.stuck = (c.throttle > 0.4 || c.brake > 0.4) && !c.handbrake && car.motion.speed < 0.6 ? (game.stuck ?? 0) + dt : 0; // on the pedal and going nowhere, in seconds
      if (!passage.shaft) { const q = car.surface, k = road.regions.forkNear(q.s ?? 0), d = k ? q.s - k.s : -1e9; if (k && !k.taken && d > -900 && d < FORK.exit) tube.entry(terrain.spur(k.s + 10).road, k); else if (!k?.taken || d > FORK.exit + 900) tube.clear(); }
      try { if (passage.job) passage.job.work(performance.now() + (game.loadMs ?? 7)); passage.update(dt, car, current()); if (passage.shaft && passage.time > PATIENCE) throw new Error('the tunnel took too long'); }
      catch (e) { console.warn('Out by the old road:', e); const { fork } = passage.shaft, turns = passage.turns; blink(() => { game.toTurns(turns, fork.s + FORK.tail); }); passage.job = { ready: () => false, work() {}, cancel() {} }; passage.time = -1e9; }
      // Into the sea: fade out, then put the car back on the road.
      if (car.pose.y < -0.5 && !sinking) { sinking = 0.001; emit('splash'); }
      if (sinking) { sinking += dt; post.fade = sinking < 0.55 ? 1 - sinking / 0.55 : Math.min(1, (sinking - 0.55) / 0.7); if (sinking >= 0.55 && car.pose.y < 0) game.resetCar(); if (sinking > 1.25) { sinking = 0; post.fade = 1; } }
      if (driving) { const d = car.motion.distance - before; game.stats.trip += d; if (game.cup > 0) game.cup -= d; car.grime = clamp(car.grime + d * ((car.surface.dirt ?? 0) * (0.0009 + 0.0022 * weather.wet) + 0.000006 + 0.00002 * weather.wet) - dt * weather.rain * 0.0008, 0, 1); game.stats.time += dt; game.stats.top = Math.max(game.stats.top, car.motion.speed); }
      if (!game.still || !traffic.cars.length) {
        const on = car.surface, dusk = Math.max(U.uNight.value, game.deep ?? 0), along = q => car.motion.vx * Math.sin(q.heading) + car.motion.vz * Math.cos(q.heading), k = passage.shaft ? null : road.regions.forkNear(on.s ?? 0), beside = k && !k.taken && Math.abs(on.s - k.s) < 1100, shaftOn = !!passage.shaft;
        if (beside && turning?.fork !== k) turning = createTurning({ fork: k, road: terrain.spur(k.s + 10).road, seed: road.seed, level: settings.traffic }); else if (!beside && !shaftOn && turning) { turning = null; traffic.merging = null; }
        const main = on.side ? road.project(car.motion.x, car.motion.z, {}) : on, side = on.side || shaftOn;
        if (!shaftOn) traffic.update(dt, { s: main.s, lateral: main.lateral, v: along(main) }, dusk, weather.wet); if (turning) { turning.level = settings.traffic; turning.turn(dt, shaftOn ? null : traffic, { s: on.s, lateral: on.lateral, v: along(on) }, !side, dusk, weather.wet); }
        game.nearby = turning && !shaftOn ? [...traffic.cars, ...turning.cars] : (turning ?? traffic).cars; for (const t of [shaftOn ? null : traffic, turning]) { if (!t) continue; if (t.honk) emit('honk', t.honk); if (t.nearMiss && driving) { emit('near', t.nearMiss); input.rumble(0.12, 120, 0.4); } }
      }
      if (!passage.shaft && !car.surface.side && !game.race && (driving || moments.now)) { // surprises
        const q = car.surface, m = car.motion, along = m.vx * Math.sin(q.heading) + m.vz * Math.cos(q.heading), facing = Math.cos(m.yaw - q.heading) < 0 ? -1 : 1; if (moments.now ? !game.testing || game.staging : !game.testing) { const had = moments.now, on = moments.update(dt, { s: q.s, d: q.lateral, v: Math.abs(along), dir: Math.abs(along) > 2 ? Math.sign(along) : facing, x: m.x, y: car.pose.y ?? m.y, z: m.z, yaw: m.yaw }, { night: U.uNight.value, rain: weather.rain, fog: weather.fog, wind: weather.wind, cloud: weather.cloud }, traffic.cars); if (on && on !== had) emit('surprise', on.kind); for (const w of on?.said ?? []) emit('moment', { say: w, kind: on.kind, at: on.sound?.at ?? on.parts[0] }); }
        const stop = moments.block(); if (!turning) traffic.merging = stop === null ? null : () => [{ s: stop, length: 9, v: 0 }];
      }
      if (driving && !game.testing && !game.race && !passage.shaft && !car.surface.tunnel) { const n = overlooks.passed(car.surface.s ?? 0); if (n !== game.last) { const past = Math.max(n, game.last); mark(past); game.last = n; } }
      if (car.landing > 0.9) { input.rumble(clamp(car.landing / 6, 0.2, 0.9), 150); emit('landing', car.landing); }
      if (car.impact > 0.6) { rig.shake = Math.min(1, rig.shake + car.impact * 0.09); input.rumble(clamp(car.impact / 9, 0.2, 1), 180); emit('impact', car.impact); }
    }
    const m = car.motion, p = car.pose; shoreClock += dt; if (shoreClock > 0.3) { shoreClock = 0; game.shore = depthIn() > 0.3 ? 900 : terrain.shoreline(m.z, 0) - car.surface.lateral; }
    const away = !!passage.shaft, deep = game.deep = depthIn(); fairClock += dt; if (!away && (fairJob || fairClock > 1)) { fairClock = 0; nextFair(car.surface.s ?? START_S); }
    if (world.rebase(m.x, m.z)) { vegetation.rebase(); landmarks.rebase(); places.rebase(); rebased = true; }
    if (!away) { const k = road.tunnel(car.surface.s ?? 0); game.built = world.update(k ? Math.max(m.z, road.at(k.s + FORK.exit, {}).z) : m.z, { ...span(), budget: 1 }); }
    view.x = p.x - origin.x; view.y = p.ground + p.lift; view.z = p.z - origin.z;
    // Sky and reflections follow the clock without a visible step.
    skyClock += dt; envClock += dt; if (Math.abs(game.hour - atmosphere.hour) > 0.004 || Math.abs(weather.over - atmosphere.weather.over) + Math.abs(weather.cloud - atmosphere.weather.cloud) > 0.0015 || skyClock > 5) { skyClock = 0; applyTime(game.hour, false); } if (envClock > (game.scrub ? 0.12 : quality.lite ? 8 : 2.5) && Math.abs(game.hour - (game.envHour ?? -9)) * 50 + Math.abs(weather.over - (game.envOver ?? -9)) * 40 > 1) { envClock = 0; game.envHour = game.hour; game.envOver = weather.over; atmosphere.updateEnv(scene); }
    const dark = smoothstep(0.10, -0.03, U.uSunDir.value.y), wantLights = game.state === 'stop' ? 0 : game.lights === 'on' ? 1 : game.lights === 'off' ? 0 : dark > 0.25 || weather.rain > 0.12 || weather.fog > 7 || deep > 0.2 ? 1 : 0;
    const night = U.uNight.value; game.night = night; view.lights = wantLights; view.glow = lerp(1.3, 0.55, night); view.dash = lerp(1.5, 0.10, night); view.contact = lerp(0.62, 0.85, 1 - atmosphere.day); view.cockpit = rig.within; view.lite = quality.lite && (game.testing || !['menu', 'photo'].includes(game.state)); view.dark = Math.max(night, deep * 0.9); game.cabin = !!model.cabin && view.cockpit; post.near = game.cabin ? 1.5 : 0; if (game.cabin) { const s = view.see ??= {}, mph = settings.units === 'mph', nx = overlooks.next(car.surface.s ?? 0); s.mph = mph; s.lite = quality.lite; s.speed = m.speed * (mph ? 2.23694 : 3.6); s.rpm = m.rpm * car.spec.engine.rev; s.gear = m.gear; s.reverse = m.reverse; s.trip = game.stats.trip; s.overlook = nx.distance; s.cruise = game.cruise ? 1 : 0; s.refused = m.refused > 0; s.red = m.rpm > 6900 ? 1 : 0; s.clock = view.clock; setAhead(overlooks.plan(nx.n)); } const hh = Math.floor(game.hour); view.clock = `${String(hh).padStart(2, '0')}:${String(Math.floor((game.hour - hh) * 60)).padStart(2, '0')}`;
    { // In the showroom the old car pulls away while the new one rolls into its place.
      const nose = [Math.sin(p.yaw), Math.cos(p.yaw)], at = off => ({ ...view, x: view.x + nose[0] * off, z: view.z + nose[1] * off, y: view.y + (off ? groundAt(view.x + nose[0] * off, view.z + nose[1] * off) - groundAt(view.x, view.z) : 0) }), rolling = (v, off, rate) => { const w = car.wheels.map(q => ({ ...q, spin: q.spin + off / rate })); return { ...car, wheels: w, pose: v ? { ...p, pitch: v } : p }; };
      if (leaving) { leaving.t += dt; const t = leaving.t, off = 4.2 * t * t; leaving.model.update(rolling(-0.03, off, 0.33), dt, at(off)); if (t > 2.6) { scene.remove(leaving.model.root); leaving = null; } }
      if (arriving < 1) { arriving = Math.min(1, arriving + dt / 1.7); const k = (1 - arriving) ** 2.4, off = -22 * k; model.update(rolling(arriving > 0.75 && arriving < 0.98 ? 0.018 * Math.sin((arriving - 0.75) / 0.23 * Math.PI) : 0, off, car.spec.wheelRadius), dt, at(off)); } else model.update(car, dt, view); }
    game.race?.draw(dt, view, camera); if (live) effects.update(dt, car); { const q = car.spec; U.uCarSize.value.set(q.lamp.z, q.lamp.y, q.length / 2 + 0.12, q.halfWidth + 0.05); }
    forward.set(0, 0, 1).applyQuaternion(model.root.quaternion); U.uCarPos.value.copy(model.root.position); U.uCarDir.value.copy(forward); U.uHead.value = model.lamp.head * lerp(9, 8, night) * (1 - 0.35 * weather.over * atmosphere.day); U.uTail.value = (model.lamp.head * 0.05 + model.lamp.tail * 0.5) * lerp(1.6, 0.75, night);
    { const q = car.surface, reach = m.speed * 1.3, on = Math.abs(q.lateral ?? 99) < 9 && Math.cos(m.yaw - (q.heading ?? 0)) > 0.5; view.bend = on ? pathNow().at((q.s ?? 0) + reach, probe).heading - q.heading : 0; }
    rig.lookBack = driving && input.state.lookBack; rig.look.yaw = damp(rig.look.yaw, driving ? (input.state.lookX || 0) * -1.6 : 0, 8, dt); rig.look.pitch = damp(rig.look.pitch, driving ? (input.state.lookY || 0) * 0.35 : 0, 8, dt);
    game.path = pathNow(); if (away || game.race) game.parkedAt = null; else { // Overlooks: which is near, are we parked at one, and what is the viewer pointed at?
      const q = car.surface, here = overlooks.nearest(q.s ?? 0), other = overlooks.next(q.s ?? 0).n; game.parkedAt = driving ? overlooks.parkedAt(q.s, q.lateral, m.speed) : game.parkedAt; const a = overlooks.get(game.viewing ?? here), b = overlooks.get(other === a.n ? other + 1 : other); { const n = Math.max(a.n, b.n) + 1; if (overlooks.ready(n)) overlookModel?.prepare(overlooks.get(n)); else for (let i = 0; i < 2; i++) overlooks.prepare(n); } overlookModel?.update(dt * (live ? 1 : 0), [a, b], view, weather.storm, game.state === 'viewer' ? { n: a.n, yaw: rig.viewer.yaw, pitch: rig.viewer.pitch } : null);
      if (game.state === 'viewer') {
        const o = a, w = rig.viewer, i = input.state, ease = w.fov / 9; w.since += dt; w.yaw += (-i.steer - (i.lookX || 0)) * 0.34 * ease * dt; w.pitch += ((i.throttle - i.brake) - (i.lookY || 0)) * 0.22 * ease * dt;
        w.yaw = clamp(w.yaw, o.viewer.out - 1.15, o.viewer.out + 1.15); w.pitch = clamp(w.pitch, -0.22, 0.36); w.x = o.viewer.x - origin.x; w.y = o.viewer.eye; w.z = o.viewer.z - origin.z;
        const t = overlookModel?.live; if (t?.kind) {
          const dx = t.x - w.x, dy = t.y - w.y, dz = t.z - w.z, d = Math.hypot(dx, dz), turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - w.yaw), Math.cos(Math.atan2(dx, dz) - w.yaw)), rise = Math.atan2(dy, d) - w.pitch, off = Math.hypot(turn, rise), unit = w.fov * Math.PI / 180 / 90; // unit: one unit of the eyepiece drawing
          w.kind = t.kind; w.held = off < Math.max(9.5 * unit, SIGHTS[t.kind].radius / d * 1.15) ? Math.min(1, w.held + dt / 1.1) : Math.max(0, w.held - dt * 1.5);
          w.point = Math.atan2(-rise, -turn); w.lost = damp(w.lost, !w.found && w.since > 2.2 && off > 17 * unit ? 1 : 0, 5, dt); // which way it is, and whether you need telling
          const close = 1 - smoothstep(0.05, 0.20, off); w.fov = damp(w.fov, w.found ? clamp(SIGHTS[t.kind].size / d * 57.3 / 0.46, 1.8, 9) : lerp(16, 8.5, close), w.found ? 2.6 : 1.8, dt); // wide to search with; once found, close in until it nearly fills the glass
          if (w.found && Math.abs(i.steer) + Math.abs(i.throttle - i.brake) + Math.abs(i.lookX || 0) + Math.abs(i.lookY || 0) < 0.05) { const k = 1 - Math.exp(-dt * 11); w.yaw += turn * k; w.pitch += rise * k; } // and stay with it, unless you look away
          if (w.held >= 1 && !w.found) { w.found = true; emit('sighted', { kind: t.kind, n: o.n, ...SIGHTS[t.kind], ...(t.swapped ? { line: STORM_LINE } : null) }); }
        }
      } }
    // A blink: the picture closes, the view changes while it is dark, and it opens again. Used between the seat and the
    // coin viewer, because any path the camera could fly there goes through the car.
    if (blinking) { blinking.t += dt; if (!blinking.done && blinking.t >= 0.18) { blinking.done = true; blinking.change(); post.cut(); } post.fade = blinking.done ? Math.min(1, (blinking.t - 0.18) / 0.32) : 1 - blinking.t / 0.18; if (blinking.t >= 0.5) { blinking = null; post.fade = 1; } }
    rig.update(dt, car, view);
    // No view through a tunnel's walls: whatever shot it is, the camera stays inside with the car.
    if (deep > 0 && rig.mode !== 'cockpit' && rig.mode !== 'bonnet') { const c = camera.position, on = pathNow(), s = on.sAtZ(c.z + origin.z), k = passage.shaft?.fork ?? road.tunnel(car.surface.s) ?? terrain.spur(car.surface.s)?.fork; if (away || (k && s > k.s + FORK.portal + 0.5 && s < k.s + FORK.exit - 0.5)) { const f = on.at(s, probe), lat = clamp((f.x - c.x - origin.x) * Math.cos(f.heading), 0.7 - SHAFT.half, SHAFT.half - 0.7), top = f.y + lerp(4.7, 3.5, Math.abs(lat) / SHAFT.half); const x = f.x - Math.cos(f.heading) * lat - origin.x; if (Math.abs(x - c.x) > 1e-4 || c.y > top || c.y < f.y + 0.3) { c.x = x; c.y = clamp(c.y, f.y + 0.3, top); camera.updateMatrixWorld(); } } }
    if (rebased) { post.cut(); rain.cut(); rebased = false; } rain.update(dt, camera, weather.rain * (1 - smoothstep(0, 0.4, deep)), weather.wind, sheltered() ? 9 : rig.mode === 'cockpit' ? Math.max(2.1, car.spec.length * 0.42) : 0.8); trafficModel?.update(game.nearby ?? traffic.cars, camera, Math.max(dark, deep, weather.rain > 0.12 || weather.fog > 7 ? 0.75 : 0), U, U.uTime.value, shadowCam);
    { const glass = rig.mode === 'cockpit' || rig.mode === 'bonnet' ? 1 : game.state === 'photo' ? 0 : 0.42; post.drops = rig.mode === 'viewer' || rig.mode === 'stop' || sheltered() ? 0 : damp(post.drops, smoothstep(0.05, 0.9, weather.rain) * glass, 1.4, dt); post.slide = damp(post.slide, -smoothstep(8, 40, m.speed) * 1.6 + 0.10, 2, dt); post.fog = rig.mode === 'viewer' ? Math.min(weather.fog, 1 + (weather.fog - 1) * 0.12) : weather.fog; post.fog = lerp(post.fog, 0, deep); post.inside = rig.mode === 'cockpit' || rig.mode === 'bonnet'; post.floor = post.floor ? damp(post.floor, view.y, 1.2, dt) : view.y; }
    // Key light: a single crisp shadow map centred ahead of the camera.
    camera.getWorldDirection(forward); const reach = driving ? quality.reach : 30, ahead = driving ? quality.reach * 0.62 : 6; snap.set(camera.position.x + forward.x * ahead, view.y, camera.position.z + forward.z * ahead); const texel = reach * 2 / quality.shadow; key.position.copy(U.uKeyDir.value).multiplyScalar(200).add(snap); key.target.position.copy(snap); key.updateMatrixWorld(); key.target.updateMatrixWorld();
    shadowCam.left = -reach; shadowCam.right = reach; shadowCam.top = reach; shadowCam.bottom = -reach; shadowCam.updateProjectionMatrix(); shadowCam.position.copy(key.position); shadowCam.lookAt(snap); shadowCam.updateMatrixWorld(); { const v = snap.clone().applyMatrix4(shadowCam.matrixWorldInverse.copy(shadowCam.matrixWorld).invert()); const ex = shadowCam.matrixWorld.elements, dx = Math.round((ex[0] * (snap.x + origin.x) + ex[1] * snap.y + ex[2] * (snap.z + origin.z)) / texel) * texel - (ex[0] * (snap.x + origin.x) + ex[1] * snap.y + ex[2] * (snap.z + origin.z)), dy = Math.round((ex[4] * (snap.x + origin.x) + ex[5] * snap.y + ex[6] * (snap.z + origin.z)) / texel) * texel - (ex[4] * (snap.x + origin.x) + ex[5] * snap.y + ex[6] * (snap.z + origin.z)); void v; key.position.x += ex[0] * dx + ex[4] * dy; key.position.y += ex[1] * dx + ex[5] * dy; key.position.z += ex[2] * dx + ex[6] * dy; key.target.position.x += ex[0] * dx + ex[4] * dy; key.target.position.y += ex[1] * dx + ex[5] * dy; key.target.position.z += ex[2] * dx + ex[6] * dy; }
    key.color.copy(U.uKeyColor.value); { const peak = Math.max(key.color.r, key.color.g, key.color.b, 1e-4); key.color.multiplyScalar(1 / peak); const dim = depthIn(6, 125); key.intensity = away ? 0 : peak; scene.environmentIntensity *= lerp(1, 0.16, dim); } // the tube shades the car; outside stays as bright as it is, seen from in here
    vegetation.setShade(snap.x + origin.x, snap.y, snap.z + origin.z, reach, U.uKeyDir.value); tube.update(car.motion.z, U.uNight.value, deep); if (away) { post.uniforms.uGlow.value.w = 0; post.uniforms.uBeam.value = 0; } else { { const own = road.tunnel(car.surface.s ?? 0), aside = !own && car.surface.tunnel ? terrain.spur(car.surface.s) : null, at = own ? road.at(own.s + FORK.exit, probe) : aside ? aside.road.at(aside.fork.s + FORK.portal, probe) : null; // inside, the trees and grass at the mouth are the ones to have ready
      if (at) vegetation.update(at.x, at.z, 0, own ? 1 : -1); else vegetation.update(camera.position.x + origin.x, camera.position.z + origin.z, forward.x, forward.z, false, Math.tan(Math.min(1.42, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + 0.16))); } momentModels.update(live ? dt : 0, passage.shaft ? null : moments.now, game.play?.parts ?? cupAt()); landmarks.update(dt, post, camera); places.update(dt, camera, post.height, post); { // the bursts light up the whole bay, and the car with it
      const k = fireworks.update(live ? dt : 0, U.uNight.value, weather.storm ?? 0, places.state.near, post.height * camera.projectionMatrix.elements[5] * 0.5); const lamplit = U.uNight.value * smoothstep(95, 45, places.state.near); if (lamplit > 0.01) { scene.environmentIntensity += lamplit * 1.7; } if (k > 0.002) { scene.environmentIntensity += k * 2.6; key.color.lerp(fireworks.tint, k * 0.7); key.intensity += k * 1.5; } } }
    post.exposure = atmosphere.exposure * settings.brightness; post.motionBlur = quality.blur ? settings.motionBlur * (driving ? 0.55 : 0) : 0; post.bloom = lerp(0.05, 0.11, night);
    atmosphere.keepClouds(); game.without?.(); if (stale) applySize(); if (game.repeat) post.finish(); const t0 = performance.now(); renderer.info.reset(); if (game.repeat) { post.aside(true); for (let i = 0; i < game.repeat; i++) post.render(scene, camera, dt); game.askMs = (performance.now() - t0) / game.repeat; post.finish(); } else post.render(scene, camera, dt); game.drawing = performance.now() - t0; if (game.repeat) { post.aside(false); post.show(); } game.gpuMs = game.cost.draw = game.drawing / (game.repeat || 1); game.draws = renderer.info.render.calls; game.triangles = renderer.info.render.triangles;
  }

  let waiting = null, before = null; game.race = null; cleanup.push(() => waiting?.dispose());
  function lineUp(plan) {
    const s = waiting, curves = plan.curves ?? s.curves, same = game.race && road.options.seed === plan.seed && road.options.curves === curves; s.plan = { ...plan, curves }; s.clear(); game.race = null; game.cruise = 0; effects.clear(); traffic.clear(); if (!same) buildWorld(plan.seed, curves); const me = s.line(); traffic.level = 'none'; game.goTo(me.s, me.d); traffic.level = 'none'; game.race = s; game.stuck = 0;
  }
  // a race: the other cars, and the drive it interrupts
  let change = 0; game.changing = null;
  function setLevel() {
    Object.assign(quality, tier(settings.quality)); if (LITE.on !== quality.lite) { LITE.on = quality.lite; scene.traverse(o => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; }); }
    governor.reset(); key.shadow.mapSize.set(quality.shadow, quality.shadow); key.shadow.map?.dispose(); key.shadow.map = null; vegetation.setQuality(quality); world.setLite(quality.lite); trafficModel?.setLite(quality.lite); trafficShadows(); game.dynamicScale = 1; resize();
  }
  // Every car on the road has a soft blot under it anyway; the exact shadow costs eighteen draw commands.
  const trafficShadows = () => trafficModel?.group.traverse(o => { if (o.isMesh) { o.userData.shades ??= o.castShadow; o.castShadow = o.userData.shades && quality.trafficShadows; } });
  function adapt(ms) { // lower resolution before ever dropping frames
    if (game.testing ? !game.governed : !settings.adaptive || game.state !== 'drive') return;
    const to = governor.step(ms, game.dynamicScale); if (to !== game.dynamicScale) { (game.steps ??= []).push(`${game.dynamicScale.toFixed(2)} to ${to.toFixed(2)} at ${governor.mean.toFixed(1)} ms`); if (game.steps.length > 20) game.steps.shift(); game.dynamicScale = to; resize(); }
  }
  const queue = game.queue = createQueue(renderer.getContext());
  function loop(now) {
    raf = requestAnimationFrame(loop); const ms = now - last; if (PHONE && tooSoon(ms)) return; if (!game.unpaced && queue.full(ms)) return; last = now; if (ms <= 0) return; const dt = Math.min(ms / 1000, 0.1); game.frameMs = ms; game.fps = damp(game.fps, 1000 / ms, 3, dt);
    try {
      keepShaders(); const a = performance.now(); input.update(dt); frame(dt); queue.sent(); const b = performance.now(); audio?.update(dt, game, rig, U); const c = performance.now(); emit('frame', dt); const k = game.cost; k.logic = b - a - game.drawing; k.sound = c - b; k.hud = performance.now() - c;
      game.recorder.add(ms, k, { scale: game.dynamicScale, state: game.testing ? 'test' : game.state, built: game.built, programs: renderer.info.programs.length, textures: renderer.info.memory.textures }); adapt(ms);
    } catch (error) { cancelAnimationFrame(raf); onError?.(error); }
  }

  // Compile everything before the first visible frame.
  rig.mode = 'menu'; vegetation.update(car.motion.x, car.motion.z, 0, 1, true); game.state = 'menu'; await renderer.compileAsync?.(scene, camera); await readyShaders(renderer, new THREE.Scene(), camera, LITE.on, [...post.passes, atmosphere.keptPass]); if (disposed) return null; { const casts = shadowCast([...vegetation.shadowSorts, { material: materials.metal }, { material: materials.metal, sort: 'many' }, { material: materials.metal, sort: 'jointed' }], model.root.position); scene.add(casts); game.testing = true; frame(1 / 60); const hide = showUnseen(renderer, scene); post.render(scene, camera, 1 / 60); hide(); game.testing = false; frame(1 / 60); keepShaders(); scene.remove(casts); } onProgress?.(1, 'Ready');
  const onLost = e => { e.preventDefault(); cancelAnimationFrame(raf); onError?.(new Error('The graphics device was reset.')); }; canvas.addEventListener('webglcontextlost', onLost); const ro = new ResizeObserver(() => resize()); ro.observe(canvas); cleanup.push(() => ro.disconnect(), () => canvas.removeEventListener('webglcontextlost', onLost));

  // Traffic arrives once the game is already playable, so it never delays the start.
  createTrafficModel(renderer).then(async t => { if (disposed) { t.dispose(); return; } scene.add(t.group); await renderer.compileAsync?.(t.group, camera, scene); if (disposed) { t.dispose(); return; } trafficModel = t; t.setLite(quality.lite); trafficShadows(); game.trafficReady = true; }).catch(e => console.warn('Traffic could not be loaded', e)); cleanup.push(() => trafficModel?.dispose());

  // Object.assign copies getter values once, so live ones are defined properly.
  Object.defineProperties(game, { vehicle: { get: () => vehicle }, model: { get: () => model } });
  momentModels.warm(renderer, camera).catch(() => {});
  createOverlookModel(materials).then(async t => { if (disposed) { t.dispose(); return; } await t.warm(renderer, camera, scene); if (disposed) { t.dispose(); return; } overlookModel = t; t.setUnits(settings.units === 'mph'); game.overlooksReady = true; }).catch(e => console.warn('Overlooks could not be loaded', e)); cleanup.push(() => overlookModel?.dispose());

  Object.assign(game, {
    weather, rig, renderer, scene, post, atmosphere, vegetation, settings, frame, view, get camera3() { return camera; },
    on(l) { game.listeners.add(l); return () => game.listeners.delete(l); },
    run() { last = performance.now(); raf = requestAnimationFrame(loop); },
    setState(s) { const from = game.state; if (from === s) return; game.state = s; if (s === 'drive') { game.midway = false; arriving = 1; const seat = DRIVE_CAMS.indexOf('cockpit'); if (!car.spec.eye && game.camera === seat) { game.camera = 0; game.seatless = true; } else if (game.seatless && car.spec.eye) { game.seatless = false; if (settings.camera === 'cockpit') game.camera = seat; } } /* a car without a seat to look from only borrows another view */ if (s === 'drive') { if (from !== 'viewer') game.viewing = null; if (from === 'stop') arriving = 1; rig.to(DRIVE_CAMS[game.camera], from === 'viewer' || from === 'stop' ? 0 : from === 'menu' ? 2.4 : 1.2); } else if (s === 'pause') { game.cruise = 0; rig.to('pause', 1.6); } else if (s === 'menu') rig.to('menu', 2.2); else if (s === 'photo') rig.to('photo', 0.8); else if (s === 'viewer') rig.to('viewer', 0); else if (s === 'stop') rig.to('stop', 0); emit('state', { from, to: s }); },
    cycleCamera() { game.seatless = false; game.camera = (game.camera + 1) % DRIVE_CAMS.length; if (DRIVE_CAMS[game.camera] === 'cockpit' && !car.spec.eye) game.camera++; rig.to(DRIVE_CAMS[game.camera], 0.7); emit('camera', DRIVE_CAMS[game.camera]); },
    setHour(h, scrub = false) { game.hour = ((h % 24) + 24) % 24; game.scrub = scrub; }, setPaint(id) { model.setPaint(id); },
    prefetch(id) { fetchModel(id).catch(() => {}); },
    /** Change car at the overlook. Resolves when the new one is rolling in. */
    async setVehicle(id) { const ticket = ++swap; if (id === vehicle || !VEHICLES[id]) return true; let done; const wait = new Promise(r => { done = r; }); swapping = wait; try { const next = await fetchModel(id); if (disposed || ticket !== swap || (game.state !== 'menu' && !game.testing)) return false; next.setPaint(settings.paint, true); if (quality.lite) await next.lite?.(); scene.add(next.root); await renderer.compileAsync?.(next.root, camera, scene); if (disposed || ticket !== swap || (game.state !== 'menu' && !game.testing)) { if (next !== model) scene.remove(next.root); return false; } if (leaving && leaving.model !== next) scene.remove(leaving.model.root); leaving = { model, t: 0 }; model = next; arriving = 0; vehicle = settings.vehicle = id; car.setVehicle(id); emit('vehicle', id); return true; } catch (e) { console.warn('That car could not be loaded', e); return false; } finally { if (swapping === wait) swapping = null; done(); } },
    toggleCruise() { game.cruise = game.cruise ? 0 : car.motion.speed > 5 ? car.motion.speed : 0; emit('cruise', game.cruise); },
    setWeather(mode, now) { settings.weather = mode; weather.set(mode, now); }, setTraffic(level) { settings.traffic = level; traffic.level = level; if (turning) turning.level = level; },
    resetCar() { if (game.race && (!game.race.rules.running || game.race.rules.mine.end !== null)) return; effects.clear(); const s = car.surface.s; (car.surface.side || passage.shaft ? turning : traffic)?.makeRoom(s); car.place(s, 1.95, 0, pathNow()); rig.reset(car.motion.yaw); post.cut(); emit('reset'); },
    /** Pull up at an overlook in the middle of a drive: the main menu, right there, with the trip still running. */
    /** The same world with other turns taken. */
    toTurns(turns, s) { const o = road.options; buildWorld(o.seed, o.curves, o.layout, turns); if (s !== undefined) game.goTo(s); },
    pullUp(n) { return blink(() => { const { s } = game.mark.n === n ? game.mark : terrain.viewpoint(n); game.cruise = 0; if (passage.shaft || String(road.options.turns) !== String(game.mark.turns)) game.toTurns(game.mark.turns); game.goTo(s, PARK.lateral); parkAt(s); game.midway = true; mark(n); game.setState('menu'); rig.to('menu', 0); }); },
    /** Race: what one can choose, and a way to have the others fetched. See race/session.js. */
    async openRace() {
      while (swapping) { const p = swapping; await p; if (swapping === p) break; }
      const S = await import('./race/session.js'); if (waiting?.vehicle !== vehicle) { waiting?.dispose(); waiting = S.createSession({ game, scene, emit, shades: () => quality.trafficShadows, ready: async o => { await renderer.compileAsync?.(o, camera, scene); }, build: async id => { const m = thin(oneShadow(id === 'halcyon' ? createCarModel(assets) : await loadModel(id)), id); await m.lite(); return m; }, solids: (x, z, s) => overlooks.solids(x, z, s, world.near(x, z, 14, vegetation.trunks(x, z, 14, []))) }); } if (disposed) waiting.dispose();
      const s = waiting; return { ...S, curves: s.curves, bring: n => s.bring(n), best: plan => S.bestTime(plan, s.vehicle), word: plan => S.toWord(plan, s.vehicle) };
    },
    /** To the grid; what was going on before is kept and comes back with leaveRace(). */
    startRace(plan) {
      if (!waiting || waiting.vehicle !== vehicle) return false; return blink(() => { if (!game.race) before = { ...road.options, turns: road.options.turns.slice(), stats: { ...game.stats }, midway: game.midway, mark: { ...game.mark }, last: game.last }; lineUp(plan); game.stats = { trip: 0, top: 0, time: 0 }; game.setState('drive'); rig.to(DRIVE_CAMS[game.camera], 0); emit('race', true); });
    },
    /** For the performance test: a race that drives itself, or none. */
    async stageRace(plan) { if (!plan) { game.race?.clear(); game.race = null; return; } const r = await game.openRace(); await r.bring(plan.rivals); lineUp({ ...r.PLAN, ...plan }); const { rules } = game.race, me = rules.mine, others = rules.field.filter(e => e !== me); game.autopilot = () => (rules.running ? me.driver.drive(1 / 60, others, true) : { throttle: 0, brake: 0, steer: 0, handbrake: true }); },
    leaveRace() {
      if (!game.race) return false; return blink(() => { const b = before; before = null; game.race.clear(); game.race = null; effects.clear(); buildWorld(b.seed, b.curves, b.layout, b.turns); Object.assign(game, { stats: b.stats, mark: b.mark, last: b.last, midway: b.midway }); game.goTo(b.mark.s, PARK.lateral); parkAt(b.mark.s); game.setState('menu'); rig.to('menu', 0); emit('race', false); });
    },
    openStop() { const n = game.parkedAt; return n !== null && n !== undefined && game.state === 'drive' && game.pullUp(n); },
    /** The last overlook the car has passed, whichever way it was going, or the first. */
    toLastOverlook() { return game.pullUp(game.mark.n); },
    /** From nothing: a new trip, at the hour the menu shows. In the middle of an old one that means another world, from the seed in the settings. */
    begin() { if (!game.midway) { game.setState('drive'); return true; } return blink(() => { const now = game.hour; traffic.clear(); game.rebuild(settings.seed, settings.curves); game.setHour(now); game.setState('drive'); }); },
    /** While developing, `?surprise=sheep` in the address: a new drive where that surprise fits, and it comes as soon as you drive. */
    toSurprise(kind) {
      const { sky, hour, weather: air } = skyFor(kind); for (let w = settings.seed, n = 0; n < 60; n++, w = w % 1e9 + 1) { const R = createRoad({ seed: w, curves: settings.curves }), T = createTerrain(R, w), M = createMoments({ road: R, terrain: T, seed: w }); M.sky(sky); let at = null; if (kind === 'train') { R.regions.index(26000); const b = R.regions.list.find(p => p.kind === 'viaduct' && p.to < 25000); if (b) at = b.from - 480; } else for (let s = 2600; s < 14000 && at === null; s += 240) if (M.fits(kind, { s: s + 160, d: 1.95, v: 28, dir: 1 })) at = s; if (at === null) continue;
        traffic.clear(); game.rebuild(w, settings.curves); game.goTo(at); game.setHour(hour, true); weather.set(air, true); moments.want(kind); game.setState('drive'); return; }
    },
    /** While developing, `?bridge=arch` in the address: a new drive starts just before a bridge of that kind. */
    /** For trying things out: straight to a stop, a roadside place or a situation, a little way before it. */
    toTry({ stop, place, scene, advert, hour, inside }) {
      let w = settings.seed, s = null; const now = Number.isFinite(hour) ? hour : game.hour;
      for (let tries = 0; tries < 60 && s === null; tries++) {
        const R = createRoad({ seed: w, curves: settings.curves }), t = createTerrain(R, w); if (stop) { const o = createOverlooks({ road: R, terrain: t, seed: w }); for (let n = stop === 'coin' ? 0 : 1; n < 30 && s === null; n++) if (o.plan(n) === stop) s = t.viewpoint(n).s - 340; }
        else if (advert) { t.boards.near(22000); const q = t.boards.list.find(o => o.line === 0 && o.s < 22000 && (advert === 'signs' ? o.form === 'row' : advert === 'billboard' ? o.form !== 'row' : ADVERTS[o.advert].say.join(' ').toLowerCase().includes(advert.toLowerCase()))); if (q) s = q.s - 260; }
        else if (place) { t.sites.near(26000); const L = t.sites.list.filter(p => p.kind === place && p.s < 26000), q = L.find(p => p.side < 0) ?? L[0]; if (q) s = q.s - 260; }
        else for (let q = 2600; q < 26000 && s === null; q += 20) { const free = !t.sites.near(q).some(p => Math.abs(p.s - q) < 200); if (scene === 'crash' ? free && Math.abs(R.at(q + 80, {}).curvature) < 1 / 900 && [0, 60, 120, 180].every(d => t.hasRail(q + d)) : R.regions.name(q) === 'pass' && free && !t.onBridge(q) && R.at(q, {}).y > 110) s = q; }
        if (s === null) w = w % 1e9 + 1;
      }
      if (s === null) return false; traffic.clear(); game.rebuild(w, settings.curves); game.goTo(s); game.setHour(now); applyTime(game.hour, true); game.envHour = -9; envClock = 99; if (inside && car.spec.eye) game.camera = DRIVE_CAMS.indexOf('cockpit'); game.setState('drive');
      if (scene === 'crash') { if (traffic.level === 'none') traffic.level = 'light'; traffic.clear(); const c = traffic.enter(s + 130, 1); if (c) { traffic.cars.splice(0, traffic.cars.length, c); Object.assign(c, { dir: 1, s: s + 130, base: 1.95, d: 1.95, v: 9, cruise: 9 }); } } return true;
    },
    toBridge(kind) { let w = settings.seed, b; for (; ; w = w % 1e9 + 1) { const R = createRoad({ seed: w, curves: settings.curves }).regions; R.index(26000); b = R.list.find(p => p.kind === kind && p.to < 25000); if (b) break; } const now = game.hour; traffic.clear(); game.rebuild(w, settings.curves); game.goTo(b.from - 380); game.setHour(now); game.setState('drive'); },
    home() { traffic.clear(); parkAt(START_S); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.rebase(); game.stats = { trip: 0, top: 0, time: 0 }; mark(0); game.setHour(settings.hour); post.cut(); game.setState('menu'); },
    goTo(s, lateral = 1.95, keep = false) { if (passage.shaft) game.toTurns(road.options.turns); tube.clear(); turning = null; traffic.merging = null; if (!keep) moments.clear(); nextFair(s, true); if (game.testing) traffic.restart(); else traffic.clear(); rain.cut(); car.place(s, lateral); rig.reset(car.motion.yaw); world.rebase(car.motion.x, car.motion.z); vegetation.rebase(); landmarks.rebase(); places.rebase(); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.update(car.motion.x, car.motion.z, 0, 1, true); post.cut(); },
    /** Resolves when the level that was asked for is on. Between Lite and the others that takes a few seconds the first time, and the old one stays until then. */
    applySettings() {
      overlookModel?.setUnits(settings.units === 'mph'); rig.motionScale = settings.cameraMotion; car.transmission = settings.transmission; game.timeFlow = settings.timeFlow; const ticket = ++change, lite = tier(settings.quality).lite, tell = to => { if (game.changing !== to) { game.changing = to; emit('level', to); } };
      if (lite === LITE.on) { setLevel(); tell(null); return Promise.resolve(); } tell(settings.quality); const gone = () => disposed || ticket !== change; const lighter = lite ? model.lite?.() : null;
      return Promise.resolve(lighter).then(() => readyShaders(renderer, scene, camera, lite, [...post.passes, atmosphere.keptPass], gone)).catch(e => console.warn('The shaders could not be made beforehand', e)).then(() => { if (gone()) return; setLevel(); tell(null); });
    },
    rebuild(seed, curves, layout, turns) { buildWorld(seed, curves, layout, turns); parkAt(START_S); if (!game.testing) { game.midway = false; game.stats = { trip: 0, top: 0, time: 0 }; mark(0); } // another road, another trip
      world.rebase(car.motion.x, car.motion.z); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.rebase(); landmarks.rebase(); places.rebase(); post.cut(); },
    /** The real car as the HUD sees it: from behind and above, at 32 headings, in its current paint. */
    portrait(cell = 128, frames = 32, tilt = 0.66) {
      const cols = 8, rows = frames / cols, w = cell * cols, hgt = cell * rows, span = Math.max(5.7, car.spec.length * 1.16), stage = new THREE.Scene(), eye = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0.1, 60), target = new THREE.WebGLRenderTarget(w, hgt, { type: THREE.FloatType, samples: 4 }), px = new Float32Array(w * hgt * 4), root = model.root, keep = [root.position.clone(), root.quaternion.clone()], hidden = [], lit = [U.uHead.value, U.uTail.value], sun = new THREE.DirectionalLight(0xffffff, 3.2);
      root.position.set(0, 0, 0); root.traverse(o => { if (o.material?.isMeshBasicMaterial && o.visible) { o.visible = false; hidden.push(o); } }); sun.position.set(5, 8, -3); stage.add(root, sun, new THREE.HemisphereLight(0xffffff, 0x8890a0, 2.1)); eye.position.set(0, Math.sin(tilt) * 30, -Math.cos(tilt) * 30); eye.lookAt(0, 0, 0); U.uHead.value = U.uTail.value = 0;
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; target.scissorTest = true; target.scissor.set(0, 0, w, hgt); renderer.setRenderTarget(target); renderer.setClearColor(0, 1); renderer.clear();
      for (let i = 0; i < frames; i++) { const x = (i % cols) * cell, y = hgt - cell - Math.floor(i / cols) * cell; target.viewport.set(x, y, cell, cell); target.scissor.set(x, y, cell, cell); renderer.setRenderTarget(target); root.quaternion.setFromAxisAngle(eye.up, i / frames * Math.PI * 2); renderer.render(stage, eye); }
      renderer.readRenderTargetPixels(target, 0, 0, w, hgt, px); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = true; renderer.autoClear = auto; [U.uHead.value, U.uTail.value] = lit; root.position.copy(keep[0]); root.quaternion.copy(keep[1]); hidden.forEach(o => { o.visible = true; }); scene.add(root); target.dispose(); sun.dispose();
      const out = document.createElement('canvas'); out.width = w; out.height = hgt; const g = out.getContext('2d'), image = g.createImageData(w, hgt); // car pixels carry alpha 0, the empty stage alpha 1
      for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) { const a = ((hgt - 1 - y) * w + x) * 4, b = (y * w + x) * 4; for (let c = 0; c < 3; c++) image.data[b + c] = 255 * (1 - Math.exp(-px[a + c] * 1.35)) ** (1 / 2.2); image.data[b + 3] = 255 * clamp(1 - px[a + 3], 0, 1); }
      g.putImageData(image, 0, 0); return Object.assign(out, { cell, cols, frames, span: span * (car.spec.bike ? 1.75 : 1), squash: Math.sin(tilt), length: car.spec.length, half: car.spec.halfWidth });
    },
    postFade: () => post.fade,
    performanceTest: (say, kind) => runTest(game, { renderer, scene, quality, post, resize, settings, U }, say, kind),
    /** Step up to the coin viewer at the overlook the car is parked at. */
    openViewer() { const n = game.parkedAt; if (n === null || n === undefined || !overlookModel) return false; const o = overlooks.get(n); if (o.stop !== 'coin') return game.openStopHere(o); return blink(() => { if (game.state !== 'drive' || game.parkedAt !== n) return; game.viewing = n; Object.assign(rig.viewer, { yaw: o.viewer.out + o.angle * 0.45, pitch: 0, fov: 16, held: 0, found: false, since: 0, lost: 0, point: 0, kind: null, x: o.viewer.x - origin.x, y: o.viewer.eye, z: o.viewer.z - origin.z }); game.setState('viewer'); }); },
    /** The one thing to do at this stop. */
    openStopHere(o) {
      return blink(() => {
        if (game.state !== 'drive' || game.parkedAt !== o.n) return; const env = { night: U.uNight.value, rain: weather.rain, hour: game.hour }, place = (x, z, up = 0) => { const q = o.spot(o.s + z, x); return { x: q.x, y: q.y + up, z: q.z, heading: q.heading }; };
        let outline = null; if (o.stop === 'carwash') { const back = Math.cos(car.motion.yaw - o.spot(o.s, WASH.at).heading) < 0; car.place(o.s, WASH.at, back ? Math.PI : 0); outline = outlineOf(model.root); if (outline && back) Object.assign(outline, { from: -outline.from - (outline.top.length - 1) * outline.step, top: outline.top.reverse(), side: outline.side.reverse() }); } // straight between the rails, in the dark
        const p = createPlay(o.stop, { place, random: Math.random, env, car: () => ({ outline, x: car.motion.x, y: car.pose.ground ?? car.motion.y, z: car.motion.z, roof: car.spec.height ?? 1.3 }) }); p.env = env; p.nudge = { x: 0, y: 0 }; p.tapNext = o.stop !== 'coffee' && !STOPS[o.stop].hold && !['hide', 'stars', 'panorama', 'rainbarn'].includes(o.stop); game.viewing = o.n; game.play = p; rig.stop = p; skyAsked = null; game.cruise = 0; game.setState('stop');
      });
    },
    leaveStop() { return blink(() => { if (game.state !== 'stop') return; const asked = skyAsked; skyAsked = null; game.play = null; rig.stop = null; if (asked && asked !== 'clear') weather.set(usual()); game.setState('drive'); game.viewing = null; rig.reset(car.motion.yaw); }); }, tapStop() { if (game.play) game.play.tapNext = true; }, pressStop(on) { if (!game.play) return; if (on) game.play.tapNext = true; game.play.pressed = on; }, nudgeStop(x, y) { if (game.play) { game.play.nudge.x += x; game.play.nudge.y += y; } },
    closeViewer() { return blink(() => { if (game.state !== 'viewer') return; game.setState('drive'); game.viewing = null; rig.reset(car.motion.yaw); }); }, nudgeViewer(dx, dy) { rig.viewer.yaw -= dx * rig.viewer.fov * 0.00022; rig.viewer.pitch -= dy * rig.viewer.fov * 0.00022; },
    openPhoto() { game.photoFrom = game.state; Object.assign(rig.orbit, { yaw: Math.PI + 0.7, pitch: 0.09, dist: 7, fov: 40, x: 0, y: 0 }); game.setState('photo'); },
    orbit({ yaw = 0, pitch = 0, x = 0, y = 0, zoom = 1, fov }) { const o = rig.orbit; o.yaw += yaw; o.pitch = clamp(o.pitch + pitch, -0.06, 1.35); o.x = clamp(o.x + x, -4, 4); o.y = clamp(o.y + y, -0.5, 4); o.dist = clamp(o.dist * zoom, 2.6, 22); if (fov) o.fov = fov; },
    showShot(n) { rig.showShot(n); }, toggleLights() { game.lights = view.lights > 0.5 ? 'off' : 'on'; },
    syncSettings() { game.timeFlow = settings.timeFlow; rig.motionScale = settings.cameraMotion; car.transmission = settings.transmission; },
    capture() { frame(1 / 60); return new Promise(r => canvas.toBlob(r, 'image/png')); },
    tubeShown: () => tube.shown, dispose() { disposed = true; if (husk) raze(husk); passage.job?.cancel?.(); cancelAnimationFrame(raf); game.listeners.clear(); world.dispose(); vegetation.dispose(); landmarks.dispose(); places.dispose(); fireworks.dispose(); key.shadow.map?.dispose(); key.dispose(); cleanup.reverse().forEach(f => f()); renderer.renderLists.dispose(); },
  });
  return game;
}
