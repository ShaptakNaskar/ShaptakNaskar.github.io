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
export function findLine(road, from, to, wide) {
  const n = Math.ceil((to - from) / STEP) + 1, X = new Float64Array(n), Z = new Float64Array(n), NX = new Float64Array(n), NZ = new Float64Array(n), D = new Float64Array(n), f = {}, room = i => wide(from + i * STEP);
  for (let i = 0; i < n; i++) { road.at(from + i * STEP, f); X[i] = f.x; Z[i] = f.z; NX[i] = -Math.cos(f.heading); NZ[i] = Math.sin(f.heading); }
  // Coarse first, so that one bend can already prepare for the next; each point then goes where the line through its neighbours bends least.
  for (const hop of [16, 8, 4, 2, 1]) {
    for (let turn = 0; turn < 50; turn++) for (let i = hop * 2; i < n - hop * 2; i += hop) {
      const p = k => [X[k] + NX[k] * D[k], Z[k] + NZ[k] * D[k]], a = p(i - 2 * hop), b = p(i - hop), c = p(i + hop), d = p(i + 2 * hop);
      D[i] = clamp(((4 * (b[0] + c[0]) - a[0] - d[0]) / 6 - X[i]) * NX[i] + ((4 * (b[1] + c[1]) - a[1] - d[1]) / 6 - Z[i]) * NZ[i], -room(i), room(i));
    }
    if (hop > 1) for (let i = 0; i < n; i++) { const a = Math.floor(i / hop) * hop, b = Math.min(n - 1, a + hop); if (i !== a && b % hop === 0) D[i] = lerp(D[a], D[b], (i - a) / hop); }
  }
  return D;
}

/** Headings, bends and speeds along a way `D` (null: the middle of the road) for a car with handling H. */
function measure(road, from, D, n) {
  const f = {}, X = new Float64Array(n), Z = new Float64Array(n), heading = new Float64Array(n), bend = new Float64Array(n), long = new Float64Array(n), rise = new Float64Array(n), crest = new Float64Array(n).fill(1e3);
  for (let i = 0; i < n; i++) { road.at(from + i * STEP, f); const d = D ? D[i] : 0; X[i] = f.x - Math.cos(f.heading) * d; Z[i] = f.z + Math.sin(f.heading) * d; rise[i] = f.grade; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); heading[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); long[i] = Math.hypot(X[b] - X[a], Z[b] - Z[a]) / (b - a); }
  for (let i = 1; i < n - 1; i++) bend[i] = wrap(heading[i + 1] - heading[i - 1]) / (2 * long[i]);
  // Over a crest a fast car leaves the ground, and in the air nothing steers. Where a bend follows, it has to stay down.
  for (let i = 1; i < n - 1; i++) { const k = (rise[i - 1] - rise[i + 1]) / (2 * STEP); if (k < 4e-4) continue; let most = 0; for (let j = i - 2; j < i + 24; j++) most = Math.max(most, Math.abs(bend[clamp(j, 0, n - 1)])); if (most > 1 / 450) crest[i] = Math.sqrt(G * 0.92 / k); }
  return { heading, bend, long, crest };
}
export function speeds(way, H, corner, brake, care = () => 1) {
  const n = way.bend.length, v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(way.crest[i], bendSpeed(H, way.bend[i], corner * care(i)));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * H.brake * brake * way.long[i])); return v;
}

/** Everything about the way that does not depend on who drives; one for all cars of a kind. */
export function surveyRoad(road, from, to, spec) {
  const most = HALF_WIDTH - spec.halfWidth - 0.4;
  // Beside the last bend before a bridge there is nothing but air: stay a metre further in, and take it with something in hand.
  const gorge = s => { const b = road.regions.bridgeNear(s); return smoothstep(b.from - 190, b.from - 110, s) * (1 - smoothstep(b.to - 10, b.to + 40, s)); }, room = s => most - gorge(s) * Math.min(1.1, most * 0.45), best = findLine(road, from, to, room), n = best.length, line = measure(road, from, best, n), middle = measure(road, from, null, n);
  const read = (A, s) => { const q = clamp((s - from) / STEP, 0, n - 1.001), i = Math.floor(q); return A[i] + (A[i + 1] - A[i]) * (q - i); }, turn = (A, s) => { const q = clamp((s - from) / STEP, 0, n - 1.001), i = Math.floor(q); return A[i] + wrap(A[i + 1] - A[i]) * (q - i); };
  /** One driver's own way: between simply keeping to a side and the best there is. */
  const own = skill => { const D = best.map(b => lerp(clamp(b, -1.5, 1.5), b, skill)), w = measure(road, from, D, n); return { ...w, at: s => read(D, s), turn: s => turn(w.heading, s), curve: s => read(w.bend, s) }; };
  return { own, from, to, room, most, gorge, care: i => 1 - 0.16 * gorge(from + i * STEP), best, line, middle, at: s => read(best, s), heading: s => turn(line.heading, s), bend: s => read(line.bend, s), read };
}
