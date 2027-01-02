import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoad, HALF_WIDTH, STEP } from './ZenDrive/sim/road.js';
import { createTerrain, START_S } from './ZenDrive/sim/terrain.js';
import { createCar } from './ZenDrive/sim/car.js';

const seeds = [1, 7, 42, 2026];
function world(seed = 42, curves = 'normal', hasRail = () => false) {
  const road = createRoad({ seed, curves }), terrain = createTerrain(road, seed);
  return { road, terrain, car: createCar({ road, terrain, hasRail }) };
}
const coast = { throttle: 0, brake: 0, steer: 0 };

test('road is smooth, drivable and never doubles back, for every curve style', () => {
  for (const seed of seeds) for (const curves of ['easy', 'normal', 'windy']) {
    const road = createRoad({ seed, curves }), a = {}, b = {};
    for (let s = 0; s < 12000; s += STEP) {
      road.at(s, a); road.at(s + STEP, b);
      assert.ok(b.z > a.z, `z must increase at s=${s}`);
      assert.ok(Math.abs(b.heading - a.heading) < 0.05, 'heading must not kink');
      assert.ok(Math.abs(a.grade) < 0.13, `grade ${a.grade} at ${s}`);
      assert.ok(a.y > 6, 'road must stay above the sea');
    }
  }
});

test('projection finds the point it was given, on both sides of tight bends', () => {
  for (const seed of seeds) {
    const road = createRoad({ seed, curves: 'windy' });
    for (let s = 100; s < 6000; s += 37) for (const d of [-20, -4, 0, 4, 20]) {
      const f = road.at(s), p = road.project(f.x - Math.cos(f.heading) * d, f.z + Math.sin(f.heading) * d);
      assert.ok(Math.abs(p.lateral - d) < 0.05, `lateral ${p.lateral} vs ${d} at ${s}`);
      assert.ok(Math.abs(p.s - s) < 0.3, `s ${p.s} vs ${s}`);
    }
  }
});

test('land never pokes through the tarmac and the surface has no steps', () => {
  for (const seed of seeds) {
    const { road, terrain } = world(seed, 'windy');
    for (let s = 1000; s < 5000; s += 23) {
      const f = road.at(s); let last = null;
      for (let d = -12; d <= 12; d += 0.25) {
        const x = f.x - Math.cos(f.heading) * d, z = f.z + Math.sin(f.heading) * d, h = terrain.surface(x, z).height;
        if (Math.abs(d) <= HALF_WIDTH) assert.ok(terrain.height(x, z) < h - 0.02, `ground above road at s=${s} d=${d}`);
        if (last !== null) assert.ok(Math.abs(d) > 9 || terrain.onBridge(s) || Math.abs(h - last) < 0.45, `step ${h - last} at s=${s} d=${d}`);
        last = h;
      }
    }
  }
});

test('there is sea on the right and high ground on the left', () => {
  const { road, terrain } = world(7); let sea = 0, high = 0, n = 0;
  for (let s = 1000; s < 14000; s += 200) {
    if (road.regions.inFork(s, 500, 1400)) continue; const f = road.at(s); n++; // the coast stands back at a fork
    if (terrain.height(f.x - 420, f.z) < 0) sea++;
    if (terrain.height(f.x + 1400, f.z) > f.y + 40) high++;
  }
  assert.ok(sea / n > 0.9, `sea ${sea}/${n}`); assert.ok(high / n > 0.9, `high ${high}/${n}`);
});

// An endless flat car park (lateral 99: nowhere near a road, so no help from one), driven the way a keyboard drives: keys are on or off.
const pad = { road: { at: (s, o = {}) => Object.assign(o, { x: 0, z: s, y: 0, heading: 0, curvature: 0, grade: 0, bank: 0, s }) }, terrain: { height: () => 0, surface: (x, z, o = {}) => Object.assign(o, { height: 0, offroad: false, gravel: 0, lateral: 99, s: z, heading: 0, curvature: 0 }) }, hasRail: () => false };
function onPad(kmh) { const car = createCar(pad); car.place(0, 0); car.motion.vz = kmh / 3.6; car.motion.speed = kmh / 3.6; return car; }
const hold = (car, seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { car.update(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }); each?.(car.motion, i / 60); } };
const slideOf = m => Math.abs(m.slip) * 57.3;

test('the car is quick: launch, top speed and brakes', () => {
  const car = onPad(0); let hundred = 0; hold(car, 40, { throttle: 1 }, (m, t) => { if (!hundred && m.speed * 3.6 >= 100) hundred = t; });
  assert.ok(hundred > 3.0 && hundred < 4.2, `0-100 in ${hundred}`); assert.ok(Math.abs(car.motion.speed * 3.6 - 255) < 6, `top ${car.motion.speed * 3.6}`);
  const b = onPad(100), z = b.motion.z; hold(b, 6, { brake: 1 }, m => { if (m.speed < 0.3) b.done ??= m.z - z; }); assert.ok(b.done > 24 && b.done < 40, `100-0 in ${b.done}`);
});

test('steering answers at once at every speed, and lets go just as fast', () => {
  for (const kmh of [40, 80, 130, 180, 230]) for (const side of [1, -1]) {
    const car = onPad(kmh), rates = []; hold(car, 1.2, { throttle: 0.6, steer: side }, m => rates.push(-m.yawRate * side)); const steady = rates.at(-1), ninety = rates.findIndex(r => r > steady * 0.9) / 60;
    assert.ok(steady * car.motion.speed / 9.81 > 1.25, `only ${steady * car.motion.speed / 9.81} g at ${kmh}`); assert.ok(ninety < 0.25, `slow turn-in ${ninety} at ${kmh}`); assert.ok(slideOf(car.motion) < 8, 'grip driving must not slide');
    hold(car, 0.4, { throttle: 0.6 }); assert.ok(Math.abs(car.motion.yawRate) < steady * 0.12, `still turning after release at ${kmh}`);
  }
});

test('a handbrake flick starts a drift that holds, keeps its speed, follows the stick and exits straight', () => {
  for (const kmh of [60, 100, 150]) for (const side of [1, -1]) {
    const car = onPad(kmh); hold(car, 0.3, { throttle: 1, steer: side, handbrake: true }); hold(car, 1.2, { throttle: 1, steer: side }); const m = car.motion; assert.ok(m.drift, `no drift at ${kmh}`); assert.ok(slideOf(m) > 22 && slideOf(m) < 55, `angle ${slideOf(m)}`);
    assert.ok(m.speed * 3.6 > kmh * 0.85, `drift lost speed: ${m.speed * 3.6} from ${kmh}`); const tight = Math.abs(m.pathRate); hold(car, 0.12, { throttle: 1, steer: -side * 0.4 }); assert.ok(Math.abs(m.pathRate) < tight, 'easing the wheel must widen the line');
    hold(car, 1.1, { throttle: 1 }); assert.ok(!m.drift && slideOf(m) < 2 && Math.abs(m.yawRate) < 0.05, `messy exit ${slideOf(m)} ${m.yawRate}`);
  }
});

test('a drift follows the bend on a real road and stays on the tarmac with on/off keys', () => {
  let bends = 0;
  for (const seed of [21, 42, 7]) {
    const { road, car } = world(seed); let at = 2600;
    for (let n = 0; n < 4; n++) {
      while (Math.abs(road.at(at).curvature) < 1 / 220) at += 5; const start = at; while (Math.abs(road.at(at).curvature) > 1 / 260) at += 5; const end = at; if (end - start < 70) continue; bends++;
      car.place(start, 0); const m = car.motion, v = 27, side = -Math.sign(road.at(start + 20).curvature); m.vx = Math.sin(m.yaw) * v; m.vz = Math.cos(m.yaw) * v; m.speed = v; let slid = 0, frames = 0;
      while (car.surface.s < end - 10 && frames < 900) { const over = side * car.surface.lateral, steer = frames < 16 ? side : over > 1.2 ? -side * 0.25 : over < -0.6 ? side : 0; car.update(1 / 60, { throttle: 1, brake: 0, steer, handbrake: frames < 14 }); frames++; if (m.drift) slid++; assert.ok(Math.abs(car.surface.lateral) < HALF_WIDTH + 0.6, `off the road (${car.surface.lateral.toFixed(1)} m) at ${car.surface.s.toFixed(0)}, seed ${seed}, radius ${(1 / road.at(car.surface.s).curvature).toFixed(0)}`); }
      assert.ok(slid / frames > 0.6, `drift died early: ${slid}/${frames} in bend ${start}-${end}, seed ${seed}`);
    }
  }
  assert.ok(bends >= 6, `only ${bends} bends tried`);
});

test('mashing random keys never spins, launches or breaks the car', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 12; run++) { const car = onPad(rnd() * 220); for (let k = 0; k < 60; k++) { const input = { throttle: rnd() > 0.3 ? 1 : 0, brake: rnd() > 0.8 ? 1 : 0, steer: Math.round(rnd() * 2 - 1), handbrake: rnd() > 0.8 }; hold(car, 0.05 + rnd() * 0.7, input, m => { assert.ok(Number.isFinite(m.x + m.z + m.yaw + m.vx + m.rpm)); assert.ok(m.speed < 74, `${m.speed}`); assert.ok(slideOf(m) < 75, `spun to ${slideOf(m)}`); }); } }
});

test('the car stays in frame through every camera change', async () => {
  const THREE = await import('three'), { createCameraRig, DRIVE_CAMS } = await import('./ZenDrive/gfx/cameraRig.js'), centre = new THREE.Vector3();
  for (const aspect of [16 / 9, 16 / 10, 0.46]) for (const yaw of [0, 2.2, -2.9]) {
    const camera = new THREE.PerspectiveCamera(50, aspect, 0.2, 1000), rig = createCameraRig(camera, () => 0), car = onPad(0); car.pose.yaw = car.motion.yaw = yaw; rig.reset(yaw);
    const run = (what, seconds) => { for (let i = 0; i < seconds * 60; i++) { rig.update(1 / 60, car, { x: 0, y: 0, z: 0 }); if (rig.mode === 'cockpit' || rig.mode === 'bonnet' || rig.straight) continue; centre.set(0, 0.7, 0).project(camera); assert.ok(centre.z < 1 && Math.abs(centre.x) < 0.8 && Math.abs(centre.y) < 0.8, `${what}: car at ${centre.x.toFixed(2)}, ${centre.y.toFixed(2)} (aspect ${aspect.toFixed(2)})`); assert.ok(camera.position.length() > 3, `${what}: camera inside the car`); } };
    run('menu', 0.5); rig.showShot(0); run('open paint', 1); rig.showShot(1); run('close paint midway', 2.5); rig.showShot(0); run('open paint again', 2.5);
    for (const cam of DRIVE_CAMS) { rig.to(cam, 2.4); run(`drive in ${cam}`, 4); assert.equal(rig.mode, cam); rig.to('pause', 1.6); run(`pause from ${cam}`, 3); assert.equal(rig.mode, 'pause'); rig.to('photo', 0.8); run('photo', 1.5); rig.to(cam, 1.2); run('resume', 3); rig.to('menu', 2.2); run('home', 3.5); }
  }
});

test('steering right moves the car toward the sea side, and is frame-rate independent', () => {
  const run = fps => { const { car, terrain } = world(42); car.place(START_S, 0); const before = car.surface.lateral;
    for (let i = 0; i < fps * 2; i++) car.update(1 / fps, { throttle: 0.6, brake: 0, steer: 0.4 });
    terrain.surface(car.motion.x, car.motion.z, car.surface); return [before, car.surface.lateral, car.motion.speed]; };
  const a = run(30), b = run(60), c = run(120);
  assert.ok(a[1] > a[0] + 0.5, 'steer right goes right');
  assert.ok(Math.abs(a[1] - c[1]) < 0.35 && Math.abs(b[1] - c[1]) < 0.35, `${a} ${b} ${c}`);
});

test('a parked car stays put and level with the ground', () => {
  const { car } = world(42); car.place(START_S, 12); const x = car.motion.x, z = car.motion.z;
  for (let i = 0; i < 600; i++) car.update(1 / 60, { ...coast, handbrake: true });
  assert.ok(Math.hypot(car.motion.x - x, car.motion.z - z) < 0.2);
  assert.ok(Math.abs(car.pose.y - car.surface.height) < 0.2);
});

test('guard rails stop the car leaving the road at speed', () => {
  const { car } = world(42, 'normal', () => true); car.place(START_S + 500, 1.95);
  car.motion.vx = Math.sin(car.motion.yaw) * 40; car.motion.vz = Math.cos(car.motion.yaw) * 40; let hit = 0;
  for (let i = 0; i < 360; i++) { car.update(1 / 60, { throttle: 0.5, brake: 0, steer: 0.7 }); hit = Math.max(hit, car.impact);
    assert.ok(car.surface.lateral < 6.6, `through the rail: ${car.surface.lateral}`); }
  assert.ok(hit > 0.5, 'the rail should have been touched');
});

test('terrain chunks are cheap enough to build during a frame', () => {
  const { terrain, road } = world(3); const f = road.at(4000), t0 = performance.now(); let n = 0;
  for (let r = 0; r < 16; r++) for (let c = -46; c < 46; c++) { terrain.height(f.x + Math.sign(c) * Math.abs(c) ** 1.9, f.z + r * 4); n++; }
  assert.ok(performance.now() - t0 < 60, `${n} heights in ${performance.now() - t0} ms`);
});

test('trees and poles are solid from every direction and never trap or launch the car', () => {
  for (let i = 0; i < 12; i++) {
    const road = createRoad({ seed: 42 }), terrain = createTerrain(road, 42), f = road.at(START_S + 900), post = { x: f.x + Math.sin(f.heading) * 25, z: f.z + Math.cos(f.heading) * 25, r: 0.3 };
    const car = createCar({ road, terrain, hasRail: () => false, solids: () => [post] }), a = i / 12 * Math.PI * 2; car.place(START_S + 900, 0);
    const m = car.motion; m.x = post.x + Math.sin(a) * 9; m.z = post.z + Math.cos(a) * 9; m.yaw = a + Math.PI; const v = 12 + i * 4; m.vx = Math.sin(m.yaw) * v; m.vz = Math.cos(m.yaw) * v; let hit = 0;
    for (let k = 0; k < 180; k++) { car.update(1 / 60, coast); hit = Math.max(hit, car.impact); assert.ok(Math.hypot(m.x - post.x, m.z - post.z) > 1.1, `inside the trunk from ${i}`); assert.ok(m.speed < v + 1, 'gained speed'); }
    assert.ok(hit > 5, `no impact from ${i}`);
  }
});

test('saved settings survive bad data, and the original odometer formats still read', async () => {
  const { sanitize, DEFAULTS, readOdometer, addOdometer } = await import('./ZenDrive/settings.js');
  for (const bad of [null, 7, 'x', [], { quality: 'ultra', master: NaN, hour: 99, hud: 'no', seed: -4 }]) assert.deepEqual(sanitize(bad), DEFAULTS);
  assert.equal(sanitize({ paint: 'pine', music: 0 }).paint, 'pine'); assert.equal(sanitize({ music: 0 }).music, 0);
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  assert.equal(readOdometer(), 0); store.zendrive_odo = '1500.5'; assert.equal(readOdometer(), 1500.5);
  store.zendrive_odo = JSON.stringify({ total: 900, zen: 600, race: 300, perVehicle: { bus: 9 } }); addOdometer(100); assert.equal(readOdometer(), 1000);
  assert.deepEqual(JSON.parse(store.zendrive_odo), { total: 1000, zen: 700, race: 300, perVehicle: { bus: 9 } }); store.zendrive_odo = '{broken'; addOdometer(5); assert.equal(readOdometer(), 0); delete globalThis.localStorage;
});

/** Drive the real car and chase camera; report wheel-off-ground frames and motion faster than ~2.5 Hz. */
async function ride({ from, kmh, lateral = 1.95, seconds = 6 }) {
  const THREE = await import('three'), { createCameraRig } = await import('./ZenDrive/gfx/cameraRig.js');
  const { road, terrain, car } = world(21); car.place(from, lateral); const m = car.motion, v = kmh / 3.6; m.vx = Math.sin(m.yaw) * v; m.vz = Math.cos(m.yaw) * v;
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.2, 1000), rig = createCameraRig(camera, terrain.height), e = new THREE.Euler(0, 0, 0, 'YXZ'), pitch = [], roll = []; rig.mode = 'chase'; let air = 0;
  for (let i = 0; i < seconds * 60; i++) {
    let limit = v; for (let q = 0; q < 140; q += 10) limit = Math.min(limit, Math.sqrt(6 / Math.max(Math.abs(road.at((car.surface.s ?? from) + q).curvature), 1e-5) + 10 * q));
    const a = road.at((car.surface.s ?? from) + Math.max(12, m.speed * 0.8)), want = Math.atan2(a.x - Math.cos(a.heading) * lateral - m.x, a.z + Math.sin(a.heading) * lateral - m.z), err = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
    car.update(1 / 60 + ((i * 7919) % 5 - 2) * 0.0006, { throttle: m.speed < limit ? 1 : 0, brake: m.speed > limit + 1 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, -err * 3)) }); if (!m.grounded) air++;
    rig.update(1 / 60, car, { x: car.pose.x, y: car.pose.ground + car.pose.lift, z: car.pose.z }); e.setFromQuaternion(camera.quaternion); if (i > 45) { pitch.push(e.x * 57.3); roll.push(e.z * 57.3); }
  }
  const fast = y => { let sum = 0, n = 0; for (let i = 12; i < y.length - 12; i++) { let a = 0; for (let j = -12; j <= 12; j++) a += y[i + j]; sum += (y[i] - a / 25) ** 2; n++; } return Math.sqrt(sum / n); };
  return { air, pitch: fast(pitch), roll: fast(roll) };
}

test('the car stays planted and the camera stays calm on level road and descents', async () => {
  const road = createRoad({ seed: 21 }), mean = s => { let g = 0; for (let k = 0; k < 200; k += 10) g += road.at(s + k).grade / 20; return g; }; let steep = 2600; for (let s = 2600; s < 9000; s += 20) if (mean(s) < mean(steep)) steep = s;
  for (const from of [START_S, steep]) for (const kmh of [60, 130]) { const r = await ride({ from, kmh }); assert.equal(r.air, 0, `left the ground at ${from}, ${kmh} km/h`); assert.ok(r.pitch < 0.05 && r.roll < 0.05, `camera wobble ${JSON.stringify(r)} at ${from}, ${kmh}`); }
});

test('inside the car, the view follows the path and never jumps with a key press', async () => {
  const THREE = await import('three'), { createCameraRig } = await import('./ZenDrive/gfx/cameraRig.js'), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)) * 57.3;
  for (const mode of ['cockpit', 'bonnet']) for (const side of [1, -1]) for (const drift of [false, true]) {
    const car = onPad(100), m = car.motion, camera = new THREE.PerspectiveCamera(60, 1.7, 0.1, 99), rig = createCameraRig(camera, () => 0), e = new THREE.Euler(0, 0, 0, 'YXZ'); rig.mode = mode; let last = null, start = 0, rate = 0, off = 0;
    for (let i = -30; i < 150; i++) { const on = i >= 0 && i < 96; car.update(1 / 60, { throttle: 0.8, brake: 0, steer: on ? side : 0, handbrake: drift && on && i < 15 }); rig.update(1 / 60, car, { x: car.pose.x, y: 0, z: car.pose.z }); e.setFromQuaternion(camera.quaternion); const yaw = e.y + Math.PI; if (i === 0) start = yaw; if (i === 6) assert.ok(Math.abs(wrap(yaw - start)) < 2, `${mode} jumped ${wrap(yaw - start)} deg in 0.1 s`); if (last !== null && i > 0) rate = Math.max(rate, Math.abs(wrap(yaw - last)) * 60); last = yaw; if (i > 0) off = Math.max(off, Math.abs(wrap(yaw - Math.atan2(m.vx, m.vz)))); }
    assert.ok(rate < 75, `${mode} view whipped at ${rate} deg/s`); assert.ok(off < 22, `${mode} looked ${off} deg away from the path`);
  }
});

test('driving off-road does not shake the camera', async () => {
  for (const lateral of [-13, -40]) { const r = await ride({ from: 3000, kmh: 70, lateral }); assert.ok(r.pitch < 0.2 && r.roll < 0.05, `camera wobble ${JSON.stringify(r)} at ${lateral}`); }
});

test('the HUD model shows every driving moment from real driving, and settles when it is over', async () => {
  const { createHudModel } = await import('./ZenDrive/ui/hudModel.js'), { createOverlooks } = await import('./ZenDrive/sim/overlooks.js');
  const make = (seed = 21) => { const w = world(seed); w.car.place(START_S + 600, 0); const h = createHudModel(), game = { car: w.car, road: w.road, terrain: w.terrain, overlooks: createOverlooks({ road: w.road, terrain: w.terrain, seed }), cruise: 0, stats: { trip: 0 } }; const run = (seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { w.car.update(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }); h.update(1 / 60, game); each?.(); } }; return { ...w, h, game, run }; };
  const a = make(); let shifts = 0, red = 0, launch = 0; a.run(3.2, { throttle: 1 }, () => { if (a.h.shift > 0.9) shifts++; red = Math.max(red, a.h.red); launch = Math.max(launch, a.h.launch); });
  assert.ok(shifts >= 1, 'gear change'); assert.ok(red > 0.5, `redline ${red}`); assert.ok(launch > 0.6, `launch ${launch}`); a.run(0.5, { brake: 1 }); assert.ok(a.h.brake > 0.9, 'braking'); a.game.cruise = 20; a.run(0.5, { throttle: 0.5 }); assert.ok(a.h.cruise > 0.9 && a.h.brake < 0.05, 'cruise');
  a.h.hit(6, -1); assert.ok(a.h.impact > 0.5 && a.h.impactSide === -1); a.run(1, {}); assert.equal(a.h.impact, 0);
  const d = make(); let at = START_S + 600; while (Math.abs(d.road.at(at).curvature) < 1 / 230) at += 5; d.car.place(at, 0); const m = d.car.motion, side = -Math.sign(d.road.at(at + 20).curvature); m.vx = Math.sin(m.yaw) * 27; m.vz = Math.cos(m.yaw) * 27; m.speed = 27; d.run(0.25, { throttle: 1, steer: side, handbrake: true }); let peak = 0; d.run(1, { throttle: 1, steer: side * 0.3 }, () => { peak = Math.max(peak, Math.abs(d.h.angle)); });
  assert.ok(d.h.open > 0.9 && peak > 0.3 && Math.abs(d.h.angle - m.slip) < 0.06, 'live drift angle'); let exit = 0; d.run(1.6, { throttle: 1, steer: -side * 0.7 }, () => { exit = Math.max(exit, d.h.exit); }); assert.ok(exit > 0.9, 'clean exit pays off'); d.run(1.5, { throttle: 0.3 }); assert.ok(d.h.open < 0.05 && d.h.exit === 0, 'and settles');
  const o = make(); o.car.place(START_S + 900, -16); o.run(1, { throttle: 1 }); assert.ok(o.h.dirt > 0.9 && o.h.lateral < -8, 'off-road, on the correct side'); assert.ok(o.h.overlook > 0 && o.h.overlook < 4400, 'overlook distance'); assert.ok(Math.abs(o.h.overlook - (o.terrain.viewpoint(o.h.overlookN).s - o.car.surface.s)) < 2, 'overlook distance is the real road distance');
  const p = make(); p.run(0.1, {}); const b = p.road.at(p.car.surface.s + 200), f = p.road.at(p.car.surface.s); let best = 1e9; for (const q of p.h.road) { const x = f.x - Math.cos(f.heading) * q.x + Math.sin(f.heading) * q.z, z = f.z + Math.sin(f.heading) * q.x + Math.cos(f.heading) * q.z; best = Math.min(best, Math.hypot(x - b.x, z - b.z)); } assert.ok(best < 14, `drawn bends match the real road (${best})`);
});

