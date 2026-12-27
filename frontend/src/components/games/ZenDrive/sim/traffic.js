// Other people on the road. They keep right, leave gaps, slow for bends, brake
// for whoever is ahead, and get out of trouble the way people do. Positions are
// kept along the road, so nobody ever needs to search the world for it.
import { clamp, damp, lerp, mulberry32, smoothstep } from './noise.js';
import { laneAt } from './road.js';

export const MODELS = { // length, half width, mass (t), preferred speed km/h, share of the road
  wagon: [4.15, 0.82, 1.1, 82, 1.1], pickup: [4.9, 0.9, 1.7, 84, 1.2], saloon: [4.95, 0.91, 1.6, 86, 1.2], boxtruck: [6.1, 1.2, 5.5, 70, 0.75], suv: [4.35, 0.93, 1.5, 92, 1.2],
  modern: [4.5, 0.88, 1.4, 96, 1.2], offroader: [4.0, 0.82, 1.5, 76, 0.8], panelvan: [4.1, 0.86, 1.3, 76, 0.8], mini: [3.1, 0.73, 0.7, 80, 0.9],
};
export const DENSITY = { none: 0, light: 9, normal: 17, busy: 28 };
const TYPES = Object.keys(MODELS), AHEAD = 900, BEHIND = 260;

