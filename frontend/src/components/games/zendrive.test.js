import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoad, HALF_WIDTH, STEP } from './ZenDrive/sim/road.js';
import { createTerrain, START_S } from './ZenDrive/sim/terrain.js';
import { createCar, CAR } from './ZenDrive/sim/car.js';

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
        if (last !== null) assert.ok(Math.abs(d) > 9 || Math.abs(h - last) < 0.45, `step ${h - last} at s=${s} d=${d}`);
        last = h;
      }
    }
  }
});

test('there is sea on the right and high ground on the left', () => {
  const { road, terrain } = world(7); let sea = 0, high = 0, n = 0;
  for (let s = 1000; s < 14000; s += 200) {
    const f = road.at(s); n++;
    if (terrain.height(f.x - 420, f.z) < 0) sea++;
    if (terrain.height(f.x + 1400, f.z) > f.y + 40) high++;
  }
  assert.ok(sea / n > 0.95, `sea ${sea}/${n}`); assert.ok(high / n > 0.9, `high ${high}/${n}`);
});

// An endless flat car park (lateral 99: nowhere near a road, so no help from one), driven the way a keyboard drives: keys are on or off.
const pad = { road: { at: (s, o = {}) => Object.assign(o, { x: 0, z: s, y: 0, heading: 0, curvature: 0, grade: 0, bank: 0, s }) }, terrain: { height: () => 0, surface: (x, z, o = {}) => Object.assign(o, { height: 0, offroad: false, gravel: 0, lateral: 99, s: z, heading: 0, curvature: 0 }) }, hasRail: () => false };
function onPad(kmh) { const car = createCar(pad); car.place(0, 0); car.motion.vz = kmh / 3.6; car.motion.speed = kmh / 3.6; return car; }
const hold = (car, seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { car.update(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }); each?.(car.motion, i / 60); } };
const slideOf = m => Math.abs(m.slip) * 57.3;

test('the car is quick: launch, top speed and brakes', () => {
  const car = onPad(0); let hundred = 0; hold(car, 40, { throttle: 1 }, (m, t) => { if (!hundred && m.speed * 3.6 >= 100) hundred = t; });
  assert.ok(hundred > 2.3 && hundred < 3.5, `0-100 in ${hundred}`); assert.ok(Math.abs(car.motion.speed * 3.6 - 255) < 6, `top ${car.motion.speed * 3.6}`);
  const b = onPad(100), z = b.motion.z; hold(b, 5, { brake: 1 }, m => { if (m.speed < 0.3) b.done ??= m.z - z; }); assert.ok(b.done > 18 && b.done < 32, `100-0 in ${b.done}`);
});

test('steering answers at once at every speed, and lets go just as fast', () => {
  for (const kmh of [40, 80, 130, 180, 230]) for (const side of [1, -1]) {
    const car = onPad(kmh), rates = []; hold(car, 1.2, { throttle: 0.6, steer: side }, m => rates.push(-m.yawRate * side)); const steady = rates.at(-1), ninety = rates.findIndex(r => r > steady * 0.9) / 60;
    assert.ok(steady * car.motion.speed / 9.81 > 1.5, `only ${steady * car.motion.speed / 9.81} g at ${kmh}`); assert.ok(ninety < 0.25, `slow turn-in ${ninety} at ${kmh}`); assert.ok(slideOf(car.motion) < 8, 'grip driving must not slide');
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
  const { createHudModel } = await import('./ZenDrive/ui/hudModel.js');
  const make = (seed = 21) => { const w = world(seed); w.car.place(START_S + 600, 0); const h = createHudModel(), game = { car: w.car, road: w.road, terrain: w.terrain, cruise: 0, stats: { trip: 0 } }; const run = (seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { w.car.update(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }); h.update(1 / 60, game); each?.(); } }; return { ...w, h, game, run }; };
  const a = make(); let shifts = 0, red = 0, launch = 0; a.run(3.2, { throttle: 1 }, () => { if (a.h.shift > 0.9) shifts++; red = Math.max(red, a.h.red); launch = Math.max(launch, a.h.launch); });
  assert.ok(shifts >= 1, 'gear change'); assert.ok(red > 0.5, `redline ${red}`); assert.ok(launch > 0.6, `launch ${launch}`); a.run(0.5, { brake: 1 }); assert.ok(a.h.brake > 0.9, 'braking'); a.game.cruise = 20; a.run(0.5, { throttle: 0.5 }); assert.ok(a.h.cruise > 0.9 && a.h.brake < 0.05, 'cruise');
  a.h.hit(6, -1); assert.ok(a.h.impact > 0.5 && a.h.impactSide === -1); a.run(1, {}); assert.equal(a.h.impact, 0);
  const d = make(); let at = START_S + 600; while (Math.abs(d.road.at(at).curvature) < 1 / 230) at += 5; d.car.place(at, 0); const m = d.car.motion, side = -Math.sign(d.road.at(at + 20).curvature); m.vx = Math.sin(m.yaw) * 27; m.vz = Math.cos(m.yaw) * 27; m.speed = 27; d.run(0.25, { throttle: 1, steer: side, handbrake: true }); let peak = 0; d.run(1, { throttle: 1, steer: side * 0.3 }, () => { peak = Math.max(peak, Math.abs(d.h.angle)); });
  assert.ok(d.h.open > 0.9 && peak > 0.3 && Math.abs(d.h.angle - m.slip) < 0.06, 'live drift angle'); let exit = 0; d.run(1.6, { throttle: 1, steer: -side * 0.7 }, () => { exit = Math.max(exit, d.h.exit); }); assert.ok(exit > 0.9, 'clean exit pays off'); d.run(1.5, { throttle: 0.3 }); assert.ok(d.h.open < 0.05 && d.h.exit === 0, 'and settles');
  const o = make(); o.car.place(START_S + 900, -16); o.run(1, { throttle: 1 }); assert.ok(o.h.dirt > 0.9 && o.h.lateral < -8, 'off-road, on the correct side'); assert.ok(o.h.overlook > 0 && o.h.overlook < 4400, 'overlook distance');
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