test('weather moves smoothly, rains only under cloud, soaks then slowly dries, and never strobes', async () => {
  const { createWeather, SKIES } = await import('./ZenDrive/sim/weather.js');
  for (const seed of seeds) { const w = createWeather({ mode: 'changing', seed }); const seen = new Set(); let last = { ...w }, pulses = [], t = 0, rising = false;
    for (let i = 0; i < 60 * 60 * 40; i++) { w.update(1 / 30); t += 1 / 30; seen.add(w.sky); for (const k of ['over', 'cloud', 'rain', 'wet']) { assert.ok(Math.abs(w[k] - last[k]) < 0.02, `${k} jumped`); assert.ok(w[k] >= 0 && w[k] <= 1.01); } if (w.rain > 0.1) assert.ok(w.over > 0.35, 'rain from a clear sky'); const up = w.flash > last.flash + 0.02; if (up && !rising) pulses.push(t); rising = up; for (const k in last) last[k] = w[k]; }
    assert.ok(seen.size >= 4, `only saw ${[...seen]}`); for (let i = 3; i < pulses.length; i++) assert.ok(pulses[i] - pulses[i - 3] > 1, 'more than three flashes in a second'); }
  const w = createWeather({ mode: 'rain' }); w.set('clear'); for (let i = 0; i < 600; i++) w.update(1 / 30); assert.ok(w.rain < 0.05 && w.wet > 0.5, 'the road stays wet after the rain stops'); for (let i = 0; i < 3600; i++) w.update(1 / 30); assert.equal(w.wet, 0); assert.equal(SKIES.clear.rain, 0);
});

test('traffic keeps its lane, never drives through itself, and stops for a parked player', async () => {
  const { createTraffic, DENSITY } = await import('./ZenDrive/sim/traffic.js');
  for (const seed of seeds) for (const level of ['light', 'busy']) { const { road } = world(seed), t = createTraffic({ road, seed, level }); const player = { s: 3000, lateral: 1.95, v: 25 };
    for (let i = 0; i < 60 * 45; i++) { player.v = i < 1500 ? 25 : Math.max(0, player.v - 0.15); player.s += player.v / 60; t.update(1 / 60, player); if (i % 6) continue; assert.ok(t.cars.length <= DENSITY[level]);
      for (const a of t.cars) { assert.ok(a.v >= 0 && a.v < 34 && Number.isFinite(a.x + a.yaw)); assert.ok(Math.abs(a.d) < 4.2 && Math.sign(a.d) === a.dir, `lane ${a.d}`); if (a.dir > 0 && i > 200) assert.ok(Math.abs(a.s - player.s) > (a.length + 4.4) / 2 - 0.4, `ran into the player (${a.s - player.s})`); for (const b of t.cars) if (a !== b && a.dir === b.dir) assert.ok(Math.abs(a.s - b.s) > (a.length + b.length) / 2 - 0.3, `overlap ${Math.abs(a.s - b.s)}`); } }
    assert.ok(t.cars.length >= DENSITY[level] * 0.5, `road empty: ${t.cars.length}`); }
});

test('hitting traffic is solid, shares momentum by weight, and the driver recovers', async () => {
  const { createTraffic } = await import('./ZenDrive/sim/traffic.js');
  for (const type of ['mini', 'boxtruck']) { const { road, terrain } = world(42), traffic = createTraffic({ road, seed: 5, level: 'light' }), contact = m => traffic.collide(m), car = createCar({ road, terrain, hasRail: () => false, contact }); car.place(START_S + 600, 1.95); const m = car.motion; m.vx = Math.sin(m.yaw) * 30; m.vz = Math.cos(m.yaw) * 30; m.speed = 30;
    traffic.update(1 / 60, { s: START_S + 600, lateral: 1.95, v: 30 }); traffic.cars.length = 1; const c = traffic.cars[0]; Object.assign(c, { type, dir: 1, s: START_S + 609, d: 1.95, v: 12, cruise: 20, length: type === 'mini' ? 3.1 : 6.1, half: type === 'mini' ? 0.73 : 1.2, mass: type === 'mini' ? 0.7 : 5.5 }); let hit = 0, before = 0, pushed = 0;
    for (let i = 0; i < 180; i++) { traffic.level = 'light'; const v = m.speed; car.update(1 / 60, { throttle: 0.3, brake: 0, steer: 0 }); if (car.impact > 1 && !hit) { hit = car.impact; before = v; pushed = c.v; c.after = Math.hypot(m.vx, m.vz); } traffic.update(1 / 60, { s: car.surface.s, lateral: car.surface.lateral, v: m.speed }); traffic.cars.splice(1); const dx = m.x - c.x, dz = m.z - c.z; assert.ok(Math.hypot(dx, dz) > 1.3, 'inside the other car'); }
    assert.ok(hit > 5, `${type} was not solid (${hit})`); assert.ok(pushed > 13, 'it should be shoved forward'); assert.ok(before - c.after > (type === 'boxtruck' ? 10 : 3), `${type} lost ${before - c.after}`); for (let i = 0; i < 900; i++) { traffic.update(1 / 60, { s: 100, lateral: 0, v: 0 }); if (!traffic.cars.includes(c)) break; } }
});

const { VEHICLES, VEHICLE_IDS, ratings } = await import('./ZenDrive/sim/vehicles.js');
const inCar = (vehicle, kmh) => { const car = createCar({ ...pad, vehicle }); car.place(0, 0); car.motion.vz = kmh / 3.6; car.motion.speed = kmh / 3.6; return car; };

test('every vehicle launches, tops out, stops, turns and drifts as its numbers promise', () => {
  const seen = {}; for (const id of VEHICLE_IDS) { const v = VEHICLES[id], top = v.handling.topSpeed * 3.6;
    const a = inCar(id, 0); let sixty = 0; hold(a, 70, { throttle: 1 }, (m, t) => { if (!sixty && m.speed * 3.6 >= 60) sixty = t; }); assert.ok(Math.abs(a.motion.speed * 3.6 - top) < top * 0.05, `${id} top ${a.motion.speed * 3.6} of ${top}`);
    const b = inCar(id, 60), z = b.motion.z; let stop = 0; hold(b, 8, { brake: 1 }, m => { if (m.speed < 0.3) stop ||= m.z - z; }); assert.ok(stop > 5 && stop < 26, `${id} 60-0 in ${stop}`);
    const c = inCar(id, 60); hold(c, 1.2, { throttle: 0.5, steer: 1 }); const g = Math.abs(c.motion.pathRate) * c.motion.speed / 9.81; assert.ok(g > v.handling.grip * 0.72, `${id} corners at ${g} g`);
    const d = inCar(id, 62); hold(d, 0.35, { throttle: 1, steer: 1, handbrake: true }); hold(d, 0.9, { throttle: 1, steer: 1 }); assert.ok(d.motion.drift && slideOf(d.motion) > 14, `${id} will not drift (${slideOf(d.motion)})`); hold(d, 1.4, { throttle: 0.6 }); assert.ok(!d.motion.drift && slideOf(d.motion) < 3, `${id} exit`);
    seen[id] = { sixty, g, slide: v.handling.drift.angle }; for (const x of Object.values(ratings(v))) assert.ok(x > 0 && x <= 1); }
  const least = k => VEHICLE_IDS.reduce((a, b) => seen[a][k] < seen[b][k] ? a : b), most = k => VEHICLE_IDS.reduce((a, b) => seen[a][k] > seen[b][k] ? a : b); assert.equal(least('sixty'), 'saba'); assert.equal(most('sixty'), 'bus'); assert.equal(most('g'), 'lasley'); assert.equal(most('slide'), 'tiara');
});

test('every vehicle can hold a drift through a real bend, and stays planted on descents', () => {
  for (const id of VEHICLE_IDS) { const road = createRoad({ seed: 21 }), terrain = createTerrain(road, 21), car = createCar({ road, terrain, hasRail: () => false, vehicle: id }); let at = 2600; while (Math.abs(road.at(at).curvature) < 1 / 260 || Math.abs(road.at(at + 60).curvature) < 1 / 260) at += 5; car.place(at, 0); const m = car.motion, v = id === 'bus' ? 17 : 23, side = -Math.sign(road.at(at + 20).curvature); m.vx = Math.sin(m.yaw) * v; m.vz = Math.cos(m.yaw) * v; m.speed = v; let slid = 0, worst = 0, air = 0;
    for (let i = 0; i < 130; i++) { const over = side * car.surface.lateral; car.update(1 / 60, { throttle: 0.7, brake: 0, steer: i < 18 ? side : over > 1.2 ? -side * 0.25 : over < -0.6 ? side : 0, handbrake: i < 16 }); if (m.drift) slid++; if (!m.grounded) air++; worst = Math.max(worst, Math.abs(car.surface.lateral)); }
    assert.ok(slid > 50, `${id} slid for ${slid} frames`); assert.ok(worst < HALF_WIDTH + 0.6, `${id} left the road (${worst})`); assert.equal(air, 0, `${id} hopped`); }
});

test('the HUD shows as many gears as the car really has', async () => {
  const { createHudModel } = await import('./ZenDrive/ui/hudModel.js');
  for (const id of VEHICLE_IDS) { const road = createRoad({ seed: 21 }), terrain = createTerrain(road, 21), car = createCar({ road, terrain, hasRail: () => false, vehicle: id }), h = createHudModel(); car.place(START_S, 0); let top = 0; for (let i = 0; i < 60; i++) { car.update(1 / 60, { throttle: 1, brake: 0, steer: 0 }); h.update(1 / 60, { car, road, terrain, stats: { trip: 0 } }); top = Math.max(top, h.gear); } assert.equal(h.gears, VEHICLES[id].handling.gears.length); assert.ok(top <= h.gears); }
});

test('the HUD car points where the real car points, and its tracks stay where they were laid', async () => {
  const { createHudModel } = await import('./ZenDrive/ui/hudModel.js'), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); const { road, terrain, car } = world(21), h = createHudModel(), game = { car, road, terrain, stats: { trip: 0 } }; car.place(3000, -20); const m = car.motion;
  for (const off of [0, 1.2, -1.6, 3]) { const yaw = road.at(car.surface.s ?? 3000).heading + off; m.yaw = yaw; m.vx = Math.sin(yaw) * 9; m.vz = Math.cos(yaw) * 9; m.speed = 9; m.yawRate = m.pathRate = 0; for (let i = 0; i < 40; i++) { car.update(1 / 60, { throttle: 0.3, brake: 0, steer: 0 }); h.update(1 / 60, game); } const f = road.at(car.surface.s); assert.ok(Math.abs(wrap(h.heading - (m.yaw - f.heading))) < 0.08, `shown ${h.heading}, real ${wrap(m.yaw - f.heading)}`);
    for (const t of h.tracks) { const u = -((t.x - m.x) * Math.cos(f.heading) - (t.z - m.z) * Math.sin(f.heading)), v = (t.x - m.x) * Math.sin(f.heading) + (t.z - m.z) * Math.cos(f.heading); assert.ok(Math.hypot(t.u - u, t.v - v) < 1.2, 'track slid'); } }
});

test('putting the car back on the road clears a space in traffic first', async () => {
  const { createTraffic } = await import('./ZenDrive/sim/traffic.js'); const { road } = world(21), t = createTraffic({ road, seed: 3, level: 'busy' }); t.update(1 / 60, { s: 3000, lateral: 1.95, v: 20 }); const s = t.cars[4].s; t.makeRoom(s); assert.ok(t.cars.length > 5 && t.cars.every(c => Math.abs(c.s - s) >= 32));
});

test('overlooks frame the sea with land, and every sight has a clear line from its viewer', async () => {
  const { createOverlooks, SIGHTS } = await import('./ZenDrive/sim/overlooks.js'); let framed = 0, clear = 0, all = 0, coast = 0;
  for (const seed of seeds) { const { road, terrain } = world(seed), o = createOverlooks({ road, terrain, seed }), kinds = [];
    for (let n = 0; n < 12; n++) { const v = o.get(n), coin = v.stop === 'coin'; if (coin) { all++; kinds.push(v.kind); if (v.clear) clear++; } if (n) { const view = terrain.outlook(v.s); if (!['fields', 'forest'].includes(road.regions.name(v.s))) { coast++; if (view.sea > 0.4 && view.land > 0.12) framed++; } assert.ok(v.s - o.get(n - 1).s > 1400, 'stops too close together'); assert.ok(road.regions.free(v.s), 'a stop on a bridge or at a fork'); } }
    assert.equal(new Set(kinds.slice(0, 6)).size, Math.min(6, kinds.length), 'six different sights before any repeat'); assert.equal(kinds[0], 'whale'); for (const k of kinds) assert.ok(SIGHTS[k]);
    for (let s = 2500; s < 30000; s += 997) { const nx = o.next(s); assert.ok(nx.distance > 0 && Math.abs(s + nx.distance - terrain.viewpoint(nx.n).s) < 1e-6); if (nx.n > 0) assert.ok(terrain.viewpoint(nx.n - 1).s <= s + 12, 'skipped an overlook'); } }
  assert.ok(framed / coast > 0.8, `framed ${framed}/${coast}`); assert.equal(clear, all, `clear ${clear}/${all}`);
});

test('a stop planned a little every frame is the same stop, and is ready before anyone needs it', async () => {
  const { createOverlooks } = await import('./ZenDrive/sim/overlooks.js'), plain = o => JSON.stringify(o);
  for (const seed of [21, 156]) {
    const a = world(seed), b = world(seed), now = createOverlooks({ ...a, seed }), early = createOverlooks({ ...b, seed });
    for (const [n, steps] of [[7, 5], [8, 60], [9, 130]]) { for (let i = 0; i < steps; i++) early.prepare(n); assert.equal(plain(early.get(n)), plain(now.get(n)), `stop ${n} on ${seed}, needed half way`); }
    for (let n = 3; n < 6; n++) {
      let frames = 0, before; do { before = early.ready(n); if (!before) { early.prepare(n); b.terrain.height(frames * 3 % 90, n * 4200 + frames); frames++; } } while (!before && frames < 9000);
      assert.ok(early.ready(n)); assert.ok(frames * 64 / 60 < 2000, `stop ${n} on ${seed}: ${frames} frames, too late at 230 km/h`); assert.equal(plain(early.get(n)), plain(now.get(n)), `stop ${n} on ${seed}`); assert.equal(b.terrain.viewpoint(n).s, a.terrain.viewpoint(n).s);
    }
  }
});

test('planning a stop never looks for the next one in the same frame', async () => {
  const { createOverlooks } = await import('./ZenDrive/sim/overlooks.js'), w = world(21); let asked = 0;
  const terrain = { ...w.terrain, height: (x, z) => { asked++; assert.ok(w.terrain.prepare(5), 'the stop beyond is known before the ground is asked for'); return w.terrain.height(x, z); } }, o = createOverlooks({ road: w.road, terrain, seed: 21 });
  for (let i = 0; i < 9000 && !o.ready(4); i++) o.prepare(4); assert.ok(o.ready(4) && asked > 0);
});

test('the things at a stop are the same built in steps, and no step holds much', async () => {
  const { buildStop, stopSteps, PROPS } = await import('./ZenDrive/gfx/stopProps.js'), h = (x, z) => 0.1 * Math.sin(x + z), flat = q => (q.geometry ? Object.values(q.geometry.attributes).map(a => [...a.array].join()).join('|') : '');
  for (const kind in PROPS) { const steps = stopSteps(kind, 77, h); let r, n = 0; do { r = steps.next(); n++; } while (!r.done); assert.equal(flat(r.value), flat(buildStop(kind, 77, h)), kind); assert.ok(n >= (kind === 'stones' ? 6 : 3), `${kind} in ${n} steps`); }
});

test('the car as one mesh keeps every triangle, follows what moves, and reads its materials live', async () => {
  const THREE = await import('three'), { oneMesh } = await import('./ZenDrive/gfx/oneMesh.js'), std = c => new THREE.MeshStandardMaterial({ color: c, emissive: 0xffffff, emissiveIntensity: 0 }), red = std(0xff0000), blue = std(0x0000ff), root = new THREE.Group(), body = new THREE.Group(), wheel = new THREE.Group(); root.add(body, wheel); wheel.position.set(2, 0, 0);
  const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), red), b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), blue); body.add(a); wheel.add(b); const one = oneMesh({ parts: [{ mesh: a, casts: false }, { mesh: b, casts: true }], ao: null, lit: [red] }), { mesh } = one; root.add(mesh);
  assert.equal(mesh.geometry.index.count, 72); assert.equal(one.casting, 36, 'what throws a shadow comes first'); mesh.onBeforeShadow(); assert.equal(mesh.geometry.drawRange.count, 36); mesh.onAfterShadow(); assert.equal(mesh.geometry.drawRange.count, Infinity);
  wheel.rotation.x = 1; body.position.y = 3; root.position.set(5, 1, 2); root.updateMatrixWorld(true); one.follow(); const v = new THREE.Vector3(), want = new THREE.Vector3(), P = mesh.geometry.attributes.position, J = mesh.geometry.attributes.aPart; for (const [part, from] of [[b, 0], [a, 36]]) for (let i = 0; i < part.geometry.attributes.position.count; i++) { v.fromBufferAttribute(P, from + i).applyMatrix4(one.joints[J.getY(from + i)]).applyMatrix4(mesh.matrixWorld); want.fromBufferAttribute(part.geometry.attributes.position, i).applyMatrix4(part.matrixWorld); assert.ok(v.distanceTo(want) < 1e-5); }
});

test('the lighter shapes fit the cars, trees and traffic they were made for, and a wrong file is refused', async () => {
  const { unpack } = await import('./ZenDrive/gfx/thin.js'), fs = await import('node:fs'), dir = new URL('../../../public/zendrive/lod/', import.meta.url), read = n => { const b = fs.readFileSync(new URL(`${n}.bin`, dir)); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  assert.throws(() => unpack(new TextEncoder().encode('<!doctype html><html>404').buffer)); assert.throws(() => unpack(Uint32Array.from([0x4c4f445a, 1, 10, 9]).buffer));
  const { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), { MODELS } = await import('./ZenDrive/sim/traffic.js'); for (const id of [...Object.keys(VEHICLES), 'trees', 'traffic']) { const list = read(id); let tris = 0; for (const { corners, index } of list) { assert.equal(index.length % 3, 0); assert.ok(index.every(i => i < corners), id); tris += index.length / 3; } if (VEHICLES[id]) assert.ok(tris > 3000 && tris < 16000, `${id}: ${tris}`); }
  assert.equal(read('traffic').length, Object.keys(MODELS).length * 2);
});

test('land and sea made easy: nothing missing above water, no hole where a rough stretch meets a fine one', async () => {
  const THREE = await import('three'), { easyLand } = await import('./ZenDrive/gfx/easy.js'), { ROWS } = await import('./ZenDrive/sim/lattice.js'), N = 9, parts = [], pos = [], high = (x, z) => 3 * Math.sin(x) + z * 0.1;
  for (let p = 0; p < 2; p++) { parts.push([pos.length / 3, N]); for (let r = 0; r <= ROWS; r++) for (let c = 0; c < N; c++) pos.push(c, c < 4 ? -20 : high(c, p * ROWS + r), p * ROWS + r); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.userData.grid = { parts, seaward: 5 }; const steps = easyLand(g); let r; do r = steps.next(); while (!r.done); const { near, far } = r.value;
  const area = h => { const ix = h.index.array, P = pos; let s = 0; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]].map(k => [P[k * 3], P[k * 3 + 2]]), t = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); assert.ok(t !== 0); s += Math.abs(t) / 2; } return s; };
  assert.ok(near.index.count < 2 * ROWS * (N - 1) * 6, 'nothing under deep water'); assert.ok(area(near) >= 2 * ROWS * 5, 'all that stands above it'); assert.ok(area(far) >= 2 * ROWS * 5 && far.index.count < near.index.count / 4);
  const edge = z => new Set([...far.index.array].filter(i => pos[i * 3 + 2] === z).map(i => pos[i * 3])); for (const z of [0, 2 * ROWS]) for (let c = 5; c < N; c++) assert.ok(edge(z).has(c), `the edge at ${z} keeps point ${c}`);
});

test('scouting for overlooks never disturbs the ground being measured', () => {
  const a = world(21), b = world(21); for (let n = 0; n < 9; n++) b.terrain.viewpoint(n); // a scouts mid-measurement, b did it beforehand
  for (let s = 1500; s < 30000; s += 311) { const f = a.road.at(s, {}); for (const d of [-60, -9, 9, 30, 140]) { const x = f.x - Math.cos(f.heading) * d, z = f.z + Math.sin(f.heading) * d; assert.equal(a.terrain.height(x, z), b.terrain.height(x, z), `at ${s}, ${d}`); } }
});

test('every analogue dash reads true from rest to flat out, arrives without wobble, and never runs off its scale', async () => {
  const { CLUSTERS, angleAt, createNeedle, swing, drums } = await import('./ZenDrive/ui/dashModel.js'), { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), { TACH } = await import('./ZenDrive/sim/car.js');
  for (const [id, c] of Object.entries(CLUSTERS)) { const top = VEHICLES[id].handling.topSpeed, red = TACH.redlineRPM * VEHICLES[id].engine.rev / 1000;
    for (const [s, most, settle] of [[c.speed.kmh, top * 3.6, c.settle.speed], [c.speed.mph, top * 2.23694, c.settle.speed], [c.rev, red, c.settle.rev]]) {
      assert.ok(most < s.max && most > s.max * 0.7, `${id}: ${most} on a dial to ${s.max}`); assert.equal((s.max / s.label) % 1, 0);
      for (let i = 0; i <= 40; i++) { const v = most * i / 40, n = createNeedle(settle); let peak = 0; for (let t = 0; t < 1.5; t += 1 / 60) peak = Math.max(peak, swing(n, v, 1 / 60)); const read = (angleAt(s, n.x) - s.from) / (s.to - s.from) * s.max; assert.ok(Math.abs(read - v) < s.max * 0.01, `${id} reads ${read} at ${v}`); assert.ok(peak <= v + s.max * 1e-3, 'overshoot'); }
      const a = createNeedle(settle), b = createNeedle(settle); for (let i = 0; i < 30; i++) swing(a, most, 1 / 30); for (let i = 0; i < 144; i++) swing(b, most, 1 / 144); assert.ok(Math.abs(a.x - b.x) < s.max * 1e-3, 'frame rate'); } }
  for (const [v, want] of [[0, '00000'], [12.3, '00123'], [999.9, '09999'], [1000, '10000']]) assert.equal(drums(v, 5).map(d => d.digit).join(''), want); assert.ok(drums(9.95, 5).slice(2).every(d => Math.abs(d.roll - 0.5) < 1e-6), 'the drums roll over together');
});

