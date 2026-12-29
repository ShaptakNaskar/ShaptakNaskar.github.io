// What stands beside the road, and where: a filling station here, a sawmill there. Each kind is a template (gfx/sites.js
// builds it, with parts that vary); this file only decides place and ground. Something new comes at most every 850 m, no
// kind comes back before all that fit here have been, and everything follows from the seed.
// Local measure: u metres inland from the road's centre (out to sea for a harbour), v metres along the road.
import { lerp, mulberry32, smoothstep } from './noise.js';
import { HALF_WIDTH } from './road.js';

const GAP = [430, 830], POLE = 46; // the telegraph poles stand every 46 m: a forecourt fits between two
/** Which side: `land` only inland, `coast` or `sea` only towards the water, the rest on either. half: half the frontage. deep: how far the level ground reaches from the road. No `half`: it stands on the hillside as it is. */
export const KINDS = {
  petrol: { in: ['cliffs', 'forest', 'town', 'pass', 'fields'], big: true, half: 20, deep: 38 }, harbour: { in: ['town'], big: true, sea: true, half: 9, deep: 84 },
  cinema: { in: ['cliffs'], land: true, big: true, half: 21, deep: 62 }, lodge: { in: ['pass'], big: true, half: 20, deep: 44 }, sawmill: { in: ['forest'], land: true, big: true, half: 21, deep: 52 },
  farm: { in: ['cliffs', 'fields'], half: 20, deep: 46 }, tank: { in: ['cliffs', 'forest', 'town'], half: 10, deep: 26 }, mast: { in: ['cliffs', 'forest', 'pass'], land: true, clear: [52, 9] }, chapel: { in: ['cliffs', 'town', 'pass'], half: 14, deep: 36 },
  camp: { in: ['cliffs', 'forest'], half: 18, deep: 36 }, turbines: { in: ['cliffs', 'pass', 'fields'], land: true, clear: [120, 7] }, ruin: { in: ['cliffs', 'pass'], half: 13, deep: 34 }, hut: { in: ['forest', 'pass'], half: 12, deep: 28 },
  lift: { in: ['pass'], land: true, half: 13, deep: 34 }, lookout: { in: ['forest', 'pass'], half: 10, deep: 28 }, van: { in: ['cliffs', 'town'], half: 14, deep: 22 }, market: { in: ['town'], half: 17, deep: 34 }, boats: { in: ['town'], half: 16, deep: 34 },
  windmill: { in: ['fields'], half: 15, deep: 40 }, barn: { in: ['fields'], half: 20, deep: 46 }, stable: { in: ['fields'], half: 21, deep: 44 }, stand: { in: ['fields'], half: 11, deep: 24 }, glasshouse: { in: ['fields'], half: 20, deep: 48 }, oast: { in: ['fields'], half: 17, deep: 42 },
  // gfx/moreSites.js
  observatory: { in: ['cliffs', 'pass'], half: 19, deep: 40 }, bunker: { in: ['cliffs'], half: 19, deep: 40 }, foghorn: { in: ['cliffs'], half: 15, deep: 40 }, scrapyard: { in: ['cliffs', 'forest'], half: 21, deep: 46 },
  motel: { in: ['cliffs'], half: 20, deep: 44 }, diner: { in: ['cliffs', 'town'], half: 18, deep: 38 }, minigolf: { in: ['cliffs', 'town'], half: 19, deep: 40 }, skatepark: { in: ['town'], half: 19, deep: 42 },
  amphitheatre: { in: ['cliffs', 'pass'], half: 21, deep: 46 }, temple: { in: ['cliffs'], half: 18, deep: 42 }, stones: { in: ['cliffs', 'fields', 'pass'], half: 17, deep: 42 },
  colossus: { in: ['cliffs', 'pass'], half: 17, deep: 40 }, dinosaur: { in: ['cliffs', 'fields'], half: 20, deep: 38 }, kilns: { in: ['forest', 'fields'], land: true, half: 19, deep: 48 },
  quarry: { in: ['pass', 'cliffs'], land: true, half: 21, deep: 52 }, watermill: { in: ['fields', 'forest'], land: true, half: 17, deep: 46 }, winery: { in: ['cliffs', 'fields'], half: 21, deep: 42 },
  hives: { in: ['fields', 'forest'], half: 18, deep: 42 }, maze: { in: ['fields'], land: true, half: 15, deep: 46 }, elevator: { in: ['fields'], half: 19, deep: 40 }, circus: { in: ['fields', 'town'], half: 21, deep: 44 },
  airfield: { in: ['cliffs', 'fields'], half: 21, deep: 48 }, solar: { in: ['cliffs', 'fields', 'pass'], half: 21, deep: 46 }, oilfield: { in: ['cliffs', 'fields'], half: 20, deep: 44 },
  substation: { in: ['forest', 'cliffs'], half: 18, deep: 46 }, firehouse: { in: ['town'], land: true, half: 17, deep: 42 }, school: { in: ['town'], land: true, half: 20, deep: 44 }, carriage: { in: ['forest', 'cliffs'], land: true, half: 20, deep: 44 },
  charcoal: { in: ['forest'], land: true, half: 18, deep: 40 }, treehouses: { in: ['forest'], land: true, half: 18, deep: 42 }, totems: { in: ['forest', 'pass'], half: 17, deep: 42 }, ranger: { in: ['forest', 'pass'], half: 17, deep: 40 },
  ropes: { in: ['forest'], half: 18, deep: 42 }, baths: { in: ['pass'], half: 17, deep: 42 }, monastery: { in: ['pass', 'cliffs'], land: true, half: 21, deep: 46 }, torii: { in: ['forest', 'pass'], half: 17, deep: 46 },
  igloos: { in: ['pass'], half: 20, deep: 38 }, weather: { in: ['pass', 'cliffs'], half: 17, deep: 40 }, skijump: { in: ['pass'], land: true, half: 19, deep: 56 }, plough: { in: ['pass'], half: 18, deep: 44 },
  border: { in: ['pass'], half: 18, deep: 42 }, sculptures: { in: ['cliffs', 'fields'], half: 18, deep: 42 }, bandstand: { in: ['town'], half: 18, deep: 42 }, tennis: { in: ['town', 'cliffs'], half: 20, deep: 42 },
  football: { in: ['town', 'fields'], land: true, half: 21, deep: 54 }, lido: { in: ['town', 'cliffs'], half: 18, deep: 48 }, smokehouse: { in: ['town', 'cliffs'], half: 19, deep: 44 }, buoys: { in: ['town', 'cliffs'], half: 18, deep: 46 },
  whalebones: { in: ['cliffs'], half: 21, deep: 38 }, hulks: { in: ['cliffs'], half: 20, deep: 42 }, orchard: { in: ['fields'], land: true, half: 19, deep: 44 }, tractors: { in: ['fields'], half: 20, deep: 44 },
  gatehouse: { in: ['fields'], land: true, half: 20, deep: 50 }, rodeo: { in: ['fields'], half: 18, deep: 50 }, teapot: { in: ['cliffs'], half: 18, deep: 36 }, garage: { in: ['cliffs', 'town', 'fields'], land: true, half: 20, deep: 42 },
  strawmen: { in: ['fields'], half: 19, deep: 38 }, containers: { in: ['town', 'cliffs'], half: 19, deep: 38 }, surf: { in: ['cliffs', 'town'], half: 19, deep: 40 },
  // gfx/coastSites.js
  footpier: { in: ['town'], coast: true, half: 15, deep: 17 }, beach: { in: ['town'], coast: true, half: 20, deep: 30 }, lifeboat: { in: ['town', 'cliffs'], coast: true, half: 18, deep: 33 }, anchor: { in: ['town', 'cliffs', 'pass'], coast: true, half: 16, deep: 30 },
  cliffcafe: { in: ['cliffs', 'pass', 'town'], coast: true, half: 18, deep: 29 }, picnic: { in: ['cliffs', 'forest', 'fields'], coast: true, half: 18, deep: 28 }, telescopes: { in: ['cliffs', 'pass', 'forest'], coast: true, half: 17, deep: 30 }, battery: { in: ['cliffs'], coast: true, half: 19, deep: 28 },
  glassdeck: { in: ['cliffs', 'pass'], coast: true, half: 18, deep: 24 }, daymark: { in: ['cliffs', 'pass'], coast: true, half: 17, deep: 30 }, vans: { in: ['cliffs', 'fields'], coast: true, half: 19, deep: 29 }, hangglide: { in: ['cliffs', 'pass'], coast: true, half: 18, deep: 24 }, birdhide: { in: ['forest', 'fields'], coast: true, half: 18, deep: 30 },
};
const MARGIN = 27; // metres over which level ground meets the hill
const NONE = [];

