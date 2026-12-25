// Turns raw car data into the handful of eased values the HUD draws.
// Pure and frame-rate independent, so every moment can be tested without pixels.
import { TACH } from '../sim/car.js';
import { START_S } from '../sim/terrain.js';
import { clamp, damp, smoothstep } from '../sim/noise.js';

export const REACH = 340, STEPS = 28; // metres of road drawn, and samples along it
export const along = i => REACH * (i / STEPS) ** 1.6; // closer together near the car, where bends show most
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createHudModel() {
  const h = { speed: 0, rev: 0, red: 0, gear: 1, gears: 6, shift: 0, reverse: false, lean: 0, launch: 0, brake: 0, drift: 0, angle: 0, hold: 0, exit: 0, exitPower: 0, dirt: 0, impact: 0, impactSide: 1, cruise: 0, overlook: Infinity, others: [], brush: 0, brushSide: 1, lateral: 0, open: 0, trail: [], road: Array.from({ length: STEPS + 1 }, () => ({ x: 0, z: 0 })), milestone: 0, milestoneAge: 9 };
  let lastGear = 1, wasDrift = 0, driftFor = 0, frame = { heading: 0 }, f = {}, trailClock = 0, km = 0, first = true, cleanSpeed = 0;
  h.hit = (force, side) => { h.impact = Math.max(h.impact, clamp(force / 7, 0.6, 1)); h.impactSide = side; };
  h.near = side => { h.brush = 1; h.brushSide = side; };
  h.update = (dt, game, { mph = false } = {}) => {
    const m = game.car.motion, s = game.car.surface; h.metres = m.speed; h.travel = m.distance; h.speed = m.speed * (mph ? 2.23694 : 3.6); h.reverse = m.reverse;
    h.rev = damp(h.rev, clamp((m.rpm - TACH.idleRPM) / (TACH.redlineRPM - TACH.idleRPM), 0, 1), 26, dt); const hot = smoothstep(0.915, 0.95, m.rpm / TACH.redlineRPM); h.red = damp(h.red, hot, hot > h.red ? 60 : 9, dt); // quick to warn, slow to let go
    if (m.gear !== lastGear) { lastGear = m.gear; if (!first) h.shift = 1; } h.gear = m.gear; h.shift = Math.max(0, h.shift - dt * 2.2);
    h.launch = damp(h.launch, smoothstep(5.2, 9.5, m.longAcceleration) * (m.drift ? 0 : 1), 7, dt); h.lean = damp(h.lean, clamp(m.load / 11, -1, 1), 6, dt); h.brake = damp(h.brake, (m.reverse ? 0 : m.brake) * smoothstep(0.5, 3, m.speed), 18, dt);
    // Drift: real angle, how long it has been held, and the pay-off when it ends straight.
    h.drift = m.drift; h.angle = damp(h.angle, m.slip, 22, dt); h.open = damp(h.open, m.drift ? 1 : 0, m.drift ? 9 : 4.5, dt);
    if (m.drift) { driftFor += dt; cleanSpeed = m.speed; } else if (wasDrift) { if (driftFor > 0.6 && m.speed > cleanSpeed * 0.8 && h.impact < 0.1 && !s.offroad) { h.exit = 1; h.exitPower = clamp(driftFor / 2.2, 0.35, 1); } driftFor = 0; } wasDrift = m.drift;
    h.hold = damp(h.hold, m.drift ? clamp(driftFor / 2.2, 0, 1) : 0, m.drift ? 12 : 3, dt); h.exit = Math.max(0, h.exit - dt / 0.85);
    trailClock += dt; if (trailClock > 0.045) { trailClock = 0; h.trail.unshift({ a: h.angle, on: m.drift || Math.abs(m.slip) > 0.2 ? 1 : 0 }); if (h.trail.length > 22) h.trail.pop(); }
    h.dirt = damp(h.dirt, s.offroad && m.speed > 1 ? 1 : 0, 9, dt); h.impact = Math.max(0, h.impact - dt / 0.9); h.cruise = damp(h.cruise, game.cruise ? 1 : 0, 10, dt);
    // The road ahead, in the frame of the road under the car.
    const at = s.s ?? 0; game.road.at(at, f); const target = f.heading; frame.heading = first ? target : frame.heading + wrap(target - frame.heading) * (1 - Math.exp(-10 * dt)); const c = Math.cos(frame.heading), n = Math.sin(frame.heading), ox = f.x, oz = f.z;
    for (let i = 0; i <= STEPS; i++) { game.road.at(at + along(i), f); const dx = f.x - ox, dz = f.z - oz, p = h.road[i]; p.x = -(dx * c - dz * n); p.z = dx * n + dz * c; }
    h.lateral = damp(h.lateral, clamp(s.lateral ?? 0, -14, 14), 14, dt);
    h.brush = Math.max(0, h.brush - dt / 0.8); h.others.length = 0; for (const c of game.traffic?.cars ?? []) { const z = c.s - at; if (z > -16 && z < REACH * 0.8) h.others.push({ z, d: c.d, dir: c.dir, half: c.half, length: c.length, braking: c.braking }); }
    let k = Math.max(0, Math.floor((at - START_S) / 4200)); for (let i = 0; i < 4; i++, k++) { const v = game.terrain.viewpoint(k); if (v.s > at + 12) { h.overlook = v.s - at; break; } }
    const done = Math.floor(game.stats.trip / (mph ? 1609.34 : 1000) / 5) * 5; if (done > km) { h.milestone = done; h.milestoneAge = 0; } km = done; h.milestoneAge += dt; first = false;
    return h;
  };
  return h;
}
