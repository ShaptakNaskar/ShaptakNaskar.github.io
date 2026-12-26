// Places to drive to. The first: a ramp off the coast road, down to a carnival on a pier, straight through it, over a
// causeway, and out to an island with a lighthouse. Pure shapes and heights; what it looks like is in gfx/places.js.
// Local measure: u metres out to sea from the road's centre, v metres along the road.
import { clamp, lerp, smoothstep } from './noise.js';
import { HALF_WIDTH } from './road.js';

const DECK = 6.5, FAIR = { long: 112, wide: 42 }, LANE = 5.2, CAUSEWAY = 330, ISLAND = 98, RING = 52, MOUTH = 15;
export const SITE_RANGE = [3400, 5000];

export function createPier({ road, shoreline, noise }) {
  // Low, straight, with the cliff close: the ramp is shortest there.
  let s = SITE_RANGE[0], top = -1e9; for (let t = SITE_RANGE[0]; t <= SITE_RANGE[1]; t += 50) { const f = road.at(t, {}), score = -f.y - shoreline(f.z, 0) * 0.15 - Math.abs(f.curvature) * 2500; if (score > top) { top = score; s = t; } }
  const f = road.at(s, {}), ch = Math.cos(f.heading), sh = Math.sin(f.heading), edge = shoreline(f.z, 0) + 3, y0 = f.y + f.bank * HALF_WIDTH, yEdge = y0 - 0.02 * (edge - HALF_WIDTH), fair = edge + 1.5 * (yEdge - DECK) / 0.13, back = fair + FAIR.long, isle = back + CAUSEWAY + RING, q = {};
  const local = (x, z, o = q) => { const dx = x - f.x, dz = z - f.z; o.u = -dx * ch + dz * sh; o.v = dx * sh + dz * ch; return o; }, world = (u, v, o = {}) => { o.x = f.x - ch * u + sh * v; o.z = f.z + sh * u + ch * v; return o; };
  const centre = world(isle, 0);

  /** Height of planks or road along the middle line. */
  const deckAt = u => u < edge ? y0 - 0.02 * (u - HALF_WIDTH) : u < fair ? lerp(yEdge, DECK, smoothstep(edge, fair, u)) : u < back ? DECK : lerp(DECK, 6, smoothstep(back, isle - RING, u)) - 2 * Math.sin(Math.PI * clamp((u - back) / (isle - RING - back), 0, 1)) ** 2;
  /** Leaves the road at the road's own slope and is level a few metres on. */
  const grade = (road.at(s + 6, {}).y - road.at(s - 6, {}).y) / 12, deck = (u, v) => deckAt(u) + grade * v * (1 - smoothstep(HALF_WIDTH + 1, HALF_WIDTH + 16, u));
  const wideAt = u => u < fair ? LANE : u <= back ? FAIR.wide : LANE;
  /** The island: a beach, a ring road at 6 m, and a green rise with the lighthouse on it. */
  function islandAt(u, v) { const du = u - isle, r = Math.hypot(du, v), n = noise(du / 26 + 7, v / 26), flat = smoothstep(9, 5.2, Math.abs(r - RING)); let h = lerp(11.5, 6, smoothstep(17, 40, r)) + 1.1 * n * smoothstep(15, 24, r); h = lerp(h, -5, smoothstep(RING + 11, ISLAND + 9 * n, r)); return lerp(h, 6, flat); }
  /** What there is to stand on here, or null for "ask the coast". */
  function at(x, z, out) {
    const { u, v } = local(x, z); if (u < HALF_WIDTH || u > isle + ISLAND + 25 || Math.abs(v) > ISLAND + 25) return null; const a = Math.abs(v);
    const r = Math.hypot(u - isle, v), joining = a < LANE && u > back && u < isle; if (r < ISLAND + 14 && !(joining && r > RING)) { out.height = islandAt(u, v); out.offroad = !(Math.abs(r - RING) < 5 || r < 15); out.part = 'island'; return out; }
    if (a > wideAt(u) || u > isle) return null; out.height = deck(u, v); out.offroad = false; out.part = u < fair ? 'ramp' : u <= back ? 'fair' : 'causeway'; return out;
  }
  const slab = (u, v, u0, u1, w) => { const x = Math.max(u0 - u, u - u1), y = Math.abs(v) - w; return Math.min(Math.max(x, y), 0) + Math.hypot(Math.max(x, 0), Math.max(y, 0)); };
  const inside = (u, v) => Math.min(slab(u, v, -40, fair + 14, LANE), slab(u, v, fair, back, FAIR.wide), slab(u, v, back - 14, isle, LANE), Math.hypot(u - isle, v) - 64);
  /** Railings: how far a circle of radius r at (x, z) is through them, and which way is back. Null when it is not. */
  function railing(x, z, r, out) {
    const { u, v } = local(x, z); if (u < HALF_WIDTH + 7 || u > isle - 62) return null; const d = inside(u, v); if (d < -r || d > 2.5) return null;
    const e = 0.05, gu = inside(u + e, v) - inside(u - e, v), gv = inside(u, v + e) - inside(u, v - e), l = Math.hypot(gu, gv) || 1, nu = -gu / l, nv = -gv / l; out.over = d + r; out.x = -ch * nu + sh * nv; out.z = sh * nu + ch * nv; return out;
  }
  // Things to bump into, as upright posts. The gfx module puts the real shapes at the same places.
  const layout = { wheel: { u: fair + 40, v: -25, r: 19, hub: 23, turn: 0.55 }, carousel: { u: fair + 34, v: 24, r: 7.2 }, slide: { u: fair + 88, v: 26, r: 3.4 }, tent: { u: fair + 90, v: -26, r: 11 }, stalls: [] };
  for (let i = 0; i < 11; i++) for (const side of [-1, 1]) layout.stalls.push({ u: fair + 9 + i * 9.4, v: side * 11.8, side, i }); // two rows along the lane
  const posts = []; const post = (u, v, r) => posts.push({ ...world(u, v), r });
  for (const b of layout.stalls) { post(b.u - 1.4, b.v, 1.35); post(b.u + 1.4, b.v, 1.35); } post(layout.carousel.u, layout.carousel.v, layout.carousel.r + 0.4); post(layout.slide.u, layout.slide.v, layout.slide.r); post(layout.tent.u, layout.tent.v, layout.tent.r);
  { const w = layout.wheel, c = Math.cos(w.turn), n = Math.sin(w.turn); for (const a of [-9, 9]) for (const b of [-3.2, 3.2]) post(w.u + n * a + c * b, w.v + c * a - n * b, 0.7); } for (const v of [-6.4, 6.4]) post(fair + 1, v, 0.5); post(isle, 0, 4.5);
  const solids = (x, z, reach, out) => { for (const o of posts) if (Math.abs(o.x - x) < reach + o.r && Math.abs(o.z - z) < reach + o.r) out.push(o); return out; };
  const box = u => u > -20 && u < isle + 170;
  return { s, f, heading: f.heading, edge, fair, back, isle, centre, layout, sizes: { DECK, LANE, RING, ISLAND, ...FAIR }, local, world, at, deckAt, islandAt, wideAt, deck, railing, solids,
    /** The coast is cut a little below the ramp, never raised, so no rock comes up through the planks. */
    carve(x, z, h) { const { u, v } = local(x, z), a = Math.abs(v); if (u < HALF_WIDTH + 2 || u > isle - 60 || a > wideAt(u) + 21) return h; const far = smoothstep(HALF_WIDTH + 2, HALF_WIDTH + 14, u); return Math.min(h, lerp(h, lerp(deck(u, v) - 0.6 * far - 0.05, h, smoothstep(wideAt(u) + 4, wideAt(u) + 20, a)), far)); },
    /** Keep trees, rocks and sea stacks out. */
    reserved(x, z) { const { u, v } = local(x, z); return u > HALF_WIDTH && u < edge + 90 && Math.abs(v) < 15; }, waters(x, z) { const { u, v } = local(x, z); return box(u) && Math.abs(v) < 190; }, mouth: t => Math.abs(t - s) < MOUTH };
}