export function createSites({ road, seed = 1, fields }) {
  const { regions } = road, random = mulberry32(seed ^ 0x2545f491), list = [], seen = {}, blocks = new Map(), bare = !['random', 'forks'].includes(regions.layout); let mark = 2400, last = [], tally = 0;

  // What has not been seen yet comes first, and of that rather what fits nowhere else, so that every country keeps something
  // for later. Once all have been, the one away longest returns.
  function choose(country, side) {
    // Out to sea a place needs its own headland, so on the steep coasts not too deep a one.
    const suits = K => side > 0 ? !(K.coast || K.sea) : K.coast || K.sea || !(K.land || !K.half || (K.deep > 46 && country !== 'forest' && country !== 'fields'));
    const fits = Object.keys(KINDS).filter(k => KINDS[k].in.includes(country) && !last.includes(k) && suits(KINDS[k])), fresh = fits.filter(k => seen[k] === undefined); if (!fresh.length) return fits.sort((a, b) => seen[a] - seen[b]).slice(0, 3)[Math.floor(random() * 3)];
    const weight = fresh.map(k => (KINDS[k].big ? 1.6 : 1) / KINDS[k].in.length); let r = random() * weight.reduce((a, b) => a + b, 0); for (let i = 0; i < fresh.length; i++) if ((r -= weight[i]) <= 0) return fresh[i]; return fresh[fresh.length - 1];
  }
  /** Is the sea side free here? Not at the first lay-by, nor by a carnival, whose pier needs the shore. */
  const free = s => { const F = regions.fairNear(s); return s > 2520 && (!F || s < F.from - 380 || s > F.to + 380); };
  function grow() {
    // The straightest, most level spot between two poles in the next stretch of road, though not always the very best one.
    const spots = [], f = {}; for (let k = Math.ceil((mark + GAP[0] - POLE / 2) / POLE); (k + 0.5) * POLE <= mark + GAP[1]; k++) {
      const s = (k + 0.5) * POLE, b = regions.bridgeNear(s); const wide = b.kind === 'viaduct' ? 215 : 90; if ((s > b.from - wide && s < b.to + wide) || regions.inFork(s, 330, 1420) || (regions.at(s, f).fields > 0 && fields?.village(s, 75))) continue; let rough = random() * 0.5; for (const d of [-24, 0, 24]) { road.at(s + d, f); rough += Math.abs(f.grade) * 9 + Math.abs(f.curvature) * 90; } spots.push([rough, s]); }
    const b = regions.bridgeNear(mark + GAP[1]); if (!spots.length) { const k = regions.forkNear(mark + GAP[1]); mark = Math.max(mark + 200, mark + GAP[1] > b.from - 90 && mark < b.to ? b.to - GAP[0] + 90 : 0, k && mark + GAP[1] > k.s - 330 && mark < k.s + 1420 ? k.s + 1420 - GAP[0] : 0); return; }
    const s = spots.sort((a, c) => a[0] - c[0])[0][1], side = free(s) && random() < 0.5 + 0.17 * Math.max(-2.6, Math.min(2.6, tally)) ? -1 : 1, kind = choose(regions.name(s), side), K = KINDS[kind]; tally += side; /* the side that has had fewer is the likelier one */ road.at(s, f); seen[kind] = s; last = [kind, ...last].slice(0, 2); mark = s;
    const site = { kind, s, x: f.x, z: f.z, y: f.y, heading: f.heading, cos: Math.cos(f.heading), sin: Math.sin(f.heading), side, half: K.half ?? 0, deep: K.deep ?? 0, seed: Math.floor(random() * 1e9), sea: !!K.sea, clear: K.clear ?? null }; list.push(site);
  }
  /** The sites that can touch the road slice around s. */
  function near(s) {
    if (bare) return NONE; const b = Math.floor(s / 256); let l = blocks.get(b); if (l) return l;
    while (mark < b * 256 + 1600) grow(); l = list.filter(p => p.s > b * 256 - 230 && p.s < b * 256 + 486); if (!l.length) l = NONE; blocks.set(b, l); return l;
  }
  const local = (p, x, z, o) => { const dx = x - p.x, dz = z - p.z; o.u = (dx * p.cos - dz * p.sin) * p.side; o.v = dx * p.sin + dz * p.cos; return o; }, q = {};
  /** World place of (u, v). */
  const world = (p, u, v) => ({ x: p.x + p.cos * u * p.side + p.sin * v, z: p.z - p.sin * u * p.side + p.cos * v });
  /** How much a point belongs to level ground, 0 to 1. */
  function pad(p, x, z, margin = MARGIN) { if (!p.half || p.sea) return 0; local(p, x, z, q); if (q.u < 0) return 0; const out = Math.max(Math.abs(q.v) - p.half, q.u - p.deep, 0); return out >= margin ? 0 : 1 - smoothstep(0, margin, out); }
  /** How firmly a place holds the ground up to the road's edge, 0 to 1. */
  function hold(s, x, z) { let k = 0; for (const p of near(s)) k = Math.max(k, pad(p, x, z, 12)); return k; }
  // The harbour is a platform over the beach: a ramp down, then the quay.
  const BANK = 1.7, QUAY = { from: 30, half: 24, ramp: 8, drop: 2.6 }, quay = p => p.y - QUAY.drop, slope = (p, u) => lerp(p.y - 0.05, quay(p), smoothstep(HALF_WIDTH + 1, QUAY.from, u));
  /** The land at a harbour: graded down to the quay from the road, level beside its near end, then a bank into the water. It
   *  eases into the coast on either side, wider to the sides than ahead, so nothing looks set down on a lawn. */
  function shore(p, x, z, h) {
    local(p, x, z, q); const { u } = q, a = Math.abs(q.v); if (u < HALF_WIDTH || u > p.deep + 40 || a > 104) return h; const beside = smoothstep(QUAY.half - 3, QUAY.half + 26, a);
    const bank = smoothstep(QUAY.from + 5, QUAY.from + 40, u + 9 * beside), under = u > QUAY.from - 1 && a < QUAY.half + 1 ? 0.55 : 0, to = lerp(slope(p, u) - 0.16 - under, -9, bank); return lerp(h, u > QUAY.from + 40 ? Math.min(h, to) : to, (1 - smoothstep(QUAY.half + 12, 104, a)) * smoothstep(HALF_WIDTH, HALF_WIDTH + 5, u) * (1 - smoothstep(p.deep, p.deep + 40, u)));
  }
  /** The land, cut and filled for whatever stands here. */
  function level(s, x, z, h) { for (const p of near(s)) { if (p.sea) { h = shore(p, x, z, h); continue; } const k = pad(p, x, z); if (k > 0) h = lerp(h, p.y - 0.12, k); } return h; }
  /** Last of all, whatever would lie on a harbour's ramp or quay is taken away. */
  function clear(s, x, z, h) { for (const p of near(s)) { if (!p.sea) continue; local(p, x, z, q); const w = q.u < QUAY.from ? QUAY.ramp : QUAY.half, a = Math.abs(q.v); if (q.u > HALF_WIDTH && q.u < p.deep && a < w + 9) h = Math.min(h, lerp(slope(p, q.u) - 0.3 * smoothstep(HALF_WIDTH, HALF_WIDTH + 4, q.u) - 0.06, Math.max(h, slope(p, q.u)), smoothstep(w + 0.5, w + 9, a))); } return h; }
  /** Gravel you may drive on: 0 to 1. */
  function paved(s, x, z) { let k = 0; for (const p of near(s)) { if (p.sea) { local(p, x, z, q); if (q.u > 0 && q.u < p.deep) k = Math.max(k, 1 - smoothstep(0, 5, Math.abs(q.v) - (q.u < QUAY.from - 6 ? QUAY.ramp + 2 : QUAY.half + 4))); } else k = Math.max(k, pad(p, x, z, 3)); } return k; }
  /** Nothing grows or lies here. */
  function reserved(s, x, z) { for (const p of near(s)) { if (p.clear) { local(p, x, z, q); if (Math.hypot(q.u - p.clear[0], q.v) < p.clear[1]) return true; } else if (p.sea) { local(p, x, z, q); if (q.u > 0 && q.u < p.deep + 30 && Math.abs(q.v) < 62) return true; } else if (pad(p, x, z, 5) > 0) return true; } return false; }
  /** The frontage of a site on that side of the road (1 inland, -1 to sea), where posts, rails and houses stay away. */
  function mouth(s, side, more = 2) { for (const p of near(s)) if (p.half && p.side === side && Math.abs(p.s - s) < p.half + more) return true; return false; }
  function at(s, x, z, out) {
    for (const p of near(s)) { if (!p.sea) continue; local(p, x, z, q); const a = Math.abs(q.v); if (q.u < HALF_WIDTH - 0.3 || q.u > p.deep || a > (q.u < QUAY.from ? QUAY.ramp : QUAY.half)) continue; out.height = slope(p, q.u); out.offroad = false; out.part = 'quay'; return out; }
    return null;
  }
  /** The land beside a harbour's paving, banked up to it over a metre and a half where it lies a step lower, so that no wheel meets a kerb it cannot see. */
  function edge(s, x, z, land) {
    let best = land; for (const p of near(s)) { if (!p.sea) continue; local(p, x, z, q); const { u } = q, a = Math.abs(q.v); if (u < HALF_WIDTH || u > p.deep || a > QUAY.half + BANK) continue;
      for (const [u0, u1, w] of [[HALF_WIDTH, QUAY.from, QUAY.ramp], [QUAY.from, p.deep, QUAY.half]]) { const d = Math.hypot(Math.max(u0 - u, 0, u - u1), Math.max(a - w, 0)); if (d >= BANK) continue; const top = slope(p, Math.min(u1, Math.max(u0, u))), up = top - land; if (up > 0 && up < 1.3) best = Math.max(best, land + up * (1 - d / BANK) * (1 - smoothstep(1, 1.3, up))); } } return best;
  }
  /** Everything between two points of the road, for building. */
  function between(s0, s1) { near(s0); return near(s1).concat(near(s0)).filter((p, i, a) => p.s >= s0 && p.s < s1 && a.indexOf(p) === i); }
  return { near, level, hold, clear, paved, reserved, mouth, at, edge, between, world, local, QUAY, list };
}
