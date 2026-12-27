// The road: a clothoid-smoothed centre line sampled every 2 m of arc length.
// Heading stays well inside ±90° of +z, so z increases monotonically and any
// world position can be projected onto the road with a binary search.
//
// Axes: heading 0 faces +z. "Right" of the road is (-cos h, sin h), and the
// sea is always on the right.
import { clamp, createNoise, mulberry32, smoothstep } from './noise.js';
import { createRegions, DISTRICTS, FORK } from './regions.js';

export const STEP = 2;
export const HALF_WIDTH = 4.7; // paved half width, metres
export const LANE = 1.95; // lane centre offset
export const CITY_HALF = 12.4; // the same where there are six lanes and a barrier between them
/** Middle of lane i, counted from the centre line, on a road that is `wide` (0 to 1) of the way to six lanes. */
export const laneAt = (i, wide) => LANE + (2.65 + 3.5 * i - LANE) * wide;
const MAX_HEADING = 0.82;

// Chance of a bend, range of radii (m), typical turn (rad).
export const CURVES = {
  easy: { bend: 0.6, radius: [240, 620], turn: 0.42 },
  normal: { bend: 0.78, radius: [105, 380], turn: 0.62 },
  windy: { bend: 0.95, radius: [58, 170], turn: 0.85 },
};