test('gears behave like gears: they bog, brake the car, hit a limit, refuse a burst engine, and never hunt', async () => {
  const { createMotion, stepMotion, shiftGear } = await import('./ZenDrive/sim/arcade.js'), { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), tach = { idleRPM: 800, redlineRPM: 7200 }, DT = 1 / 120;
  for (const [id, V] of Object.entries(VEHICLES)) { const H = V.handling, D = H.drive; if (!D) continue; const N = D.gears.length, limit = g => D.gears[g - 1] * H.topSpeed;
    const run = ({ gear = 1, v = 0, input = {}, secs = 5, box = 'manual', grade = 0, each, until }) => { const m = createMotion(); m.gear = gear; m.vz = m.speed = v; m.rpm = Math.max(800, D.road(v, gear) * 7200); const ground = { height: 0, grade }; let t = 0; for (; t < secs; t += DT) { stepMotion(m, typeof input === 'function' ? input(t) : input, tach, ground, DT, box, H, V.dirt); each?.(m, t); if (until?.(m)) break; } return { m, t }; };
    const mark = Math.min(30 / 3.6, limit(1) * 0.75), to30 = g => run({ gear: g, input: { throttle: 1 }, secs: 90, until: m => m.speed > mark }).t; /* the bus runs out of first before 30 */ const times = D.gears.map((_, i) => to30(i + 1)); for (let i = 1; i < N; i++) assert.ok(times[i] > times[i - 1], `${id}: ${times}`); assert.ok(times.at(-1) >= 4 * times[0], `${id} pulls away too well in top: ${times.at(-1)} s`); assert.ok(run({ gear: N, input: { throttle: 1 }, secs: 3 }).m.speed > 0.5, `${id}: but it never stalls`); assert.ok(times.at(-1) < 60, `${id} cannot crawl away in top: ${times}`);
    const v0 = limit(1) * 0.9, lose = D.gears.map((_, i) => v0 - run({ gear: i + 1, v: v0, secs: 1 }).m.speed); for (let i = 1; i < N; i++) assert.ok(lose[i] < lose[i - 1] - 0.05, `${id} engine braking ${lose}`); assert.ok(lose[0] > 1.6 * lose.at(-1));
    for (let g = 1; g < N; g++) { const r = run({ gear: g, v: limit(g) * 1.2, input: { throttle: 1 }, secs: 1 }); assert.ok(r.m.speed < limit(g) * 1.2 - 0.8, `${id} holds speed past the limit of ${g}`); const held = run({ gear: g, v: limit(g) * 0.9, input: { throttle: 1 }, secs: 6 }).m.speed; assert.ok(held < limit(g) * 1.02 && held > limit(g) * 0.96, 'sits on the limiter'); }
    for (let g = 1; g <= N; g++) run({ gear: g, v: limit(g) * 0.45, input: { throttle: 1 }, secs: 1.5, each: (m, t) => { if (t > 0.1) assert.ok(Math.abs(m.rpm / 7200 - Math.min(1.06, m.speed / limit(g))) < 0.01, `${id} revs ${m.rpm / 7200} at ${m.speed / limit(g)}`); } });
    const m = createMotion(); m.gear = 2; m.vz = m.speed = limit(1) * 1.15; shiftGear(m, -1, H); assert.equal(m.gear, 2); assert.ok(m.refused > 0); m.speed = limit(1) * 0.9; shiftGear(m, -1, H); assert.equal(m.gear, 1);
    // Automatic: up through the box, no hunting at any steady pedal, flat or hilly; a press of the pedal changes down.
    for (const gas of [0.15, 0.3, 0.5, 0.75, 1]) for (const grade of [-0.06, 0, 0.06]) { let last = 1, turns = 0, dir = 1; run({ box: 'automatic', input: { throttle: gas }, secs: 60, grade, each: x => { if (x.gear !== last) { const d = Math.sign(x.gear - last); if (d !== dir) { turns++; dir = d; } last = x.gear; } } }); assert.ok(turns <= 1, `${id} hunts at ${gas} on ${grade}: ${turns}`); }
    let biggest = 0, was = null; run({ box: 'automatic', input: t => ({ throttle: t % 4 < 2 ? 1 : 0 }), secs: 20, each: x => { if (was !== null) biggest = Math.max(biggest, Math.abs(x.load - was)); was = x.load; } }); assert.ok(biggest < 2.6, `${id} body load jumps ${biggest} in one step`); }
});

test('the handbrake only slides the car when a turn is held, and the automatic never sits at the redline', async () => {
  const { createMotion, stepMotion } = await import('./ZenDrive/sim/arcade.js'), { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), tach = { idleRPM: 800, redlineRPM: 7200 }, DT = 1 / 120;
  for (const [id, V] of Object.entries(VEHICLES)) { const H = V.handling; const go = (secs, input, v = Math.min(25, H.topSpeed * 0.6)) => { const m = createMotion(); m.vz = m.speed = v; m.gear = 1; while (v / (H.topSpeed * H.gears[m.gear - 1]) > 0.9) m.gear++; m.rpm = 4000; let slid = 0, pinned = 0, worst = 0; for (let t = 0; t < secs; t += DT) { stepMotion(m, input(t), tach, { height: 0, heading: 0 }, DT, 'automatic', H, V.dirt); if (m.drift) slid += DT; pinned = m.rpm > 0.965 * 7200 && m.gear < H.gears.length ? pinned + DT : 0; worst = Math.max(worst, pinned); } return { m, slid, worst }; };
    for (const gas of [0, 1]) { const straight = go(2, () => ({ handbrake: true, throttle: gas })); assert.ok(straight.slid === 0 && Math.abs(straight.m.x) < 0.05, `${id} bends on a straight`); const nudge = go(2, t => ({ handbrake: true, throttle: gas, steer: t % 0.7 < 0.12 ? (t % 1.4 < 0.7 ? 1 : -1) : 0 })); const plain = go(2, t => ({ throttle: gas, steer: t % 0.7 < 0.12 ? (t % 1.4 < 0.7 ? 1 : -1) : 0 })); assert.ok(nudge.slid === 0 && Math.abs(nudge.m.yaw) < Math.abs(plain.m.yaw) + 0.06, `${id} slides on small corrections: ${nudge.slid}, ${nudge.m.yaw}, ${plain.m.yaw}`); }
    const slow = go(1.5, () => ({ handbrake: true })); assert.ok(slow.m.speed < Math.min(25, H.topSpeed * 0.6) - 7, 'the handbrake still brakes');
    for (const side of [1, -1]) { const tap = go(0.6, t => ({ throttle: 1, steer: side, handbrake: t < 0.1 })); assert.ok(tap.slid > 0.3, `${id}: a quick tap while turning in still starts a drift, side ${side}`); }
    const let_go = go(1.6, t => ({ throttle: 0.6, steer: t < 0.6 ? 1 : 0, handbrake: true })); assert.equal(let_go.m.drift, 0, `${id} keeps sliding with the wheel centred`);
    for (const v of [12, 20, 30]) { const long = go(6, t => ({ throttle: 1, steer: t < 0.3 ? 1 : 0.5, handbrake: t < 0.2 }), Math.min(v, H.topSpeed * 0.8)); assert.ok(long.worst < 0.5, `${id} sits at the redline for ${long.worst} s`); }
  }
});

test('from a standstill the automatic uses every gear, and no value in the car is ever missing or invalid', async () => {
  const { createMotion, stepMotion, shiftGear } = await import('./ZenDrive/sim/arcade.js'), { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), tach = { idleRPM: 800, redlineRPM: 7200 }, DT = 1 / 120; const born = Object.keys(createMotion()).sort().join();
  const sound = (m, when) => { assert.equal(Object.keys(m).sort().join(), born, `a value appeared that createMotion does not set, ${when}`); for (const k in m) if (typeof m[k] === 'number') assert.ok(Number.isFinite(m[k]), `${k} is ${m[k]}, ${when}`); };
  for (const [id, V] of Object.entries(VEHICLES)) { const H = V.handling, N = H.gears.length;
    // As it is really driven: sit for a while first, then hold the pedal, on the level, uphill and in the wet.
    for (const wait of [0, 0.02, 1, 5]) for (const gas of [0.6, 1]) for (const ground of [{}, { grade: 0.05 }, { slide: 0.06 }]) { const m = createMotion(); let stuck = 0, worst = 0, top = 1; for (let t = 0; t < wait + 40; t += DT) { stepMotion(m, { throttle: t < wait ? 0 : gas }, tach, { height: 0, ...ground }, DT, 'automatic', H, V.dirt); stuck = m.rpm > 0.96 * 7200 && m.gear < N ? stuck + DT : 0; worst = Math.max(worst, stuck); top = Math.max(top, m.gear); } sound(m, `${id} after waiting ${wait}`); assert.ok(worst < 0.5, `${id} stuck in gear for ${worst} s after waiting ${wait} s at gas ${gas}`); if (gas === 1 && !ground.grade) assert.equal(top, N, `${id} never reached top gear after waiting ${wait} s`); }
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const m = createMotion(); let inp = {}; for (let i = 0; i < 120 * 60; i++) { if (i % 30 === 0) inp = { throttle: rnd() < 0.6 ? rnd() : 0, brake: rnd() < 0.2 ? 1 : 0, steer: rnd() < 0.5 ? rnd() * 2 - 1 : 0, handbrake: rnd() < 0.2 }; if (rnd() < 0.01) shiftGear(m, rnd() < 0.5 ? 1 : -1, H); stepMotion(m, inp, tach, { height: 0, curvature: 0.004, heading: m.yaw, offroad: i % 900 > 700 }, DT, i % 2400 < 1200 ? 'automatic' : 'manual', H, V.dirt); if (i % 60 === 0) sound(m, `${id} with random keys`); } }
});

test('every car has a dash, and tilting a phone steers the right way however it is held', async () => {
  const { CLUSTERS } = await import('./ZenDrive/ui/dashModel.js'); assert.deepEqual(Object.keys(CLUSTERS).sort(), [...VEHICLE_IDS].sort());
  const { tiltOf, steerFrom } = await import('./ZenDrive/tilt.js'), D = Math.PI / 180;
  // Build the phone's pose independently: which way is up, in the phone's own axes, after rolling the screen clockwise by `roll` and leaning it back.
  for (const angle of [0, 90, 180, 270]) for (const lean of [15, 45, 75]) for (const roll of [-40, -12, 0, 12, 40]) {
    const up = [-Math.sin(roll * D), Math.cos(roll * D) * Math.sin(lean * D), Math.cos(roll * D) * Math.cos(lean * D)], a = angle * D, x = up[0] * Math.cos(a) + up[1] * Math.sin(a), y = -up[0] * Math.sin(a) + up[1] * Math.cos(a), z = up[2];
    const beta = Math.atan2(y, z), b = Math.cos(beta) < 0 ? beta : Math.asin(y), gamma = Math.atan2(-x, z); assert.ok(Math.abs(tiltOf(b / D, gamma / D, angle) - roll) < 0.5, `angle ${angle}, lean ${lean}, roll ${roll}: ${tiltOf(b / D, gamma / D, angle)}`);
  }
  assert.equal(steerFrom(1), 0); assert.ok(steerFrom(12) > 0.2 && steerFrom(12) < 0.5); assert.equal(steerFrom(35), 1); assert.equal(steerFrom(-35), -1);
});

test('the bike leans into the turn it is making, settles upright, and never flops or shivers', () => {
  const { road, terrain } = world(21), car = createCar({ road, terrain, hasRail: () => false, vehicle: 'scrambler' }); let s = 2600; while ([0, 40, 80, 120].some(d => Math.abs(road.at(s + d).curvature) > 1 / 700)) s += 10;
  for (const side of [1, -1]) for (const v of [8, 18, 32]) { car.place(s, 0); const m = car.motion; m.vx = Math.sin(m.yaw) * v; m.vz = Math.cos(m.yaw) * v; m.speed = v; let last = 0, fastest = 0, most = 0; for (let i = 0; i < 45; i++) { car.update(1 / 60, { throttle: 0.3, brake: 0, steer: side * 0.7, handbrake: false }); fastest = Math.max(fastest, Math.abs(car.pose.lean - last) * 60); last = car.pose.lean; most = Math.max(most, Math.abs(last)); }
    assert.ok(car.pose.lean * side > 0.15, `leans the wrong way at ${v}: ${car.pose.lean}`); assert.ok(most < 0.95, `falls over: ${most}`); assert.ok(fastest < 6, `snaps over at ${fastest} rad/s`);
    let turns = 0, dir = 0, was = car.pose.lean; for (let i = 0; i < 90; i++) { car.update(1 / 60, { throttle: 0.3, brake: 0, steer: 0, handbrake: false }); const d = car.pose.lean - was; if (Math.abs(d) > 0.002) { if (dir && Math.sign(d) !== dir) turns++; dir = Math.sign(d); } was = car.pose.lean; } assert.ok(Math.abs(car.pose.lean) < 0.12 && turns <= 1, `settles at ${car.pose.lean} after ${turns} swings`); }
  car.place(s, 0); for (let i = 0; i < 120; i++) car.update(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: false }); assert.ok(car.pose.lean < -0.03 && car.pose.lean > -0.08, 'rests on the left boot');
  const other = world(21).car; other.place(s, 0); other.update(0.5, { throttle: 1, brake: 0, steer: 1, handbrake: false }); assert.equal(other.pose.lean, 0, 'cars do not lean');
});

test('an engine at high revs stays loud on a light throttle, as cruise control uses', async () => {
  const { heardLoad } = await import('./ZenDrive/audio/audio.js'); assert.ok(heardLoad(0.22, 0.75) > 0.5); assert.ok(heardLoad(0.22, 0.75) > heardLoad(0.22, 0.2) + 0.1, 'revs count'); assert.equal(heardLoad(1, 0.8), 1); assert.ok(heardLoad(0, 0.8) > 0.08 && heardLoad(0, 0.8) < 0.25, 'quiet, not silent, off the gas'); for (let t = 0; t < 1; t += 0.05) assert.ok(heardLoad(t + 0.05, 0.6) > heardLoad(t, 0.6));
});

test('no comment has swallowed code that was meant to run', async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), { fileURLToPath } = await import('node:url'), root = fileURLToPath(new URL('./ZenDrive/', import.meta.url)), bad = [];
  for (const f of readdirSync(root, { recursive: true })) if (/\.jsx?$/.test(f)) readFileSync(root + f, 'utf8').split('\n').forEach((line, i) => { const m = /(?:[;{},]|^)\s*\/\/ (.*)$/.exec(line); if (m && /[\w)\]]\([^)]*\);|\w+\.\w+(\.\w+)* [-+*/]?= |;\s*[}\w]+.*;\s*$/.test(m[1])) bad.push(`${f}:${i + 1} ${m[1].slice(0, 90)}`); });
  assert.deepEqual(bad, []);
});

test('the radio suits the hour, does not repeat itself, and every song is on disk and credited', async () => {
  const { SONGS, ARTIST, pickSong } = await import('./ZenDrive/audio/radio.js'), { existsSync, statSync, readFileSync } = await import('node:fs'), { fileURLToPath } = await import('node:url'), at = f => fileURLToPath(new URL(f, import.meta.url)), credits = readFileSync(at('./ZenDrive/ui/SettingsDialog.jsx'), 'utf8');
  assert.ok(credits.includes(ARTIST) && credits.includes('CC BY 4.0'));
  for (const s of SONGS) { const f = at(`../../../public/zendrive/music/${s.file}.mp3`); assert.ok(existsSync(f), `${s.file} is missing`); assert.ok(statSync(f).size < 4.5e6 && statSync(f).size > 1e6, `${s.file} is ${statSync(f).size} bytes`); assert.ok(credits.includes(s.title), `${s.title} is not credited`); }
  for (const night of [0, 1]) { const played = [], heard = new Set(); for (let i = 0; i < 200; i++) { const s = pickSong(played, night); assert.ok(s.when === 'any' || s.when === (night ? 'night' : 'day'), `${s.title} at the wrong hour`); assert.ok(!played.slice(-3).includes(s), `${s.title} again so soon`); played.push(s); heard.add(s.file); } assert.ok(heard.size >= 5); }
});

test('the performance recorder counts frames honestly and names what made a dip', async () => {
  const { createRecorder, digest, median } = await import('./ZenDrive/perf.js'); assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 2, 3]), 2.5);
  const d = digest([...Array(99).fill(1000 / 60), 100]); assert.ok(Math.abs(d.fps - 1000 / ((99 * 1000 / 60 + 100) / 100)) < 0.01); assert.equal(d.worst, 100); assert.equal(d.late, 0.01);
  const r = createRecorder(), calm = { logic: 1, draw: 4, sound: 0, hud: 1 }; for (let i = 0; i < 600; i++) r.add(i === 300 ? 90 : i === 400 ? 60 : 1000 / 60, i === 300 ? { ...calm, draw: 80 } : calm, { scale: 1, state: 'drive', built: 0 });
  assert.equal(r.dips.length, 2); assert.equal(r.dips[0].by, 'draw 80 ms'); assert.equal(r.dips[1].by, 'graphics or browser');
  { const q = createRecorder(), at = { scale: 1, state: 'drive', built: 0, programs: 9, textures: 40 }; for (let i = 0; i < 200; i++) q.add(i === 100 || i === 151 ? 45 : 1000 / 60, calm, { ...at, programs: i >= 100 ? 11 : 9, built: i === 150 ? 1 : 0 }); assert.deepEqual(q.dips.map(d => d.by), ['2 new shaders', 'new road'], 'a stutter names what arrived with it, or just before'); } assert.ok(r.seconds.length >= 9 && r.seconds[0].fps >= 59 && r.seconds[0].fps <= 61); assert.equal(r.recent().length, 180);
  for (let i = 0; i < 60 * 700; i++) r.add(1000 / 60, calm, { scale: 1, state: 'drive', built: 0 }); assert.ok(r.seconds.length <= 600, 'the log must not grow for ever');
});

test('automatic resolution reacts to a steady 55, recovers when it can, and is not fooled', async () => {
  const { createGovernor } = await import('./ZenDrive/governor.js');
  // a made-up phone: a fixed part plus a part per pixel, never faster than its screen
  const run = (g, secs, cost, start = 1) => { let scale = start, t = 0, changes = 0, low = start; while (t < secs * 1000) { const ms = cost(scale, t), to = g.step(ms, scale); t += ms; if (to !== scale) changes++; scale = to; low = Math.min(low, scale); } return { scale, changes, low, ms: cost(scale, t) }; }, load = (fixed, pixels) => s => Math.max(1000 / 60, fixed + pixels * s * s);
  const near = run(createGovernor(), 30, load(9, 9.1)); assert.ok(near.scale < 1 && near.ms < 17.2, `55 fps is not good enough: ${JSON.stringify(near)}`);
  const hot = run(createGovernor({ floor: 0.5 }), 30, load(11, 20)); assert.ok(hot.ms < 17.6 && hot.scale >= 0.5, `31 ms: ${JSON.stringify(hot)}`);
  const g = createGovernor({ floor: 0.5 }), cool = run(g, 20, load(11, 20)), back = run(g, 400, load(4, 8), cool.scale); assert.equal(back.scale, 1, 'comes back once the phone has cooled');
  const edge = run(createGovernor(), 600, load(9, 9.1)); assert.ok(edge.changes < 14, `does not hunt up and down: ${edge.changes} changes in ten minutes`);
  const saver = run(createGovernor({ floor: 0.5 }), 40, () => 1000 / 30); assert.equal(saver.scale, 1, 'a screen held at 30 gets its pixels back');
  let n = 0; const hitch = run(createGovernor(), 60, () => (++n % 200 === 0 ? 90 : 1000 / 60)); assert.equal(hitch.scale, 1, 'a hitch now and then is not a reason to blur');
  assert.equal(run(createGovernor(), 60, () => 1000 / 120).scale, 1);
  const busy = run(createGovernor({ floor: 0.5 }), 30, s => 22 + 1.5 * s * s); assert.equal(busy.scale, 1, 'when the processor is the limit, blurring is pointless');
});

test('a fast phone screen is held to 60, and 60 and 90 Hz screens are left alone', async () => {
  const { tooSoon } = await import('./ZenDrive/governor.js'), rate = hz => { let last = 0, n = 0; for (let i = 1; i <= hz * 10; i++) { const now = i * 1000 / hz; if (tooSoon(now - last)) continue; last = now; n++; } return Math.round(n / 10); };
  assert.equal(rate(120), 60); assert.equal(rate(60), 60); assert.equal(rate(90), 90);
});

test('traffic is the same every time the performance test starts a run', async () => {
  const { createTraffic } = await import('./ZenDrive/sim/traffic.js');
  const road = createRoad({ seed: 21 }), t = createTraffic({ road, seed: 21 }), go = () => { t.restart(); for (let i = 0; i < 300; i++) t.update(1 / 60, { s: 5200 + i * 0.4, lateral: 1.95, v: 25 }); return t.cars.map(c => [c.id, c.type, Math.round(c.s * 10)]); };
  const a = go(); for (let i = 0; i < 500; i++) t.update(1 / 45, { s: 9000, lateral: 1.95, v: 0 }); assert.deepEqual(go(), a); assert.ok(a.length > 3);
});

test('weak graphics chips start on Lite, and nobody else does', async () => {
  const { suggestQuality: q, sanitize } = await import('./ZenDrive/settings.js');
  for (const g of ['ANGLE (Intel, Intel(R) HD Graphics 530 (0x00001912) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) HD Graphics 5500 (0x00001616) Direct3D11)', 'Intel(R) HD Graphics, or similar', 'Mesa Intel(R) UHD Graphics 620 (KBL GT2)', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'ANGLE (Microsoft, Microsoft Basic Render Driver)']) assert.equal(q(g), 'lite', g);
  assert.equal(q('ANGLE (Qualcomm, Adreno (TM) 660, OpenGL ES 3.2)', true), 'low'); assert.equal(q('Apple GPU', true), 'medium'); assert.equal(q('ANGLE (AMD, AMD Ryzen Z1 Extreme (radeonsi phoenix ACO), OpenGL ES 3.2)'), 'high'); assert.equal(q('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)'), 'high'); assert.equal(q(''), 'high');
  assert.equal(sanitize({ quality: 'lite' }).quality, 'lite');
});

