// Owns the loop and the game state. React and the interface only talk to the
// object returned here.
import * as THREE from 'three';
import { U, origin, makeNoiseTexture } from './gfx/shared.js';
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
import { createEffects } from './gfx/effects.js';
import { createLandmarks } from './gfx/landmarks.js';
import { createRoad } from './sim/road.js';
import { createTerrain, START_S } from './sim/terrain.js';
import { createCar } from './sim/car.js';
import { clamp, damp, lerp, smoothstep } from './sim/noise.js';

export const QUALITY = {
  low: { scale: 0.7, samples: 0, ao: false, shadow: 1024, grass: 0.45, view: 2200, texture: 512, blur: false },
  medium: { scale: 0.85, samples: 2, ao: true, shadow: 1536, grass: 0.7, view: 2800, texture: 1024, blur: true },
  high: { scale: 1, samples: 4, ao: true, shadow: 2048, grass: 1, view: 3200, texture: 1024, blur: true },
};
const PARK = { lateral: 10.6, yaw: 0.10 };

export async function createEngine(canvas, { settings, input, audio, onProgress, onError }) {
  const quality = { ...QUALITY[settings.quality] ?? QUALITY.high };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  let disposed = false; const cleanup = [() => renderer.dispose()];
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.25, 15000); scene.matrixWorldAutoUpdate = true;
  U.uNoise.value = makeNoiseTexture(512); cleanup.push(() => U.uNoise.value?.dispose()); onProgress?.(0.05, 'Surveying the coast');
  const assets = await loadAssets(renderer, { textureSize: quality.texture, onProgress: p => onProgress?.(0.05 + p * 0.55, 'Unloading the car') }); cleanup.push(() => assets.dispose());
  if (disposed) return null;

  const atmosphere = createAtmosphere(renderer), post = createPost(renderer), materials = createGroundMaterials(assets); scene.add(atmosphere.dome); cleanup.push(() => atmosphere.dispose(), () => post.dispose(), () => materials.dispose());
  const probe = {}, rain = createRain(), weather = createWeather({ mode: settings.weather, seed: settings.seed }), contact = m => { const hit = traffic?.collide(m) ?? 0; contact.side = traffic?.hitSide ?? 1; return hit; }; scene.add(rain.mesh); cleanup.push(() => rain.dispose());
  let traffic = null, trafficModel = null; let obstacles = [], sinking = 0, road, terrain, vegetation, world, landmarks, car;
  const model = createCarModel(assets); scene.add(model.root); cleanup.push(() => model.dispose()); model.setPaint(settings.paint, true);
  const key = new THREE.DirectionalLight(0xffffff, 1); key.castShadow = true; key.shadow.mapSize.set(quality.shadow, quality.shadow); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.05; key.shadow.radius = 1.6; scene.add(key, key.target);
  const shadowCam = key.shadow.camera; shadowCam.near = 1; shadowCam.far = 420;

  function buildWorld(seed, curves) {
    if (world) { scene.remove(world.root, vegetation.group, landmarks.group); world.dispose(); vegetation.dispose(); landmarks.dispose(); }
    road = createRoad({ seed, curves }); terrain = createTerrain(road, seed); vegetation = createVegetation({ road, terrain, assets, seed }); vegetation.setQuality({ grass: quality.grass });
    world = createWorld({ road, terrain, materials, seed, vegetation }); landmarks = createLandmarks({ terrain, road, materials }); scene.add(world.root, vegetation.group, landmarks.group);
    const distance = car?.motion.distance ?? 0; car = createCar({ road, terrain, hasRail: terrain.hasRail, solids: () => obstacles, contact }); traffic = createTraffic({ road, seed, level: settings.traffic }); game.traffic = traffic; car.motion.distance = distance; car.transmission = settings.transmission;
    game.car = car; game.road = road; game.terrain = terrain;
  }

  const game = { state: 'loading', camera: 0, hour: settings.hour, timeFlow: settings.timeFlow, listeners: new Set(), stats: { trip: 0, top: 0, time: 0 }, fps: 60, frameMs: 16, idle: 0, cruise: 0 };
  const emit = (type, data) => { for (const l of game.listeners) l(type, data); };
  const groundAt = (x, z) => terrain.height(x + origin.x, z + origin.z), rig = createCameraRig(camera, groundAt); rig.motionScale = settings.cameraMotion;
  const effects = createEffects({ groundAt: (x, z) => terrain.surface(x + origin.x, z + origin.z, probe).height }); scene.add(effects.group); cleanup.push(() => effects.dispose());

  function applyTime(hour, force) { atmosphere.weather.over = weather.over; atmosphere.weather.cloud = weather.cloud; atmosphere.setTime(hour); game.hour = atmosphere.hour; atmosphere.refresh(); if (force) atmosphere.updateEnv(scene); }
  function parkAt(s) { car.place(s, PARK.lateral, PARK.yaw); rig.reset(car.motion.yaw); }
  const resize = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), cap = Math.min(1, Math.sqrt(2.2e6 / (w * h * dpr * dpr))); renderer.setPixelRatio(1); renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false); post.samples = quality.samples; post.ao = quality.ao; post.mirror = quality.ao; post.setSize(w * dpr * cap * quality.scale * game.dynamicScale, h * dpr * cap * quality.scale * game.dynamicScale); camera.aspect = w / h; camera.updateProjectionMatrix(); post.cut(); };
  game.dynamicScale = 1;

  buildWorld(settings.seed, settings.curves); parkAt(START_S); applyTime(settings.hour, true);
  const span = () => ({ ahead: quality.view, behind: 640 });
  // Build the visible world in slices so the loading screen keeps moving.
  { const total = Math.ceil((quality.view + 640) / 64); let n = 0; world.rebase(car.motion.x, car.motion.z); while (world.update(car.motion.z, { ...span(), budget: 3 })) { n += 3; onProgress?.(0.6 + 0.28 * Math.min(1, n / total), 'Laying the road'); await new Promise(r => setTimeout(r)); if (disposed) return null; } }
  resize(); onProgress?.(0.9, 'Waiting for the light');

  const view = { x: 0, y: 0, z: 0, lights: 0, glow: 1, dash: 1, contact: 0.8, cockpit: false, clock: '' }, forward = new THREE.Vector3(), snap = new THREE.Vector3(), idleInput = { throttle: 0, brake: 0, steer: 0, handbrake: true };
  let shoreClock = 1, last = performance.now(), envClock = 0, skyClock = 0, rebased = false, slow = 0, quick = 0, sinceScale = 0, raf = 0;

  function frame(dt) {
    U.uTime.value = (U.uTime.value + dt) % 3600;
    const driving = game.state === 'drive', live = game.state !== 'pause' && game.state !== 'photo', controls = driving ? input.state : idleInput;
    if (live && game.timeFlow > 0 && driving) { game.hour = (game.hour + dt * game.timeFlow / 60) % 24; }
    // Weather first: light, road and tyres all follow it.
    if (live) weather.update(dt); car.wetness = weather.wet; U.uWet.value = weather.wet; U.uRain.value = weather.rain; U.uGust.value = weather.wind; U.uFlash.value = weather.flash * (settings.cameraMotion < 0.3 ? 0.35 : 1); U.uBolt.value.set(weather.boltAt, weather.boltSeed); scene.environmentIntensity = 1 + U.uFlash.value * lerp(0.6, 2.4, U.uNight.value); if (weather.thunder && live) emit('thunder', weather.thunder);
    if (live) {
      let c = controls;
      if (driving && game.cruise) { if (c.brake > 0.05 || c.handbrake) { game.cruise = 0; emit('cruise', 0); } else if (c.throttle < 0.05) c = { ...c, throttle: clamp((game.cruise - car.motion.speed) * 0.6 + 0.22, 0, 1) }; }
      obstacles = world.near(car.motion.x, car.motion.z, 14, vegetation.trunks(car.motion.x, car.motion.z, 14, []));
      const before = car.motion.distance; car.update(dt, c);
      // Into the sea: fade out, then put the car back on the road.
      if (car.pose.y < -0.5 && !sinking) { sinking = 0.001; emit('splash'); }
      if (sinking) { sinking += dt; post.fade = sinking < 0.55 ? 1 - sinking / 0.55 : Math.min(1, (sinking - 0.55) / 0.7); if (sinking >= 0.55 && car.pose.y < 0) game.resetCar(); if (sinking > 1.25) { sinking = 0; post.fade = 1; } }
      if (driving) { const d = car.motion.distance - before; game.stats.trip += d; game.stats.time += dt; game.stats.top = Math.max(game.stats.top, car.motion.speed); }
      { const q = car.surface, sh = Math.sin(q.heading), ch = Math.cos(q.heading); traffic.update(dt, { s: q.s, lateral: q.lateral, v: car.motion.vx * sh + car.motion.vz * ch }, U.uNight.value, weather.wet); if (traffic.honk) emit('honk', traffic.honk); if (traffic.nearMiss && driving) { emit('near', traffic.nearMiss); input.rumble(0.12, 120, 0.4); } }
      if (car.impact > 0.6) { rig.shake = Math.min(1, rig.shake + car.impact * 0.09); input.rumble(clamp(car.impact / 9, 0.2, 1), 180); emit('impact', car.impact); }
    }
    const m = car.motion, p = car.pose; shoreClock += dt; if (shoreClock > 0.3) { shoreClock = 0; game.shore = terrain.shoreline(m.z, 0) - car.surface.lateral; }
    if (world.rebase(m.x, m.z)) { vegetation.rebase(); landmarks.rebase(); rebased = true; }
    world.update(m.z, { ...span(), budget: 1 });
    view.x = p.x - origin.x; view.y = p.ground + p.lift; view.z = p.z - origin.z;
    // Sky and reflections follow the clock without a visible step.
    skyClock += dt; envClock += dt; if (Math.abs(game.hour - atmosphere.hour) > 0.004 || Math.abs(weather.over - atmosphere.weather.over) + Math.abs(weather.cloud - atmosphere.weather.cloud) > 0.0015 || skyClock > 5) { skyClock = 0; applyTime(game.hour, false); } if (envClock > (game.scrub ? 0.12 : 2.5) && Math.abs(game.hour - (game.envHour ?? -9)) * 50 + Math.abs(weather.over - (game.envOver ?? -9)) * 40 > 1) { envClock = 0; game.envHour = game.hour; game.envOver = weather.over; atmosphere.updateEnv(scene); }
    const dark = smoothstep(0.10, -0.03, U.uSunDir.value.y), wantLights = game.lights === 'on' ? 1 : game.lights === 'off' ? 0 : dark > 0.25 || weather.rain > 0.12 || weather.fog > 7 ? 1 : 0;
    const night = U.uNight.value; view.lights = wantLights; view.glow = lerp(1.3, 0.55, night); view.dash = lerp(1.5, 0.10, night); view.contact = lerp(0.62, 0.85, 1 - atmosphere.day); view.cockpit = rig.mode === 'cockpit'; const hh = Math.floor(game.hour); view.clock = `${String(hh).padStart(2, '0')}:${String(Math.floor((game.hour - hh) * 60)).padStart(2, '0')}`;
    model.update(car, dt, view); if (live) effects.update(dt, car);
    forward.set(0, 0, 1).applyQuaternion(model.root.quaternion); U.uCarPos.value.copy(model.root.position); U.uCarDir.value.copy(forward); U.uHead.value = model.lamp.head * lerp(9, 8, night) * (1 - 0.35 * weather.over * atmosphere.day); U.uTail.value = (model.lamp.head * 0.05 + model.lamp.tail * 0.5) * lerp(1.6, 0.75, night);
    { const q = car.surface, reach = m.speed * 1.3, on = Math.abs(q.lateral ?? 99) < 9 && Math.cos(m.yaw - (q.heading ?? 0)) > 0.5; view.bend = on ? road.at((q.s ?? 0) + reach, probe).heading - q.heading : 0; }
    rig.lookBack = driving && input.state.lookBack; rig.look.yaw = damp(rig.look.yaw, driving ? (input.state.lookX || 0) * -1.6 : 0, 8, dt); rig.look.pitch = damp(rig.look.pitch, driving ? (input.state.lookY || 0) * 0.35 : 0, 8, dt);
    rig.update(dt, car, view); if (rebased) { post.cut(); rain.cut(); rebased = false; } rain.update(dt, camera, weather.rain, weather.wind); trafficModel?.update(traffic.cars, camera, Math.max(dark, weather.rain > 0.12 || weather.fog > 7 ? 0.75 : 0), U, U.uTime.value);
    { const glass = rig.mode === 'cockpit' || rig.mode === 'bonnet' ? 1 : game.state === 'photo' ? 0 : 0.42; post.drops = damp(post.drops, smoothstep(0.05, 0.9, weather.rain) * glass, 1.4, dt); post.slide = damp(post.slide, -smoothstep(8, 40, m.speed) * 1.6 + 0.10, 2, dt); post.fog = weather.fog; }
    // Key light: a single crisp shadow map centred ahead of the camera.
    camera.getWorldDirection(forward); const reach = driving ? 58 : 30, ahead = driving ? 36 : 6; snap.set(camera.position.x + forward.x * ahead, view.y, camera.position.z + forward.z * ahead); const texel = reach * 2 / quality.shadow; key.position.copy(U.uKeyDir.value).multiplyScalar(200).add(snap); key.target.position.copy(snap); key.updateMatrixWorld(); key.target.updateMatrixWorld();
    shadowCam.left = -reach; shadowCam.right = reach; shadowCam.top = reach; shadowCam.bottom = -reach; shadowCam.updateProjectionMatrix(); shadowCam.position.copy(key.position); shadowCam.lookAt(snap); shadowCam.updateMatrixWorld(); { const v = snap.clone().applyMatrix4(shadowCam.matrixWorldInverse.copy(shadowCam.matrixWorld).invert()); const ex = shadowCam.matrixWorld.elements, dx = Math.round((ex[0] * (snap.x + origin.x) + ex[1] * snap.y + ex[2] * (snap.z + origin.z)) / texel) * texel - (ex[0] * (snap.x + origin.x) + ex[1] * snap.y + ex[2] * (snap.z + origin.z)), dy = Math.round((ex[4] * (snap.x + origin.x) + ex[5] * snap.y + ex[6] * (snap.z + origin.z)) / texel) * texel - (ex[4] * (snap.x + origin.x) + ex[5] * snap.y + ex[6] * (snap.z + origin.z)); void v; key.position.x += ex[0] * dx + ex[4] * dy; key.position.y += ex[1] * dx + ex[5] * dy; key.position.z += ex[2] * dx + ex[6] * dy; key.target.position.x += ex[0] * dx + ex[4] * dy; key.target.position.y += ex[1] * dx + ex[5] * dy; key.target.position.z += ex[2] * dx + ex[6] * dy; }
    key.color.copy(U.uKeyColor.value); { const peak = Math.max(key.color.r, key.color.g, key.color.b, 1e-4); key.color.multiplyScalar(1 / peak); key.intensity = peak; }
    vegetation.update(camera.position.x + origin.x, camera.position.z + origin.z, forward.x, forward.z); landmarks.update(dt, post, camera);
    post.exposure = atmosphere.exposure * settings.brightness; post.motionBlur = quality.blur ? settings.motionBlur * (driving ? 0.55 : 0) : 0; post.bloom = lerp(0.05, 0.11, night);
    renderer.info.reset(); post.render(scene, camera, dt); game.draws = renderer.info.render.calls; game.triangles = renderer.info.render.triangles;
  }

  function adapt(ms) { // lower resolution before ever dropping frames
    if (!settings.adaptive || game.state === 'loading') return; sinceScale += ms; slow = ms > 18.4 ? slow + 1 : Math.max(0, slow - 0.5); quick = ms < 17.4 ? quick + 1 : 0;
    if (slow > 24 && sinceScale > 1500 && game.dynamicScale > 0.6) { game.dynamicScale = Math.max(0.6, game.dynamicScale - 0.1); slow = quick = sinceScale = 0; resize(); }
    void quick;
  }
  function loop(now) {
    raf = requestAnimationFrame(loop); const ms = now - last; last = now; if (ms <= 0) return; const dt = Math.min(ms / 1000, 0.1); game.frameMs = ms; game.fps = damp(game.fps, 1000 / ms, 3, dt);
    try { input.update(dt); frame(dt); audio?.update(dt, game, rig, U); emit('frame', dt); adapt(ms); } catch (error) { cancelAnimationFrame(raf); onError?.(error); }
  }

  // Compile everything before the first visible frame.
  rig.mode = 'menu'; vegetation.update(car.motion.x, car.motion.z, 0, 1, true); game.state = 'menu'; await renderer.compileAsync?.(scene, camera); if (disposed) return null; frame(1 / 60); frame(1 / 60); onProgress?.(1, 'Ready');
  const onLost = e => { e.preventDefault(); cancelAnimationFrame(raf); onError?.(new Error('The graphics device was reset.')); }; canvas.addEventListener('webglcontextlost', onLost); const ro = new ResizeObserver(() => resize()); ro.observe(canvas); cleanup.push(() => ro.disconnect(), () => canvas.removeEventListener('webglcontextlost', onLost));

  // Traffic arrives once the game is already playable, so it never delays the start.
  createTrafficModel().then(async t => { if (disposed) { t.dispose(); return; } scene.add(t.group); await renderer.compileAsync?.(t.group, camera, scene); if (disposed) { t.dispose(); return; } trafficModel = t; game.trafficReady = true; }).catch(e => console.warn('Traffic could not be loaded', e)); cleanup.push(() => trafficModel?.dispose());

  Object.assign(game, {
    weather, rig, renderer, scene, post, atmosphere, vegetation, settings, frame, view, model, get camera3() { return camera; },
    on(l) { game.listeners.add(l); return () => game.listeners.delete(l); },
    run() { last = performance.now(); raf = requestAnimationFrame(loop); },
    setState(s) { const from = game.state; if (from === s) return; game.state = s; if (s === 'drive') { rig.to(DRIVE_CAMS[game.camera], from === 'menu' ? 2.4 : 1.2); } else if (s === 'pause') { game.cruise = 0; rig.to('pause', 1.6); } else if (s === 'menu') rig.to('menu', 2.2); else if (s === 'photo') rig.to('photo', 0.8); emit('state', { from, to: s }); },
    cycleCamera() { game.camera = (game.camera + 1) % DRIVE_CAMS.length; rig.to(DRIVE_CAMS[game.camera], 0.7); emit('camera', DRIVE_CAMS[game.camera]); },
    setHour(h, scrub = false) { game.hour = ((h % 24) + 24) % 24; game.scrub = scrub; }, setPaint(id) { model.setPaint(id); },
    toggleCruise() { game.cruise = game.cruise ? 0 : car.motion.speed > 5 ? car.motion.speed : 0; emit('cruise', game.cruise); },
    setWeather(mode, now) { settings.weather = mode; weather.set(mode, now); }, setTraffic(level) { settings.traffic = level; traffic.level = level; },
    resetCar() { effects.clear(); const s = car.surface.s; car.place(s, 1.95); rig.reset(car.motion.yaw); post.cut(); emit('reset'); },
    home() { traffic.clear(); parkAt(START_S); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.rebase(); game.stats = { trip: 0, top: 0, time: 0 }; game.setHour(settings.hour); post.cut(); game.setState('menu'); },
    goTo(s, lateral = 1.95) { traffic.clear(); rain.cut(); car.place(s, lateral); rig.reset(car.motion.yaw); world.rebase(car.motion.x, car.motion.z); vegetation.rebase(); landmarks.rebase(); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.update(car.motion.x, car.motion.z, 0, 1, true); post.cut(); },
    applySettings() { Object.assign(quality, QUALITY[settings.quality] ?? QUALITY.high); rig.motionScale = settings.cameraMotion; car.transmission = settings.transmission; key.shadow.mapSize.set(quality.shadow, quality.shadow); key.shadow.map?.dispose(); key.shadow.map = null; vegetation.setQuality({ grass: quality.grass }); game.dynamicScale = 1; game.timeFlow = settings.timeFlow; resize(); },
    rebuild(seed, curves) { buildWorld(seed, curves); parkAt(START_S); world.rebase(car.motion.x, car.motion.z); while (world.update(car.motion.z, { ...span(), budget: 4 })); vegetation.rebase(); landmarks.rebase(); post.cut(); },
    /** The real car seen from directly above, in its current paint, for the HUD. */
    portrait(w = 128, hgt = 256) {
      const stage = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1.28, 1.28, 2.56, -2.56, 0.1, 20), target = new THREE.WebGLRenderTarget(w, hgt, { type: THREE.FloatType, samples: 4 }), px = new Float32Array(w * hgt * 4), root = model.root, keep = [root.position.clone(), root.quaternion.clone()], hidden = [], lit = [U.uHead.value, U.uTail.value], sun = new THREE.DirectionalLight(0xffffff, 3.4);
      root.position.set(0, 0, 0); root.quaternion.identity(); root.traverse(o => { if (o.material?.isMeshBasicMaterial && o.visible) { o.visible = false; hidden.push(o); } }); sun.position.set(-3, 7, 4); stage.add(root, sun, new THREE.HemisphereLight(0xffffff, 0x8890a0, 2.2)); eye.up.set(0, 0, 1); eye.position.set(0, 8, 0); eye.lookAt(0, 0, 0); U.uHead.value = U.uTail.value = 0;
      const shadows = renderer.shadowMap.enabled; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(target); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(stage, eye); renderer.readRenderTargetPixels(target, 0, 0, w, hgt, px); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = shadows;
      [U.uHead.value, U.uTail.value] = lit; root.position.copy(keep[0]); root.quaternion.copy(keep[1]); hidden.forEach(o => { o.visible = true; }); scene.add(root); target.dispose(); sun.dispose();
      const out = document.createElement('canvas'); out.width = w; out.height = hgt; const g = out.getContext('2d'), image = g.createImageData(w, hgt); // car pixels carry alpha 0, the empty stage alpha 1
      for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) { const a = ((hgt - 1 - y) * w + x) * 4, b = (y * w + x) * 4; for (let c = 0; c < 3; c++) image.data[b + c] = 255 * (1 - Math.exp(-px[a + c] * 1.25)) ** (1 / 2.2); image.data[b + 3] = 255 * clamp(1 - px[a + 3], 0, 1); }
      g.putImageData(image, 0, 0); return out;
    },
    openPhoto() { game.photoFrom = game.state; Object.assign(rig.orbit, { yaw: Math.PI + 0.7, pitch: 0.09, dist: 7, fov: 40, x: 0, y: 0 }); game.setState('photo'); },
    orbit({ yaw = 0, pitch = 0, x = 0, y = 0, zoom = 1, fov }) { const o = rig.orbit; o.yaw += yaw; o.pitch = clamp(o.pitch + pitch, -0.06, 1.35); o.x = clamp(o.x + x, -4, 4); o.y = clamp(o.y + y, -0.5, 4); o.dist = clamp(o.dist * zoom, 2.6, 22); if (fov) o.fov = fov; },
    showShot(n) { rig.showShot(n); }, toggleLights() { game.lights = view.lights > 0.5 ? 'off' : 'on'; },
    syncSettings() { game.timeFlow = settings.timeFlow; rig.motionScale = settings.cameraMotion; car.transmission = settings.transmission; },
    capture() { frame(1 / 60); return new Promise(r => canvas.toBlob(r, 'image/png')); },
    dispose() { disposed = true; cancelAnimationFrame(raf); game.listeners.clear(); world.dispose(); vegetation.dispose(); landmarks.dispose(); key.shadow.map?.dispose(); key.dispose(); cleanup.reverse().forEach(f => f()); renderer.renderLists.dispose(); },
  });
  return game;
}