/** Between `from` and `to` along the road; `quiet`: nobody new comes by themselves; `share`: of the usual number. */
export function createTraffic({ road, seed = 1, level = 'normal', from = 40, to = Infinity }) {
  let random = mulberry32(seed ^ 0x3c6ef372); const cars = [], f = {}, g = {}, state = { cars, honk: null, nearMiss: null, level, from, to, quiet: false, share: 1, merging: null }; let nextId = 1 + seed % 997 * 1000, warm = false;
  const pick = () => { let r = random() * TYPES.reduce((s, t) => s + MODELS[t][4], 0); for (const t of TYPES) if ((r -= MODELS[t][4]) <= 0) return t; return TYPES[0]; };
  // Six lanes carry three cars side by side. Everybody keeps the lane of their number; well before the road narrows they are
  // one line again.
  const wide = s => road.regions?.wide(s) ?? 0, split = (s, dir) => wide(s) > 0.97 && wide(s + dir * 210) > 0.97, laneOf = c => c.id % 3;
  const clearAt = (s, dir) => cars.every(c => c.dir !== dir || Math.abs(c.s - s) > 32 || (laneOf(c) !== nextId % 3 && split(s, dir)));

  function spawn(s, dir) {
    const type = pick(), [length, half, mass, pace] = MODELS[type], cruise = pace / 3.6 * (0.88 + random() * 0.24), lane = dir * laneAt(nextId % 3, wide(s));
    cars.push({ id: nextId++, type, length, half, mass, dir, s, d: lane, cruise, v: cruise * 0.95, tint: random(), braking: 0, lights: 0, spin: random() * 6, wobble: random() * 6, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, push: 0, pushV: 0, turn: 0, turnV: 0, stunned: 0, hold: null, base: lane, baseV: 0, wary: 0, urge: 0, aim: 0, acc: 0, nose: 0, passed: false, honked: 0, hazard: 0 });
  }
  /** Fill or top up around arc length s, always out of the player's sight unless `anywhere`. Nobody arrives faster than they
   *  have room to stop. */
  function populate(s, v, anywhere) {
    if (state.quiet) return; const want = Math.round((DENSITY[state.level] ?? 0) * state.share * (1 + 0.6 * wide(s + 300))); for (let tries = 0; cars.length < want && tries < 10; tries++) { const dir = random() < 0.42 ? 1 : -1, at = anywhere ? s + 90 + random() * (AHEAD - 120) : dir > 0 && random() < smoothstep(22, 10, v) ? s - BEHIND + 20 : s + AHEAD - random() * 90; if (at > state.from && at < state.to && (state.share === 1 || Math.abs(at - s) > 170) && clearAt(at, dir)) { spawn(at, dir); const c = cars[cars.length - 1]; for (const o of cars) if (o !== c && o.dir === dir && (o.s - at) * dir > 0) c.v = Math.min(c.v, o.v + Math.sqrt(5 * Math.max(0, (o.s - at) * dir - 20))); } }
  }

  /** player: { s, lateral, v (along the road), x, z, yaw }. */
  function update(dt, player, dark = 0, wet = 0) {
    state.honk = state.nearMiss = null; for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i], off = c.s - player.s; if (off > AHEAD + 60 || off < -BEHIND - 30 || c.s < Math.min(state.from, 0) || (state.from > 40 && c.s < state.from) || c.s > state.to) cars.splice(i, 1); }
    while (cars.length > (DENSITY[state.level] ?? 0) * 1.6) cars.splice(cars.reduce((b, c, i) => Math.abs(c.s - player.s) > Math.abs(cars[b].s - player.s) ? i : b, 0), 1);
    populate(player.s, player.v, !warm); warm = true;
    for (const c of cars) {
      // Speed for the bend ahead, then for whoever is in the way.
      road.at(c.s, f); road.at(c.s + c.dir * (12 + c.v * 1.4), g); const bend = Math.max(Math.abs(f.curvature), Math.abs(g.curvature)); let want = Math.min(c.cruise * (1 - 0.16 * wet - 0.06 * dark) * (split(c.s, c.dir) ? 1.32 - 0.13 * laneOf(c) : 1), Math.sqrt(3.6 * (1 - 0.3 * wet) / Math.max(bend, 1e-4))), gap = 1e9, lead = 0;
      const alone = split(c.s, c.dir); for (const o of cars) if (o !== c && o.dir === c.dir && !(alone && laneOf(o) !== laneOf(c))) { const from = (o.s - c.s) * c.dir, ahead = from - (o.length + c.length) / 2; if (from > 0 && ahead < gap) { gap = ahead; lead = o.v; } }
      for (const o of state.merging?.(c) ?? []) { const from = (o.s - c.s) * c.dir, ahead = from - (o.length + c.length) / 2 - 1; if (from > 0 && ahead < gap) { gap = ahead; lead = o.v; } } // about to be in this lane
      const inLane = Math.abs(player.lateral - c.d) < c.half + 1.25, pAhead = (player.s - c.s) * c.dir - (4.4 + c.length) / 2; if (inLane && pAhead > -1 && pAhead < gap && pAhead < 160) { gap = pAhead; lead = player.v * c.dir; }
      if (c.hold !== null) { const line = (c.hold - c.s) * c.dir - c.length / 2; if (line > -1 && line < gap) { gap = line; lead = 0; } } // giving way
      // Intelligent-driver model: smooth following without shunts.
      const closing = c.v - lead, safe = 2.6 + c.v * 1.25 + Math.max(0, c.v * closing / (2 * Math.sqrt(1.7 * 3.2))); let a = 1.7 * (1 - (c.v / Math.max(want, 1)) ** 4 - (safe / Math.max(gap, 0.6)) ** 2); a = clamp(a, -8.5, 1.7); // the pedals take a moment: hard braking comes quickly, pulling away again does not
      if (c.stunned > 0) { c.stunned -= dt; a = -5; c.hazard = 1; } else { c.hazard = Math.max(0, c.hazard - dt * 0.12); c.acc += clamp(a - c.acc, -26 * dt, 3.2 * dt); if (a < c.acc) c.acc = damp(c.acc, a, 9, dt); a = c.acc; }
      c.v = Math.max(0, c.v + a * dt); c.braking = damp(c.braking, a < -0.9 ? 1 : 0, 12, dt); c.s += c.v * c.dir * dt; c.spin += c.v / 0.31 * dt;
      // Oncoming and the player is on their side: horn, lights, and squeeze to the verge.
      const threat = c.dir < 0 && pAhead > 0 && pAhead < 30 + (player.v + c.v) * 1.5 && player.lateral < 0.4 && player.v > 4, crowd = c.dir > 0 && Math.abs(player.s - c.s) < 6 && Math.abs(player.lateral - c.d) < c.half + 1.6; c.honked = Math.max(0, c.honked - dt);
      if (threat && !c.honked && random() < dt * 5) { c.honked = 5; state.honk = { car: c, long: true }; } 
      // Moving over and back is steering, so it has to start and end gently. `wary` keeps the driver over for a moment
      // after the danger has passed; `urge` is how far over they mean to be; the car then swings there like a real one.
      c.wary = threat || crowd ? 0.7 : Math.max(0, c.wary - dt); const over = threat ? -0.95 * smoothstep(70, 25, pAhead) : crowd ? Math.sign(c.d - player.lateral) * 0.5 : c.wary ? c.aim : 0; c.aim = over;
      c.urge = damp(c.urge, over, Math.abs(over) > Math.abs(c.urge) ? 4.5 : 1.5, dt); const lane = c.dir * laneAt(laneOf(c), wide(c.s)) + c.urge + 0.10 * Math.sin(c.wobble + c.s * 0.012), pace = Math.min(1, c.v / 6), quick = lerp(1.7, 3.4, smoothstep(0.1, 0.7, Math.abs(c.urge)) * (threat ? 1 : 0)) * pace;
      c.push += c.pushV * dt; c.pushV *= Math.exp(-2.6 * dt); c.turn += c.turnV * dt; c.turnV *= Math.exp(-2.8 * dt); if (c.stunned <= 0) { c.recover = Math.min(1, (c.recover ?? 1) + dt * 0.8); c.push = damp(c.push, 0, 0.9 * c.recover, dt); c.turn = damp(c.turn, 0, 1.5 * c.recover, dt); } else c.recover = 0;
      const pull = (lane - c.base) * quick * quick - 2 * quick * c.baseV; c.baseV += pull * dt; if (c.v < 0.05) c.baseV = 0; c.base += c.baseV * dt; c.d = c.base + c.push;
      // Pose on the road surface. A car that stops while moving over stays at that angle.
      road.at(Math.max(0, c.s), f); const cos = Math.cos(f.heading), sin = Math.sin(f.heading); c.x = f.x - cos * c.d; c.z = f.z + sin * c.d; c.y = f.y + f.bank * clamp(c.d, -12.4, 12.4); if (c.v > 0.6) c.nose = damp(c.nose, clamp(c.baseV / Math.max(c.v, 5), -0.16, 0.16), 8, dt); const steer = c.nose; c.yaw = f.heading + (c.dir < 0 ? Math.PI : 0) - steer * c.dir + c.turn; c.pitch = damp(c.pitch, Math.atan(-f.grade * c.dir) + clamp(-a, -3, 6) * 0.004, 7, dt); c.roll = damp(c.roll, -f.bank * c.dir + clamp(c.v * c.v * f.curvature * c.dir + pull * c.dir, -5, 5) * -0.007, 6, dt);
      const beside = Math.abs(c.s - player.s) < 2.5, room = Math.abs(player.lateral - c.d) - c.half - 1.05; if (beside && !c.passed) { c.passed = true; if (room < 1.0 && room > -0.1 && Math.abs(player.v - c.v * c.dir) > 14) state.nearMiss = { car: c, room }; } if (Math.abs(c.s - player.s) > 30) c.passed = false;
    }
    return state;
  }

  /** Solid contact between the player's motion and any car. Returns impact speed (m/s) or 0. */
  function collide(m, halfWidth = 1.05, reach = 1.35, mass = 1.45) {
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw); let worst = 0; state.hitSide = 1;
    for (const c of cars) { if (Math.abs(c.x - m.x) + Math.abs(c.z - m.z) > 12) continue; const cx = Math.sin(c.yaw), cz = Math.cos(c.yaw), cr = c.length / 2 - c.half; let best = null;
      // Two capsules: closest points between the cars' centre lines.
      for (const a of [-reach, -reach / 3, reach / 3, reach]) { const px = m.x + fx * a, pz = m.z + fz * a, t = clamp((px - c.x) * cx + (pz - c.z) * cz, -cr, cr), dx = px - c.x - cx * t, dz = pz - c.z - cz * t, d = Math.hypot(dx, dz) || 0.001, over = halfWidth * 0.95 + c.half - d; if (over > 0 && (!best || over > best.over)) best = { over, nx: dx / d, nz: dz / d, a, t }; }
      if (!best) continue; const { over, nx, nz } = best, vx = cx * c.v, vz = cz * c.v, into = -((m.vx - vx) * nx + (m.vz - vz) * nz), share = c.mass / (c.mass + mass); m.x += nx * over; m.z += nz * over;
      if (into > 0) { const j = into * 1.15; m.vx += nx * j * share; m.vz += nz * j * share; m.drift = 0; m.yawRate = clamp(m.yawRate + (fz * nx - fx * nz) * best.a * into * 0.05, -1.4, 1.4);
        road.at(c.s, f); const kick = j * (1 - share), along = -(nx * Math.sin(f.heading) + nz * Math.cos(f.heading)) * kick, across = (nx * Math.cos(f.heading) - nz * Math.sin(f.heading)) * kick; c.v = clamp(c.v + along * c.dir, 0, 60); c.pushV = clamp(c.pushV + across * 0.8, -6, 6); c.turnV = clamp(c.turnV - (cz * nx - cx * nz) * best.t * into * 0.06, -1.6, 1.6); c.stunned = Math.max(c.stunned, 1.2 + into * 0.12); if (into > worst) { worst = into; state.hitSide = nx * fz - nz * fx > 0 ? 1 : -1; } } }
    return worst;
  }
  return Object.assign(state, { update, collide,
    /** Empty a stretch of road before putting the player on it. */
    makeRoom(s, reach = 32) { for (let i = cars.length - 1; i >= 0; i--) if (Math.abs(cars[i].s - s) < reach) cars.splice(i, 1); },
    clear() { cars.length = 0; warm = false; },
    /** The same cars on another road, `by` metres further along it. */
    use(next, by = 0) { road = next; for (const c of cars) c.s += by; warm = true; },
    /** Put one car down, or take over one from elsewhere. */
    enter(s, dir) { if (clearAt(s, dir)) { spawn(s, dir); return cars[cars.length - 1]; } return null; }, clearAt,
    /** The same cars in the same places every time, for the performance test. */
    restart() { cars.length = 0; warm = false; nextId = 1 + seed % 997 * 1000; random = mulberry32(seed ^ 0x3c6ef372); } });
}
