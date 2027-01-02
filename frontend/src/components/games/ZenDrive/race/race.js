// One race from A to B: the grid, the lights, who is where, and the result. Everyone in it is a car from sim/car.js, the
// player included. Pure, so that thousands can be run without a picture.
import { createCar } from '../sim/car.js';
import { createDriver, SKILL } from './driver.js';
import { bump } from './bump.js';
import { surveyRoad } from './line.js';

export const HOLD = 3.4, ROW = 8.5, SIDE = 1.9, MARK = 10; // seconds on the grid; metres between rows, and either side; a time is noted every MARK metres
const clock = { lost: 3 };

/** Bends that this vehicle has to brake for. */
export const roadFor = spec => (spec.handling.topSpeed < 52 ? 'tight' : 'windy');

/** The straightest place for a grid in the first kilometre or so after `near`. */
export function gridAt(road, near) { const f = {}; let best = near, least = 1e9; for (let s = near; s < near + 900; s += 20) { let sum = 0; for (let k = -60; k <= 90; k += 10) { road.at(s + k, f); sum = Math.max(sum, Math.abs(f.curvature)) + Math.abs(f.curvature) * 0.05 + Math.abs(f.grade) * 0.002; } sum += road.regions.free(s) && road.regions.free(s + 60) ? 0 : 1; if (sum < least) { least = sum; best = s; } } return best; }

/** player: a car of the player's own, or null for a race among drivers only. wheel: who each of them is, by paint. */
export function createRace({ road, terrain, vehicle, near, length = 5000, rivals = 3, skill = SKILL.steady, skillOf = () => skill, seed = 1, player = null, names = [], solids = () => [], wetness = () => 0 }) {
  const start = gridAt(road, near), finish = start + length, field = []; let way = null, time = -HOLD, done = 0; const hit = {};
  const spot = i => ({ s: start - 6 - Math.floor(i / 2) * ROW - (i % 2) * ROW / 2, d: i % 2 ? SIDE : -SIDE });
  const total = rivals + 1, mine = total - 1; // the player starts last, so there is somebody to catch
  for (let i = 0; i < total; i++) {
    const at = spot(i), isPlayer = i === mine && !!player, entry = { i, name: isPlayer ? 'You' : names[i] ?? `Car ${i + 1}`, paint: null, player: isPlayer, s: at.s, d: at.d, v: 0, place: i + 1, end: null, marks: [], driver: null, hits: 0, resets: 0, why: '', top: 0 };
    entry.car = isPlayer ? player : createCar({ road, terrain, hasRail: terrain.hasRail, vehicle, solids: (x, z) => (Math.abs(entry.car.surface.lateral ?? 0) > 4.2 ? solids(x, z, entry.car.surface.s) : []), contact: (m, spec) => touch(entry, m, spec) });
    entry.half = entry.car.spec.halfWidth; entry.length = entry.car.spec.length; entry.car.transmission = isPlayer ? entry.car.transmission : 'automatic'; entry.car.place(at.s, at.d); way ??= surveyRoad(road, start - 80, finish + 700, entry.car.spec);
    entry.driver = createDriver({ car: entry.car, way, skill: skillOf(i), seed: seed * 31 + i * 977, lane: at.d }); field.push(entry);
  }
  const others = field.map(e => field.filter(o => o !== e));

  /** Called for every step of every car: has it met another? */
  function touch(entry, m, spec) { let worst = 0; for (const o of field) { if (o === entry || Math.abs(o.s - entry.s) > 40) continue; const into = bump(m, spec, o.car.motion, o.car.spec, hit); if (into > worst) { worst = into; touch.side = hit.side; } if (into > 1) { entry.hits++; o.car.impact = Math.max(o.car.impact, into); } } return worst; }

  function note(e, before) {
    const q = e.car.surface, m = e.car.motion, was = e.s; e.s = q.s ?? e.s; e.d = q.lateral ?? e.d; e.v = m.vx * Math.sin(q.heading) + m.vz * Math.cos(q.heading); e.top = Math.max(e.top, m.speed); if (time <= 0) return;
    for (let k = e.marks.length; start + k * MARK <= e.s; k++) e.marks.push(time); // for the gaps: when each was here
    if (e.end === null && e.s >= finish) { const step = e.s - was; e.end = time - (step > 0 ? (e.s - finish) / step : 0) * (time - before); done++; e.rank = done; }
  }
  const rest = e => finish + 240 + (total - e.rank) * (e.length + 5); // the first stops furthest on, or the others would have to get by
  function rank() { const order = [...field].sort((a, b) => (a.end ?? 1e9) - (b.end ?? 1e9) || b.s - a.s); order.forEach((e, i) => { e.place = i + 1; }); return order; }

  const race = {
    start, finish, length, field, way, skill, vehicle, touch, get time() { return time; }, get running() { return time >= 0; }, get over() { return done === field.length; }, mine: player ? field[mine] : null, order: rank(),
    /** What the player's own pedals do: nothing before the start, and a driver brings the car to rest after the finish. */
    controls(input, dt) { const e = race.mine; if (time < 0) return { ...input, throttle: 0, brake: 0, steer: 0, handbrake: true, hold: input.throttle }; return e.end === null ? input : e.driver.drive(dt, others[e.i], true, rest(e)); },
    /** Everyone but the player, whose own car is moved by the game. Call it after that. */
    update(dt) {
      const before = time; time += dt; const go = time >= 0;
      for (const e of field) { if (!e.player) { const c = e.car; c.wetness = wetness(); c.update(dt, e.driver.drive(dt, others[e.i], go, e.end === null ? null : rest(e))); rescue(e, dt); } note(e, before); }
      race.order = rank(); return race;
    },
    /** Seconds to another car: how long ago it was where this one is now. Null before either has started. */
    gap(e, o) { const [back, front] = e.s < o.s ? [e, o] : [o, e], k = Math.floor((back.s - start) / MARK), t = front.marks[k]; if (t === undefined || k < 0) return null; if (back.end !== null && front.end !== null) return Math.abs(back.end - front.end); return Math.max(0, time - t - ((back.s - start) / MARK - k) * ((front.marks[k + 1] ?? t) - t)); },
  };
  /** The player can press "back on the road". So can they, and it costs them the same: everything up to there, from a standstill. */
  function rescue(e) {
    const me = e.driver.me, why = time <= 0 ? '' : e.car.pose.y < -0.5 ? 'sea' : me.lost >= clock.lost ? 'stuck' : me.out > 6 ? 'astray' : Math.abs(e.car.surface.lateral ?? 0) > 45 ? 'far' : ''; if (!why) return;
    const s = e.s; if (field.some(o => o !== e && Math.abs(o.s - s) < 12 && Math.abs(o.d - SIDE) < 3)) return; // not on top of somebody
    e.car.place(s, SIDE); me.lost = me.stuck = me.back = me.slide = me.out = 0; me.off = SIDE - e.driver.path.at(s); e.resets++; e.why = why;
  }
  return race;
}
