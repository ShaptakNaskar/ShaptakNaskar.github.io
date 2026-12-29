// The player's car as physics sees it: the handling model on the real surface,
// suspension for each corner, guard rails, and the numbers the view reads.
import { createMotion, stepMotion, shiftGear } from './arcade.js';
import { clamp, damp, smoothstep } from './noise.js';
import { lumps, soilAt } from './ground.js';
import { HALF_WIDTH } from './road.js';
import { VEHICLES } from './vehicles.js';
import { holds, standOn } from './contact.js';
import { oldBox, wantsOldBox } from './boxTest.js';

export const TACH = { idleRPM: 800, redlineRPM: 7200 };
const RATE = 1 / 120;
export const RAIL_OFFSET = HALF_WIDTH + 1.25;

export function createCar({ road, terrain, hasRail, solids = () => [], contact = () => 0, vehicle = 'halcyon' }) {
  /** The ground for a car at height y. What is far overhead, such as the deck of a bridge, is not under its wheels. */
  function ground(x, z, out, y = car.motion.y) {
    terrain.surface(x, z, out); out.under = false; if (out.tunnel) return out; const high = terrain.span ? terrain.span(out.s) : 0; if (!out.part && high < 0.02) return out;
    const beside = !out.part && Math.abs(out.lateral) > HALF_WIDTH + 0.05; if (out.height - y <= 0.5 && !beside) return out; // on the deck
    const land = (terrain.drawn ?? terrain.height)(x, z); if (beside && out.height - y <= 0.5 && land > out.height - 0.5) return out; // the very end of a bridge, where land and deck meet
    out.height = land; out.offroad = true; out.part = null; out.gravel = 0; out.under = true;
    return out;
  }
  const heightAt = (x, z) => ground(x, z, probe).height, touch = { hit: 0, wall: 0, steep: 0, gx: 0, gz: 0 };
  /** Another road and land under the same moving car, moved by dz along the world. Everything else about it carries on. */
  function use(next, dz = 0) { ({ road, terrain } = next); hasRail = terrain.hasRail; car.motion.z += dz; car.prev.z += dz; car.pose.z += dz; terrain.surface(car.motion.x, car.motion.z, surface); }
  const specOf = id => wantsOldBox() ? oldBox(id, VEHICLES[id]) : VEHICLES[id]; let CAR = specOf(vehicle);
  const surface = {}, probe = {};
  const wheels = [0, 1, 2, 3].map(() => ({ y: 0, spin: 0, travel: 0, soil: soilAt(0, 10, 0, false), bump: 0 })); // FL FR RL RR
  const car = {
    grime: 0, spec: CAR, motion: createMotion(), prev: { x: 0, y: 0, z: 0, yaw: 0 }, wheels,
    pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, groundPitch: 0, groundRoll: 0, tumble: 0 },
    surface, transmission: 'automatic', wetness: 0, impact: 0, impactSide: 1, scrape: 0, landing: 0, braking: false, input: { throttle: 0, brake: 0, steer: 0, handbrake: false },
  };
  const poseNow = { pitch: 0, roll: 0, groundPitch: 0, groundRoll: 0, heave: 0, ground: 0, lift: 0, lean: 0, jolt: 0, joltPitch: 0, joltRoll: 0, tumble: 0 }, posePrev = { ...poseNow };
  let flew = 0, turnPitch = 0, turnRoll = 0, spin = 0, spinV = 0, onSteep = 0, calm = 0; // in the air the body keeps turning as it left the ground; spin: rolling over
  let gap = 0, accumulator = 0, pitch = 0, roll = 0, pitchV = 0, rollV = 0, heave = 0, heaveV = 0, groundPitch = 0, groundRoll = 0;

  let lean = 0, leanV = 0, jolt = 0, joltV = 0, joltPitch = 0, joltPitchV = 0, joltRoll = 0, joltRollV = 0, aloft = 0; const soil = { grip: 1, pull: 1, drag: 1, dust: 0 };
  function place(s, lateral = LANE_RIGHT, yawOffset = 0, on = road) {
    const f = on.at(s, {});
    const x = f.x - Math.cos(f.heading) * lateral, z = f.z + Math.sin(f.heading) * lateral;
    terrain.surface(x, z, surface);
    const distance = car.motion.distance;
    car.motion = createMotion({ x, z, y: surface.height + 0.05, yaw: f.heading + yawOffset });
    car.motion.distance = distance; car.motion.rpm = TACH.idleRPM;
    accumulator = 0; lean = leanV = 0; jolt = joltV = joltPitch = joltPitchV = joltRoll = joltRollV = aloft = 0; pitch = roll = pitchV = rollV = heave = heaveV = 0; groundPitch = groundRoll = flew = turnPitch = turnRoll = spin = spinV = onSteep = calm = 0; touch.steep = 0;
    gap = 0; copyPrev(); settle(0.5); Object.assign(posePrev, poseNow); Object.assign(car.pose, poseNow, { x: car.motion.x, y: car.motion.y, z: car.motion.z, yaw: car.motion.yaw }); // drawn there at once, even while the world is frozen
  }
  const copyPrev = () => { const m = car.motion, p = car.prev; p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; };

  /** One rule for rails, walls and parapets. It stands `at` metres to the side, is solid from both sides, and pushes a car back
   *  to the side it came from, never faster than the car moves. It has a height: one can fly over it, or pass below. */
  const sides = {}, deck = {}; let shoved = false;
  /** Whatever pushed it, the whole step is no longer than its speed allows. */
  function noSnap(m, before) { if (!shoved) return; shoved = false; const p = car.prev, gone = Math.hypot(m.x - p.x, m.z - p.z), most = Math.max(before, m.speed) * RATE + 0.004; if (gone > most) { m.x = p.x + (m.x - p.x) * most / gone; m.z = p.z + (m.z - p.z) * most / gone; } }
  function barrier(m, key, at, thick, base, high, bounce, turnTo, turnRate, most = 99) {
    const d = surface.lateral, heading = m.yaw - surface.heading, reach = Math.min(most, Math.abs(Math.cos(heading)) * CAR.halfWidth + Math.abs(Math.sin(heading)) * CAR.length / 2 + thick);
    if (m.y > base + high || m.y < base - 1.2) { sides[key] = undefined; return; }
    if (sides[key] === undefined || Math.abs(d - at) > reach + 0.05) sides[key] = d < at ? -1 : 1; const side = sides[key], over = reach - (d - at) * side; if (over <= 0) return;
    const rx = Math.cos(surface.heading) * side, rz = -Math.sin(surface.heading) * side, into = m.vx * rx + m.vz * rz, slide = m.vx * Math.sin(surface.heading) + m.vz * Math.cos(surface.heading), push = Math.min(over, Math.max(0.004, m.speed * RATE * 0.35)); // r: from the car into the barrier
    m.x -= rx * push; m.z -= rz * push; shoved = true; car.scrape = Math.max(car.scrape, clamp(m.speed / 25, 0, 1)); if (into <= 0) return;
    m.vx -= rx * into * bounce; m.vz -= rz * into * bounce; m.drift = 0; const slow = Math.exp(-RATE * 0.9 - into * 0.016); m.vx *= slow; m.vz *= slow;
    // Sliding along it turns the car along it, whichever way it faces; running straight into it does not.
    m.yawRate += (clamp(turnTo(heading), -1.6, 1.6) - m.yawRate) * turnRate * clamp((Math.abs(slide) - 2) / 8, 0, 1); car.impact = Math.max(car.impact, into); car.impactSide = d < at ? 1 : -1; // straighten along it
  }
  const alongEither = h => -Math.atan2(Math.sin(2 * h), Math.cos(2 * h)) * 2;

  // (The last number: a bus is longer than a bridge is wide, and must not be held by both sides at once.)
  /** Parapets on both sides of a bridge, and the walls of a tunnel, which have no outside. */
  function collideParapet(m) {
    if (surface.tunnel) { for (const e of [-1, 1]) { sides[e] = -e; barrier(m, e, e * (HALF_WIDTH + 0.12), 0, m.y, 1, 1.03, alongEither, 0.10, HALF_WIDTH - 0.3); } return; }
    if (surface.under || !terrain.span || terrain.span(surface.s) < 0.02 || Math.abs(surface.lateral) > HALF_WIDTH + 8) { sides[1] = sides[-1] = undefined; return; }
    const y = road.at(surface.s, deck).y; for (const e of [-1, 1]) barrier(m, e, e * (HALF_WIDTH + 0.12), 0, y, 1.1, 1.03, alongEither, 0.10, HALF_WIDTH - 0.3);
  }
  /** Low walls: the sea wall in town, the stones on the pass. */
  function collideWall(m) {
    const d = surface.lateral, at = d > HALF_WIDTH && d < 22 && terrain.wallAt ? terrain.wallAt(surface.s) : 0; if (!at) { sides.wall = undefined; return; }
    barrier(m, 'wall', at, 0.28, surface.height, 1.1, 1.03, alongEither, 0.08);
  }
  /** A guard rail is a soft wall: it takes the sideways speed and some paint. */
  function collideRail(m) {
    if (surface.lateral < 0 || surface.lateral > RAIL_OFFSET + 8 || !hasRail(surface.s)) { sides.rail = undefined; return; }
    barrier(m, 'rail', RAIL_OFFSET, 0, road.at(surface.s, deck).y, 0.95, 1.05, alongEither, 0.10);
  }

  const rail = {};
  /** The railings of a pier or causeway, met by the nose, the middle or the tail. */
  function collideRailings(m) {
    if (!surface.part || !terrain.pier) return; const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    for (const k of [CAR.reach, 0, -CAR.reach]) {
      if (!terrain.pier.railing(m.x + fx * k, m.z + fz * k, CAR.halfWidth * 0.95, rail)) continue; m.x += rail.x * rail.over; m.z += rail.z * rail.over; shoved = true; const into = -(m.vx * rail.x + m.vz * rail.z); car.scrape = Math.max(car.scrape, clamp(m.speed / 25, 0, 1)); if (into <= 0) continue;
      m.vx += rail.x * into * 1.04; m.vz += rail.z * into * 1.04; const slow = Math.exp(-into * 0.016); m.vx *= slow; m.vz *= slow; m.drift = 0; m.yawRate = clamp(m.yawRate + (fz * rail.x - fx * rail.z) * k * into * 0.08, -1.4, 1.4); if (into > 0.5) { car.impact = Math.max(car.impact, into); car.impactSide = rail.x * fz - rail.z * fx > 0 ? 1 : -1; }
    }
  }

  /** Trees, poles and boulders are upright cylinders; the car is three circles. */
  function collideSolids(m, before) {
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), v0 = m.vx * fx + m.vz * fz, go = (m.x - car.prev.x) * fx + (m.z - car.prev.z) * fz; // what the pedals alone would do, along the car
    for (const o of solids(m.x, m.z)) {
      const along = clamp((o.x - m.x) * fx + (o.z - m.z) * fz, -CAR.reach, CAR.reach + 0.1), cx = m.x + fx * along, cz = m.z + fz * along;
      const dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz) || 0.001, over = o.r + CAR.halfWidth * 0.905 - d; if (over <= 0) continue;
      const nx = dx / d, nz = dz / d, into = -(m.vx * nx + m.vz * nz); m.x += nx * over; m.z += nz * over; shoved = true;
      if (into > 0) { m.drift = 0; m.vx += nx * into * 1.04; m.vz += nz * into * 1.04; m.yawRate = clamp(m.yawRate + (fz * nx - fx * nz) * along * into * 0.10, -1.6, 1.6); car.impact = Math.max(car.impact, into); car.impactSide = nx * fz - nz * fx > 0 ? 1 : -1; }
    }
    // Where it ends up is decided by noSnap: no push is quicker than the car. So a long car that spins, or one between two
    // posts closer than it is wide, could still be left inside one. None of these ends deeper than it began: first the post
    // stops the turning; then only the way along the car is open, which is also the way out again; and if not even that, it stays.
    if (!shoved) return; const list = solids(m.x, m.z), { x, z, yaw } = car.prev, px = Math.sin(yaw), pz = Math.cos(yaw), deep = (X, Z, ax, az) => { let k = 0; for (const o of list) k = Math.max(k, inside(o, X, Z, ax, az)); return k; };
    const gone = Math.hypot(m.x - x, m.z - z), k = Math.min(1, (Math.max(before, m.speed) * RATE + 0.004) / (gone || 1)), X = x + (m.x - x) * k, Z = z + (m.z - z) * k, was = deep(x, z, px, pz), most = Math.max(0.03, was + 1e-4);
    if (deep(X, Z, fx, fz) <= most) return; m.yaw = yaw; m.drift = 0; if (deep(X, Z, px, pz) <= most) { m.yawRate *= -0.15; return; } m.yawRate = 0;
    if (deep(x + px * go, z + pz * go, px, pz) <= was + 1e-5) { m.x = x + px * go; m.z = z + pz * go; m.vx = px * v0; m.vz = pz * v0; m.speed = Math.abs(v0); } else { m.x = x; m.z = z; m.vx = m.vz = 0; m.speed = 0; }
  }
  const inside = (o, x, z, fx, fz) => { const k = clamp((o.x - x) * fx + (o.z - z) * fz, -CAR.reach, CAR.reach + 0.1); return o.r + CAR.halfWidth * 0.905 - Math.hypot(x + fx * k - o.x, z + fz * k - o.z); };

  /** On a slope the pedals and the wheel change the motion only as much as the tyres still hold. */
  function grasp(m, vx, vz, hold) {
    const dx = m.vx - vx, dz = m.vz - vz, d = Math.hypot(dx, dz), most = 26 * hold * RATE; if (d <= most) return; const k = most / d;
    m.vx = vx + dx * k; m.vz = vz + dz * k; m.x = car.prev.x + m.vx * RATE; m.z = car.prev.z + m.vz * RATE;
  }

  function step(input) {
    const m = car.motion;
    copyPrev(); Object.assign(posePrev, poseNow);
    ground(m.x, m.z, surface);
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    ground(m.x + fx * 1.4, m.z + fz * 1.4, probe); const ahead = probe.height;
    ground(m.x - fx * 1.4, m.z - fz * 1.4, probe); const behind = probe.height;
    const slope = (ahead - behind) / 2.8; surface.grade = clamp(slope, -0.8, 0.8);
    surface.rise = surface.grade * (m.vx * fx + m.vz * fz);
    surface.slide = car.wetness * 0.06 * (1 - (CAR.wetproof ?? 0));
    feel(); const falling = m.vy; if (!m.grounded) aloft += RATE;
    // Wild: any wheel off the tarmac, a real flight, or a road that is not where the car is. Everything else is as it always was.
    // It stays so for a moment after, so that the road takes a landing the way the ground does.
    calm = surface.dirt > 0 || aloft > 0.12 || Math.abs(slope) > 0.22 || surface.height - m.y > 0.35 || surface.under ? 0.6 : Math.max(0, calm - RATE); surface.wild = calm > 0; surface.hold = surface.wild ? holds(touch.steep, CAR.dirt) : 1;
    const vx = m.vx, vz = m.vz; stepMotion(m, tumble(m, input), TACH, surface, RATE, car.transmission, CAR.handling, CAR.dirt);
    if (surface.wild) { if (m.grounded && surface.hold < 1) grasp(m, vx, vz, surface.hold); standOn(m, car.prev, heightAt, CAR, m.speed < 0.6 && !input.throttle && !m.reverse, RATE, touch); if (touch.wall > 1.5) { m.drift = 0; car.impact = Math.max(car.impact, touch.wall); car.impactSide = touch.gx * fz - touch.gz * fx > 0 ? -1 : 1; } } else touch.steep = 0;
    if (m.grounded && aloft) { // back on the ground: the body keeps going down, and the heavier it is the further
      const sink = surface.wild ? touch.hit : surface.rise - falling; if (aloft > 0.1 && sink > 0.8) { const hit = Math.min(7, sink); joltV -= hit * 0.16 * (0.7 + 0.3 * CAR.mass); joltPitchV += hit * 0.05; car.landing = Math.max(car.landing, hit); } aloft = 0; }
    const before = m.speed; collideRail(m); collideWall(m); collideParapet(m); collideRailings(m); collideSolids(m, before); noSnap(m, before);
    const hit = contact(m, CAR); if (hit > 0.3) { car.impact = Math.max(car.impact, hit); car.impactSide = contact.side ?? 1; }
    settle(RATE);
  }

  const LIMP = { throttle: 0, brake: 0.12, steer: 0, handbrake: false };
  /** On a slope nothing can stand on, or thrown down hard on one, a car goes over. It rolls as fast as it slides, and comes to
   *  rest on its wheels where the ground lets it. Until then the pedals and the wheel do nothing. */
  function tumble(m, input) {
    if (CAR.bike) return input; const over = touch.gx * Math.cos(m.yaw) - touch.gz * Math.sin(m.yaw); onSteep = surface.wild && m.grounded && touch.steep > 1.05 && Math.abs(over) > 0.7 && m.speed > 3.5 ? onSteep + RATE : 0;
    if (!spinV && (onSteep > 0.25 || (touch.hit > 11 && Math.abs(over) > 0.45))) { spinV = Math.sign(over) * 1.5; m.drift = 0; } if (!spinV) return input;
    const way = Math.sign(spinV), rolling = touch.steep > 0.5 && m.speed > 3, want = way * clamp(m.speed / 1.25, 2.4, 9 / Math.sqrt(CAR.mass)); spinV += (want - spinV) * (1 - Math.exp(-RATE * 4)); const was = spin; spin += spinV * RATE;
    const turn = Math.PI * 2, a = Math.floor(was * way / turn), b = Math.floor(spin * way / turn); if (Math.floor((was * way + 2.2) / Math.PI) !== Math.floor((spin * way + 2.2) / Math.PI) && m.grounded) car.impact = Math.max(car.impact, 3); if (b > a && !rolling) { spin = 0; spinV = 0; joltV -= 0.4; } // a thump for each side it lands on
    return LIMP;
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
      ground(m.x + s * along + c * left, m.z + c * along - s * left, probe);
      h.push(probe.height);
      const w = wheels[i]; soilAt(probe.lateral ?? 0, probe.height, car.wetness, !!probe.gravel, w.soil, probe.offroad === false && Math.abs(probe.lateral ?? 0) > HALF_WIDTH + 0.5);
      w.bump = w.soil.lumps > 0 ? w.soil.lumps * w.soil.bump * lumps(m.x + s * along + c * left, m.z + c * along - s * left) * smoothstep(0.3, 5, m.speed) : 0;
      w.spin += (m.vx * s + m.vz * c) / CAR.wheelRadius * dt * (car.input.handbrake && i > 1 ? 0 : 1) + (i > 1 && m.drift ? m.throttle * 26 * dt : 0);
    }
    const nosePitch = groundPitch, noseRoll = groundRoll;
    if (aloft > (surface.wild && flew > 0 ? 0.01 : 0.1)) { flew = 0.6; groundPitch = clamp(groundPitch + turnPitch * dt, -0.9, 0.9); groundRoll = clamp(groundRoll + turnRoll * dt, -0.9, 0.9); } // nothing to stand on: it keeps the attitude, and the turning, it had
    else {
      const k = 1 - Math.exp(-dt * (flew > 0 ? 9 : 16)); flew = Math.max(0, flew - dt);
      groundPitch += (Math.atan2((h[2] + h[3]) - (h[0] + h[1]), 2 * (CAR.front + CAR.rear)) - groundPitch) * k;
      groundRoll += (Math.atan2((h[0] + h[2]) - (h[1] + h[3]), 4 * CAR.halfTrack) - groundRoll) * k;
      const q = 1 - Math.exp(-dt * 12); turnPitch += (clamp((groundPitch - nosePitch) / dt, -0.55, 0.55) - turnPitch) * q; turnRoll += (clamp((groundRoll - noseRoll) / dt, -0.4, 0.4) - turnRoll) * q;
    }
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
    p.lean = lean; p.groundPitch = groundPitch; p.groundRoll = groundRoll; p.pitch = pitch; p.roll = roll; p.heave = heave; p.jolt = jolt; p.joltPitch = joltPitch; p.joltRoll = joltRoll; p.tumble = spin;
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