test('a recorded engine plays cleanly at every speed, never repeats, and is on disk and credited', async () => {
  const { ENGINE_WORKLET } = await import('./ZenDrive/audio/engineWorklet.js'), { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), { readFileSync, statSync } = await import('node:fs'), { fileURLToPath } = await import('node:url'), at = f => fileURLToPath(new URL(f, import.meta.url));
  const names = Object.values(VEHICLES).map(v => v.engine.recording).filter(Boolean); assert.ok(names.length); assert.match(readFileSync(at('./ZenDrive/ui/SettingsDialog.jsx'), 'utf8'), /Honda F20C recorded by Tyler Riddle, CC BY 3\.0/); for (const [id, by] of Object.entries({ saba: 'RawCommit', halcyon: 'jerry.berumen', phoenix: 'RawCommit', rally: 'SkyernAklea', bokaroo: 'jodybruchon', lasley: 'lovretta', scrambler: 'valeriocn', bus: 'MAN SG 220' })) { assert.ok(names.includes(id), `${id} has a recording`); assert.ok(readFileSync(at('./ZenDrive/ui/SettingsDialog.jsx'), 'utf8').includes(by), `${id}: ${by} is credited`); }
  let Engine; new Function('sampleRate', 'AudioWorkletProcessor', 'registerProcessor', ENGINE_WORKLET)(48000, class { port = {}; }, (n, c) => { Engine = c; });
  for (const name of names) {
    const meta = JSON.parse(readFileSync(at(`../../../public/zendrive/engines/${name}.json`), 'utf8')); assert.ok(statSync(at(`../../../public/zendrive/engines/${name}.flac`)).size < 600e3);
    for (const l of [...meta.levels, ...(meta.off ?? [])]) { assert.ok(l.at + l.len <= meta.length); assert.ok(l.joints.length > 8); for (const [from, to] of l.joints) for (const [t] of to) { const beats = (t - from) / l.beat; assert.ok(Math.abs(beats - Math.round(beats)) < 0.06, 'a jump lands on the beat'); } }
    // stand-in sound: a tone on the beat, so that any fault in the player itself shows
    const samples = new Float32Array(meta.length); for (const l of [...meta.levels, ...(meta.off ?? [])]) for (let i = 0; i < l.len; i++) samples[l.at + i] = 0.2 * Math.sin(2 * Math.PI * (i - l.first) / l.beat);
    const e = new Engine(); e.port.onmessage({ data: { samples, scale: 1, levels: meta.levels, off: meta.off } }); let jumps = 0, places = new Set();
    for (let b = 0; b < 6000; b++) {
      const L = new Float32Array(128), R = new Float32Array(128), rpm = 700 + 3300 * (1 + Math.sin(b / 700)), thr = b % 1200 < 600 ? 0.9 : 0.05; e.process([], [[L, R]], { rpm: [rpm], load: [0.8], thr: [thr], cabin: [0], cyl: [4], size: [0.72], rough: [0.42], whine: [0.4] });
      for (const x of L) assert.ok(Math.abs(x) < 3, `sound out of range at ${Math.round(rpm)} rpm`); for (const v of e.rec.lv) if (v.t === 0 || (v.t > 0 && v.t < 0.1)) { jumps++; places.add(Math.round(v.p / 2000)); }
    }
    assert.ok(jumps > 20 && places.size > 8, `it keeps moving about: ${jumps} jumps to ${places.size} places`);
    e.port.onmessage({ data: null }); const L = new Float32Array(128); e.process([], [[L, L]], { rpm: [3000], load: [0.5], cabin: [0], cyl: [8], size: [1.5], rough: [0.7], whine: [0] }); assert.ok(L.every(Number.isFinite), 'and goes back to the synthesised engine');
  }
  // Regression check: linear interpolation at the very end of a level must wrap within the level, never bleed into the next level.
  {
    const buf = new Float32Array(200); buf.fill(0.2, 0, 100); buf.fill(-0.9, 100, 200);
    const e = new Engine();
    e.port.onmessage({ data: { samples: buf, scale: 1, levels: [{ rpm: 2000, at: 0, len: 100, fade: 10, joints: [], beat: 10, first: 0 }, { rpm: 4000, at: 100, len: 100, fade: 10, joints: [], beat: 10, first: 0 }] } });
    const v = e.rec.lv[0];
    assert.ok(Math.abs(e.read(v, 99.7) - 0.2) < 1e-5, `wrap read stays inside level: ${e.read(v, 99.7)}`);
  }
});

test('driveline lash judders on throttle changes and shifts, stays still at idle, and bounces at redline', async () => {
  const { createDriveline, stepDriveline } = await import('./ZenDrive/audio/audio.js');
  const d = createDriveline();
  assert.equal(stepDriveline(d, 1 / 60, { rpm: 850, redline: 7200, throttle: 1, pedal: 1, gear: 1, clutch: 0, speed: 0, reverse: false, stiff: 1.2 }).rpmScale, 1);
  // Settle coasting in 2nd gear, then stomp throttle: must overshoot positive, rebound negative, and settle cleanly.
  for (let i = 0; i < 60; i++) stepDriveline(d, 1 / 60, { rpm: 4000, redline: 7200, throttle: 0, pedal: 0, gear: 2, clutch: 0, speed: 24, reverse: false, stiff: 1.2 });
  let hi = 1, lo = 1, settled = 1;
  for (let i = 0; i < 60; i++) {
    const o = stepDriveline(d, 1 / 60, { rpm: 4200, redline: 7200, throttle: Math.min(1, (i + 1) / 4), pedal: 1, gear: 2, clutch: 0, speed: 26, reverse: false, stiff: 1.2 });
    if (i < 25) { hi = Math.max(hi, o.rpmScale); lo = Math.min(lo, o.rpmScale); }
    settled = o.rpmScale;
  }
  assert.ok(hi > 1.015 && lo < 0.992, `throttle stomp rings both ways: hi=${hi.toFixed(4)} lo=${lo.toFixed(4)}`);
  assert.ok(Math.abs(settled - 1) < 0.004, `and settles under steady load: ${settled.toFixed(4)}`);
  // Clutch re-engagement after upshift kicks negative then rebounds.
  stepDriveline(d, 1 / 60, { rpm: 5500, redline: 7200, throttle: 0.4, pedal: 1, gear: 3, clutch: 1, speed: 35, reverse: false, stiff: 1.2 });
  const shiftDip = stepDriveline(d, 1 / 60, { rpm: 5200, redline: 7200, throttle: 0.8, pedal: 1, gear: 3, clutch: 0, speed: 35, reverse: false, stiff: 1.2 });
  assert.ok(shiftDip.rpmScale < 0.99, `upshift engagement pulls engine down briefly: ${shiftDip.rpmScale.toFixed(4)}`);
  // Redline bounces fuel cut on and off.
  let cuts = 0, resumes = 0;
  for (let i = 0; i < 30; i++) {
    const o = stepDriveline(d, 1 / 60, { rpm: 7150, redline: 7200, throttle: 1, pedal: 1, gear: 3, clutch: 0, speed: 48, reverse: false, stiff: 1.2 });
    if (o.limCut > 0.8) cuts++; else if (o.limCut < 0.2) resumes++;
  }
  assert.ok(cuts > 3 && resumes > 3, `limiter alternates cuts (${cuts}) and resumes (${resumes})`);
});

test('a wheel modelled at an angle is straightened, and a stray part leaves the wheel', async () => {
  const { turnedBy, straighten, splitWheel } = await import('./ZenDrive/gfx/wheelFix.js'), THREE = await import('three');
  const wheel = (x, z, deg) => { const g = new THREE.CylinderGeometry(0.26, 0.26, 0.16, 24).rotateZ(Math.PI / 2).rotateY(deg * Math.PI / 180).translate(x, 0.26, z); return g; }, wide = (g, z) => { const p = g.attributes.position; let lo = 9, hi = -9; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < 0.4) { lo = Math.min(lo, p.getX(i)); hi = Math.max(hi, p.getX(i)); } return hi - lo; };
  for (const deg of [-22, -16, 18, 0]) { const g = wheel(0.6, 1.2, deg), n = g.attributes.position.count, hub = new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2 ? 1.2 : 0.26), 2); straighten(g.attributes.position, g.attributes.normal, hub); assert.ok(wide(g, 1.2) < 0.17, `${deg} degrees leaves ${wide(g, 1.2)}`); }
  assert.equal(turnedBy([[0.08, 0.2], [-0.08, 0.2], [0.08, -0.2], [-0.08, -0.2]]), 0);
  const p = new THREE.Float32BufferAttribute([0, 0, 0.2, 0, 0.2, 0, 0, 0, -0.2, 0, 0.3, -0.5, 0, 0.32, -0.5, 0, 0.3, -0.52], 3), { wheel: a, stray } = splitWheel(p, new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 3, 4, 5]), 1), 0.3); assert.deepEqual([a, stray], [[0, 1, 2], [3, 4, 5]]);
});

// A flat plate that can turn from tarmac to grass under the car.
const plate = (vehicle, state) => { const road = createRoad({ seed: 21 }), c = createCar({ road, terrain: { height: () => 10, surface: (x, z, o = {}) => { const lateral = state.lateral?.(x, z) ?? (state.off ? -14 : 0); return Object.assign(o, { height: 10, s: z, lateral, heading: 0, curvature: 0, offroad: Math.abs(lateral) > HALF_WIDTH + 0.5, gravel: 0 }); }, hasRail: () => false }, hasRail: () => false, vehicle }); c.place(5200, 0); return c; };
const roll = (c, kmh) => Object.assign(c.motion, { yaw: 0, vx: 0, vz: kmh / 3.6, speed: kmh / 3.6, gear: 4 });

test('leaving the road never slows a car like its brakes do, and nothing about tarmac has changed', async () => {
  const { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), { stepMotion, createMotion } = await import('./ZenDrive/sim/arcade.js');
  for (const id of Object.keys(VEHICLES)) for (const kmh of [60, 120, 180]) for (const throttle of [0, 1]) {
    const slow = off => { const state = { off: false }, c = plate(id, state); roll(c, kmh); state.off = off; for (let i = 0; i < 20; i++) c.update(1 / 60, { throttle, brake: 0, steer: 0 }); let worst = 0; for (let i = 0; i < 60; i++) { const v = c.motion.speed; for (let k = 0; k < 6; k++) c.update(1 / 60, { throttle, brake: 0, steer: 0 }); worst = Math.max(worst, (v - c.motion.speed) * 10); } return worst; };
    const extra = slow(true) - slow(false); assert.ok(extra < VEHICLES[id].handling.brake / 2, `${id} at ${kmh}: the ground alone takes ${extra.toFixed(1)}`);
  }
  // On tarmac the new terms must vanish to the last bit: the same drive with and without any mention of soil.
  for (const v of Object.values(VEHICLES)) { const run = surface => { const m = createMotion({ y: 0.02 }); let sum = 0; for (let i = 0; i < 2400; i++) { stepMotion(m, { throttle: i % 900 < 700 ? 1 : 0, brake: i % 900 > 800 ? 1 : 0, steer: Math.sin(i / 170) * 0.7, handbrake: i % 700 > 650 }, { idleRPM: 800, redlineRPM: 7200 }, { height: 0, ...surface }, 1 / 120, 'automatic', v.handling, v.dirt); sum += m.x * 3 + m.z + m.yaw + m.rpm; } return sum; }; assert.equal(run({ dirt: 0, soil: { grip: 0.8, pull: 0.8, drag: 2 }, tug: 0, cross: 0.4 }), run({})); }
});

test('off the road the wheels feel the ground one by one, the body works and the camera stays calm', async () => {
  const { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), { HALF_WIDTH } = await import('./ZenDrive/sim/road.js'), { soilAt } = await import('./ZenDrive/sim/ground.js'), rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
  let last = 0; for (let d = HALF_WIDTH - 0.2; d < HALF_WIDTH + 4; d += 0.05) { const q = soilAt(-d, 12, 0, false); assert.ok(q.off >= last && q.off - last < 0.12, 'no step at the edge'); last = q.off; } assert.equal(soilAt(0, 12, 1, false).off, 0); assert.ok(soilAt(12, 1, 0, false).sand > 0.9 && soilAt(-12, 12, 1, false).mud > 0.9);
  { const state = { off: false, lateral: x => HALF_WIDTH + 0.35 - x + x0 }, x0 = 0; const c = plate('tiara', state); c.motion.x = 0; roll(c, 100); const seen = []; for (let i = 0; i < 30; i++) { c.update(1 / 60, { throttle: 0.5, brake: 0, steer: 0 }); seen.push(c.surface.dirt); } assert.ok(seen.some(d => d > 0.1 && d < 0.9), 'half on, half off is a real state'); }
  const move = {}; for (const id of Object.keys(VEHICLES)) {
    const state = { off: true }, c = plate(id, state), J = [], P = [], calm = []; for (let i = 0; i < 60; i++) c.update(1 / 60, { throttle: 0, brake: 0, steer: 0 }); assert.ok(Math.abs(c.pose.jolt) < 0.03, 'a parked car does not fidget'); roll(c, 80);
    for (let i = 0; i < 480; i++) { c.update(1 / 60, { throttle: 0.6, brake: 0, steer: 0 }); if (i > 60) { J.push(c.pose.jolt * 100); P.push(c.pose.joltPitch * 57.3); calm.push(c.pose.pitch * 57.3); } assert.ok(Math.abs(c.pose.jolt) <= 0.086 && Math.abs(c.pose.joltRoll) <= 0.091); }
    move[id] = rms(J); assert.ok(rms(J) > 0.25, `${id} moves: ${rms(J)}`); let jump = 0; for (let i = 1; i < calm.length; i++) jump = Math.max(jump, Math.abs(calm[i] - calm[i - 1])); assert.ok(jump < 0.25, `what the camera follows stays smooth: ${jump}`);
    state.off = false; for (let i = 0; i < 240; i++) c.update(1 / 60, { throttle: 0.3, brake: 0, steer: 0 }); assert.ok(Math.abs(c.pose.jolt) < 1e-3 && Math.abs(c.pose.joltPitch) < 1e-3, 'and it all dies away on the road');
  }
  assert.ok(move.lasley > move.bus * 1.5, 'light cars skip where heavy ones wallow');
});

test('a landing is felt: the body goes on down, once, and nothing breaks', () => {
  const state = { off: true }, c = plate('bokaroo', state); roll(c, 90); c.motion.y = 12.5; let landed = 0, low = 0; for (let i = 0; i < 240; i++) { c.update(1 / 60, { throttle: 0.5, brake: 0, steer: 0 }); if (c.landing > 0) landed++; low = Math.min(low, c.pose.jolt); } assert.equal(landed, 1); assert.ok(low < -0.03, `sinks ${low}`); assert.ok(c.motion.grounded && Math.abs(c.motion.y - 10) < 0.2);
});

test('traffic steers over and back like a driver, never in a snap', async () => {
  const { createTraffic } = await import('./ZenDrive/sim/traffic.js'); let moved = 0;
  for (const seed of [1, 4, 9]) { const road = createRoad({ seed: 21, curves: 'easy' }), t = createTraffic({ road, seed, level: 'busy' }), last = new Map(); let s = 4000;
    for (let i = 0; i < 3600; i++) { s += 28 / 60; t.update(1 / 60, { s, lateral: i % 900 < 450 ? -0.6 : 1.95, v: 28 }); for (const c of t.cars) { const a = c.yaw - road.at(c.s, {}).heading - (c.dir < 0 ? Math.PI : 0), p = last.get(c.id); if (p !== undefined) assert.ok(Math.abs(a - p) * 57.3 < 1.2, `${c.type} turned ${((a - p) * 57.3).toFixed(1)} degrees in one frame`); last.set(c.id, a); moved = Math.max(moved, Math.abs(c.d - c.dir * 1.95)); } } }
  assert.ok(moved > 0.5, 'and they do still make room');
});

test('the pier can be driven end to end on every road, and its railings hold', () => {
  for (const [seed, curves] of [[21, 'easy'], [21, 'normal'], [21, 'windy'], [5, 'normal'], [8, 'windy'], [90, 'normal']]) {
    const road = createRoad({ seed, curves }), t = createTerrain(road, seed), site = road.regions.fairNear(9000), P = t.pier.nearest((site.from + site.to) / 2), name = `${seed} ${curves}`; assert.ok(P.s >= site.from && P.s <= site.to && !t.hasRail(P.s) && t.pier.near(P.s) === P, name);
    for (let u = 16; u < P.isle - 60; u += 4) for (const v of [-5, 0, 5]) { const w = P.world(u, v), o = t.surface(w.x, w.z, {}); assert.ok(o.offroad === false && Math.abs(o.height - P.deck(u, v)) < 0.02, `${name}: planks at ${u}`); assert.ok(t.height(w.x, w.z) < o.height - 0.15, `${name}: rock through the planks at ${u}`); }
    const c = createCar({ road, terrain: t, hasRail: t.hasRail, solids: (x, z) => P.solids(x, z, 14, []) }); c.place(P.s - 1, 1.95); const line = []; for (let u = 0; u <= P.isle - 52; u += 6) line.push([u, 0]); let k = 0, time = 0, hits = 0;
    while (k < line.length && time < 90) { const m = c.motion, q = P.local(m.x, m.z, {}); while (k < line.length && Math.hypot(line[k][0] - q.u, line[k][1] - q.v) < 9) k++; if (k >= line.length) break; const w = P.world(...line[k]), a = Math.atan2(w.x - m.x, w.z - m.z) - m.yaw, e = Math.atan2(Math.sin(a), Math.cos(a)); c.update(1 / 60, { throttle: m.speed < (Math.abs(e) > 0.4 ? 7 : 18) ? 0.8 : 0, brake: 0, steer: Math.max(-1, Math.min(1, -e * 2.5)) }); time += 1 / 60; if (c.impact > 0.5) hits++; } assert.ok(k >= line.length && !hits, `${name}: reached ${k} of ${line.length}, ${hits} hits`);
    for (let i = 0; i < 12; i++) { const u = 40 + i * (P.isle - 130) / 12, a = i * 2.4, w = P.world(u, 0); Object.assign(c.motion, { x: w.x, z: w.z, y: P.deckAt(u) + 0.05, vy: 0, yaw: a, vx: Math.sin(a) * 30, vz: Math.cos(a) * 30, speed: 30 }); for (let j = 0; j < 180; j++) c.update(1 / 60, { throttle: 1, brake: 0, steer: Math.sin(j / 30) }); assert.ok(c.motion.y > 2, `${name}: went through a railing near ${u.toFixed(0)}`); }
  }
});

test('the plan of a world: same seed, same world, and no rule is ever broken', async () => {
  const { createRegions, NEXT, COUNTRIES, LENGTH } = await import('./ZenDrive/sim/regions.js'), { BRIDGES } = await import('./ZenDrive/sim/bridges.js'), worlds = [];
  for (let seed = 1; seed <= 400; seed++) {
    const R = createRegions(seed); R.index(100000); const L = R.list.filter(p => p.from < 100000); worlds.push(L.map(p => p.type)); let fair = null;
    for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], [lo, hi] = b.kind ? BRIDGES[b.kind].length : LENGTH[b.fair ? 'fair' : b.type]; assert.ok(NEXT[a.type].includes(b.type), `${a.type} into ${b.type}, seed ${seed}`); assert.notEqual(a.type, b.type); assert.ok(b.from >= a.to && (b.fork || (b.to - b.from >= lo && b.to - b.from <= hi))); if (b.fair) { if (fair !== null) assert.ok(b.from - fair > 9000 && b.from - fair < 66000, `carnivals ${b.from - fair} apart, seed ${seed}`); fair = b.from; } }
    for (const c of COUNTRIES) { let last = 0; for (const p of L) if (p.type === c) { assert.ok(p.from - last < 52000, `${c} missing for ${p.from - last}, seed ${seed}`); last = p.to; } }
    if (seed < 20) { const again = createRegions(seed); for (let s = 90000; s > 0; s -= 700) assert.deepEqual(again.at(s, {}), R.at(s, {}), 'the order of asking must not matter'); }
  }
  // Nobody can learn the order: knowing the last three stretches hardly helps, while the old loop gives itself away.
  const score = (list, n) => { const seen = {}, half = list.length / 2; let ok = 0, all = 0; list.forEach((w, k) => { for (let i = 3; i < w.length; i++) { const e = seen[w.slice(i - n, i).join()] ??= {}; if (k < half) e[w[i]] = (e[w[i]] ?? 0) + 1; else { all++; if (Object.entries(e).sort((a, b) => b[1] - a[1])[0]?.[0] === w[i]) ok++; } } }); return ok / all; };
  assert.ok(score(worlds, 3) - score(worlds, 1) < 0.06, `${score(worlds, 3)} against ${score(worlds, 1)}`);
  assert.ok(createRegions(8, 'random', [1]).fairNear(NaN), 'a road position that is no number must not search for ever');
  const loop = Array.from({ length: 6 }, () => { const R = createRegions(1, 'classic'); R.index(200000); return R.list.map(p => p.type); }); assert.equal(score(loop, 3), 1);
});

test('every world is drivable: slopes, bridges, water under them, and overlooks with a view', () => {
  const check = (seed, curves, layout, end) => {
    const road = createRoad({ seed, curves, layout }), t = createTerrain(road, seed), R = road.regions, name = `${seed} ${curves} ${layout}`; let top = 0;
    for (let s = 300; s < end; s += 21) { const f = road.at(s, {}), x = f.x, z = f.z; top = Math.max(top, f.y); assert.ok(f.y > 6 && Math.abs(f.grade) < 0.15, `${name}: grade ${f.grade}, height ${f.y} at ${s}`); for (const d of [-4, 0, 4]) assert.ok(t.height(x - Math.cos(f.heading) * d, z + Math.sin(f.heading) * d) < t.surface(x - Math.cos(f.heading) * d, z + Math.sin(f.heading) * d, {}).height - 0.02, `${name}: ground through the road at ${s}`); }
    const b = R.bridgeNear(R.find('bridge')), mid = road.at((b.from + b.to) / 2, {}), c = createCar({ road, terrain: t, hasRail: t.hasRail, solids: () => [] }); assert.ok(t.height(mid.x, mid.z) < -5, `${name}: water under the bridge`);
    for (let i = 0; i < 8; i++) { c.place(b.from + (b.to - b.from) * (0.25 + 0.07 * i), 0, i * 2.4); const low = c.motion.y - 3; Object.assign(c.motion, { vx: Math.sin(c.motion.yaw) * 32, vz: Math.cos(c.motion.yaw) * 32, speed: 32 }); for (let j = 0; j < 150 && c.surface.s > b.from + 30 && c.surface.s < b.to - 30; j++) c.update(1 / 60, { throttle: 1, brake: 0, steer: Math.sin(j / 25 + i) }); assert.ok(c.motion.y > low, `${name}: off the bridge, run ${i}`); }
    for (let n = 1; n < 6; n++) assert.ok(R.free(t.viewpoint(n).s), 'a stop on a bridge'); return top;
  };
  for (const curves of ['easy', 'normal', 'windy']) { assert.ok(check(21, curves, 'classic', 28000) > 150); check(7 + curves.length, curves, 'random', 24000); }
});

test('walls are walls: the sea wall and the stones on the pass stop a car from both sides, with ways to the beach', () => {
  const tried = { town: 0, pass: 0 };
  for (const seed of [21, 7, 3, 12]) {
    const road = createRoad({ seed, layout: 'classic' }), t = createTerrain(road, seed), c = createCar({ road, terrain: t, hasRail: t.hasRail, solids: () => [] });
    let gaps = 0; for (let s = 10100; s < 12000; s += 2) if (!t.wallAt(s)) gaps++;
    assert.ok(gaps > 20 && gaps < 400, `${gaps} openings`);
    const run = (s, side, kind) => {
      const at = t.wallAt(s); c.place(s, at + side * 3.2, side * 0.5); Object.assign(c.motion, { vx: Math.sin(c.motion.yaw) * 22, vz: Math.cos(c.motion.yaw) * 22, speed: 22 });
      const from = Math.sign(c.surface.lateral - at); let touched = false;
      for (let k = 0; k < 90 && t.wallAt(c.surface.s); k++) { c.update(1 / 60, { throttle: 0.6, brake: 0, steer: 0 }); if (!t.wallAt(c.surface.s)) break; if (c.scrape > 0) touched = true; assert.ok((c.surface.lateral - at) * from > 0, `through the ${kind} wall at ${s} from side ${side}, seed ${seed}`); }
      if (touched) tried[kind]++;
    };
    for (let s = 10200; s < 11900; s += 38) if ([0, 20, 40, 70].every(d => t.wallAt(s + d))) for (const side of [-1, 1]) run(s, side, 'town');
    for (let s = 16300; s < 23000; s += 4) if ([0, 8, 16, 24].every(d => t.wallAt(s + d))) run(s, -1, 'pass');
  }
  assert.ok(tried.town > 60 && tried.pass > 3, `${tried.town} hits in town, ${tried.pass} on the pass`);
});

