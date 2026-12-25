// The player's car as physics sees it: the handling model on the real surface,
// suspension for each corner, guard rails, and the numbers the view reads.
import { createMotion, stepMotion, shiftGear } from './arcade.js';
import { clamp, damp, smoothstep } from './noise.js';
import { HALF_WIDTH } from './road.js';
import { VEHICLES } from './vehicles.js';
import { oldBox, wantsOldBox } from './boxTest.js';

export const TACH = { idleRPM: 800, redlineRPM: 7200 };
const RATE = 1 / 120;
export const RAIL_OFFSET = HALF_WIDTH + 1.25;

export function createCar({ road, terrain, hasRail, solids = () => [], contact = () => 0, vehicle = 'halcyon' }) {
  const specOf = id => wantsOldBox() ? oldBox(id, VEHICLES[id]) : VEHICLES[id]; let CAR = specOf(vehicle);
  const surface = {}, probe = {};
  const wheels = [0, 1, 2, 3].map(() => ({ y: 0, spin: 0, travel: 0 })); // FL FR RL RR
  const car = {
    spec: CAR, motion: createMotion(), prev: { x: 0, y: 0, z: 0, yaw: 0 }, wheels,
    pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, groundPitch: 0, groundRoll: 0 },
    surface, transmission: 'automatic', wetness: 0, impact: 0, impactSide: 1, scrape: 0, braking: false, input: { throttle: 0, brake: 0, steer: 0, handbrake: false },
  };
  const poseNow = { pitch: 0, roll: 0, groundPitch: 0, groundRoll: 0, heave: 0, ground: 0, lift: 0, lean: 0 }, posePrev = { ...poseNow };
  let gap = 0, accumulator = 0, pitch = 0, roll = 0, pitchV = 0, rollV = 0, heave = 0, heaveV = 0, groundPitch = 0, groundRoll = 0;

  let lean = 0, leanV = 0;
  function place(s, lateral = LANE_RIGHT, yawOffset = 0) {
    const f = road.at(s);
    const x = f.x - Math.cos(f.heading) * lateral, z = f.z + Math.sin(f.heading) * lateral;
    terrain.surface(x, z, surface);
    const distance = car.motion.distance;
    car.motion = createMotion({ x, z, y: surface.height + 0.05, yaw: f.heading + yawOffset });
    car.motion.distance = distance; car.motion.rpm = TACH.idleRPM;
    accumulator = 0; lean = leanV = 0; pitch = roll = pitchV = rollV = heave = heaveV = 0; groundPitch = groundRoll = 0;
    gap = 0; copyPrev(); settle(0.5); Object.assign(posePrev, poseNow); Object.assign(car.pose, poseNow, { x: car.motion.x, y: car.motion.y, z: car.motion.z, yaw: car.motion.yaw }); // drawn there at once, even while the world is frozen
  }
  const copyPrev = () => { const m = car.motion, p = car.prev; p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; };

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
    stepMotion(m, input, TACH, surface, RATE, car.transmission, CAR.handling, CAR.dirt);
    collideRail(m); collideSolids(m);
    const hit = contact(m, CAR); if (hit > 0.3) { car.impact = Math.max(car.impact, hit); car.impactSide = contact.side ?? 1; }
    settle(RATE);
  }

  /** Body attitude: ground plane plus sprung pitch, roll and heave. */
  function settle(dt) {
    const m = car.motion, s = Math.sin(m.yaw), c = Math.cos(m.yaw);
    const h = [];
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? CAR.front : -CAR.rear, left = i % 2 ? -CAR.halfTrack : CAR.halfTrack;
      terrain.surface(m.x + s * along + c * left, m.z + c * along - s * left, probe);
      h.push(probe.height);
      const w = wheels[i];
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
      const bump = surface.offroad ? Math.sin(m.distance * 2.1) * Math.sin(m.distance * 0.83) * 0.009 * smoothstep(1, 12, m.speed) : 0;
      heaveV += ((bump - heave) * 190 - heaveV * 17) * q; heave += heaveV * q;
    }
    const p = poseNow;
    if (CAR.bike) { // leans until gravity balances the turn, a little less than it strictly should; rests on a boot when stopped
      const goal = m.speed < 1.1 && !m.reverse ? -0.055 : m.grounded ? Math.atan(m.lateralAcceleration * (m.drift ? 0.42 : 0.62) / 9.81) : lean; for (let i = 0; i < Math.min(n, 60); i++) { leanV += ((goal - lean) * 100 - leanV * 20) * RATE; lean += leanV * RATE; } groundRoll = 0;
    } else lean = leanV = 0;
    p.lean = lean; p.groundPitch = groundPitch; p.groundRoll = groundRoll; p.pitch = pitch; p.roll = roll; p.heave = heave;
    const base = (h[0] + h[1] + h[2] + h[3]) / 4;
    for (let i = 0; i < 4; i++) {
      const plane = base + (i < 2 ? -1 : 1) * Math.sin(groundPitch) * (i < 2 ? CAR.front : CAR.rear) + (i % 2 ? -1 : 1) * Math.sin(groundRoll) * CAR.halfTrack;
      wheels[i].travel = damp(wheels[i].travel, clamp(h[i] - plane, -0.07, 0.07), 30, dt);
    }
    // Daylight under the tyres, only once the car has really left the ground.
    const free = m.grounded ? 0 : Math.max(0, m.y - base - 0.05); gap = damp(gap, free, free > gap ? 40 : 18, dt);
    p.lift = gap; p.ground = base;
  }

  function update(dt, input) {
    car.input = input; car.impact = 0; car.scrape = 0;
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
  return Object.assign(car, { place, update, setVehicle, shift: d => shiftGear(car.motion, d, CAR.handling) });
}
const LANE_RIGHT = 1.95;
