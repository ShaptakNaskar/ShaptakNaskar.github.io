// The way through at a fork. Its tunnel has a real beginning and a real end, and between them a straight. While the car is
// there it drives in a shaft that never ends, either way, so the land outside can be taken down and the next put up for as
// long as that takes. Then the shaft is quietly exchanged for the real straight, from whose middle neither end can be seen:
// nothing changes on screen but the numbers underneath.
import { HALF_WIDTH } from './road.js';
import { FORK } from './regions.js';

export const SHAFT = { half: HALF_WIDTH + 0.75, high: 5.6, sight: FORK.half }; // metres: middle to wall, floor to crown, how far the lamps let you see

/** The endless shaft for the road that goes through, lined up with the middle of its real straight. */
export function createShaft(road, fork) {
  const mid = fork.s + FORK.straight + FORK.half, f = road.at(mid, {}), x0 = f.x, z0 = f.z, y0 = f.y;
  const at = (s, out = {}) => Object.assign(out, { s, x: x0, z: z0 + s - mid, y: y0, heading: 0, curvature: 0, baseline: x0, grade: 0, bank: 0 });
  const surface = (x, z, out = {}) => Object.assign(out, { lateral: x0 - x, s: mid + z - z0, height: y0, heading: 0, curvature: 0, offroad: false, gravel: 0, part: null, side: false, tunnel: true });
  return { fork, mid, z0, road: { at, sAtZ: z => mid + z - z0 }, terrain: { surface, height: () => y0, top: () => y0, hasRail: () => false, endless: true } };
}
/** Which way out the car wants: 1 through, -1 back to where it came from, 0 no idea yet. */
export const heading = m => (Math.abs(m.vz) < 0.8 ? 0 : Math.sign(m.vz));

/** Watches a car near tunnels and changes the road under it. Knows nothing of pictures: `loader(turns)` starts putting up the
 *  land for those turns and returns { ready(), stage: { road, terrain }, cancel() }; `leave()` says the old land can go. */
export function createPassage({ loader, leave = () => {}, arrive = () => {} }) {
  const p = { shaft: null, want: 0, job: null, time: 0, longest: 0, turns: [] };
  function begin(want) { p.job?.cancel?.(); p.want = want; p.job = loader([...p.turns, want > 0 ? 1 : 0], want); }
  /** stage: the road and land the car is on now. Returns the new stage in the frame the car has moved to it. */
  p.update = (dt, car, stage) => {
    const m = car.motion, q = car.surface;
    if (!p.shaft) {
      if (!q.tunnel) return null; const own = stage.road.tunnel(q.s), at = own ?? stage.terrain.spur(q.s)?.fork; if (!at) return null; const mid = at.s + FORK.straight + FORK.half;
      if (own ? !(q.s < mid - 1 && m.vz < 0) : !(q.s > mid + 1 && m.vz > 0)) return null;
      const through = own ? stage.road : stage.terrain.spur(q.s).road; p.turns = Array.from({ length: at.n }, (_, i) => stage.road.options.turns[i] ?? 0); p.shaft = createShaft(through, at); p.time = 0; car.use(p.shaft); leave(p.shaft); begin(own ? -1 : 1); return null;
    }
    p.time += dt; p.longest = Math.max(p.longest, p.time); const way = heading(m); if (way && way !== p.want) begin(way);
    if (!p.job.ready()) return null; const next = p.job.stage, dz = p.shaft.z0 - m.z, from = p.shaft; car.use(next, dz); p.shaft = p.job = null; arrive(next, dz, from); return next;
  };
  return p;
}