test('a drive can be taken up again, but only on the same road and never from a test', async () => {
  const { readDrive, saveDrive, openingHour, DEFAULTS } = await import('./ZenDrive/settings.js'), kept = new Map(), had = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
  try {
    const s = { ...DEFAULTS }, game = { state: 'drive', testing: false, hour: 21.5, stats: { trip: 8400, top: 50, time: 300 }, car: { surface: { s: 12000 } }, mark: { n: 1, s: 6650, trip: 6400, top: 48, time: 230 } };
    assert.equal(readDrive(s), null); saveDrive({ ...game, testing: true }, s); saveDrive({ ...game, state: 'menu' }, s); saveDrive({ ...game, stats: { trip: 40, top: 1, time: 2 } }, s); assert.equal(readDrive(s), null);
    saveDrive(game, s); assert.equal(readDrive(s).s, 6650); assert.equal(readDrive(s).trip, 6400); saveDrive({ ...game, mark: { n: 0, s: 2400, trip: 0, top: 0, time: 0 } }, s); assert.equal(readDrive(s), null); saveDrive(game, s); assert.equal(readDrive(s).hour, 21.5); assert.equal(openingHour(s), 21.5); assert.equal(openingHour({ ...s, hour: 9 }), 9); assert.equal(openingHour({ ...s, seed: 22 }), s.hour); assert.equal(readDrive({ ...s, seed: 22 }), null); assert.equal(readDrive({ ...s, curves: 'windy' }), null);
    kept.set('zendrive_drive', '{"s":"far"}'); assert.equal(readDrive(s), null); kept.set('zendrive_drive', 'x'); assert.equal(readDrive(s), null);
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: had }); }
});

test('the last overlook passed is never one still ahead, and none was skipped', async () => {
  const { createOverlooks } = await import('./ZenDrive/sim/overlooks.js');
  for (const seed of [21, 5]) { const road = createRoad({ seed }), terrain = createTerrain(road, seed), o = createOverlooks({ road, terrain, seed });
    for (let s = 0; s < 60000; s += 170) { const n = o.passed(s), at = k => terrain.viewpoint(k).s; assert.ok(n === 0 || at(n) <= s + 24, `ahead at ${s}`); assert.ok(at(n + 1) > s + 24, `skipped one at ${s}`); } }
});

test('places beside the road: something new at least every 900 m, and the big ones far apart', async () => {
  const { KINDS, createSites } = await import('./ZenDrive/sim/sites.js');
  for (let seed = 1; seed <= 40; seed++) {
    const road = createRoad({ seed }), sites = createSites({ road, seed }), other = createSites({ road, seed }), R = road.regions; other.near(9000); sites.near(60000); other.near(60000);
    const L = sites.list.filter(p => p.s < 60000), seen = {}, news = [2400, ...L.map(p => p.s)]; assert.deepEqual(L.map(p => [p.kind, p.s]), other.list.filter(p => p.s < 60000).map(p => [p.kind, p.s]));
    for (const p of R.list) if (p.type === 'bridge' && p.to < 60000) news.push(p.from, (p.from + p.to) / 2, p.to); for (const k of R.forks) if (k.s < 60000) news.push(k.s, k.s + 330, k.s + 1000); news.sort((a, b) => a - b); for (let i = 1; i < news.length; i++) assert.ok(news[i] - news[i - 1] <= 900, `nothing for ${news[i] - news[i - 1]} m, seed ${seed}`);
    L.forEach((p, i) => { assert.ok(KINDS[p.kind].in.includes(R.name(p.s)), `${p.kind} in the ${R.name(p.s)}`); if (i) assert.notEqual(p.kind, L[i - 1].kind); if (KINDS[p.kind].big && seen[p.kind]) assert.ok(p.s - seen[p.kind] > 18000); seen[p.kind] = p.s; const b = R.bridgeNear(p.s); assert.ok(p.s < b.from - 60 || p.s > b.to + 60); });
  }
  assert.equal(createSites({ road: createRoad({ seed: 21, layout: 'classic' }), seed: 21 }).near(9000).length, 0, 'the performance test keeps its old road');
});

test('every place can be driven into without a bump, holds a car up, and its walls are walls', async () => {
  const { buildSite, SITE_KINDS } = await import('./ZenDrive/gfx/sites.js'), { KINDS } = await import('./ZenDrive/sim/sites.js'), tried = {}; assert.deepEqual([...SITE_KINDS].sort(), Object.keys(KINDS).sort());
  for (const seed of [301, 302, 303]) {
    const road = createRoad({ seed }), t = createTerrain(road, seed), S = t.sites; S.near(42000);
    for (const p of S.list) {
      if (p.s > 42000 || (tried[p.kind] ?? 0) > 2) continue; tried[p.kind] = (tried[p.kind] ?? 0) + 1; const steps = buildSite(p, S, (x, z) => { const w = S.world(p, x * p.side, z); return t.height(w.x, w.z) - p.y; }, false); let at = steps.next(); while (!at.done) at = steps.next(); const b = at.value;
      for (const g of [b.main, b.fine]) if (g) for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v), `${p.kind}: a broken shape`); if (!p.half) continue;
      const solids = b.solids.map(([x, z, r]) => ({ ...S.world(p, x * p.side, z), r })), name = `${p.kind} at ${p.s}, seed ${seed}`; for (const v of [-p.half + 3, 0, p.half - 3]) { let last = null; for (let u = 3; u < p.deep - 2; u += 0.5) { const w = S.world(p, u, v), o = t.surface(w.x, w.z, {}); if (last !== null) assert.ok(Math.abs(o.height - last) < 0.34, `${name}: a step of ${o.height - last} at u ${u} v ${v}`); last = o.height; if (u > 14 && u < p.deep - 4) assert.ok(!o.offroad, `${name}: soft ground at ${u}`); } }
      const c = createCar({ road, terrain: t, hasRail: t.hasRail, solids: () => solids }); for (const v of [-p.half * 0.5, 0, p.half * 0.5]) { const w = S.world(p, 6, v), aim = p.heading + p.side * Math.PI / 2; c.place(p.s, 0); Object.assign(c.motion, { x: w.x, z: w.z, yaw: aim, vx: Math.sin(aim) * 12, vz: Math.cos(aim) * 12, speed: 12, y: t.surface(w.x, w.z, {}).height, vy: 0 }); for (let i = 0; i < 150; i++) { c.update(1 / 60, { throttle: 0.3, brake: 0, steer: 0 }); for (const q of solids) assert.ok(Math.hypot(q.x - c.motion.x, q.z - c.motion.z) > q.r * 0.6, `${name}: inside a wall`); } assert.ok(c.motion.y > 2, `${name}: fell through`); }
    }
  }
  assert.ok(Object.keys(tried).length > 15, Object.keys(tried).join());
});

test('nothing built along the road has a broken shape, whatever the length of a bridge', async () => {
  const { dress } = await import('./ZenDrive/gfx/dress.js');
  for (const seed of [301, 9]) { const road = createRoad({ seed }), terrain = createTerrain(road, seed); for (let s = 2000; s < 16000; s += 64) { const g = dress({ road, terrain, seed, s0: s, s1: s + 64, ox: 0, oz: 0, solids: [] }); let at = g.next(); while (!at.done) at = g.next(); for (const k of ['main', 'fine']) for (const v of at.value?.[k]?.attributes.position.array ?? []) assert.ok(Number.isFinite(v), `${k} at ${s}, seed ${seed}`); } }
});

test('forks: every 6 to 10 km, the same road until the split, both ways level and gentle, the land clear of them', async () => {
  const { FORK } = await import('./ZenDrive/sim/regions.js');
  for (let seed = 1; seed <= 24; seed++) {
    const stay = createRoad({ seed, layout: 'forks' }), go = createRoad({ seed, layout: 'forks', turns: [1] }), t = createTerrain(stay, seed), beyond = createTerrain(go, seed); stay.at(40000, {}); const forks = stay.regions.forks.filter(k => k.s < 40000), k = forks[0]; assert.ok(k.s < 12600);
    for (let i = 1; i < forks.length; i++) assert.ok(forks[i].s - forks[i - 1].s >= 5990 && forks[i].s - forks[i - 1].s <= 10010, `${forks[i].s - forks[i - 1].s} m between forks`);
    for (let s = 0; s < k.s - 2; s += 40) assert.deepEqual(stay.at(s, {}), go.at(s, {}), `different ${k.s - s} m before the split, seed ${seed}`);
    const a = go.at(k.s + FORK.straight, {}), b = go.at(k.s + FORK.straight + 2 * FORK.half, {}); assert.ok(a.x === b.x && a.y === b.y && a.heading === 0, 'the straight is not straight');
    for (const [road, land, end] of [[stay, t, 1500], [go, null, FORK.exit]]) for (let d = -260; d < end; d += 6) { const f = road.at(k.s + d, {}); assert.ok(Math.abs(f.curvature) < 1 / 440 && Math.abs(f.grade) < 0.09, `bend ${f.curvature}, slope ${f.grade} at ${d}, seed ${seed}`); if (land) for (const o of [-4.4, 4.4]) assert.ok(land.height(f.x - o, f.z) < f.y - 0.02, `land over the road at ${d}`); }
    for (let d = 8; d < FORK.portal - 3; d += 6) for (const o of [-4.4, 0, 4.4]) { const f = go.at(k.s + d, {}), x = f.x - Math.cos(f.heading) * o, z = f.z + Math.sin(f.heading) * o; assert.ok(t.height(x, z) < t.surface(x, z, {}).height - 0.02, `land over the way in at ${d}, seed ${seed}`); }
    for (const [land, from, to] of [[t, FORK.portal + 5, 860], [beyond, 600, FORK.exit - 5]]) for (let d = from; d < to; d += 11) for (const o of [-6, 0, 6]) { const f = go.at(k.s + d, {}); assert.ok(land.height(f.x - o, f.z) > f.y + 6, `the hill is too thin at ${d}, seed ${seed}`); }
  }
});

test('a drive through the tunnel: any loading time, stopping, and changing one\'s mind', async () => {
  const { FORK } = await import('./ZenDrive/sim/regions.js'), { createPassage } = await import('./ZenDrive/sim/tunnel.js');
  const steer = (m, path, s, lane) => { const V = Math.max(m.speed, 8), g = path.at(s, {}), back = m.vz < 0, yaw = back ? m.yaw - Math.PI : m.yaw, lat = (g.x - m.x) * Math.cos(g.heading) + (m.z - g.z) * Math.sin(g.heading), psi = Math.atan2(Math.sin(g.heading - yaw), Math.cos(g.heading - yaw)), w = 1.5, k = (back ? -1 : 1) * (path.at(s + (back ? -1 : 1) * V * 0.18, {}).curvature + (w * w * (lat - lane)) / V / V) + 1.8 * w * psi / V; return Math.max(-1, Math.min(1, -k * 62 * Math.max(1, (V / 27.8) ** 1.66))); };
  for (const [seed, plan, wait] of [[3, 'through', 0], [4, 'through', 9], [5, 'stop', 4], [6, 'back', 0], [7, 'back', 6], [8, 'dither', 2]]) {
    const make = turns => { const road = createRoad({ seed, layout: 'forks', turns }); return { road, terrain: createTerrain(road, seed) }; }, home = make([]); home.road.at(14000, {}); const k = home.road.regions.forks[0], spur = home.terrain.spur(k.s + 10).road, name = `${plan}, ${wait} s, seed ${seed}`;
    let stage = home, clock = 0, turned = 0, loads = 0; const c = createCar({ road: home.road, terrain: home.terrain, hasRail: home.terrain.hasRail }), pass = createPassage({ loader: turns => { loads++; const t = clock, next = make(turns); return { stage: next, ready: () => clock - t >= wait }; } });
    c.place(k.s - 60, 1.95); Object.assign(c.motion, { vx: Math.sin(c.motion.yaw) * 28, vz: Math.cos(c.motion.yaw) * 28, speed: 28, gear: 4 });
    const flip = () => { const m = c.motion; m.yaw += Math.PI; m.vx = -m.vx; m.vz = -m.vz; turned++; }; let halted = 0, out = false;
    for (; clock < 150 && !out; clock += 1 / 60) { const m = c.motion, q = c.surface, path = pass.shaft?.road ?? (stage === home && stage.road.options.turns.length === 0 && q.s > k.s ? spur : stage.road.options.turns[k.n] ? stage.road : q.s > k.s ? stage.terrain.spur(k.s + 10).road : stage.road);
      const stop = plan === 'stop' && pass.shaft && halted < 3; if (stop && m.speed < 0.5) halted += 1 / 60; if (plan === 'back' && !turned && (wait ? pass.shaft && pass.time > 1 : !pass.shaft && stage !== home && q.s > k.s + 780)) flip(); if (plan === 'dither' && pass.shaft && turned < 4 && pass.time > 0.8 * (turned + 1)) flip();
      c.update(1 / 60, { throttle: stop ? 0 : m.speed < 28 ? 1 : 0, brake: stop && m.speed > 0.4 ? 1 : 0, steer: steer(m, path, q.s, 1.95), handbrake: false }); const before = m.y, next = pass.update(1 / 60, c, stage); if (next) { stage = next; assert.ok(Math.abs(c.surface.height - before) < 0.2 && c.surface.tunnel, `${name}: a step at the exchange`); }
      assert.ok(c.impact < 0.5 && !c.surface.offroad, `${name}: off at ${q.s - k.s}`); if (!pass.shaft && !c.surface.tunnel && stage !== home && (plan !== 'back' || turned)) out = true; }
    assert.ok(out, `${name}: never came out`); assert.equal(stage.road.options.turns[k.n], plan === 'back' ? 0 : 1, name); const at = c.surface.s - k.s; assert.ok(plan === 'back' ? Math.abs(at - FORK.portal) < 12 : Math.abs(at - FORK.exit) < 12, `${name}: came out at ${at}`); if (plan === 'dither') assert.ok(loads > 3);
  }
});

test('cars leave and join at a fork without touching, jumping, or vanishing in sight', async () => {
  const { createTurning } = await import('./ZenDrive/sim/turning.js'), { createTraffic } = await import('./ZenDrive/sim/traffic.js'); let joined = 0, left = 0;
  for (const seed of [2, 5, 9, 17, 41, 54, 93, 97]) {
    const A = createRoad({ seed, layout: 'forks' }), R = createRoad({ seed, layout: 'forks', turns: [1] }); A.at(14000, {}); const k = A.regions.forks[0], main = createTraffic({ road: A, seed, level: 'busy' }), side = createTurning({ fork: k, road: R, seed, level: 'busy' }), v = [0, 6, 14][seed % 3]; let s = k.s - 420, last = new Map();
    for (let i = 0; i < 60 * 50; i++) {
      s = Math.min(s + v / 60, k.s + 300); main.update(1 / 60, { s, lateral: v ? 1.95 : 9, v }, 0, 0); const a = new Set(main.cars), b = new Set(side.cars); side.turn(1 / 60, main, { s, lateral: 60, v }, true, 0, 0); joined += main.cars.filter(c => b.has(c)).length; left += side.cars.filter(c => a.has(c)).length;
      const all = [...main.cars, ...side.cars], now = new Map(all.map(c => [c.id, [c.x, c.z, c.s, c.v]])); assert.equal(now.size, all.length, 'two cars share a number');
      for (const [id, o] of last) { const n = now.get(id); if (n) assert.ok(Math.hypot(n[0] - o[0], n[1] - o[1]) < n[3] / 60 + 0.4, `world ${seed}: car jumped`); else assert.ok(Math.abs(o[2] - s) > 250 || o[2] > k.s + 430, `world ${seed}: car vanished ${Math.round(o[2] - k.s)} m from the split`); } last = now;
      if (i % 4 === 0) for (let x = 0; x < all.length; x++) for (let y = x + 1; y < all.length; y++) { const p = all[x], q = all[y], dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx) + Math.abs(dz) > 7) continue; const along = Math.abs(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)), across = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)); assert.ok(along > (p.length + q.length) / 2 - 0.3 || across > p.half + q.half - 0.15, `world ${seed}: cars overlap ${Math.round(p.s - k.s)} m from the split`); }
    }
  }
  assert.ok(joined > 3, `only ${joined} joined`); assert.ok(left > 0, `only ${left} turned off`);
});

test('fork signs show both ways, each on its own side, for every country', async () => {
  const { gantry, roadsideSign } = await import('./ZenDrive/gfx/signs.js');
  for (const country of ['cliffs', 'forest', 'town', 'bridge', 'pass']) for (const side of [-1, 1]) for (const make of [roadsideSign, w => gantry(w, 4.7)]) {
    const list = make([{ country: 'cliffs', side: 0, through: false }, { country, side, through: true }]); assert.ok(list.length > 20);
    for (const g of list) for (const n of ['position', 'color']) assert.ok(g.attributes[n].array.every(Number.isFinite), `${country}: broken ${n}`);
  }
  for (let seed = 1; seed < 40; seed++) { const road = createRoad({ seed, layout: 'forks' }); road.at(14000, {}); const k = road.regions.forks[0], beyond = createRoad({ seed, layout: 'forks', turns: [1] }); beyond.at(16000, {}); assert.ok(['cliffs', 'forest', 'town', 'bridge', 'pass'].includes(beyond.regions.name(k.s + 1430)), beyond.regions.name(k.s + 1430)); }
});

test('the countryside: no forks, villages all different, on their own ground, nothing on the road, and slow traffic', async () => {
  const { createTraffic } = await import('./ZenDrive/sim/traffic.js'), { createFields, CROPS } = await import('./ZenDrive/sim/fields.js'); let total = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const road = createRoad({ seed }), F = createFields({ road, seed }), again = createFields({ road: createRoad({ seed }), seed }); F.survey(90000); again.survey(90000); assert.equal(road.regions.forks.length, 0); assert.deepEqual(F.villages, again.villages); total += F.villages.length;
    assert.equal(new Set(F.villages.map(v => [v.centre, v.church, v.piece, v.style, v.roof].join())).size, F.villages.length, 'two villages with one plan');
    F.villages.forEach((v, i) => { assert.ok(F.inside(v.s - v.half) > 0.99 && F.inside(v.s + v.half) > 0.99, `seed ${seed}: village ${i} hangs over the edge of the countryside`); if (i) { assert.notEqual(v.centre, F.villages[i - 1].centre); assert.notEqual(v.church, F.villages[i - 1].church); } });
    if (seed > 12) continue; for (const v of F.villages.slice(0, 5)) { const L = F.layout(v), has = w => L.items.filter(q => q.what === w).length; assert.ok(has('house') > 8 && has('church') === 1 && has('pub') === 1, `seed ${seed}: ${v.centre} has ${has('house')} houses, ${has('church')} churches, ${has('pub')} pubs`); for (const q of L.items) if (q.what !== 'bunting') assert.ok(Math.abs(q.d) >= 6.3, `${q.what} on the road`); }
    for (let s = 3000; s < 40000; s += 61) for (const d of [-300, -40, 20, 120]) { const p = F.plot(s, d); assert.ok(p && CROPS[p.crop] && s >= p.from && s < p.to && Math.abs(d) >= p.near && Math.abs(d) < p.far, 'every spot lies in its field'); }
  }
  assert.ok(total > 400);
  for (let seed = 1, n = 0; n < 4; seed++) { const road = createRoad({ seed }), t = createTerrain(road, seed); t.fields.survey(40000); const v = t.fields.villages[0]; if (!v || v.s > 30000) continue; n++; for (let k = 0; k < 9; k++) assert.ok(!t.fields.village(t.viewpoint(k).s, 150), `seed ${seed}: an overlook in a village`); for (const q of t.fields.layout(v).items) { const f = road.at(q.s, {}), h = t.height(f.x - Math.cos(f.heading) * q.d, f.z + Math.sin(f.heading) * q.d); assert.ok(h > 6 && Math.abs(h - f.y) < 14, `seed ${seed}: ${q.what} at ${h.toFixed(1)} m, road ${f.y.toFixed(1)}`); }
    const T = createTraffic({ road, seed, village: t.fields.village, level: 'busy' }); let fast = 0, seen = 0; for (let i = 0; i < 60 * 50; i++) { T.update(1 / 60, { s: v.s - 300 + i * 0.2, lateral: 30, v: 12 }, 0, 0); for (const c of T.cars) if (Math.abs(c.s - v.s) < v.half - 60) { seen++; if (c.v > 15.5) fast++; } } assert.ok(seen > 100 && fast < seen * 0.12, `${fast} of ${seen} too fast through the village`); }
});

test('six kinds of bridge: never one twice running, all six in turn, straight, over water, and no way off them', async () => {
  const { createRegions } = await import('./ZenDrive/sim/regions.js'), { BRIDGES, TRACK } = await import('./ZenDrive/sim/bridges.js'), kinds = Object.keys(BRIDGES), tried = {};
  for (let seed = 1; seed <= 200; seed++) { const R = createRegions(seed); R.index(150000); const L = R.list.filter(p => p.type === 'bridge').map(p => p.kind); for (let i = 1; i < L.length; i++) { assert.notEqual(L[i], L[i - 1]); if (i > 1) assert.notEqual(L[i], L[i - 2]); } if (L.length >= 6) assert.equal(new Set(L.slice(0, 6)).size, 6); }
  for (let seed = 1; kinds.some(k => (tried[k] ?? 0) < 3); seed++) {
    const road = createRoad({ seed }), t = createTerrain(road, seed), f = {}; road.at(26000, {}); for (const b of road.regions.list.filter(p => p.kind && p.to < 25000 && (tried[p.kind] ?? 0) < 3)) {
      tried[b.kind] = (tried[b.kind] ?? 0) + 1; const name = `${b.kind}, seed ${seed}`, len = b.to - b.from, mid = road.at((b.from + b.to) / 2, {}); assert.ok(t.height(mid.x, mid.z) < -5, `${name}: no water below`); assert.ok(Math.abs(mid.y - BRIDGES[b.kind].level) < 0.6, `${name}: at ${mid.y}`);
      for (let s = b.from; s < b.to; s += 5) { road.at(s, f); assert.ok(Math.abs(f.curvature) < 1 / 300, `${name}: bent, radius ${1 / f.curvature} at ${s - b.from} of ${len}`); }
      const c = createCar({ road, terrain: t, hasRail: t.hasRail, solids: () => [] }); for (let i = 0; i < 5; i++) { c.place(b.from + len * (0.25 + 0.1 * i), 0, i * 2.4); const low = c.motion.y - 2; Object.assign(c.motion, { vx: Math.sin(c.motion.yaw) * 32, vz: Math.cos(c.motion.yaw) * 32, speed: 32 }); for (let j = 0; j < 90 && c.surface.s > b.from + len * 0.2 && c.surface.s < b.to - len * 0.2; j++) { c.update(1 / 60, { throttle: 1, brake: 0, steer: Math.sin(j / 25 + i) }); assert.ok(c.motion.y > low - 1.5 && Math.abs(c.surface.lateral) < 5.3, `${name}: off the bridge, run ${i}`); } }
      if (b.kind === 'viaduct') for (const [end, way] of [[b.from - TRACK.reach, -1], [b.to + TRACK.reach, 1]]) for (const o of [-2.3, 0, 2.3]) for (const u of [-6, 1, 5, 20]) { road.at(end - way * u, f); const h = t.height(f.x - Math.cos(f.heading) * (TRACK.d + o), f.z + Math.sin(f.heading) * (TRACK.d + o)); assert.ok(h < f.y + TRACK.lift - 0.3, `${name}: land in the mouth of the railway tunnel`); }
      if (b.kind === 'viaduct') for (const s of [b.from - 60, b.to + 60]) { road.at(s, f); const h = t.height(f.x - Math.cos(f.heading) * TRACK.d, f.z + Math.sin(f.heading) * TRACK.d); assert.ok(h < f.y + TRACK.lift - 0.5 && h > f.y - 2, `${name}: the railway's bed at ${(h - f.y).toFixed(1)}`); }
    }
  }
});

