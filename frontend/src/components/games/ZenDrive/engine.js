// Owns the loop and the game state. React and the interface only talk to the
// object returned here.
import * as THREE from 'three';
import { U, origin, makeNoiseTexture, LITE } from './gfx/shared.js';
import { oneShadow } from './gfx/oneShadow.js';
import { createAtmosphere } from './gfx/atmosphere.js';
import { createPost } from './gfx/post.js';
import { loadAssets } from './gfx/assets.js';
import { createGroundMaterials } from './gfx/ground.js';
import { createWorld } from './gfx/world.js';
import { createVegetation } from './gfx/vegetation.js';
import { createCarModel } from './gfx/carModel.js';
import { createCameraRig, DRIVE_CAMS } from './gfx/cameraRig.js';
import { createRain } from './gfx/rain.js';
import { createTrafficModel } from './gfx/trafficModel.js';
import { createWeather } from './sim/weather.js';
import { createTraffic } from './sim/traffic.js';
import { loadGarageModel } from './gfx/garageModel.js';
import { createRecorder, runTest } from './perf.js';
import { loadBikeModel } from './gfx/bikeModel.js';
import { VEHICLES } from './sim/vehicles.js';
import { createEffects } from './gfx/effects.js';
import { createOverlookModel } from './gfx/overlooks.js';
import { createOverlooks, SIGHTS, STORM_LINE } from './sim/overlooks.js';
import { createLandmarks } from './gfx/landmarks.js';
import { buildPlaces, createPlaces } from './gfx/places.js';
import { createFireworks } from './gfx/fireworks.js';
import { createRoad } from './sim/road.js';
import { createTerrain, START_S } from './sim/terrain.js';
import { createCar } from './sim/car.js';
import { clamp, damp, lerp, smoothstep } from './sim/noise.js';
import { createGovernor, tooSoon } from './governor.js';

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
  const assets = await loadAssets(renderer, { textureSize: quality.texture, onProgress: p => onProgress?.(0.05 + p * 0.55, 'Unloading the car') }); cleanup.push(() => assets.dispose());
  if (disposed) return null;

  const atmosphere = createAtmosphere(renderer), post = createPost(renderer), materials = createGroundMaterials(assets); scene.add(atmosphere.dome); cleanup.push(() => atmosphere.dispose(), () => post.dispose(), () => materials.dispose());
  const probe = {}, rain = createRain(), weather = createWeather({ mode: settings.weather, seed: settings.seed }), contact = (m, spec) => { const hit = game.testing ? 0 : traffic?.collide(m, spec.halfWidth, spec.reach, spec.mass) ?? 0; contact.side = traffic?.hitSide ?? 1; return hit; }; scene.add(rain.mesh); cleanup.push(() => rain.dispose());
  let traffic = null, trafficModel = null, overlooks = null, overlookModel = null; let obstacles = [], sinking = 0, blinking = null, road, terrain, vegetation, world, landmarks, places, fireworks, car;
  // The garage: the Halcyon is always here, everything else loads on first visit.
  const garage = new Map([['halcyon', Promise.resolve(oneShadow(createCarModel(assets)))]]), fetchModel = id => { if (!garage.has(id)) garage.set(id, (VEHICLES[id].bike ? loadBikeModel : loadGarageModel)(id, VEHICLES[id]).then(oneShadow).catch(e => { garage.delete(id); throw e; })); return garage.get(id); }; cleanup.push(() => garage.forEach(p => p.then(m => m.dispose(), () => {})));
  let vehicle = settings.vehicle, model = await fetchModel(vehicle).catch(() => { vehicle = 'halcyon'; return fetchModel(vehicle); }), leaving = null, arriving = 1, swap = 0; scene.add(model.root); model.setPaint(settings.paint, true); if (disposed) return null;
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
  function buildWorld(seed, curves, layout) {
    fairJob = null;
    if (world) { scene.remove(world.root, vegetation.group, landmarks.group, places.group, fireworks.group); places.dispose(); fireworks.dispose(); world.dispose(); vegetation.dispose(); landmarks.dispose(); }
    road = createRoad({ seed, curves, layout }); terrain = createTerrain(road, seed); vegetation = createVegetation({ road, terrain, assets, seed }); vegetation.setQuality(quality);
    world = createWorld({ road, terrain, materials, seed, vegetation }); landmarks = createLandmarks({ terrain, road, materials }); places = game.places = createPlaces({ terrain, road, materials, pier: terrain.pier.nearest(START_S) }); fireworks = game.fireworks = createFireworks({ centre: launchPad(places.pier), emit: (t, d) => emit(t, d) }); scene.add(world.root, vegetation.group, landmarks.group, places.group, fireworks.group);
    const distance = car?.motion.distance ?? 0; car = createCar({ road, terrain, hasRail: terrain.hasRail, solids: () => obstacles, contact, vehicle }); overlooks = createOverlooks({ road, terrain, seed }); game.overlooks = overlooks; traffic = createTraffic({ road, seed, level: settings.traffic }); game.traffic = traffic; car.motion.distance = distance; car.transmission = settings.transmission;
    game.car = car; game.road = road; game.terrain = terrain;
  }

  const game = { state: 'loading', camera: 0, hour, timeFlow: settings.timeFlow, listeners: new Set(), stats: { trip: 0, top: 0, time: 0 }, fps: 60, frameMs: 16, idle: 0, cruise: 0 };
  const emit = (type, data) => { for (const l of game.listeners) l(type, data); };
  const groundAt = (x, z) => terrain.top(x + origin.x, z + origin.z), rig = createCameraRig(camera, groundAt); rig.motionScale = settings.cameraMotion;
  const effects = createEffects({ groundAt: (x, z) => terrain.surface(x + origin.x, z + origin.z, probe).height }); scene.add(effects.group); cleanup.push(() => effects.dispose());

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

  buildWorld(settings.seed, settings.curves);
  /** The overlook this drive will start from next time: the last one passed, with the trip as it stood there. */
  const mark = n => { game.last = n; game.mark = { n, s: Math.round(terrain.viewpoint(n).s), trip: game.stats.trip, top: game.stats.top, time: game.stats.time }; };
  { const n = earlier ? overlooks.passed(earlier.s) : 0, { s } = terrain.viewpoint(n); if (earlier) { game.stats = { trip: Math.max(0, earlier.trip - Math.max(0, earlier.s - s)), top: earlier.top, time: earlier.time }; game.midway = true; } mark(n); parkAt(s); applyTime(hour, true); } // older saves hold a point between two overlooks
  const span = () => ({ ahead: quality.view, behind: game.viewing == null ? 640 : 1900 });
  // Build the visible world in slices so the loading screen keeps moving.
  { const total = Math.ceil((quality.view + 640) / 64); let n = 0; world.rebase(car.motion.x, car.motion.z); while (world.update(car.motion.z, { ...span(), budget: 3 })) { n += 3; onProgress?.(0.6 + 0.28 * Math.min(1, n / total), 'Laying the road'); await new Promise(r => setTimeout(r)); if (disposed) return null; } }
  applySize(); onProgress?.(0.9, 'Waiting for the light');

  const view = { x: 0, y: 0, z: 0, lights: 0, glow: 1, dash: 1, contact: 0.8, cockpit: false, clock: '' }, forward = new THREE.Vector3(), snap = new THREE.Vector3(), idleInput = { throttle: 0, brake: 0, steer: 0, handbrake: true };
  let shoreClock = 1, fairClock = 0, last = performance.now(), envClock = 0, skyClock = 0, rebased = false, raf = 0;

  function frame(dt) {
    U.uTime.value = (U.uTime.value + dt) % 3600;
    const driving = game.state === 'drive', live = game.state !== 'pause' && game.state !== 'photo', controls = driving ? input.state : idleInput;
    if (live && game.timeFlow > 0 && driving) { game.hour = (game.hour + dt * game.timeFlow / 60) % 24; }
    // Weather first: light, road and tyres all follow it.
    if (live) weather.update(dt); car.wetness = weather.wet; U.uWet.value = weather.wet; U.uRain.value = weather.rain; U.uGust.value = weather.wind; U.uFlash.value = weather.flash * (settings.cameraMotion < 0.3 ? 0.35 : 1); U.uBolt.value.set(weather.boltAt, weather.boltSeed); scene.environmentIntensity = 1 + U.uFlash.value * lerp(0.6, 2.4, U.uNight.value); if (weather.thunder && live) emit('thunder', weather.thunder);
    if (live) {
      let c = game.autopilot ? game.autopilot() : controls;
      if (driving && game.cruise) { if (c.brake > 0.05 || c.handbrake) { game.cruise = 0; emit('cruise', 0); } else if (c.throttle < 0.05) c = { ...c, throttle: clamp((game.cruise - car.motion.speed) * 0.6 + 0.22, 0, 1) }; }
      obstacles = terrain.pier.solids(car.motion.x, car.motion.z, 14, overlooks.solids(car.motion.x, car.motion.z, car.surface.s, world.near(car.motion.x, car.motion.z, 14, vegetation.trunks(car.motion.x, car.motion.z, 14, []))));
      const before = car.motion.distance; car.update(dt, c);
      // Into the sea: fade out, then put the car back on the road.
      if (car.pose.y < -0.5 && !sinking) { sinking = 0.001; emit('splash'); }
      if (sinking) { sinking += dt; post.fade = sinking < 0.55 ? 1 - sinking / 0.55 : Math.min(1, (sinking - 0.55) / 0.7); if (sinking >= 0.55 && car.pose.y < 0) game.resetCar(); if (sinking > 1.25) { sinking = 0; post.fade = 1; } }
      if (driving) { const d = car.motion.distance - before; game.stats.trip += d; game.stats.time += dt; game.stats.top = Math.max(game.stats.top, car.motion.speed); }
      if (!game.still || !traffic.cars.length) { const q = car.surface, sh = Math.sin(q.heading), ch = Math.cos(q.heading); traffic.update(dt, { s: q.s, lateral: q.lateral, v: car.motion.vx * sh + car.motion.vz * ch }, U.uNight.value, weather.wet); if (traffic.honk) emit('honk', traffic.honk); if (traffic.nearMiss && driving) { emit('near', traffic.nearMiss); input.rumble(0.12, 120, 0.4); } }
      if (driving && !game.testing) { const n = overlooks.passed(car.surface.s ?? 0); if (n !== game.last) { const past = Math.max(n, game.last); mark(past); game.last = n; } }
      if (car.landing > 0.9) { input.rumble(clamp(car.landing / 6, 0.2, 0.9), 150); emit('landing', car.landing); }
      if (car.impact > 0.6) { rig.shake = Math.min(1, rig.shake + car.impact * 0.09); input.rumble(clamp(car.impact / 9, 0.2, 1), 180); emit('impact', car.impact); }
    }
    const m = car.motion, p = car.pose; shoreClock += dt; if (shoreClock > 0.3) { shoreClock = 0; game.shore = terrain.shoreline(m.z, 0) - car.surface.lateral; }
    fairClock += dt; if (fairJob || fairClock > 1) { fairClock = 0; nextFair(car.surface.s ?? START_S); }
    if (world.rebase(m.x, m.z)) { vegetation.rebase(); landmarks.rebase(); places.rebase(); rebased = true; }
    game.built = world.update(m.z, { ...span(), budget: 1 });
    view.x = p.x - origin.x; view.y = p.ground + p.lift; view.z = p.z - origin.z;
    // Sky and reflections follow the clock without a visible step.
    skyClock += dt; envClock += dt; if (Math.abs(game.hour - atmosphere.hour) > 0.004 || Math.abs(weather.over - atmosphere.weather.over) + Math.abs(weather.cloud - atmosphere.weather.cloud) > 0.0015 || skyClock > 5) { skyClock = 0; applyTime(game.hour, false); } if (envClock > (game.scrub ? 0.12 : quality.lite ? 8 : 2.5) && Math.abs(game.hour - (game.envHour ?? -9)) * 50 + Math.abs(weather.over - (game.envOver ?? -9)) * 40 > 1) { envClock = 0; game.envHour = game.hour; game.envOver = weather.over; atmosphere.updateEnv(scene); }
    const dark = smoothstep(0.10, -0.03, U.uSunDir.value.y), wantLights = game.lights === 'on' ? 1 : game.lights === 'off' ? 0 : dark > 0.25 || weather.rain > 0.12 || weather.fog > 7 ? 1 : 0;
    const night = U.uNight.value; game.night = night; view.lights = wantLights; view.glow = lerp(1.3, 0.55, night); view.dash = lerp(1.5, 0.10, night); view.contact = lerp(0.62, 0.85, 1 - atmosphere.day); view.cockpit = rig.mode === 'cockpit'; const hh = Math.floor(game.hour); view.clock = `${String(hh).padStart(2, '0')}:${String(Math.floor((game.hour - hh) * 60)).padStart(2, '0')}`;
    { // In the showroom the old car pulls away while the new one rolls into its place.
      const nose = [Math.sin(p.yaw), Math.cos(p.yaw)], at = off => ({ ...view, x: view.x + nose[0] * off, z: view.z + nose[1] * off, y: view.y + (off ? groundAt(view.x + nose[0] * off, view.z + nose[1] * off) - groundAt(view.x, view.z) : 0) }), rolling = (v, off, rate) => { const w = car.wheels.map(q => ({ ...q, spin: q.spin + off / rate })); return { ...car, wheels: w, pose: v ? { ...p, pitch: v } : p }; };
      if (leaving) { leaving.t += dt; const t = leaving.t, off = 4.2 * t * t; leaving.model.update(rolling(-0.03, off, 0.33), dt, at(off)); if (t > 2.6) { scene.remove(leaving.model.root); leaving = null; } }
      if (arriving < 1) { arriving = Math.min(1, arriving + dt / 1.7); const k = (1 - arriving) ** 2.4, off = -22 * k; model.update(rolling(arriving > 0.75 && arriving < 0.98 ? 0.018 * Math.sin((arriving - 0.75) / 0.23 * Math.PI) : 0, off, car.spec.wheelRadius), dt, at(off)); } else model.update(car, dt, view); }
    if (live) effects.update(dt, car); { const q = car.spec; U.uCarSize.value.set(q.lamp.z, q.lamp.y, q.length / 2 + 0.12, q.halfWidth + 0.05); }
    forward.set(0, 0, 1).applyQuaternion(model.root.quaternion); U.uCarPos.value.copy(model.root.position); U.uCarDir.value.copy(forward); U.uHead.value = model.lamp.head * lerp(9, 8, night) * (1 - 0.35 * weather.over * atmosphere.day); U.uTail.value = (model.lamp.head * 0.05 + model.lamp.tail * 0.5) * lerp(1.6, 0.75, night);
    { const q = car.surface, reach = m.speed * 1.3, on = Math.abs(q.lateral ?? 99) < 9 && Math.cos(m.yaw - (q.heading ?? 0)) > 0.5; view.bend = on ? road.at((q.s ?? 0) + reach, probe).heading - q.heading : 0; }
    rig.lookBack = driving && input.state.lookBack; rig.look.yaw = damp(rig.look.yaw, driving ? (input.state.lookX || 0) * -1.6 : 0, 8, dt); rig.look.pitch = damp(rig.look.pitch, driving ? (input.state.lookY || 0) * 0.35 : 0, 8, dt);
    { // Overlooks: which is near, are we parked at one, and what is the viewer pointed at?
      const q = car.surface, here = overlooks.nearest(q.s ?? 0), other = overlooks.next(q.s ?? 0).n; game.parkedAt = driving ? overlooks.parkedAt(q.s, q.lateral, m.speed) : game.parkedAt; const a = overlooks.get(game.viewing ?? here), b = overlooks.get(other === a.n ? other + 1 : other); overlookModel?.update(dt * (live ? 1 : 0), [a, b], view, weather.storm, game.state === 'viewer' ? { n: a.n, yaw: rig.viewer.yaw, pitch: rig.viewer.pitch } : null);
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
    rig.update(dt, car, view); if (rebased) { post.cut(); rain.cut(); rebased = false; } rain.update(dt, camera, weather.rain, weather.wind, rig.mode === 'cockpit' ? Math.max(2.1, car.spec.length * 0.42) : 0.8); trafficModel?.update(traffic.cars, camera, Math.max(dark, weather.rain > 0.12 || weather.fog > 7 ? 0.75 : 0), U, U.uTime.value, shadowCam);
    { const glass = rig.mode === 'cockpit' || rig.mode === 'bonnet' ? 1 : game.state === 'photo' ? 0 : 0.42; post.drops = rig.mode === 'viewer' ? 0 : damp(post.drops, smoothstep(0.05, 0.9, weather.rain) * glass, 1.4, dt); post.slide = damp(post.slide, -smoothstep(8, 40, m.speed) * 1.6 + 0.10, 2, dt); post.fog = rig.mode === 'viewer' ? Math.min(weather.fog, 1 + (weather.fog - 1) * 0.12) : weather.fog; post.inside = rig.mode === 'cockpit' || rig.mode === 'bonnet'; post.floor = post.floor ? damp(post.floor, view.y, 1.2, dt) : view.y; }
    // Key light: a single crisp shadow map centred ahead of the camera.
    camera.getWorldDirection(forward); const reach = driving ? quality.reach : 30, ahead = driving ? quality.reach * 0.62 : 6; snap.set(camera.position.x + forward.x * ahead, view.y, camera.position.z + forward.z * ahead); const texel = reach * 2 / quality.shadow; key.position.copy(U.uKeyDir.value).multiplyScalar(200).add(snap); key.target.position.copy(snap); key.updateMatrixWorld(); key.target.updateMatrixWorld();
    shadowCam.left = -reach; shadowCam.right = reach; shadowCam.top = reach; shadowCam.bottom = -reach; shadowCam.updateProjectionMatrix(); shadowCam.position.copy(key.position); shadowCam.lookAt(snap); shadowCam.updateMatrixWorld(); { const v = snap.clone().applyMatrix4(shadowCam.matrixWorldInverse.copy(shadowCam.matrixWorld).invert()); const ex = shadowCam.matrixWorld.elements, dx = Math.round((ex[0] * (snap.x + origin.x) + ex[1] * snap.y + ex[2] * (snap.z + origin.z)) / texel) * texel - (ex[0] * (snap.x + origin.x) + ex[1] * snap.y + ex[2] * (snap.z + origin.z)), dy = Math.round((ex[4] * (snap.x + origin.x) + ex[5] * snap.y + ex[6] * (snap.z + origin.z)) / texel) * texel - (ex[4] * (snap.x + origin.x) + ex[5] * snap.y + ex[6] * (snap.z + origin.z)); void v; key.position.x += ex[0] * dx + ex[4] * dy; key.position.y += ex[1] * dx + ex[5] * dy; key.position.z += ex[2] * dx + ex[6] * dy; key.target.position.x += ex[0] * dx + ex[4] * dy; key.target.position.y += ex[1] * dx + ex[5] * dy; key.target.position.z += ex[2] * dx + ex[6] * dy; }
    key.color.copy(U.uKeyColor.value); { const peak = Math.max(key.color.r, key.color.g, key.color.b, 1e-4); key.color.multiplyScalar(1 / peak); key.intensity = peak; }
    vegetation.setShade(snap.x + origin.x, snap.y, snap.z + origin.z, reach, U.uKeyDir.value); vegetation.update(camera.position.x + origin.x, camera.position.z + origin.z, forward.x, forward.z); landmarks.update(dt, post, camera); places.update(dt, camera, post.height, post); { // the bursts light up the whole bay, and the car with it
      const k = fireworks.update(live ? dt : 0, U.uNight.value, weather.storm ?? 0, places.state.near, post.height * camera.projectionMatrix.elements[5] * 0.5); const lamplit = U.uNight.value * smoothstep(95, 45, places.state.near); if (lamplit > 0.01) { scene.environmentIntensity += lamplit * 1.7; } if (k > 0.002) { scene.environmentIntensity += k * 2.6; key.color.lerp(fireworks.tint, k * 0.7); key.intensity += k * 1.5; } }
    post.exposure = atmosphere.exposure * settings.brightness; post.motionBlur = quality.blur ? settings.motionBlur * (driving ? 0.55 : 0) : 0; post.bloom = lerp(0.05, 0.11, night);
    if (stale) applySize(); const t0 = performance.now(); renderer.info.reset(); post.render(scene, camera, dt); if (game.repeat) { for (let i = 1; i < game.repeat; i++) post.render(scene, camera, dt); post.finish(); } game.drawing = performance.now() - t0; game.gpuMs = game.cost.draw = game.drawing / (game.repeat || 1); game.draws = renderer.info.render.calls; game.triangles = renderer.info.render.triangles;
  }

  // Every car on the road has a soft blot under it anyway; the exact shadow costs eighteen draw commands.
  const trafficShadows = () => trafficModel?.group.traverse(o => { if (o.isMesh) { o.userData.shades ??= o.castShadow; o.castShadow = o.userData.shades && quality.trafficShadows; } });
  function adapt(ms) { // lower resolution before ever dropping frames
    if (game.testing ? !game.governed : !settings.adaptive || game.state !== 'drive') return;
    const to = governor.step(ms, game.dynamicScale); if (to !== game.dynamicScale) { (game.steps ??= []).push(`${game.dynamicScale.toFixed(2)} to ${to.toFixed(2)} at ${governor.mean.toFixed(1)} ms`); if (game.steps.length > 20) game.steps.shift(); game.dynamicScale = to; resize(); }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop); const ms = now - last; if (PHONE && tooSoon(ms)) return; last = now; if (ms <= 0) return; const dt = Math.min(ms / 1000, 0.1); game.frameMs = ms; game.fps = damp(game.fps, 1000 / ms, 3, dt);
    try {
      const a = performance.now(); input.update(dt); frame(dt); const b = performance.now(); audio?.update(dt, game, rig, U); const c = performance.now(); emit('frame', dt); const k = game.cost; k.logic = b - a - game.drawing; k.sound = c - b; k.hud = performance.now() - c;
      game.recorder.add(ms, k, { scale: game.dynamicScale, state: game.testing ? 'test' : game.state, built: game.built, programs: renderer.info.programs.length, textures: renderer.info.memory.textures }); adapt(ms);
    } catch (error) { cancelAnimationFrame(raf); onError?.(error); }
  }

  // Compile everything before the first visible frame.
  rig.mode = 'menu'; vegetation.update(car.motion.x, car.motion.z, 0, 1, true); game.state = 'menu'; await renderer.compileAsync?.(scene, camera); if (disposed) return null; frame(1 / 60); frame(1 / 60); onProgress?.(1, 'Ready');
  const onLost = e => { e.preventDefault(); cancelAnimationFrame(raf); onError?.(new Error('The graphics device was reset.')); }; canvas.addEventListener('webglcontextlost', onLost); const ro = new ResizeObserver(() => resize()); ro.observe(canvas); cleanup.push(() => ro.disconnect(), () => canvas.removeEventListener('webglcontextlost', onLost));

  // Traffic arrives once the game is already playable, so it never delays the start.
  createTrafficModel().then(async t => { if (disposed) { t.dispose(); return; } scene.add(t.group); await renderer.compileAsync?.(t.group, camera, scene); if (disposed) { t.dispose(); return; } trafficModel = t; trafficShadows(); game.trafficReady = true; }).catch(e => console.warn('Traffic could not be loaded', e)); cleanup.push(() => trafficModel?.dispose());

  // Object.assign copies getter values once, so live ones are defined properly.
  Object.defineProperties(game, { vehicle: { get: () => vehicle }, model: { get: () => model } });
  createOverlookModel(materials).then(async t => { if (disposed) { t.dispose(); return; } await t.warm(renderer, camera, scene); if (disposed) { t.dispose(); return; } overlookModel = t; t.setUnits(settings.units === 'mph'); game.overlooksReady = true; }).catch(e => console.warn('Overlooks could not be loaded', e)); cleanup.push(() => overlookModel?.dispose());

  Object.assign(game, {
    weather, rig, renderer, scene, post, atmosphere, vegetation, settings, frame, view, get camera3() { return camera; },
    on(l) { game.listeners.add(l); return () => game.listeners.delete(l); },
    run() { last = performance.now(); raf = requestAnimationFrame(loop); },
    setState(s) { const from = game.state; if (from === s) return; game.state = s; if (s === 'drive') { game.midway = false; arriving = 1; if (!car.spec.eye && DRIVE_CAMS[game.camera] === 'cockpit') game.camera = 0; } if (s === 'drive') { if (from !== 'viewer') game.viewing = null; rig.to(DRIVE_CAMS[game.camera], from === 'viewer' ? 0 : from === 'menu' ? 2.4 : 1.2); } else if (s === 'pause') { game.cruise = 0; rig.to('pause', 1.6); } else if (s === 'menu') rig.to('menu', 2.2); else if (s === 'photo') rig.to('photo', 0.8); else if (s === 'viewer') rig.to('viewer', 0); emit('state', { from, to: s }); },
    cycleCamera() { game.camera = (game.camera + 1) % DRIVE_CAMS.length; if (DRIVE_CAMS[game.camera] === 'cockpit' && !car.spec.eye) game.camera++; rig.to(DRIVE_CAMS[game.camera], 0.7); emit('camera', DRIVE_CAMS[game.camera]); },
    setHour(h, scrub = false) { game.hour = ((h % 24) + 24) % 24; game.scrub = scrub; }, setPaint(id) { model.setPaint(id); },
    prefetch(id) { fetchModel(id).catch(() => {}); },
    /** Change car at the overlook. Resolves when the new one is rolling in. */
    async setVehicle(id) { const ticket = ++swap; if (id === vehicle || !VEHICLES[id]) return true; let next; try { next = await fetchModel(id); if (disposed || ticket !== swap || (game.state !== 'menu' && !game.testing)) return false; next.setPaint(settings.paint, true); scene.add(next.root); await renderer.compileAsync?.(next.root, camera, scene); if (disposed || ticket !== swap || (game.state !== 'menu' && !game.testing)) { if (next !== model) scene.remove(next.root); return false; } } catch (e) { console.warn('That car could not be loaded', e); return false; } if (leaving) scene.remove(leaving.model.root); leaving = { model, t: 0 }; model = next; arriving = 0; vehicle = settings.vehicle = id; car.setVehicle(id); emit('vehicle', id); return true; },
    toggleCruise() { game.cruise = game.cruise ? 0 : car.motion.speed > 5 ? car.motion.speed : 0; emit('cruise', game.cruise); },
    setWeather(mode, now) { settings.weather = mode; weather.set(mode, now); }, setTraffic(level) { settings.traffic = level; traffic.level = level; },
    resetCar() { effects.clear(); const s = car.surface.s; traffic.makeRoom(s); car.place(s, 1.95); rig.reset(car.motion.yaw); post.cut(); emit('reset'); },
    /** Pull up at an overlook in the middle of a drive: the main menu, right there, with the trip still running. */
    pullUp(n) { return blink(() => { const { s } = terrain.viewpoint(n); game.cruise = 0; game.goTo(s, PARK.lateral); parkAt(s); game.midway = true; mark(n); game.setState('menu'); rig.to('menu', 0); }); },
    openStop() { const n = game.parkedAt; return n !== null && n !== undefined && game.state === 'drive' && game.pullUp(n); },
    /** The last overlook the car has passed, whichever way it was going, or the first. */
    toLastOverlook() { return game.pullUp(game.mark.n); },
    /** From nothing: a new trip, at the hour the menu shows. In the middle of an old one that means another world, from the seed in the settings. */
    begin() { if (!game.midway) { game.setState('drive'); return true; } return blink(() => { const now = game.hour; traffic.clear(); game.rebuild(settings.seed, settings.curves); game.setHour(now); game.setState('drive'); }); },
    home() { traffic.clear(); parkAt(START_S); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.rebase(); game.stats = { trip: 0, top: 0, time: 0 }; mark(0); game.setHour(settings.hour); post.cut(); game.setState('menu'); },
    goTo(s, lateral = 1.95) { nextFair(s, true); if (game.testing) traffic.restart(); else traffic.clear(); rain.cut(); car.place(s, lateral); rig.reset(car.motion.yaw); world.rebase(car.motion.x, car.motion.z); vegetation.rebase(); landmarks.rebase(); places.rebase(); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.update(car.motion.x, car.motion.z, 0, 1, true); post.cut(); },
    applySettings() { overlookModel?.setUnits(settings.units === 'mph'); Object.assign(quality, tier(settings.quality)); if (LITE.on !== quality.lite) { LITE.on = quality.lite; scene.traverse(o => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; }); } governor.reset(); rig.motionScale = settings.cameraMotion; car.transmission = settings.transmission; key.shadow.mapSize.set(quality.shadow, quality.shadow); key.shadow.map?.dispose(); key.shadow.map = null; vegetation.setQuality(quality); trafficShadows(); game.dynamicScale = 1; game.timeFlow = settings.timeFlow; resize(); },
    rebuild(seed, curves, layout) { buildWorld(seed, curves, layout); parkAt(START_S); if (!game.testing) { game.midway = false; game.stats = { trip: 0, top: 0, time: 0 }; mark(0); } // another road, another trip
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
    performanceTest: (say, kind) => runTest(game, { renderer, scene, quality, post, resize, settings }, say, kind),
    /** Step up to the coin viewer at the overlook the car is parked at. */
    openViewer() { const n = game.parkedAt; if (n === null || n === undefined || !overlookModel) return false; const o = overlooks.get(n); return blink(() => { if (game.state !== 'drive' || game.parkedAt !== n) return; game.viewing = n; Object.assign(rig.viewer, { yaw: o.viewer.out + o.angle * 0.45, pitch: 0, fov: 16, held: 0, found: false, since: 0, lost: 0, point: 0, kind: null, x: o.viewer.x - origin.x, y: o.viewer.eye, z: o.viewer.z - origin.z }); game.setState('viewer'); }); },
    closeViewer() { return blink(() => { if (game.state !== 'viewer') return; game.setState('drive'); game.viewing = null; rig.reset(car.motion.yaw); }); }, nudgeViewer(dx, dy) { rig.viewer.yaw -= dx * rig.viewer.fov * 0.00022; rig.viewer.pitch -= dy * rig.viewer.fov * 0.00022; },
    openPhoto() { game.photoFrom = game.state; Object.assign(rig.orbit, { yaw: Math.PI + 0.7, pitch: 0.09, dist: 7, fov: 40, x: 0, y: 0 }); game.setState('photo'); },
    orbit({ yaw = 0, pitch = 0, x = 0, y = 0, zoom = 1, fov }) { const o = rig.orbit; o.yaw += yaw; o.pitch = clamp(o.pitch + pitch, -0.06, 1.35); o.x = clamp(o.x + x, -4, 4); o.y = clamp(o.y + y, -0.5, 4); o.dist = clamp(o.dist * zoom, 2.6, 22); if (fov) o.fov = fov; },
    showShot(n) { rig.showShot(n); }, toggleLights() { game.lights = view.lights > 0.5 ? 'off' : 'on'; },
    syncSettings() { game.timeFlow = settings.timeFlow; rig.motionScale = settings.cameraMotion; car.transmission = settings.transmission; },
    capture() { frame(1 / 60); return new Promise(r => canvas.toBlob(r, 'image/png')); },
    dispose() { disposed = true; cancelAnimationFrame(raf); game.listeners.clear(); world.dispose(); vegetation.dispose(); landmarks.dispose(); places.dispose(); fireworks.dispose(); key.shadow.map?.dispose(); key.dispose(); cleanup.reverse().forEach(f => f()); renderer.renderLists.dispose(); },
  });
  return game;
}
