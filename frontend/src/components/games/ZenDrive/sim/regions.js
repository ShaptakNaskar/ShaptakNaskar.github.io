// The coast changes as you travel. Five kinds of country come round every 21 km; the first seven kilometres are the
// cliffs the game has always had, to the last centimetre. Everything is a function of distance along the road.
// The cycle is five times the 4.2 km between overlooks, so an overlook never lands in the woods or on the bridge.
import { lerp, smoothstep } from './noise.js';

export const CYCLE = 21000, ORIGIN = 2400;
// [from, to, metres over which it arrives and leaves], measured from the first overlook
const PARTS = { forest: [5350, 7250, 260], town: [7450, 9950, 260], bridge: [10250, 11150, 60], pass: [13900, 20600, 700] };
const share = (t, [a, b, k]) => smoothstep(a, a + k, t) * (1 - smoothstep(b - k, b, t));

/** How much of each country there is at arc length s, each 0 to 1. What is left over is cliffs. */
export function regionsAt(s, out = {}) {
  const t = s < ORIGIN ? 0 : (s - ORIGIN) % CYCLE; for (const k in PARTS) out[k] = share(t, PARTS[k]); out.t = t; out.round = s < ORIGIN ? 0 : Math.floor((s - ORIGIN) / CYCLE); return out;
}
/** Plain words, for the performance report only: the game itself never names a place. */
export const NAMES = { cliffs: 'Cliffs', forest: 'Forest', town: 'Town', bridge: 'Bridge', pass: 'Mountain pass' };
export function regionName(s) { const r = regionsAt(s); let best = 'cliffs', top = 0.5; for (const k in PARTS) if (r[k] > top) { top = r[k]; best = k; } return best; }
/** Where the bridge of this round stands: arc lengths of its two ends. */
export function bridgeNear(s) { const round = Math.max(0, Math.round((s - ORIGIN - 10700) / CYCLE)), base = ORIGIN + round * CYCLE; return { from: base + PARTS.bridge[0], to: base + PARTS.bridge[1], round }; }

/** Height of the road, given what it would be on the plain cliffs. */
export function roadHeight(s, cliffs, noise) {
  if (s < ORIGIN + 5000) return cliffs; const t = (s - ORIGIN) % CYCLE, over = (a, b, c, d) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t)); let h = cliffs;
  h = lerp(h, 41 + 9 * noise(s / 420, 21.7), over(5000, 5700, 6500, 7300)); // up into the woods
  h = lerp(h, 8.6 + 1.1 * noise(s / 260, 5.2), over(6650, 7750, 9700, 10350)); // down to the sand
  h = lerp(h, 27, over(9750, 10400, 11050, 11800)); // level across the water
  return lerp(h, 158 + 9 * noise(s / 520, 13.1), smoothstep(13500, 16100, t) * (1 - smoothstep(18300, 20900, t))); // over the pass
}
