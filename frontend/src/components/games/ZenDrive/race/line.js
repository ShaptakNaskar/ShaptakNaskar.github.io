// The way round: where on the road to be, and how fast one can be there. Worked out from the road and from the car's own
// numbers in sim/vehicles.js, so it holds for every road and every car. Pure: no graphics, no clock.
import { clamp, lerp, smoothstep } from '../sim/noise.js';
import { HALF_WIDTH } from '../sim/road.js';

const G = 9.81, STEP = 4, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** What the tyres hold at speed v, in m/s²: the same sum as in sim/arcade.js. */
export const holdAt = (H, v) => G * lerp(H.grip, H.gripFast, smoothstep(30, 68, v));
/** The fastest the car takes a bend of curvature k, using `share` of its grip. */
export function bendSpeed(H, k, share = 1) { const a = Math.abs(k); if (a < 1e-5) return H.topSpeed; let v = H.topSpeed; for (let i = 0; i < 12; i++) v = (v + Math.min(H.topSpeed, Math.sqrt(holdAt(H, v) * share / a))) / 2; return v; }

/** The straightest way through the bends between two places, `room` metres either side of the middle. */
export function findLine(road, from, to, room) {
  const n = Math.ceil((to - from) / STEP) + 1, X = new Float64Array(n), Z = new Float64Array(n), NX = new Float64Array(n), NZ = new Float64Array(n), D = new Float64Array(n), f = {};
  for (let i = 0; i < n; i++) { road.at(from + i * STEP, f); X[i] = f.x; Z[i] = f.z; NX[i] = -Math.cos(f.heading); NZ[i] = Math.sin(f.heading); }
  // Coarse first, so that one bend can already prepare for the next; each point then goes where the line through its neighbours bends least.
  for (const hop of [16, 8, 4, 2, 1]) {
    for (let turn = 0; turn < 50; turn++) for (let i = hop * 2; i < n - hop * 2; i += hop) {
      const p = k => [X[k] + NX[k] * D[k], Z[k] + NZ[k] * D[k]], a = p(i - 2 * hop), b = p(i - hop), c = p(i + hop), d = p(i + 2 * hop);
      D[i] = clamp(((4 * (b[0] + c[0]) - a[0] - d[0]) / 6 - X[i]) * NX[i] + ((4 * (b[1] + c[1]) - a[1] - d[1]) / 6 - Z[i]) * NZ[i], -room, room);
    }
    if (hop > 1) for (let i = 0; i < n; i++) { const a = Math.floor(i / hop) * hop, b = Math.min(n - 1, a + hop); if (i !== a && b % hop === 0) D[i] = lerp(D[a], D[b], (i - a) / hop); }
  }
  return D;
}

/** Headings, bends and speeds along a way `D` (null: the middle of the road) for a car with handling H. */
function measure(road, from, D, n) {
  const f = {}, X = new Float64Array(n), Z = new Float64Array(n), heading = new Float64Array(n), bend = new Float64Array(n), long = new Float64Array(n);
  for (let i = 0; i < n; i++) { road.at(from + i * STEP, f); const d = D ? D[i] : 0; X[i] = f.x - Math.cos(f.heading) * d; Z[i] = f.z + Math.sin(f.heading) * d; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); heading[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); long[i] = Math.hypot(X[b] - X[a], Z[b] - Z[a]) / (b - a); }
  for (let i = 1; i < n - 1; i++) bend[i] = wrap(heading[i + 1] - heading[i - 1]) / (2 * long[i]);
  return { heading, bend, long };
}
export function speeds(way, H, corner, brake) {
  const n = way.bend.length, v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = bendSpeed(H, way.bend[i], corner);
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * H.brake * brake * way.long[i])); return v;
}

/** Everything about the way that does not depend on who drives; one for all cars of a kind. */
export function surveyRoad(road, from, to, spec) {
  const room = HALF_WIDTH - spec.halfWidth - 0.4, best = findLine(road, from, to, room), n = best.length, line = measure(road, from, best, n), middle = measure(road, from, null, n);
  const read = (A, s) => { const q = clamp((s - from) / STEP, 0, n - 1.001), i = Math.floor(q); return A[i] + (A[i + 1] - A[i]) * (q - i); }, turn = (A, s) => { const q = clamp((s - from) / STEP, 0, n - 1.001), i = Math.floor(q); return A[i] + wrap(A[i + 1] - A[i]) * (q - i); };
  return { from, to, room, best, line, middle, at: s => read(best, s), heading: s => turn(line.heading, s), bend: s => read(line.bend, s), read };
}
