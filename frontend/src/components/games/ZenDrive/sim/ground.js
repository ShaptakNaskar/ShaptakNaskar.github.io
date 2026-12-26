// What lies beside the tarmac, felt by each wheel on its own. Nothing here is a switch: shares fade into each other
// over the first half metre and more, so a car leaves the road one wheel at a time.
import { smoothstep } from './noise.js';
import { HALF_WIDTH } from './road.js';

/** grip and pull multiply what the car manages on loose ground; drag too; bump is the height of the lumps in metres. */
export const SOILS = {
  gravel: { grip: 1.08, pull: 1.06, drag: 0.6, bump: 0.020, dust: 1 },
  grass: { grip: 1, pull: 1, drag: 1, bump: 0.056, dust: 0.45 },
  sand: { grip: 0.92, pull: 0.86, drag: 1.7, bump: 0.062, dust: 0.9 },
  mud: { grip: 0.84, pull: 0.90, drag: 1.35, bump: 0.058, dust: 0.1 },
};
const KEYS = ['grip', 'pull', 'drag', 'bump', 'dust'];

/** Ground under one tyre. `paved`: tarmac or planks that are not the road, such as a pier. `off` is how much of it is not tarmac, the rest is the mixture that part is made of. */
export function soilAt(lateral, height, wet, parking, out = {}, paved = false) {
  const a = Math.abs(lateral), verge = parking ? 1 : 1 - smoothstep(HALF_WIDTH + 1, HALF_WIDTH + 2.6, a), sand = (1 - verge) * smoothstep(4.2, 1.8, height), rest = 1 - verge - sand, mud = rest * smoothstep(0.45, 0.85, wet), grass = rest - mud;
  out.off = parking || paved ? 0 : smoothstep(HALF_WIDTH, HALF_WIDTH + 0.7, a); out.lumps = paved ? 0 : smoothstep(HALF_WIDTH, HALF_WIDTH + 0.7, a) * (parking ? 0.5 : 1); // the gravel of a lay-by drives like tarmac, as it always has
  out.sand = sand; out.mud = mud; for (const k of KEYS) out[k] = SOILS.gravel[k] * verge + SOILS.grass[k] * grass + SOILS.sand[k] * sand + SOILS.mud[k] * mud; return out;
}

/** Lumps in the ground, -1 to 1, fixed to the place: long swells, tussocks, and small stuff only the wheels follow. */
export const lumps = (x, z) => 0.46 * Math.sin(0.42 * z + 0.24 * x + 1.4 * Math.sin(0.09 * x + 0.05 * z)) + 0.28 * Math.sin(0.93 * z - 0.4 * x + 1.3 * Math.sin(0.21 * x)) + 0.18 * Math.sin(2.1 * z + 1.2 * x + Math.sin(0.5 * z)) + 0.08 * Math.sin(5.1 * z + 3.7 * x);