test('surprises: off the road before one has to brake, never at the car, over in the end, and traffic stops for animals', async () => {
  const { createMoments, KINDS, skyFor, stopping } = await import('./ZenDrive/sim/moments.js'), { createTraffic } = await import('./ZenDrive/sim/traffic.js'), day = { night: 0, rain: 0, fog: 1, wind: 0.8, cloud: 0.3 }, done = {}; assert.equal(KINDS.length, 40);
  for (let seed = 1; seed < 30 && KINDS.some(k => (done[k] ?? 0) < 2); seed++) {
    const road = createRoad({ seed }), t = createTerrain(road, seed), f = {}; for (const kind of KINDS) for (const v of [27.8, 63.9]) {
      if ((done[kind] ?? 0) >= 2) continue; const M = createMoments({ road, terrain: t, seed }), T = createTraffic({ road, seed, level: 'busy' }); M.sky(skyFor(kind).sky); let s = 3000, m = null; const car = () => { road.at(s, f); return { s, d: 1.95, v, dir: 1, x: f.x - Math.cos(f.heading) * 1.95, y: f.y, z: f.z + Math.sin(f.heading) * 1.95, yaw: f.heading }; };
      if (kind === 'train') { road.at(26000, {}); const b = road.regions.list.find(p => p.kind === 'viaduct' && p.to < 25000); if (!b) continue; for (s = b.from - 420; s < b.from && !m; s += v / 60) m = M.update(1 / 60, car()); } else for (; s < 16000 && !m; s += 260) m = M.force(kind, car()); if (!m) continue; done[kind] = (done[kind] ?? 0) + 1;
      for (let i = 0; M.now; i++) { assert.ok(i < 60 * 150, `${kind}: never over`); const c = car(), block = M.block(); T.merging = block === null ? null : () => [{ s: block, length: 9, v: 0 }]; T.update(1 / 60, { s: s - 5000, lateral: 30, v }, 0, 0); T.update(0, { s, lateral: 30, v }, 0, 0); M.update(1 / 60, c, null, T.cars); s += v / 60;
        for (const p of m.parts) { assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw + p.pitch + p.roll + p.s), `${kind}: a broken number in ${p.k}`); if (p.hidden || !['sheep', 'dog', 'deer', 'person', 'wreck', 'loco', 'coach', 'horse', 'bear', 'bale', 'crane', 'skier', 'drum', 'standard'].includes(p.k)) continue; const dx = p.x - c.x, dz = p.z - c.z, on = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw), off = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)); assert.ok(Math.abs(on) > 3 || off > 1.6, `${kind}: ${p.k} touched the car`); if (i % 4 === 0 && ['sheep', 'dog', 'deer'].includes(p.k) && Math.abs(p.d) < 4.6 && on > 0) assert.ok(on > stopping(v), `${kind}: ${p.k} on the road ${on.toFixed(0)} m ahead at ${v} m/s`); } }
    }
  }
  assert.deepEqual(KINDS.filter(k => !done[k]), [], 'some never happened');
  // With ordinary traffic about, the animals must still get across in front of the player, not just stand there.
  let runs = 0, seen = 0, run = 0; for (let seed = 1; runs < 16; seed++) { const road = createRoad({ seed }), t = createTerrain(road, seed), f = {}; for (const kind of ['sheep', 'deer']) for (let s = 2600, k = 0; s < 26000 && k < 2; s += 1900) { const M = createMoments({ road, terrain: t, seed: seed + s }), T = createTraffic({ road, seed: seed + s }), v = 27.8, car = () => { road.at(s, f); return { s, d: 1.95, v, dir: 1, x: f.x, y: f.y, z: f.z, yaw: f.heading }; }; M.sky(day); for (let i = 0; i < 300; i++) { T.update(1 / 60, { s, lateral: 1.95, v }, 0, 0); s += v / 60; } const m = M.force(kind, car()); if (!m) continue; runs++; k++; let over = false; while (M.now) { M.update(1 / 60, car(), null, T.cars); const b = M.block(); T.merging = b === null ? null : () => [{ s: b, length: 9, v: 0 }]; T.update(1 / 60, { s, lateral: 1.95, v }, 0, 0); s += v / 60; for (const p of m.parts) if (['sheep', 'deer'].includes(p.k)) { if (p.d > 0 && (p.x - f.x) * Math.sin(f.heading) + (p.z - f.z) * Math.cos(f.heading) > 0) over = true; if (Math.abs(p.d) < 4.5) for (const c of T.cars) if (c.v > 0.8 && Math.hypot(c.x - p.x, c.z - p.z) < 1.4) run++; } } if (over) seen++; } }
  assert.ok(seen > runs * 0.6, `animals crossed in only ${seen} of ${runs}`); assert.equal(run, 0, 'traffic ran through an animal');
});

test('the full performance test finds everything on its route, and every surprise happens where the camera sees it', async () => {
  const { TOUR, KINDS, SURPRISES, sights, carnival, skyFor, stageSurprise } = await import('./ZenDrive/sim/tour.js'), { createMoments } = await import('./ZenDrive/sim/moments.js');
  const road = createRoad({ seed: TOUR.seed, curves: TOUR.curves }), terrain = createTerrain(road, TOUR.seed), moments = createMoments({ road, terrain, seed: TOUR.seed }), f = {}, v = 25;
  /** In the picture, near enough to notice, and no hill between. */
  const inSight = (p, x, y, z, yaw, kind) => {
    if (p.hidden || p.y < (['whale', 'dolphin'].includes(p.k) ? -0.4 : -300) || ['line', 'foam'].includes(p.k) || (p.k === 'puff' && !['avalanche', 'dustdevil'].includes(kind))) return false; const dx = p.x - x, dz = p.z - z, ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw), side = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)); if (kind === 'stars') return ahead > 0;
    if (ahead < 4 || side > ahead * 0.72 || Math.hypot(dx, dz) > ({ ship: 520, airshow: 1200, airship: 650, galleon: 650, drones: 650, starlings: 650 }[kind] ?? 420)) return false; for (let k = 1; k < 12; k++) if (terrain.height(x + dx * k / 12, z + dz * k / 12) > y + (p.y + 1 - y) * k / 12) return false; return true;
  };
  assert.equal(sights({ road, terrain }).length, 8, 'countryside, village and six bridges'); assert.ok(carnival({ road, terrain }) > 0);
  for (const kind of KINDS) {
    assert.ok(SURPRISES[kind], `${kind} has a name`); let s = stageSurprise({ road, moments, kind, v }), seen = 0; assert.notEqual(s, null, `${kind} finds a place`); const { sky } = skyFor(kind);
    for (let i = 0; i < 171; i++) { s += v / 30; road.at(s, f); const x = f.x - Math.cos(f.heading) * 1.95, z = f.z + Math.sin(f.heading) * 1.95, now = moments.update(1 / 30, { s, d: 1.95, v, dir: 1, x, y: f.y, z, yaw: f.heading }, sky); if (now?.kind === kind && now.parts.some(p => inSight(p, x, f.y + 2.2, z, f.heading, kind))) seen++; }
    assert.ok(seen > (['whale', 'galleon'].includes(kind) ? 45 : 100), `${kind} is in sight in ${seen} of 171 pictures`); // whales are mostly under water
  }
});

// ---- The laws of a heavy car. Each was broken by a friend of ours before it was written down here.

test('the automatic is always in the right gear: down through the box under braking, first at a stop, whatever happened', async () => {
  const { VEHICLES } = await import('./ZenDrive/sim/vehicles.js');
  for (const [id, V] of Object.entries(VEHICLES)) for (const brake of [0.4, 1]) {
    const H = V.handling, c = createCar({ ...pad, vehicle: id }); c.place(0, 0); const m = c.motion; m.vz = m.speed = H.topSpeed * 0.85; while (m.speed / (H.topSpeed * H.gears[m.gear - 1]) > 0.9 && m.gear < H.gears.length) m.gear++;
    let low = 0, worst = 0, last = m.gear, ups = 0; hold(c, 25, { brake }, x => { if (x.speed < 0.4) return; const revs = x.speed / (H.topSpeed * H.gears[x.gear - 1]); low = x.gear > 1 && revs < 0.2 ? low + 1 / 60 : 0; worst = Math.max(worst, low); if (x.gear > last) ups++; last = x.gear; });
    assert.ok(worst < 0.25, `${id} lugs for ${worst} s at brake ${brake}`); assert.equal(ups, 0, `${id} changes up while braking`); assert.equal(m.gear, 1, `${id} stops in ${m.gear}`);
  }
});

test('the handbrake stops the car properly, a little longer than the brakes, and both together shortest', () => {
  const stop = input => { const c = onPad(100), z = c.motion.z; let far = 0; hold(c, 6, input, m => { if (m.speed < 0.4 && !far) far = m.z - z; }); return far; };
  const foot = stop({ brake: 1 }), hand = stop({ handbrake: true }), both = stop({ brake: 1, handbrake: true });
  assert.ok(foot > 24 && foot < 36, `foot ${foot}`); assert.ok(hand > foot * 1.1 && hand < foot * 1.3, `hand ${hand}, foot ${foot}`); assert.ok(both < foot && both > foot * 0.8, `both ${both}`);
});

test('full opposite lock on the gas swings a drift to the other side in under a second, again and again; less lock still ends it', () => {
  for (const kmh of [70, 110, 160]) for (const first of [1, -1]) {
    const c = onPad(kmh), m = c.motion; let side = first; hold(c, 0.3, { throttle: 1, steer: side, handbrake: true }); hold(c, 1, { throttle: 1, steer: side }); assert.ok(m.drift, 'drifting');
    for (let n = 0; n < 12; n++) { side = -side; const was = Math.sign(m.slip); let at = 0; hold(c, 1, { throttle: 1, steer: side }, (x, t) => { if (!at && Math.sign(x.slip) !== was && Math.abs(x.slip) > 0.3) at = t; }); assert.ok(at > 0.1 && at < 0.8, `swing ${n} at ${kmh}: ${at}`); assert.ok(m.drift, 'and the slide goes on'); assert.ok(slideOf(m) < 60, 'without a spin'); }
    hold(c, 1.6, { throttle: 1, steer: -side * 0.5 }); assert.ok(!m.drift && slideOf(m) < 3, `half lock ends it: ${slideOf(m)}`);
  }
});

test('the car drives on the ground that is drawn, not on the ground between its points', async () => {
  const { COLUMNS, ROW, columnAt } = await import('./ZenDrive/sim/lattice.js');
  for (const seed of [3, 21]) { const road = createRoad({ seed }), t = createTerrain(road, seed); for (let r = 700; r < 5000; r += 371) { const z = r * ROW, s = road.sAtZ(z), f = road.at(s, {}), sec = 1 / Math.cos(f.heading); if (t.spur(s) || t.spur(s + 80) || t.spur(s - 80)) continue; for (let c = 12; c < COLUMNS.length - 12; c += 3) { const x = Math.fround(f.x + columnAt(c, sec)); assert.ok(Math.abs(t.drawn(x, z) - t.height(x, z)) < 0.05, 'the same at every point'); }
    let last = null; for (let x = f.x + 20; x < f.x + 90; x += 0.25) { const h = t.drawn(x, z + 1.7); if (last !== null) assert.ok(Math.abs(h - last) < 1.6, 'and no gaps between them'); last = h; } } }
});

test('a million random drives in small: nothing snaps, lifts, bounces, climbs or passes through anything', async () => {
  const { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), ids = Object.keys(VEHICLES), D = 1 / 60, G = 9.81, RAIL = HALF_WIDTH + 1.25; let q = 4242; const R = () => (q = (q * 16807) % 2147483647) / 2147483647; const seen = { rail: 0, bridge: 0, fell: 0, flights: 0, rolls: 0 };
  for (const seed of [5, 21, 77, 130]) {
    const road = createRoad({ seed }), t = createTerrain(road, seed), rails = [], bridges = []; for (let s = 2600; s < 26000; s += 25) { if ([0, 30, 60, 90].every(k => t.hasRail(s + k))) rails.push(s); if (t.span(s) > 0.9) bridges.push(s); }
    for (let n = 0; n < 110; n++) {
      const kind = ['wild', 'rail', 'bridge'][n % 3], id = ids[n % ids.length], from = a => a[Math.floor(R() * a.length)] + R() * 25, s = kind === 'wild' ? 2600 + R() * 23000 : from(kind === 'rail' ? rails : bridges); if (!Number.isFinite(s)) continue; seen[kind] = (seen[kind] ?? 0) + 1;
      const out = R() < 0.6, lat = kind === 'wild' ? -(8 + R() * 60) : kind === 'rail' ? RAIL + (out ? 1 : -1) * (2 + R() * 2) : (R() < 0.5 ? -1 : 1) * (HALF_WIDTH + 1.2 + R() * 4), turn = kind === 'wild' ? (R() - 0.5) * 6 : kind === 'rail' ? (out ? 1 : -1) * (0.1 + R()) : (R() - 0.5) * 2;
      const c = createCar({ road, terrain: t, hasRail: t.hasRail, solids: () => [], vehicle: id }); c.place(s, lat); const m = c.motion; if (m.y < 0.5 && kind !== 'bridge') continue; const v = Math.min(4 + R() * 45, c.spec.handling.topSpeed); m.yaw += turn; m.vx = Math.sin(m.yaw) * v; m.vz = Math.cos(m.yaw) * v; m.speed = v; if (kind === 'bridge') { m.y = road.at(s).y - 0.8 - R() * 2; m.grounded = false; }
      let input = { throttle: 1, brake: 0, steer: 0, handbrake: false }, side = 0, hops = 0, since = 9, air = 0, low = 0, top = 0, rolled = false; const what = () => `${kind} ${id} seed ${seed} drive ${n}`;
      for (let i = 0; i < 300; i++) {
        if (i % 24 === 0) input = { throttle: R() < 0.75 ? 1 : 0, brake: R() < 0.15 ? 1 : 0, steer: R() < 0.5 ? R() * 2 - 1 : 0, handbrake: R() < 0.08 };
        const { x, y, z, vy } = m, sp = Math.hypot(m.vx, m.vz), E = (sp * sp + vy * vy) / 2 + G * y; c.update(D, input); if (i < 2) continue; if (m.y < -1) { if (kind === 'bridge') seen.fell++; break; }
        const v1 = Math.hypot(m.vx, m.vz), big = Math.max(sp, v1), gone = Math.hypot(m.x - x, m.z - z), rise = m.y - y, now = (v1 * v1 + m.vy * m.vy) / 2 + G * m.y;
        assert.ok(gone <= big * D * 1.03 + 0.02, `${what()} snapped ${gone.toFixed(2)} m at ${big.toFixed(1)} m/s`); assert.ok(Math.abs(rise) <= Math.hypot(big, Math.max(Math.abs(vy), Math.abs(m.vy))) * D * 1.1 + 0.1, `${what()} was lifted ${rise.toFixed(2)} m`);
        assert.ok(now - E <= (c.spec.handling.launch * 1.1 + 1) * Math.max(big, 1) * D + 1.5, `${what()} got energy from nowhere: ${(now - E).toFixed(1)}`);
        if (kind === 'rail') { const w = c.surface.lateral - RAIL, by = road.at(c.surface.s).y; if (!t.hasRail(c.surface.s - 4) || !t.hasRail(c.surface.s + 4) || m.y > by + 0.85 || m.y < by - 1.1) side = 0; else if (Math.abs(w) > 0.75) { assert.ok(!side || side === Math.sign(w), `${what()} went through the rail`); side = Math.sign(w); } }
        if (kind === 'bridge' && t.span(c.surface.s) > 0.9 && Math.abs(c.surface.lateral) < HALF_WIDTH) assert.ok(!m.grounded || m.y < road.at(c.surface.s).y - 0.3, `${what()} was put back on the bridge`);
        if (!m.grounded) { if (!air) low = top = m.y; top = Math.max(top, m.y); air += D; } else { if (air > 0.12) seen.flights++; if (air > 0.05 && top - low > 0.12) { hops = since < 1 ? hops + 1 : 0; assert.ok(hops < 2, `${what()} kept jumping`); } if (air > 0.05) since = 0; air = 0; since += D; } if (c.pose.tumble && !rolled) { rolled = true; seen.rolls++; }
      }
    }
  }
  assert.ok(seen.rail > 80 && seen.fell > 30 && seen.flights > 60 && seen.rolls > 5, `it was really tried: ${JSON.stringify(seen)}`);
});

test('a hit is a thud, not a bounce, and one can always back out of it without the reset key', () => {
  for (const degrees of [10, 30, 60, 90]) {
    const { car } = world(42, 'normal', () => true); car.place(START_S + 500, 1.9); const m = car.motion; m.yaw -= degrees / 57.3; m.vx = Math.sin(m.yaw) * 27.8; m.vz = Math.cos(m.yaw) * 27.8; m.speed = 27.8; let hit = 0, back = 0;
    for (let i = 0; i < 150; i++) { car.update(1 / 60, { throttle: 0, brake: 0, steer: 0 }); hit = Math.max(hit, car.impact); if (hit > 1) back = Math.max(back, m.vx * Math.cos(car.surface.heading) - m.vz * Math.sin(car.surface.heading)); }
    assert.ok(hit > 4 && back < hit * 0.08 + 0.1, `thrown back at ${back.toFixed(1)} after ${hit.toFixed(1)} from ${degrees} degrees`);
    let away = 0; for (let i = 0; i < 480; i++) { car.update(1 / 60, { throttle: 0, brake: 1, steer: 0.5 }); away = Math.max(away, -(m.vx * Math.sin(m.yaw) + m.vz * Math.cos(m.yaw))); } assert.ok(away > 4, `holding S does not back away: ${away.toFixed(1)} m/s after ${degrees} degrees`);
  }
});

test('every vehicle pulls away from rest on grass, both ways', () => {
  const { car: probe } = world(42); probe.place(START_S + 300, -9);
  for (const vehicle of VEHICLE_IDS) for (const input of [{ throttle: 1, brake: 0 }, { throttle: 0, brake: 1 }]) { const road = createRoad({ seed: 42 }), terrain = createTerrain(road, 42), car = createCar({ road, terrain, hasRail: () => false, vehicle }); car.place(START_S + 300, -9); const { x, z } = car.motion; for (let i = 0; i < 240; i++) car.update(1 / 60, { steer: 0, ...input }); const far = Math.hypot(car.motion.x - x, car.motion.z - z); assert.ok(far > 4, `${vehicle} moved ${far.toFixed(2)} m`); }
});

test('a struck car skids to a stop and stays there, a nudged one drives on, and the others stop for a crash', async () => {
  const { createTraffic } = await import('./ZenDrive/sim/traffic.js'), far = { s: START_S + 480, lateral: 9, v: 0 };
  const crash = (v, cv, d, turn = 0) => { const { road, terrain } = world(42), traffic = createTraffic({ road, seed: 5, level: 'light' }), car = createCar({ road, terrain, hasRail: () => false, contact: m => traffic.collide(m) }), at = START_S + 600; car.place(at, 1.95); const m = car.motion; m.vx = Math.sin(m.yaw) * v; m.vz = Math.cos(m.yaw) * v; m.speed = v; traffic.update(1 / 60, { s: at, lateral: 1.95, v }); traffic.cars.length = 1; const c = traffic.cars[0]; Object.assign(c, { dir: 1, s: at + 9, d, base: d, v: cv, cruise: 18, length: 4.4, half: 0.9, mass: 1.4, turn, push: 0, urge: 0, baseV: 0 });
    let from = null, end = null, worst = 0; for (let i = 0; i < 900; i++) { const x = c.x, z = c.z; car.update(1 / 60, { throttle: 0, brake: from && m.speed > 1 && !m.reverse ? 0.6 : 0, steer: 0 }); if (car.impact > 0.2 && !from) from = [c.x, c.z]; traffic.update(1 / 60, { s: car.surface.s, lateral: car.surface.lateral, v: m.speed }); traffic.cars.splice(1); if (from && c.free) { const g = Math.hypot(c.x - x, c.z - z) * 60; worst = Math.max(worst, g); if (g < 0.2 && !end) end = Math.hypot(c.x - from[0], c.z - from[1]); } } return { c, traffic, end, worst }; };
  for (const [v, cv, d, turn] of [[28, 14, 1.95, 0], [28, 14, 3.1, 0], [20, 0, 1.95, 1.57], [40, 5, 2.6, 0]]) { const { c, end, worst } = crash(v, cv, d, turn); assert.ok(end !== null && end < worst * worst / (2 * 6) + 6, `stops after ${end} m from ${worst} m/s`); assert.ok(c.free && c.v < 0.2, 'and stays where it is'); }
  { const { c } = crash(1.6, 0, 1.95); assert.ok(!c.free && c.v > 5, `after a nudge the driver goes on: ${c.v}`); }
  { const { c, traffic } = crash(28, 6, 1.95); let near = 99; traffic.level = 'light'; const next = { ...c, id: -1, free: null, wreck: false, s: c.s - 170, d: 1.95, base: 1.95, push: 0, turn: 0, v: 20, baseV: 0, urge: 0, aim: 0, acc: 0, type: 'saloon' }; traffic.cars.push(next); for (let i = 0; i < 1500; i++) { traffic.update(1 / 60, { ...far, s: c.s - 60 }); near = Math.min(near, Math.abs(c.s - next.s)); if (!traffic.cars.includes(next)) break; } assert.ok(near > 4 && next.v < 0.5, `the next car stops for it: ${near} m, ${next.v} m/s`); }
});

test('places stand on both sides of the road, in every world and in every country', () => {
  const by = {}; for (let seed = 1; seed <= 40; seed++) { const road = createRoad({ seed }), sites = createTerrain(road, seed).sites; sites.near(52000); const L = sites.list.filter(p => p.s < 52000), sea = L.filter(p => p.side < 0).length / L.length; assert.ok(sea > 0.44 && sea < 0.56, `${sea} at sea in world ${seed}`); for (const p of L) { const o = by[road.regions.name(p.s)] ??= [0, 0]; o[p.side < 0 ? 1 : 0]++; } }
  for (const c in by) assert.ok(by[c][1] / (by[c][0] + by[c][1]) > 0.4 && by[c][1] / (by[c][0] + by[c][1]) < 0.6, `${c}: ${by[c]}`);
});

