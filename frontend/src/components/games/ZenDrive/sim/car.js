// The player's car as physics sees it: the handling model on the real surface,
// suspension for each corner, guard rails, and the numbers the view reads.
import { createMotion, stepMotion, shiftGear } from './arcade.js';
import { clamp, damp, smoothstep } from './noise.js';
import { lumps, soilAt } from './ground.js';
import { CITY_HALF, HALF_WIDTH } from './road.js';
import { VEHICLES } from './vehicles.js';
import { oldBox, wantsOldBox } from './boxTest.js';

export const TACH = { idleRPM: 800, redlineRPM: 7200 };
const RATE = 1 / 120;
export const RAIL_OFFSET = HALF_WIDTH + 1.25;

export function createCar({ road, terrain, hasRail, solids = () => [], contact = () => 0, vehicle = 'halcyon' }) {
  /** Another road and land under the same moving car, moved by dz along the world. Everything else about it carries on. */
  function use(next, dz = 0) { ({ road, terrain } = next); hasRail = terrain.hasRail; car.motion.z += dz; car.prev.z += dz; car.pose.z += dz; terrain.surface(car.motion.x, car.motion.z, surface); }
  const specOf = id => wantsOldBox() ? oldBox(id, VEHICLES[id]) : VEHICLES[id]; let CAR = specOf(vehicle);
  const surface = {}, probe = {};
  const wheels = [0, 1, 2, 3].map(() => ({ y: 0, spin: 0, travel: 0, soil: soilAt(0, 10, 0, false), bump: 0 })); // FL FR RL RR
  const car = {
    spec: CAR, motion: createMotion(), prev: { x: 0, y: 0, z: 0, yaw: 0 }, wheels,
    pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, groundPitch: 0, groundRoll: 0 },
    surface, transmission: 'automatic', wetness: 0, impact: 0, impactSide: 1, scrape: 0, landing: 0, braking: false, input: { throttle: 0, brake: 0, steer: 0, handbrake: false },
  };
  const poseNow = { pitch: 0, roll: 0, groundPitch: 0, groundRoll: 0, heave: 0, ground: 0, lift: 0, lean: 0, jolt: 0, joltPitch: 0, joltRoll: 0 }, posePrev = { ...poseNow };
  let gap = 0, accumulator = 0, pitch = 0, roll = 0, pitchV = 0, rollV = 0, heave = 0, heaveV = 0, groundPitch = 0, groundRoll = 0;

  let lean = 0, leanV = 0, jolt = 0, joltV = 0, joltPitch = 0, joltPitchV = 0, joltRoll = 0, joltRollV = 0, aloft = 0; const soil = { grip: 1, pull: 1, drag: 1, dust: 0 };
  function place(s, lateral = LANE_RIGHT, yawOffset = 0, on = road) {
    const f = on.at(s, {});
    const x = f.x - Math.cos(f.heading) * lateral, z = f.z + Math.sin(f.heading) * lateral;
    terrain.surface(x, z, surface);
    const distance = car.motion.distance;
    car.motion = createMotion({ x, z, y: surface.height + 0.05, yaw: f.heading + yawOffset });
    car.motion.distance = distance; car.motion.rpm = TACH.idleRPM;
    accumulator = 0; lean = leanV = 0; jolt = joltV = joltPitch = joltPitchV = joltRoll = joltRollV = aloft = 0; pitch = roll = pitchV = rollV = heave = heaveV = 0; groundPitch = groundRoll = 0;
    gap = 0; copyPrev(); settle(0.5); Object.assign(posePrev, poseNow); Object.assign(car.pose, poseNow, { x: car.motion.x, y: car.motion.y, z: car.motion.z, yaw: car.motion.yaw }); // drawn there at once, even while the world is frozen
  }
  const copyPrev = () => { const m = car.motion, p = car.prev; p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; };

  /** Parapets on both sides of the bridge. */
  function collideParapet(m) {
    if (!surface.tunnel && (!terrain.span || terrain.span(surface.s) < 0.02)) return; const heading = m.yaw - surface.heading, reach = Math.abs(Math.cos(heading)) * CAR.halfWidth + Math.abs(Math.sin(heading)) * CAR.length / 2, side = surface.lateral < 0 ? -1 : 1, over = Math.abs(surface.lateral) + reach - (HALF_WIDTH + 0.12); if (over <= 0) return;
    const rx = -Math.cos(surface.heading) * side, rz = Math.sin(surface.heading) * side, into = m.vx * rx + m.vz * rz; m.x -= rx * over; m.z -= rz * over; car.scrape = Math.max(car.scrape, clamp(m.speed / 25, 0, 1)); if (into <= 0) return;
    m.vx -= rx * into * 1.2; m.vz -= rz * into * 1.2; m.drift = 0; const slow = Math.exp(-RATE * 0.9 - into * 0.016); m.vx *= slow; m.vz *= slow; m.yawRate += (clamp(-heading * 5, -1.6, 1.6) - m.yawRate) * 0.10; car.impact = Math.max(car.impact, into); car.impactSide = side;
  }

  /** Low walls stop a car from either side: the sea wall in town, the stones on the pass. */
  function collideWall(m) {
    const d = surface.lateral, at = d > HALF_WIDTH && d < 22 && terrain.wallAt ? terrain.wallAt(surface.s) : 0; if (at) bar(m, d, at);
  }
  /** The six-lane road: a barrier on either side, and one down the middle. */
  function collideCity(m) {
    const w = surface.wide ?? 0, d = surface.lateral, side = d < 0 ? -1 : 1; if (surface.ramp) { bar(m, d, side * (HALF_WIDTH + 0.75)); return; } // the way out has one on either side
    if (d > 26 && d < 80 && w >= 1) { const edge = terrain.quay(surface.s); if (edge) bar(m, d, edge + 8.6); return; } // along the water
    if (w < 0.02 || Math.abs(d) > 30) return; if (terrain.barrier(surface.s, side)) bar(m, d, side * (HALF_WIDTH + (CITY_HALF - HALF_WIDTH) * w + 0.75 + (side > 0 ? surface.slip : 0))); if (w > 0.85) bar(m, d, 0);
  }
  /** A wall along the road, `at` metres to its side, with the car `d` metres to the side. */
  function bar(m, d, at) {
    const heading = m.yaw - surface.heading, reach = Math.abs(Math.cos(heading)) * CAR.halfWidth + Math.abs(Math.sin(heading)) * CAR.length / 2 + 0.28, side = d < at ? 1 : -1, over = reach - Math.abs(d - at); if (over <= 0) return;
    const rx = -Math.cos(surface.heading) * side, rz = Math.sin(surface.heading) * side, into = m.vx * rx + m.vz * rz, push = Math.min(over, 0.4); m.x -= rx * push; m.z -= rz * push; car.scrape = Math.max(car.scrape, clamp(m.speed / 25, 0, 1)); if (into <= 0) return;
    m.vx -= rx * into * 1.22; m.vz -= rz * into * 1.22; m.drift = 0; const slow = Math.exp(-RATE * 0.9 - into * 0.016); m.vx *= slow; m.vz *= slow; m.yawRate += (clamp(-Math.atan2(Math.sin(2 * heading), Math.cos(2 * heading)) * 2, -1.6, 1.6) - m.yawRate) * 0.08; car.impact = Math.max(car.impact, into); car.impactSide = side;
  }

  function collideRail(m) {
    // A guard rail is a soft wall: it takes the sideways speed and some paint.
    if (surface.lateral < 0 || !hasRail(surface.s)) return;
    const heading = m.yaw - surface.heading;
    const reach = Math.abs(Math.cos(heading)) * CAR.halfWidth + Math.abs(Math.sin(heading)) * CAR.length / 2;
    const over = surface.lateral + reach - RAIL_OFFSET;
    if (over <= 0 || surface.lateral > RAIL_OFFSET + 1) return;
    const rx = -Math.cos(surface.heading), rz = Math.sin(surface.heading);
    const into = m.vx * rx + m.vz * rz;
    m.x -= rx * over; m.z -= rz * over;
    if (into > 0) {
      m.vx -= rx * into * 1.25; m.vz -= rz * into * 1.25;
      m.drift = 0; const slow = Math.exp(-RATE * 0.9 - into * 0.016); m.vx *= slow; m.vz *= slow;
      m.yawRate += (clamp(-heading * 5, -1.6, 1.6) - m.yawRate) * 0.10; // straighten along the rail
      car.impact = Math.max(car.impact, into); car.impactSide = 1;
    }
    car.scrape = Math.max(car.scrape, clamp(m.speed / 25, 0, 1));
  }

  const rail = {};
  /** The railings of a pier or causeway, met by the nose, the middle or the tail. */
  function collideRailings(m) {
    if (!surface.part || !terrain.pier) return; const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    for (const k of [CAR.reach, 0, -CAR.reach]) {
      if (!terrain.pier.railing(m.x + fx * k, m.z + fz * k, CAR.halfWidth * 0.95, rail)) continue; m.x += rail.x * rail.over; m.z += rail.z * rail.over; const into = -(m.vx * rail.x + m.vz * rail.z); car.scrape = Math.max(car.scrape, clamp(m.speed / 25, 0, 1)); if (into <= 0) continue;
      m.vx += rail.x * into * 1.2; m.vz += rail.z * into * 1.2; const slow = Math.exp(-into * 0.016); m.vx *= slow; m.vz *= slow; m.drift = 0; m.yawRate = clamp(m.yawRate + (fz * rail.x - fx * rail.z) * k * into * 0.08, -1.4, 1.4); if (into > 0.5) { car.impact = Math.max(car.impact, into); car.impactSide = rail.x * fz - rail.z * fx > 0 ? 1 : -1; }
    }
  }

  /** Trees, poles and boulders are upright cylinders; the car is three circles. */
  function collideSolids(m) {
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    for (const o of solids(m.x, m.z)) {
      const along = clamp((o.x - m.x) * fx + (o.z - m.z) * fz, -CAR.reach, CAR.reach + 0.1), cx = m.x + fx * along, cz = m.z + fz * along;
      const dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz) || 0.001, over = o.r + CAR.halfWidth * 0.905 - d; if (over <= 0) continue;
      const nx = dx / d, nz = dz / d, into = -(m.vx * nx + m.vz * nz); m.x += nx * over; m.z += nz * over;
      if (into > 0) { m.drift = 0; m.vx += nx * into * 1.18; m.vz += nz * into * 1.18; m.yawRate = clamp(m.yawRate + (fz * nx - fx * nz) * along * into * 0.10, -1.6, 1.6); car.impact = Math.max(car.impact, into); car.impactSide = nx * fz - nz * fx > 0 ? 1 : -1; }
    }
  }

  function step(input) {
    const m = car.motion;
    copyPrev(); Object.assign(posePrev, poseNow);
    terrain.surface(m.x, m.z, surface);
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    terrain.surface(m.x + fx * 1.4, m.z + fz * 1.4, probe); const ahead = probe.height;
    terrain.surface(m.x - fx * 1.4, m.z - fz * 1.4, probe); const behind = probe.height;
    surface.grade = clamp((ahead - behind) / 2.8, -0.8, 0.8);
    surface.rise = surface.grade * (m.vx * fx + m.vz * fz);
    surface.slide = car.wetness * 0.06 * (1 - (CAR.wetproof ?? 0));
    feel(); const falling = m.vy; if (!m.grounded) aloft += RATE;
    stepMotion(m, input, TACH, surface, RATE, car.transmission, CAR.handling, CAR.dirt);
    if (m.grounded && aloft) { // back on the ground: the body keeps going down, and the heavier it is the further
      const sink = surface.rise - falling; if (aloft > 0.1 && sink > 0.8) { const hit = Math.min(7, sink); joltV -= hit * 0.16 * (0.7 + 0.3 * CAR.mass); joltPitchV += hit * 0.05; car.landing = Math.max(car.landing, hit); } aloft = 0; }
    collideRail(m); collideWall(m); collideCity(m); collideParapet(m); collideRailings(m); collideSolids(m);
    const hit = contact(m, CAR); if (hit > 0.3) { car.impact = Math.max(car.impact, hit); car.impactSide = contact.side ?? 1; }
    settle(RATE);
  }

  /** Add up what the four tyres stand on, for the handling model. */
  function feel() {
    let off = 0; soil.grip = soil.pull = soil.drag = soil.dust = 0; for (const w of wheels) { const q = w.soil; off += q.off; for (const k in soil) soil[k] += q[k] * q.off; }
    if (off > 0) for (const k in soil) soil[k] /= off; else { soil.grip = soil.pull = soil.drag = 1; soil.dust = 0; }
    surface.dirt = off / 4; surface.soil = soil; surface.tug = (wheels[0].soil.off + wheels[2].soil.off - wheels[1].soil.off - wheels[3].soil.off) / 2; surface.cross = off > 0 ? groundRoll : 0;
  }

  /** Body attitude: ground plane plus sprung pitch, roll and heave. */
  function settle(dt) {
    const m = car.motion, s = Math.sin(m.yaw), c = Math.cos(m.yaw);
    const h = [];
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? CAR.front : -CAR.rear, left = i % 2 ? -CAR.halfTrack : CAR.halfTrack;
      terrain.surface(m.x + s * along + c * left, m.z + c * along - s * left, probe);
      h.push(probe.height);
      const w = wheels[i]; soilAt(probe.lateral ?? 0, probe.height, car.wetness, !!probe.gravel, w.soil, probe.offroad === false && Math.abs(probe.lateral ?? 0) > HALF_WIDTH + 0.5);
      w.bump = w.soil.lumps > 0 ? w.soil.lumps * w.soil.bump * lumps(m.x + s * along + c * left, m.z + c * along - s * left) * smoothstep(0.3, 5, m.speed) : 0;
      w.spin += (m.vx * s + m.vz * c) / CAR.wheelRadius * dt * (car.input.handbrake && i > 1 ? 0 : 1) + (i > 1 && m.drift ? m.throttle * 26 * dt : 0);
    }
    const k = 1 - Math.exp(-dt * 16);
    groundPitch += (Math.atan2((h[2] + h[3]) - (h[0] + h[1]), 2 * (CAR.front + CAR.rear)) - groundPitch) * k;
    groundRoll += (Math.atan2((h[0] + h[2]) - (h[1] + h[3]), 4 * CAR.halfTrack) - groundRoll) * k;
    // Sprung mass: a critically-ish damped spring chasing load transfer.
    const n = Math.max(1, Math.round(dt / RATE));
    for (let i = 0; i < Math.min(n, 60); i++) {
      const q = RATE, load = clamp(m.load / 9.81, -1.5, 1.2), lat = clamp(m.lateralAcceleration / 9.81, -2.2, 2.2);
      pitchV += ((-load * 0.036 - pitch) * 95 - pitchV * 13.5) * q; pitch += pitchV * q;
      rollV += ((lat * 0.040 - roll) * 95 - rollV * 13.5) * q; roll += rollV * q;
      // What loose ground does to the body, kept apart from the calm motion above because the camera follows only that.
      // Heavy cars wallow slowly, light ones skip.
      const b = wheels, K = 150 / (0.55 + 0.45 * CAR.mass), C = 2 * (0.42 - 0.06 * Math.min(2, CAR.mass)) * Math.sqrt(K), loose = surface.dirt ?? 0, light = m.grounded ? clamp((0.098 - (surface.height + 0.12 - m.y)) * 0.5, -0.03, 0.045) * loose : 0.03;
      joltV += (((b[0].bump + b[1].bump + b[2].bump + b[3].bump) * 0.18 + light - jolt) * K - joltV * C) * q; jolt = clamp(jolt + joltV * q, -0.085, 0.085);
      joltPitchV += ((Math.atan2(b[2].bump + b[3].bump - b[0].bump - b[1].bump, 2 * (CAR.front + CAR.rear)) * 1.25 - load * 0.045 * loose - joltPitch) * K - joltPitchV * C) * q; joltPitch = clamp(joltPitch + joltPitchV * q, -0.09, 0.09);
      if (!CAR.bike) { joltRollV += ((Math.atan2(b[0].bump + b[2].bump - b[1].bump - b[3].bump, 4 * CAR.halfTrack) * 0.85 + lat * 0.055 * loose - joltRoll) * K - joltRollV * C) * q; joltRoll = clamp(joltRoll + joltRollV * q, -0.09, 0.09); }
      const bump = surface.offroad ? Math.sin(m.distance * 2.1) * Math.sin(m.distance * 0.83) * 0.009 * smoothstep(1, 12, m.speed) : 0;
      heaveV += ((bump - heave) * 190 - heaveV * 17) * q; heave += heaveV * q;
    }
    const p = poseNow;
    if (CAR.bike) { // leans until gravity balances the turn, a little less than it strictly should; rests on a boot when stopped
      const goal = m.speed < 1.1 && !m.reverse ? -0.055 : m.grounded ? Math.atan(m.lateralAcceleration * (m.drift ? 0.42 : 0.62) / 9.81) : lean; for (let i = 0; i < Math.min(n, 60); i++) { leanV += ((goal - lean) * 100 - leanV * 20) * RATE; lean += leanV * RATE; } groundRoll = 0;
    } else lean = leanV = 0;
    p.lean = lean; p.groundPitch = groundPitch; p.groundRoll = groundRoll; p.pitch = pitch; p.roll = roll; p.heave = heave; p.jolt = jolt; p.joltPitch = joltPitch; p.joltRoll = joltRoll;
    const base = (h[0] + h[1] + h[2] + h[3]) / 4;
    for (let i = 0; i < 4; i++) {
      const plane = base + (i < 2 ? -1 : 1) * Math.sin(groundPitch) * (i < 2 ? CAR.front : CAR.rear) + (i % 2 ? -1 : 1) * Math.sin(groundRoll) * CAR.halfTrack;
      wheels[i].travel = damp(wheels[i].travel, clamp(h[i] - plane, -0.07, 0.07) + clamp(wheels[i].bump, -0.06, 0.06), 30, dt);
    }
    // Daylight under the tyres, only once the car has really left the ground.
    const free = m.grounded ? 0 : Math.max(0, m.y - base - 0.05); gap = damp(gap, free, free > gap ? 40 : 18, dt);
    p.lift = gap; p.ground = base;
  }

  function update(dt, input) {
    car.input = input; car.impact = 0; car.scrape = 0; car.landing = 0;
    accumulator = Math.min(accumulator + dt, 0.1);
    while (accumulator >= RATE) { step(input); accumulator -= RATE; }
    const a = accumulator / RATE, m = car.motion, q = car.prev, p = car.pose;
    p.x = q.x + (m.x - q.x) * a; p.y = q.y + (m.y - q.y) * a; p.z = q.z + (m.z - q.z) * a;
    p.yaw = q.yaw + (m.yaw - q.yaw) * a;
    // Everything drawn is interpolated between physics steps, not just x and z.
    for (const key in poseNow) p[key] = posePrev[key] + (poseNow[key] - posePrev[key]) * a;
    car.braking = m.reverse ? input.throttle > 0.05 : input.brake > 0.05;
  }

  /** Swap to another vehicle where the car stands. */
  function setVehicle(id) { if (!VEHICLES[id]) return; CAR = car.spec = specOf(id); car.motion.gear = 1; car.motion.drift = 0; settle(0.5); Object.assign(posePrev, poseNow); }
  return Object.assign(car, { place, use, update, setVehicle, shift: d => shiftGear(car.motion, d, CAR.handling) });
}
const LANE_RIGHT = 1.95;