export function createRoad({ seed = 1, curves = 'normal', layout = 'random', turns = [] } = {}) {
  const regions = createRegions(seed, layout, turns); // what country lies where along it
  const style = CURVES[curves] ?? CURVES.normal;
  let random = mulberry32(seed ^ 0x5f3759df), through = -1; // the last tunnel begun
  const { noise } = createNoise(seed + 77);
  const X = [], Z = [], Y = [], H = [], K = [], B = [], F = []; // F: 0 where the road is kept flat, for a tunnel. B: running average of x, the smooth coast baseline
  let ease = 38, x = 0, z = 0, heading = 0, // ease: metres over which a bend comes on, longer in the city, where the road is wide and fast
     curvature = 0, target = 0, remaining = 160, baseline = 0, cursor = 0;

  const open = s => regions.height(s, 33 + 19 * noise(s / 820, 3.3) + 6.5 * noise(s / 310, 8.1), noise);
  /** A tunnel dips under the hill, runs level along its straight, and comes up to meet the next country. */
  const height = s => {
    const k = regions.forkNear(s), d = k ? s - k.s : 0; if (!k?.taken || d <= 0 || d > 2000) return open(s); const top = Math.max(open(k.s), 17), low = top - 8, out = clamp(open(k.s + FORK.exit), low + 1, low + 7);
    return d < FORK.portal ? open(s) + (top - open(s)) * smoothstep(140, FORK.portal, d) : d < FORK.straight + 2 * FORK.half ? top + (low - top) * smoothstep(FORK.portal, FORK.straight - 10, d) : d < FORK.exit ? low + (out - low) * smoothstep(FORK.straight + 2 * FORK.half + 10, FORK.exit, d) : out + (open(s) - out) * smoothstep(FORK.exit + 20, 1950, d);
  };
  /** Near a fork the road is calm, whichever way it goes. Returns whether it decided the bend here. */
  function calm(s) {
    const k = regions.forkNear(s), d = k ? s - k.s : 1e9; if (d < -FORK.calm || d > FORK.tail || (k.taken && d > FORK.exit + 60)) return false;
    if (d >= 0 && k.taken && through !== k.n) { through = k.n; random = mulberry32((seed ^ 0x5f3759df) + 15485863 * (k.n + 1)); }
    const straight = k.taken && d >= FORK.straight - 3 * STEP && d <= FORK.straight + 2 * FORK.half; if (straight) { heading = curvature = target = 0; return true; }
    const goal = !k.taken || d < 0 ? 0 : d < FORK.portal ? 0.32 * k.side : d < FORK.straight ? 0 : (k.n % 2 ? 0.30 : -0.30); target = clamp((goal - heading) / 45, d < 0 ? -1 / 220 : -1 / 450, d < 0 ? 1 / 220 : 1 / 450);
    { const rate = STEP / (d < 0 ? 8000 : 26000); curvature += clamp(target - curvature, -rate, rate); } remaining = 40; return true;
  }

  function nextSegment() {
    if (target === 0 && random() < style.bend) {
      const [min, max] = style.radius;
      const here = X.length * STEP, part = through >= 0 && regions.at(here, {}).city > 0.5 ? DISTRICTS[regions.list[regions.index(here)].district] : null; ease = part?.ease ?? 38; const [low, high] = part?.radius ?? [min, max], radius = low + (high - low) * random() ** 1.4;
      // Turn back towards the coast's general direction as the heading drifts.
      const bias = heading / MAX_HEADING;
      const sign = random() < 0.5 - bias * 0.62 ? 1 : -1;
      let turn = (part?.turn ?? style.turn) * (0.45 + random() * 0.95);
      turn = Math.min(turn, sign > 0 ? MAX_HEADING - heading : MAX_HEADING + heading);
      if (turn < 0.08) { remaining = 60; return; }
      target = sign / radius; remaining = turn * radius;
    } else { target = 0; remaining = 35 + random() * (style.bend > 0.9 ? 60 : 190); }
  }

  function extend(count) {
    while (X.length < count) {
      const s = X.length * STEP;
      X.push(x); Z.push(z); Y.push(height(s)); H.push(heading); K.push(curvature); B.push(baseline); { const k = regions.forkNear(s), d = k ? s - k.s : -1; F.push(k?.taken && d >= 0 && d < FORK.exit + 60 ? smoothstep(FORK.exit + 5, FORK.exit + 60, d) : 1); }
      // Clothoid easing: curvature may only change this fast, like a real alignment.
      if (!calm(s)) { if (through >= 0 && target !== 0 && remaining === 40) target = 0; const rate = STEP * Math.max(Math.abs(target), Math.abs(curvature), 0.002) / ease;
      curvature += clamp(target - curvature, -rate, rate); }
      heading = clamp(heading + curvature * STEP, -1.05, 1.05);
      x += Math.sin(heading) * STEP; z += Math.cos(heading) * STEP;
      baseline += (x - baseline) * (STEP / 420);
      remaining -= STEP;
      if (remaining <= 0) nextSegment();
    }
  }

  /** Interpolated road frame at arc length s. */
  function at(s, out = {}) {
    const f = Math.max(0, s / STEP), i = Math.floor(f), t = f - i;
    extend(i + 3);
    out.s = f * STEP;
    out.x = X[i] + (X[i + 1] - X[i]) * t; out.z = Z[i] + (Z[i + 1] - Z[i]) * t;
    // Hermite height: slope is continuous, so there is no kink every 2 m to feel.
    const y0 = Y[i], y1 = Y[i + 1], m0 = (y1 - (i ? Y[i - 1] : y0)) / (i ? 2 : 1), m1 = (Y[i + 2] - y0) / 2, u = t * t, w = u * t;
    out.y = (2 * w - 3 * u + 1) * y0 + (w - 2 * u + t) * m0 + (3 * u - 2 * w) * y1 + (w - u) * m1; out.heading = H[i] + (H[i + 1] - H[i]) * t;
    out.curvature = K[i] + (K[i + 1] - K[i]) * t; out.baseline = B[i] + (B[i + 1] - B[i]) * t;
    out.grade = ((6 * u - 6 * t) * (y0 - y1) + (3 * u - 4 * t + 1) * m0 + (3 * u - 2 * t) * m1) / STEP;
    // Superelevation: positive raises the right edge, leaning into left bends.
    out.bank = clamp(out.curvature * 9, -0.065, 0.065) * F[i];
    return out;
  }

  function indexAtZ(zq) {
    while (Z[Z.length - 1] <= zq + 4) extend(X.length + 256);
    if (zq <= 0) return 0;
    let i = cursor;
    if (!(Z[i] <= zq && zq < Z[i + 1])) {
      let lo = 0, hi = Z.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (Z[mid] <= zq) lo = mid; else hi = mid; }
      i = lo; cursor = i;
    }
    return i;
  }

  /** Arc length where the road crosses world z. */
  function sAtZ(zq) { const i = indexAtZ(zq); return clamp((i + (zq - Z[i]) / (Z[i + 1] - Z[i])) * STEP, 0, Infinity); }

  /** Nearest point on the centre line. `lateral` is positive to the right (sea). */
  function project(px, pz, out = {}) {
    let s = sAtZ(pz);
    for (let n = 0; n < 5; n++) {
      at(s, out);
      const along = (px - out.x) * Math.sin(out.heading) + (pz - out.z) * Math.cos(out.heading);
      // Newton step corrected for curvature so tight inside bends converge.
      const side = -(px - out.x) * Math.cos(out.heading) + (pz - out.z) * Math.sin(out.heading);
      const step = along / Math.max(0.35, 1 + side * out.curvature);
      s = Math.max(0, s + clamp(step, -40, 40));
      if (Math.abs(step) < 0.01) break;
    }
    at(s, out);
    out.lateral = -(px - out.x) * Math.cos(out.heading) + (pz - out.z) * Math.sin(out.heading);
    return out;
  }

  extend(512);
  /** The fork whose tunnel covers s, or null. */
  function tunnel(s) { const k = regions.forkNear(s); return k?.taken && s >= k.s + FORK.portal && s <= k.s + FORK.exit ? k : null; }
  /** Half the paved width at s. */
  const half = s => HALF_WIDTH + (CITY_HALF - HALF_WIDTH) * regions.wide(s);
  return { half, at, project, sAtZ, seed, regions, tunnel, options: { seed, curves, layout, turns }, get length() { return (X.length - 1) * STEP; } };
}