test('stops: every kind in its own country, no made-up sea in the fields, and none comes back for a long while', async () => {
  const { createOverlooks } = await import('./ZenDrive/sim/overlooks.js'), { STOPS } = await import('./ZenDrive/sim/stops.js'), { drawStop } = await import('./ZenDrive/ui/stopIcon.js'), { buildStop, PROPS } = await import('./ZenDrive/gfx/stopProps.js'), met = new Set();
  for (let seed = 1; seed <= 25; seed++) { const road = createRoad({ seed }), terrain = createTerrain(road, seed), o = createOverlooks({ road, terrain, seed }), last = {}; let was = null;
    for (let n = 0; n < 24; n++) { const { s } = terrain.viewpoint(n), kind = o.plan(n), land = road.regions.name(s); met.add(kind); assert.ok(n === 0 || STOPS[kind].in.includes(land), `${kind} in the ${land}`); if (last[kind] !== undefined) assert.ok(s - last[kind] > 40000, `${kind} again after ${s - last[kind]} m, seed ${seed}`); last[kind] = s; if (was !== null) assert.ok(s - was < 6100, `${s - was} m without a stop`); was = s;
      if (n && land === 'fields') { const f = road.at(s, {}); for (let d = 20; d < 100; d += 10) assert.ok(terrain.height(f.x - Math.cos(f.heading) * d, f.z + Math.sin(f.heading) * d) > 1, `sea in the fields, seed ${seed}, stop ${n}`); } } }
  assert.deepEqual([...met].sort(), Object.keys(STOPS).sort()); const seen = new Set(), pen = log => new Proxy({}, { get: (t, k) => t[k] ?? ((...a) => { log.push(k, ...a.map(x => (typeof x === 'number' ? x.toFixed(1) : ''))); }), set: (t, k, v) => { t[k] = v; return true; } });
  for (const kind in STOPS) { const log = []; drawStop(pen(log), kind, 0, 0, 1); assert.ok(log.length > 4 && !seen.has(log.join()), `${kind} has a sign of its own`); seen.add(log.join()); assert.ok(PROPS[kind], kind); const { geometry: g } = buildStop(kind, 5, () => 0); if (kind !== 'coin') { assert.ok(g.attributes.position.count > 30); for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v)); } }
});

test('every stop answers its button within a second, never breaks, and can be left at any moment', async () => {
  const { createOverlooks } = await import('./ZenDrive/sim/overlooks.js'), { STOPS, createPlay } = await import('./ZenDrive/sim/stops.js'), { road, terrain } = world(21), o = createOverlooks({ road, terrain, seed: 21 }), s = o.get(3).s; let q = 9; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, place = (x, z, up = 0) => { const p = o.spot(s + z, x); return { x: p.x, y: p.y + up, z: p.z, heading: p.heading }; };
  for (const kind of Object.keys(STOPS)) if (kind !== 'coin') for (const env of [{ night: 0, rain: 0, hour: 14 }, { night: 1, rain: 0, hour: 23 }, { night: 0, rain: 0.7, hour: 9 }]) for (const mash of [false, true]) {
    const p = createPlay(kind, { place, random: rnd, env, car: () => ({ ...place(12, 0), roof: 1.3 }) }), all = () => [p.eye.x, p.eye.y, p.look.x, p.look.y, p.fov, p.gauge ?? 0, p.count ?? 0, ...p.parts.flatMap(a => (a.hidden ? [] : [a.x, a.y, a.z, a.yaw, a.s, a.a]))]; let before = null, moved = false, wanted = false;
    for (let i = 0; i < 1500; i++) { if (i === 59) before = all().join(); p.update(1 / 60, mash ? { tap: rnd() < 0.3, held: rnd() < 0.5, steer: rnd() * 2 - 1, y: rnd() * 2 - 1 } : { tap: i === 60, held: i >= 60 && i < 110, steer: 0, y: 0 }); if (i >= 60 && i < 120 && (p.said.length || all().join() !== before)) moved = true; if (i >= 60 && i < 120 && Object.values(p.want).some(Boolean)) wanted = true; if (i % 25 === 0) for (const v of all()) assert.ok(Number.isFinite(v), `${kind}: a broken number`); }
    if (!mash) assert.ok(moved || wanted, `${kind} does nothing`); assert.ok(p.did > 0, `${kind} never noticed the button`); assert.ok(p.parts.length <= 80, `${kind} has ${p.parts.length} parts`);
  }
});

test('everything that moves at a stop or in a surprise can really be drawn', async () => {
  const THREE = await import('three'), { createMomentModels } = await import('./ZenDrive/gfx/moments.js'), { createOverlooks } = await import('./ZenDrive/sim/overlooks.js'), { STOPS, createPlay } = await import('./ZenDrive/sim/stops.js'), { KINDS, skyFor, createMoments } = await import('./ZenDrive/sim/moments.js'), draw = createMomentModels(new THREE.Scene());
  const { road, terrain } = world(21), o = createOverlooks({ road, terrain, seed: 21 }).get(3), place = (x, z, up = 0) => { const p = o.spot(o.s + z, x); return { x: p.x, y: p.y + up, z: p.z, heading: p.heading }; };
  for (const kind of Object.keys(STOPS)) if (kind !== 'coin') for (const env of [{ night: 0, rain: 0.5, hour: 14 }, { night: 1, rain: 0, hour: 23 }]) { const p = createPlay(kind, { place, random: Math.random, env, car: () => ({ ...place(12, 0), roof: 1.3 }) }); for (let i = 0; i < 700; i++) { p.update(1 / 30, { tap: i % 40 === 5, held: i % 40 > 5 && i % 40 < 35, steer: 0, y: 0 }); if (i % 10 === 0) draw.update(1 / 30, null, p.parts); } }
  const moments = createMoments({ road, terrain, seed: 21 }), f = {}; for (const kind of KINDS) { moments.clear(); moments.sky(skyFor(kind).sky); for (let s = 2600; s < 30000; s += 300) { road.at(s, f); const now = moments.force(kind, { s, d: 1.95, v: 25, dir: 1, x: f.x, y: f.y, z: f.z, yaw: f.heading }); if (now) { draw.update(1 / 30, now); break; } } }
});

test('a stop is level: its fence, its things and its water never hang in the air or sink', async () => {
  const { createOverlooks, RAIL } = await import('./ZenDrive/sim/overlooks.js'), { STOP_WATER } = await import('./ZenDrive/sim/stops.js'); let water = 0;
  for (const seed of [3, 21, 42]) { const { road, terrain } = world(seed), o = createOverlooks({ road, terrain, seed }); for (let n = 0; n < 14; n++) { const q = o.get(n), wet = STOP_WATER[q.stop];
    for (let z = -19; z <= 19; z += 2) { const f = q.spot(q.s + z, RAIL); assert.ok(Math.abs(f.y - q.plane(z)) < 0.12, `${q.stop}: the fence is ${(f.y - q.plane(z)).toFixed(2)} m off the ground at ${z}, seed ${seed}, stop ${n}`); }
    for (const [x, z] of [[8, 0], [12, -10], [12, 10], [16, 13]]) assert.ok(Math.abs(q.spot(q.s + z, x).y - q.plane(z)) < 0.2, `${q.stop}: uneven at ${x}, ${z}`);
    if (wet) { water++; const rim = Math.min(...[-0.6, 0.6].map(e => q.spot(q.s + wet[1] + wet[3] * e, wet[0] - wet[2] - 1).y)) - 0.15; assert.ok(q.spot(q.s + wet[1], wet[0]).y < rim - 0.2, 'the pond is deep enough'); for (let a = 0; a < 6.28; a += 0.5) { const r = 1.3, e = q.spot(q.s + wet[1] + Math.sin(a) * wet[3] * r, wet[0] + Math.cos(a) * wet[2] * r); if (Math.cos(a) < 0.5) assert.ok(e.y > rim - 0.35, `${q.stop}: the bank is lower than the water by ${(rim - e.y).toFixed(2)}`); } } } }
  assert.ok(water > 1);
});

test('nothing at a stop ever jumps from one place to another, however the button is pressed', async () => {
  const { createOverlooks } = await import('./ZenDrive/sim/overlooks.js'), { STOPS, createPlay } = await import('./ZenDrive/sim/stops.js'), { road, terrain } = world(21), o = createOverlooks({ road, terrain, seed: 21 }).get(3), place = (x, z, up = 0) => { const p = o.spot(o.s + z, x); return { x: p.x, y: p.y + up, z: p.z, heading: p.heading }; }, wrong = [];
  const SHORT = new Set(['puff', 'spark', 'foam', 'stone', 'line']); // these are born, thrown and gone
  for (const kind of Object.keys(STOPS)) if (kind !== 'coin') for (const every of [17, 70, 200]) for (const night of [0, 1]) { const p = createPlay(kind, { place, random: Math.random, env: { night, rain: 0, hour: night ? 23 : 14 }, car: () => ({ ...place(12, 0), roof: 1.3 }) }), was = new Map();
    for (let i = 0; i < 1500; i++) { p.update(1 / 60, { tap: i % every === 5, held: i % every >= 5 && i % every < every * 0.6, steer: 0, y: 0 }); for (const a of p.parts) { if (SHORT.has(a.k)) continue; const b = was.get(a); if (b && !b[3] && !a.hidden) { const d = Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2]); if (d > 0.75) wrong.push(`${kind}: ${a.k} jumps ${d.toFixed(1)} m at ${(i / 60).toFixed(1)} s`); } was.set(a, [a.x, a.y, a.z, a.hidden]); } } }
  assert.deepEqual([...new Set(wrong.map(w => w.replace(/ [\d.]+ m.*/, '')))], [], wrong.slice(0, 6).join('; '));
});

test('a graphics chip a little too slow for the screen: turns are left out, frames never pile up, and a silent driver stops nothing', async () => {
  const { createQueue } = await import('./ZenDrive/governor.js');
  const drive = (cost, answers = true) => { let now = 0, free = 0, last = 0, most = 0, worst = 0, frames = 0, kept = 0; const gl = { SYNC_STATUS: 1, UNSIGNALED: 2, SYNC_GPU_COMMANDS_COMPLETE: 3, flush() {}, fenceSync() { free = Math.max(free, now) + cost; kept++; return { done: free }; }, deleteSync() { kept--; }, getSyncParameter: s => (answers && s.done <= now ? 4 : 2) }, q = createQueue(gl); for (let i = 1; i < 2400; i++) { now = i * 1000 / 120; if (q.full(now - last)) continue; worst = Math.max(worst, now - last); last = now; q.sent(); frames++; most = Math.max(most, q.length); assert.equal(kept, q.length, 'every fence is given back'); } return { most, worst, fps: frames / 20 }; };
  const fast = drive(5), edge = drive(8.8), slow = drive(20), dumb = drive(5, false); assert.ok(fast.fps > 119, `${fast.fps} fps with time to spare`); assert.ok(edge.fps > 110 && edge.worst < 17, JSON.stringify(edge)); assert.ok(slow.most <= 4 && slow.worst < 26 && slow.fps > 48, JSON.stringify(slow)); assert.ok(dumb.worst < 110 && dumb.fps > 9, JSON.stringify(dumb));
});

test('found by a million drives: no hidden kerb beside a harbour ramp, and a car pinched between two posts gets out again', () => {
  let quays = 0, worst = [0]; for (let seed = 1; seed < 40 && quays < 6; seed++) {
    const { road, terrain } = world(seed), o = {}; terrain.sites.near(30000); for (const p of terrain.sites.list.filter(p => p.sea && p.s < 30000)) { quays++;
      for (let u = 6.5; u < 29; u += 0.5) for (const e of [-1, 1]) { let was = null; for (let v = 5; v < 13; v += 0.05) { const w = terrain.sites.world(p, u, v * e), h = terrain.surface(w.x, w.z, o).height; if (was !== null && Math.abs(h - was) > worst[0]) worst = [Math.abs(h - was), seed, p.s, u, v * e]; was = h; } } }
    void road; }
  assert.ok(quays >= 3, `only ${quays} harbours`); assert.ok(worst[0] < 0.06, `a step of ${worst[0].toFixed(2)} m within 5 cm: ${worst}`);
  for (const [id, posts] of [['bus', [[0.434, 1.231], [1.906, -1.797]]], ['bokaroo', [[-0.03, -1.489], [1.012, 1.125]]], ['tiara', [[1.148, 1.421], [-0.741, -0.977]]]]) for (const back of [false, true]) {
    const { road, terrain } = world(21), list = [], car = createCar({ road, terrain, hasRail: terrain.hasRail, vehicle: id, solids: () => list }), over = { bus: [0.029, 0.002], bokaroo: [0.025, 0.033], tiara: [0.08, 0.036] }[id]; car.place(4000, 0); const m = car.motion, s = Math.sin(m.yaw), c = Math.cos(m.yaw), x = m.x, z = m.z;
    posts.forEach(([a, l], i) => list.push({ x: x + s * a + c * l, z: z + c * a - s * l, r: Math.abs(l) - car.spec.halfWidth * 0.905 + over[i] })); for (let i = 0; i < 300; i++) car.update(1 / 60, { throttle: back ? 0 : 1, brake: back ? 1 : 0, steer: 0, handbrake: false }); assert.ok(Math.hypot(m.x - x, m.z - z) > 3, `${id} stays wedged going ${back ? 'back' : 'ahead'}: ${Math.hypot(m.x - x, m.z - z).toFixed(2)} m`);
  }
});

test('a car spinning beside a post is stopped by it: the nose never swings through', () => {
  for (const id of ['bus', 'phoenix', 'lasley']) for (const spin of [-4, 4]) for (const ahead of [0.6, 0.9]) {
    const { road, terrain } = world(21), list = [], car = createCar({ road, terrain, hasRail: terrain.hasRail, vehicle: id, solids: () => list }), half = car.spec.halfWidth * 0.905, reach = car.spec.reach; car.place(4000, 0); const m = car.motion, s = Math.sin(m.yaw), c = Math.cos(m.yaw), a = reach * ahead, l = Math.sign(spin) * (half + 0.4);
    list.push({ x: m.x + s * a + c * l, z: m.z + c * a - s * l, r: 0.35 }); m.yawRate = spin; m.vx = s * 2; m.vz = c * 2; m.speed = 2; let deep = 0;
    for (let i = 0; i < 180; i++) { car.update(1 / 60, { throttle: 0, brake: 0, steer: Math.sign(spin), handbrake: false }); if (i < 12) m.yawRate = spin; const o = list[0], fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), k = Math.max(-reach, Math.min(reach + 0.1, (o.x - m.x) * fx + (o.z - m.z) * fz)); deep = Math.max(deep, o.r + half - Math.hypot(m.x + fx * k - o.x, m.z + fz * k - o.z)); }
    assert.ok(deep < 0.13, `${id} turning ${spin}, post at ${a.toFixed(1)} m: ${deep.toFixed(2)} m inside it`);
  }
});

test('the car wash: brushes touch the car, never go through it, each other or the frame, from the bike to the bus', async () => {
  const { createPlay, WASH, follow } = await import('./ZenDrive/sim/stops.js'), { outlineOf } = await import('./ZenDrive/gfx/outline.js'), { stopShapes } = await import('./ZenDrive/gfx/stopShapes.js'), THREE = await import('three'), R = WASH.radius, place = (x, z, up = 0) => ({ x: -x, y: up, z, heading: 0 });
  const box = (w, h, l, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), new THREE.MeshStandardMaterial()); m.position.set(0, y + h / 2, z); return m; }, car = (...parts) => { const g = new THREE.Group(); g.add(...parts); g.position.set(40, 9, -70); g.rotation.y = 1.1; return g; };
  const CARS = { bike: car(box(0.3, 0.9, 2, 0, 0.1), box(0.8, 0.9, 0.4, 0.9, 0)), small: car(box(1.46, 0.8, 3, 0, 0), box(1.3, 0.5, 1.8, 0.8, -0.3)), wedge: car(box(2.1, 0.7, 4.6, 0, 0), box(1.7, 0.6, 1.6, 0.7, -0.2), box(2.2, 0.15, 0.2, 0.85, 0.5)), bus: car(box(2.3, 2.32, 9.4, 0, 0)) };
  for (const [id, root] of Object.entries(CARS)) {
    const o = outlineOf(root), b = new THREE.Box3().setFromObject(root), tall = Math.max(...o.top); assert.ok(Math.abs(tall - (b.max.y - b.min.y)) < 0.01, `${id}: ${tall} m high`); const p = createPlay('carwash', { place, random: Math.random, env: { night: 0, rain: 0, hour: 12 }, car: () => ({ x: 0, y: 0, z: 0, roof: 1.3, outline: o }) });
    const of = k => p.parts.filter(q => q.k === k), [gantry] = of('gantry'), [left, right] = of('brush'), [roller] = of('roller'); let nearRoof = 9, nearSide = 9;
    for (let i = 0; i < 1300; i++) {
      p.update(1 / 60, { tap: i === 5, held: false, steer: 0, y: 0 }); const say = `${id} after ${(i / 60).toFixed(1)} s`; o.top.forEach((y, n) => { const z = o.from + n * o.step, up = Math.hypot(z - roller.z, Math.max(0, roller.y - y)) - R, out = Math.hypot(z - right.z, Math.max(0, Math.abs(right.x) - o.side[n])) - R; assert.ok(up > -WASH.touch - 0.01 && out > -WASH.touch - 0.01, `${say}: a brush is inside the car, ${up.toFixed(2)} ${out.toFixed(2)}`); nearRoof = Math.min(nearRoof, up); nearSide = Math.min(nearSide, out); });
      assert.ok(Math.abs(left.x - right.x) > 2 * R + 0.1, `${say}: the two upright brushes meet`); assert.ok(Math.abs(right.z - roller.z) > 2 * R + 0.1, `${say}: the roller is in the upright brushes`); assert.ok(Math.abs(right.x) + R < 2.3, `${say}: a brush in the frame`); assert.ok(roller.y + R < WASH.beam * gantry.sy && roller.y - R > 0.05, `${say}: the roller in the beam or the ground`); assert.ok(gantry.z + 0.85 < 6.7 && gantry.z - 0.85 > -6.7, `${say}: the frame in the posts of the roof`); assert.equal(left.sy, gantry.sy);
    }
    assert.ok(nearRoof < 0 && nearSide < 0, `${id}: not washed`); assert.equal(p.busy, false, `${id}: never done`);
  }
  assert.ok(follow({ from: 0, step: 1, top: [1] }, [1], 9, 0.6) === 0.6); const S = stopShapes((seed, fn) => { let n = 0; const count = new Proxy({}, { get: () => () => { n++; } }); fn(count); return n; }); assert.ok(S.brush() && S.roller() && S.slide() && S.gantry());
});

test('every car has a cabin that leaves the road in view and shows all its instruments', async () => {
  const { CABINS, cabinKit } = await import('./ZenDrive/gfx/cabin.js'), { VEHICLES } = await import('./ZenDrive/sim/vehicles.js'), { dashSize } = await import('./ZenDrive/ui/dashes.js'), THREE = await import('three');
  assert.deepEqual(Object.keys(CABINS).sort(), Object.keys(VEHICLES).sort(), 'none left out');
  const wrong = []; for (const [id, C] of Object.entries(CABINS)) {
    const spec = VEHICLES[id], k = cabinKit(); C.build(k); const g = k.merge(), n = g.attributes.position.count / 3; g.computeBoundingBox(); const b = g.boundingBox; if (n >= 60000) wrong.push(`${id}: ${n} triangles`); assert.ok([...g.attributes.position.array].every(Number.isFinite), `${id}: every point is somewhere`);
    // The bike's clocks are measured from its steering head, which the model file places; the rest from the car itself.
    const eye = spec.bike ? new THREE.Vector3(0, 0.46, -0.45) : new THREE.Vector3(...spec.eye), box = dashSize(id, true); if (!spec.bike && !(b.max.x < spec.halfWidth && b.min.x > -spec.halfWidth && b.max.y < eye.y + 0.35)) wrong.push(`${id}: sticks out of its shell`);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), first = (to, short = 0.004) => { ray.set(eye, to.clone().sub(eye).normalize()); ray.far = to.distanceTo(eye) - short; return ray.intersectObject(mesh)[0]; };
    for (let a = -12; a <= 12; a += 3) for (let e = Math.max(-7, C.sill ?? -7); e <= 5; e += 1.5) { /* sill: where the car's own cowl ends, as the model was made */ const t = a * Math.PI / 180, u = e * Math.PI / 180, to = eye.clone().add(new THREE.Vector3(Math.sin(t) * 2, Math.tan(u) * 2, Math.cos(t) * 2)); if (first(to)) wrong.push(`${id}: something hides the road at ${a}, ${e}`); }
    // Every dial and plate can be seen past its bezel and the hood (the wheel is another matter: it turns), and is cut from inside the sheet.
    C.screens.forEach((s, i) => { const [x, y, z] = s.at, c = Math.cos(s.tilt), q = Math.sin(s.tilt), w = s.r ?? s.w / 2, h = s.r ?? (s.h ?? s.w * s.uv[3] / s.uv[2]) / 2, cut = s.r ? [s.uv[0] - s.uv[2], s.uv[1] - s.uv[2], s.uv[0] + s.uv[2], s.uv[1] + s.uv[2]] : [s.uv[0], s.uv[1], s.uv[0] + s.uv[2], s.uv[1] + s.uv[3]]; assert.ok(cut[0] >= 0 && cut[1] >= 0 && cut[2] <= box.w && cut[3] <= box.h, `${id}: screen ${i} is cut from the sheet`);
      for (let u = -0.84; u <= 0.85; u += 0.28) for (let v = -0.84; v <= 0.85; v += 0.28) { if (s.r ? Math.hypot(u, v) > 0.86 : u ** 4 + v ** 4 > 0.9) continue; /* corners are round */ const hit = first(new THREE.Vector3(x + u * w, y + v * h * c, z + v * h * q)); if (hit) wrong.push(`${id}: screen ${i} is covered at ${u.toFixed(2)}, ${v.toFixed(2)}, by something at ${hit.point.toArray().map(p => p.toFixed(3))}`); } });
    for (const part of ['wheel', 'column']) if (C[part]) { const q = cabinKit(); C[part](q); const m = q.merge(); assert.ok(m.attributes.position.count / 3 < 26000, `${id}: ${part} ${m.attributes.position.count / 3}`); m.dispose(); } g.dispose();
  }
  assert.deepEqual(wrong, []);
  assert.throws(() => cabinKit().frame([0.3, 0.1, 0.01], [0.2, 0.09, 0.01, 0.02], 0.01, 0, 0, 0, [[1, 1, 1], 1]), /opening/, 'an opening that leaves its frame is refused');
});

test('nothing at a roadside place hangs in the air: every foot is on the ground that is drawn', async () => {
  const { buildSite } = await import('./ZenDrive/gfx/sites.js'); let feet = 0, loose = 0;
  for (const seed of [7, 77]) {
    const road = createRoad({ seed }), t = createTerrain(road, seed), Q = t.sites; for (let s = 0; s < 60000; s += 256) Q.near(s);
    for (const p of [...Q.list]) { if (!p.half || p.sea) continue;
      const build = buildSite(p, Q, (x, z) => { const w = Q.world(p, x * p.side, z); return t.height(w.x, w.z) - p.y; }, false); let r; do r = build.next(); while (!r.done);
      for (const g of [r.value.main, r.value.fine]) if (g) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (Math.abs(y) > 0.021) continue; const x = P.getX(i), z = P.getZ(i), gap = p.y - 0.1 + y - t.drawn(p.x + p.cos * x + p.sin * z, p.z - p.sin * x + p.cos * z); feet++; if (gap > 0.15) loose++; assert.ok(gap < 0.32, `${p.kind} at ${p.s} (seed ${seed}): a foot hangs ${gap.toFixed(2)} m up at ${x.toFixed(1)}, ${z.toFixed(1)}`); } } }
  }
  assert.ok(feet > 40000 && loose / feet < 0.001, `${loose} of ${feet} feet hang`);
});

test('the drones: a welcome and a few words, spelt in letters there are, and read from the road with time to spare', async () => {
  const { GREETINGS, WELCOME } = await import('./ZenDrive/sim/adverts.js'), { known, letters } = await import('./ZenDrive/sim/lettering.js'), { DRONES } = await import('./ZenDrive/sim/moreMoments.js'), { createMoments, skyFor } = await import('./ZenDrive/sim/moments.js');
  assert.equal(new Set(GREETINGS.map(a => a.join(' '))).size, GREETINGS.length); assert.equal(WELCOME.join(' '), "WELCOME TO SAPPY'S ZENDRIVE");
  for (const say of [WELCOME, ...GREETINGS]) { const all = say.join(' '); assert.ok(say.length <= 3 && say.every(l => l.length && l.length <= 15) && all.split(' ').length <= 7, `too long to read: ${all}`); assert.ok([...all].every(known), `no such letter in: ${all}`); assert.ok(letters(say).points.length <= DRONES, `not enough drones for: ${all}`); }
  // Driving by: how long is each message whole, ahead of the driver, and its letters at least a degree tall?
  let shows = 0; const seen = new Set(); for (let seed = 1; seed < 30 && shows < 8; seed++) {
    const road = createRoad({ seed }), t = createTerrain(road, seed), f = {}, M = createMoments({ road, terrain: t, seed }), v = 27.8; M.sky(skyFor('drones').sky); let s = 3000, m = null; const car = () => { road.at(s, f); return { s, d: 1.95, v, dir: 1, x: f.x - Math.cos(f.heading) * 1.95, y: f.y, z: f.z + Math.sin(f.heading) * 1.95, yaw: f.heading }; };
    for (; s < 20000 && !m; s += 260) m = M.force('drones', car()); if (!m) continue; shows++; const read = {}, p = m.parts[0]; let was = null, bright = 0;
    while (M.now) { const c = car(); M.update(1 / 60, c); s += v / 60; if (was !== null) assert.ok(Math.abs(p.a - bright) < 0.02, 'the light must not flash'); if (was && was[1] === 1) for (let i = 0; i < p.n; i += 37) assert.ok(Math.hypot(p.off[i * 3] + p.x - was[0][i * 3], p.off[i * 3 + 1] + p.y - was[0][i * 3 + 1], p.off[i * 3 + 2] + p.z - was[0][i * 3 + 2]) < 6, 'a drone jumped'); bright = p.a; was = [Array.from(p.off, (q, i) => q + [p.x, p.y, p.z][i % 3]), 1];
      if (!p.words) continue; const dx = p.x - c.x, dz = p.z - c.z, on = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw), off = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)), far = Math.hypot(dx, dz), w = p.words.join(' '), tall = 7 * Math.min(2.1, 128 / letters(p.words).width) / far * 57.3; seen.add(w); if (on > 0 && off < on * 0.62 && (p.y - c.y - 1.2) / far < 0.34 && tall > 1) read[w] = (read[w] ?? 0) + 1 / 60; }
    const good = Object.entries(read).filter(([, x]) => x >= 2); assert.ok(good.length >= 3 && good.some(([w]) => w === WELCOME.join(' ')), `seed ${seed}: only ${good.length} messages could be read: ${JSON.stringify(read)}`);
  }
  assert.equal(shows, 8); assert.ok(seen.size > 9, 'too little variety');
});

test('forty adverts: short, all different, in letters there are, with a picture that exists and colours that stand out', async () => {
  const { ADVERTS } = await import('./ZenDrive/sim/adverts.js'), { ART } = await import('./ZenDrive/gfx/boardArt.js'), { layout, COLOURS } = await import('./ZenDrive/gfx/boards.js');
  assert.ok(ADVERTS.length >= 40); assert.equal(new Set(ADVERTS.map(a => a.say.join(' '))).size, ADVERTS.length, 'one is there twice');
  const light = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, apart = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  ADVERTS.forEach((a, i) => { const all = a.say.join(' ').trim(), [board, ink, mark] = layout.coloursOf(layout.list[i]); assert.ok(a.say.length >= 2 && a.say.length <= 3 && a.say.every((l, n) => l.length <= 15 && (l || (a.row && n === a.say.length - 1))) && all.split(' ').length <= 7, `too long to read: ${all}`); assert.match(all, /^[A-Z0-9 .,!?'&:%-]+$/, `no such letter in: ${all}`); if (a.art) assert.ok(ART[a.art], `no picture ${a.art}`); assert.ok(apart(board, ink) > 4.5 && apart(board, mark) > 3, `${all}: colours too close, ${apart(board, ink).toFixed(1)} and ${apart(board, mark).toFixed(1)}`); });
  for (const c of COLOURS) assert.ok(apart(c[0], c[1]) > 4.5 && apart(c[0], c[2]) > 3, `${c} too close`); for (const [x, y, w, h] of layout.cells.values()) assert.ok(x >= 0 && x + w <= layout.SIZE && y + h <= layout.HIGH);
});

test('boards beside the road: seldom, read for two seconds at 100 km/h, on both sides, on the ground, clear of everything, none twice', async () => {
  const { ADVERTS } = await import('./ZenDrive/sim/adverts.js'), { FORMS } = await import('./ZenDrive/sim/boards.js'); let sides = 0, n = 0;
  for (const seed of [3, 21, 77, 130]) {
    const road = createRoad({ seed }), t = createTerrain(road, seed), B = t.boards; for (let s = 0; s < 200000; s += 256) B.near(s); const L = B.list.filter(o => o.s < 200000), heads = L.filter(o => o.line === 0), sayAt = `seed ${seed}`;
    const other = createTerrain(createRoad({ seed }), seed); other.boards.near(90000); other.boards.near(199900); assert.deepEqual(other.boards.list.slice(0, L.length - 6).map(o => [o.advert, o.line, o.s]), L.slice(0, -6).map(o => [o.advert, o.line, o.s]), 'the same world has the same boards, in whatever order one asks');
    assert.ok(heads.length > 40 && heads.length < 50, `${sayAt}: ${heads.length} in 200 km`); heads.forEach((o, i) => assert.ok(!i || o.s - heads[i - 1].s >= 3290, `${sayAt}: ${Math.round(o.s - heads[i - 1]?.s)} m after the last`)); assert.ok(heads[0].s < 9000, `${sayAt}: the first at ${heads[0].s}`); assert.equal(new Set(heads.slice(0, ADVERTS.length).map(o => o.advert)).size, Math.min(heads.length, ADVERTS.length), 'none returns before all have been');
    for (const o of L) {
      const F = FORMS[o.form], what = `${ADVERTS[o.advert].say[0]} at ${o.s}, ${sayAt}`, f = {}; n++; sides += o.line === 0 ? o.sign : 0; let time = 0; assert.ok(o.y > road.at(o.s).y + 1, what);
      for (let k = F.from; k > F.to; k -= 1) { road.at(o.s - k, f); const ex = f.x - Math.cos(f.heading) * 1.95, ez = f.z + Math.sin(f.heading) * 1.95, ey = f.y + 1.15; let ok = true; for (const q of [-0.5, 0, 0.5]) { const x = o.x + Math.cos(o.turn) * o.w * q, z = o.z - Math.sin(o.turn) * o.w * q, a = Math.atan2(x - ex, z - ez) - f.heading; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.68) ok = false; for (let u = 0.05; u < 1 && ok; u += 0.05) if (t.height(ex + (x - ex) * u, ez + (z - ez) * u) > ey + (o.y + 0.3 - ey) * u) ok = false; } if (ok) time += 1 / 27.8; }
      assert.ok(time >= (o.form === 'row' ? 1.1 : 1.9), `${what}: read for ${time.toFixed(1)} s`);
      for (const l of o.legs) { assert.ok(Math.abs(l.y - t.drawn(l.x, l.z)) < 0.01 && l.y < o.y && l.y > 3, `${what}: a leg in the air or the sea`); assert.ok(Math.abs(road.project(l.x, l.z, {}).lateral ?? 9) > HALF_WIDTH + 1.2, `${what}: a leg on the road`); assert.ok(!t.sites.reserved(o.s, l.x, l.z) && !t.pier.reserved(l.x, l.z) && !t.onBridge(o.s) && !t.fields.village(o.s, 20) && !t.pulloff(o.s), `${what}: in the way`); }
      for (const p of L) if (p !== o) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) > 40, `${what}: two in one place`);
    }
  }
  assert.ok(Math.abs(sides) < n * 0.25, `one-sided: ${sides} of ${n}`);
  const old = createRoad({ seed: 21, layout: 'classic' }); assert.equal(createTerrain(old, 21).boards.near(9000).length, 0, 'the performance test keeps its old road');
});

test('menus: arrows go to the nearest thing that way, and a press that Steam sends twice counts once', async () => {
  const { towards, createEcho } = await import('./ZenDrive/ui/menuNav.js'), box = (left, top, w = 100, h = 30) => ({ left, top, right: left + w, bottom: top + h });
  const menu = [box(0, 0), box(0, 40), box(0, 80, 40), box(50, 80, 40), box(100, 80, 40), box(0, 120), box(400, 60, 300, 100)];
  assert.equal(towards(menu, 0, 0, 1), 1); assert.equal(towards(menu, 1, 0, 1), 2, 'into a row of colours, at its beginning'); assert.equal(towards(menu, 2, 1, 0), 3); assert.equal(towards(menu, 3, 0, 1), 5, 'past the rest of the row'); assert.equal(towards(menu, 5, 0, -1), 2);
  assert.equal(towards(menu, 1, 1, 0), 6, 'across to the time of day'); assert.notEqual(towards(menu, 6, -1, 0), -1); assert.equal(towards(menu, 0, 0, -1), -1, 'nothing above the first'); assert.equal(towards(menu, -1, 0, 1), -1);
  const echo = createEcho(150); assert.equal(echo('0,1', 'pad', 0), false); assert.equal(echo('0,1', 'key', 16), true); assert.equal(echo('0,1', 'pad', 100), false, 'the same button again, quickly'); assert.equal(echo('ok', 'key', 110), false, 'something else'); assert.equal(echo('ok', 'pad', 400), false, 'long after');
});

test('a tap in a menu does not bring the touch controls to a handheld, and Steam\u2019s typed keys do not drive', async () => {
  const { createInput } = await import('./ZenDrive/input.js'), heard = {}, was = ['addEventListener', 'removeEventListener', 'matchMedia', 'navigator'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]); let pads = [], agent = 'X11; Linux', fine = true;
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }); put('addEventListener', (k, f) => { heard[k] = f; }); put('removeEventListener', () => {}); put('matchMedia', q => ({ matches: q.includes('coarse') ? true : fine })); put('navigator', { getGamepads: () => pads, get userAgent() { return agent; } });
  try {
    const pad = (axes, n = 17) => ({ id: 'pad', index: 0, connected: true, mapping: 'standard', axes, buttons: Array.from({ length: n }, () => ({ pressed: false, value: 0 })) }), key = code => ({ code, preventDefault() {}, target: null });
    const i = createInput(); i.finger(false); assert.equal(i.device, 'keyboard', 'handheld, menu'); i.finger(true); assert.equal(i.device, 'touch', 'handheld, on the road');
    heard.keydown(key('ArrowLeft')); i.update(0.1); assert.ok(i.state.steer < -0.5, 'Steam only types: that must steer'); assert.equal(i.device, 'keyboard'); heard.keyup(key('ArrowLeft'));
    pads = [null, pad([-1], 0), pad([0.8, 0, 0, 0])]; i.update(0.1); assert.equal(i.device, 'gamepad'); assert.ok(i.state.steer > 0.5, 'a keyboard that calls itself a joystick is not listened to'); heard.keydown(key('ArrowUp')); i.update(0.1); assert.equal(i.state.throttle, 0, 'typed by Steam'); assert.equal(i.device, 'gamepad'); i.finger(true); assert.equal(i.device, 'gamepad', 'a stray touch');
    heard.keydown(key('KeyW')); i.update(0.1); assert.equal(i.state.throttle, 1, 'keys Steam does not type always work');
    const down = pad([0, 0, 0, 0]), press = on => { down.buttons[13] = { pressed: on, value: +on }; i.update(0.1); }; let open = true; i.inMenu = () => open; pads = [down]; press(true); assert.equal(i.menu.y, 1); assert.equal(i.take('song'), false, 'in a menu D-pad down only moves'); press(false); open = false; press(true); assert.equal(i.take('song'), true, 'on the road it is the next song');
    pads = []; agent = 'Linux; Android 14'; const phone = createInput(); phone.finger(false); assert.equal(phone.device, 'touch', 'phone, menu');
  } finally { for (const [k, d] of was) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});

test('race: everyone is a real car with legal pedals, all of them arrive, and the same road gives the same race', async () => {
  const { createRace } = await import('./ZenDrive/race/race.js'), run = (seed, vehicle) => {
    const { road, terrain } = world(seed, 'windy'), r = createRace({ road, terrain, vehicle, near: START_S + 150, length: 2000, rivals: 3, seed }), log = [];
    for (const e of r.field) { assert.equal(e.car.spec, VEHICLES[vehicle]); const go = e.car.update; e.car.update = (dt, i) => { assert.ok(i.throttle >= 0 && i.throttle <= 1 && i.brake >= 0 && i.brake <= 1 && Math.abs(i.steer) <= 1, 'no more than a pedal can do'); const m = e.car.motion, was = m.speed; go(dt, i); if (!e.car.impact) assert.ok(m.speed - was <= e.car.spec.handling.launch * dt * 1.4 + 0.05, `${vehicle} pushed from ${was} to ${m.speed}`); if (r.time < 0) assert.ok(m.speed < 0.5, 'nobody leaves early'); }; }
    while (!r.over && r.time < 200) r.update(1 / 60); assert.ok(r.over, `${vehicle} on ${seed}: not everyone arrived`); for (const e of r.field) log.push(e.end.toFixed(3)); assert.equal(r.order[0].end, Math.min(...r.field.map(e => e.end))); assert.ok(r.gap(r.order[3], r.order[0]) > 0); return log.join();
  };
  for (const [seed, vehicle] of [[3, 'halcyon'], [8, 'bus'], [14, 'scrambler']]) run(seed, vehicle); assert.equal(run(5, 'rally'), run(5, 'rally'));
});

test('race: in a collision neither car gains, and both feel it', async () => {
  const { bump } = await import('./ZenDrive/race/bump.js'), c = VEHICLES.lasley, C = VEHICLES.bus, a = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 30, speed: 30, yawRate: 0, drift: 0 }, b = { x: 0.3, y: 0, z: 6, yaw: 0, vx: 0, vz: 10, speed: 10, yawRate: 0, drift: 0 };
  const push = () => c.mass * a.vz + C.mass * b.vz, energy = () => c.mass * (a.vx ** 2 + a.vz ** 2) + C.mass * (b.vx ** 2 + b.vz ** 2), p = push(), e = energy(); assert.ok(bump(a, c, b, C) > 15); assert.ok(Math.abs(push() - p) < 1e-9); assert.ok(energy() < e); assert.ok(a.speed < 30 && b.speed > 10); assert.ok(b.speed - 10 < 30 - a.speed, 'the bus hardly notices');
});

test('race: each level is clearly quicker than the one before, in a fast car and in a slow one', async () => {
  const { createRace, roadFor } = await import('./ZenDrive/race/race.js'), { SKILL } = await import('./ZenDrive/race/driver.js');
  for (const vehicle of ['saba', 'lasley']) { let was = Infinity; for (const level of Object.keys(SKILL)) { let sum = 0; for (const seed of [2, 9]) { const { road, terrain } = world(seed, roadFor(VEHICLES[vehicle])), r = createRace({ road, terrain, vehicle, near: START_S + 150, length: 3000, rivals: 0, seed, skill: SKILL[level] }); while (!r.over && r.time < 300) r.update(1 / 60); assert.ok(r.over); sum += r.field[0].end; } assert.ok(sum < was - 1, `${vehicle}: ${level} takes ${sum.toFixed(1)}, the one before ${was.toFixed(1)}`); was = sum; } }
});

test('race: on the steep bend that used to throw cars into the air, they stay down, and a level or rising road bounces as it always did', async () => {
  const { createRace } = await import('./ZenDrive/race/race.js'), { SKILL } = await import('./ZenDrive/race/driver.js'), { stepMotion, createMotion } = await import('./ZenDrive/sim/arcade.js');
  const { road, terrain } = world(259, 'windy'), r = createRace({ road, terrain, vehicle: 'halcyon', near: START_S + 150, length: 6400, rivals: 0, seed: 259, skill: SKILL.fearless }), e = r.field[0]; let air = 0, longest = 0; while (!r.over && r.time < 300) { r.update(1 / 60); air = e.car.motion.grounded ? 0 : air + 1 / 60; longest = Math.max(longest, air); } assert.ok(longest < 0.2, `in the air for ${longest.toFixed(2)} s`); assert.equal(e.resets, 0);
  for (const rise of [0, 3, -5]) { const falls = rise < 0; const m = Object.assign(createMotion({ y: -0.2 }), { vz: 40, vy: -4 }); stepMotion(m, {}, { idleRPM: 800, redlineRPM: 7200 }, { height: 0, rise }, 1 / 120); if (falls) assert.ok(m.vy >= rise && m.vy < rise + 0.5, `thrown up at ${m.vy}`); else assert.ok(m.vy >= 0 && m.vy < 0.5); }
});

test('race: a link is read back as the same race, and nonsense becomes the usual one', async () => {
  const { toWord, fromWord, sane, PLAN } = await import('./ZenDrive/race/plan.js'), plan = { seed: 123456, length: 10000, rivals: 11, level: 'fearless', curves: 'normal' };
  assert.deepEqual(fromWord(toWord(plan, 'bus')), { plan, vehicle: 'bus' });
  assert.deepEqual(fromWord('123456-10-11-fearless-bus'), { plan: { ...plan, curves: PLAN.curves }, vehicle: 'bus' });
  assert.deepEqual(fromWord('x-7-5-mad-saba'), { plan: PLAN, vehicle: 'saba' });
  assert.equal(sane({}, 'tight').curves, 'tight'); assert.equal(sane({ curves: 'easy' }, 'tight').curves, 'easy');
  for (const bad of [null, '', '1-2-3-steady-rocket', '1-2-3-steady-constructor', '1-2-3-steady-easy-rocket']) assert.equal(fromWord(bad), null);
});

test('race: every road setting works with Saba V12, and camera snap cuts immediately even in the same mode', async () => {
  const { createRace } = await import('./ZenDrive/race/race.js'), { createCameraRig } = await import('./ZenDrive/gfx/cameraRig.js'), THREE = await import('three');
  for (const curves of ['easy', 'normal', 'windy', 'tight']) {
    const { road, terrain } = world(11, curves), r = createRace({ road, terrain, vehicle: 'saba', near: START_S + 150, length: 2000, rivals: 1, seed: 11 });
    while (!r.over && r.time < 200) r.update(1 / 60); assert.ok(r.over, `saba on ${curves} finished`);
  }
  const cam = new THREE.PerspectiveCamera(50, 1.6, 0.25, 1000), rig = createCameraRig(cam, () => 0);
  rig.anchor = new THREE.Vector3(); rig.to('chase', 2.4); assert.equal(rig.blend, 0);
  rig.to('chase', 0); assert.equal(rig.blend, 1, 'instant snap in the same mode finishes the blend');
  rig.to('menu', 0); rig.to('cockpit', 0); assert.equal(rig.mode, 'cockpit'); assert.equal(rig.blend, 1);
});

test('race: turned round beside the rail, they come about instead of driving the wrong way along it', async () => {
  const { createRace, roadFor } = await import('./ZenDrive/race/race.js');
  for (const vehicle of ['halcyon', 'tiara', 'bus', 'saba']) for (const side of [0, 2.5, 4]) for (const lean of [-0.25, 0.25]) {
    const { road, terrain } = world(662, roadFor(VEHICLES[vehicle])), r = createRace({ road, terrain, vehicle, near: START_S + 150, length: 2000, rivals: 0, seed: 662 }); while (r.time < 0) r.update(1 / 60);
    const c = r.field[0].car; c.place(r.start + 30, side); c.motion.yaw = c.surface.heading + Math.PI + lean; let t = 0; while (t < 15 && !(Math.cos(c.motion.yaw - c.surface.heading) > 0.8 && c.motion.speed > 5)) { r.update(1 / 60); t += 1 / 60; } assert.ok(t < 15, `${vehicle} at ${side}, ${lean}: still the wrong way after 15 s`);
  }
});

test('race: two vehicles that ended up inside each other come apart within a second, at any angle', async () => {
  const { bump } = await import('./ZenDrive/race/bump.js');
  for (const id of VEHICLE_IDS) for (let angle = -60; angle <= 60; angle += 5) for (const x of [0.1, 0.4, 0.7, 1]) for (const z of [-3, -1, 0, 1, 3]) {
    const c = VEHICLES[id], a = { x, z, y: 0, yaw: angle * Math.PI / 180, vx: 0, vz: 5, speed: 5, yawRate: 0, drift: 0 }, b = { ...a, x: 0, z: 0, yaw: 0 }; let steps = 0;
    for (; steps < 120; steps++) { const was = a.x - b.x, wasZ = a.z - b.z; bump(a, c, b, c); if (Math.abs(a.x - b.x - was) + Math.abs(a.z - b.z - wasZ) < 1e-6) break; for (const m of [a, b]) { m.x += m.vx / 120; m.z += m.vz / 120; } } assert.ok(steps < 120, `${id} at ${angle} degrees, ${x} / ${z}`);
  }
});

test('tilting steers only for someone who drives by touch, not behind a keyboard or gamepad', async () => {
  const was = ['addEventListener', 'removeEventListener', 'matchMedia', 'window', 'screen', 'navigator'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]), put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }), heard = {};
  try {
    put('addEventListener', (k, f) => { heard[k] = f; }); put('removeEventListener', () => {}); put('matchMedia', () => ({ matches: false })); put('window', { DeviceOrientationEvent: function () {} }); put('screen', { orientation: { angle: 0 } }); put('navigator', { getGamepads: () => [], userAgent: '' });
    const { createInput } = await import('./ZenDrive/input.js'), input = createInput(), started = input.tilt.start(); heard.deviceorientation({ beta: 0, gamma: 0 }); for (let i = 0; i < 30; i++) heard.deviceorientation({ beta: 0, gamma: -20 }); assert.equal(await started, 'on'); assert.ok(Math.abs(input.tilt.steer) > 0.3);
    input.update(1 / 60); assert.equal(input.state.steer, 0); input.useTouch(); input.update(1 / 60); assert.equal(input.state.steer, input.tilt.steer); input.dispose();
  } finally { for (const [k, d] of was) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});
