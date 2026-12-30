// Coastal terrain as a pure function of (x, z): mountains inland on the left,
// the road on a shelf, cliffs, coves and sea stacks on the right.
import { clamp, createNoise, hash2, lerp, smoothstep } from './noise.js';
import { createRoad, HALF_WIDTH } from './road.js';
import { FORK } from './regions.js';
import { createPier } from './places.js';
import { createSites } from './sites.js';
import { createBoards } from './boards.js';
import { createFields } from './fields.js';
import { TRACK } from './bridges.js';
import { CHUNK, createLattice } from './lattice.js';
import { createStopPlan, STOP_BARE, STOP_WATER } from './stops.js';

export const SEA_LEVEL = 0;
const STACK_CELL = 120;

export function createTerrain(road, seed = 1) {
  const { regions } = road, regionsAt = regions.at, bridgeNear = regions.bridgeNear;
  const { noise, fbm, ridged } = createNoise(seed + 1234);
  const { fbm: fbm2 } = createNoise(seed + 991);
  const stackFrame = {}, zFrame = {}, nearFrame = {}, pull = {};
  const viewpoints = new Map(), lights = new Map(); let scouting = false;

  /** What a person standing at the rail would see: open sea, headlands, and how near the drop is. */
  function* outlook(s, lateral = 17) {
    const f = road.at(s, {}), x = f.x - Math.cos(f.heading) * lateral, z = f.z + Math.sin(f.heading) * lateral, eye = f.y + 1.6; let sea = 0, land = 0, blocked = 0, breaks = 0, last = null, drop = 90; const layers = new Set(), n = 21;
    for (let i = 0; i < n; i++) { const a = f.heading - Math.PI / 2 + (i / (n - 1) - 0.5) * 3.4, dx = Math.sin(a), dz = Math.cos(a); let top = -1, at = 0; for (let d = 14; d < 2300; d *= 1.2) { const y = height(x + dx * d, z + dz * d), e = (Math.max(y, 0) - eye) / d; if (i === 10 && y < 2) drop = Math.min(drop, d); if (y > 1 && e > top) { top = e; at = d; } } const shut = top > 0.003; if (!shut) sea++; else if (at > 110) { land++; layers.add(Math.round(Math.log(at) * 2)); } else blocked++; if (last !== null && shut !== last) breaks++; last = shut; yield; }
    return { sea: sea / n, land: land / n, blocked: blocked / n, breaks, layers: layers.size, drop, height: eye, bend: Math.abs(f.curvature) };
  }
  /** Best mix nearby: plenty of sea, but framed by headlands, with the edge close and the road straight. */
  const probed2 = {};
  function* scout(near) {
    let best = near, top = -1e9;
    // Never in the woods, on a bridge or at the carnival's turn-off; if that leaves nothing close by, look further.
    // Never on a bridge or at the carnival's turn-off, and always in the country the stop was planned for.
    const home = stopCountry(near), no = s => { const P = pier.near(s); return !regions.free(s) || regions.name(s) !== home.name || (home.name === 'fields' && regions.at(s, probed).fields < 0.97) || (regions.at(s, probed).fields > 0 && !!fields.village(s, 230)) || (!!P && Math.abs(P.s - s) < 330) || sites.near(s).some(p => p.side < 0 && Math.abs(p.s - s) < (p.sea ? 150 : p.half + 74)); }; let spots = []; for (const far of [560, 980, 1540]) { for (let s = home.s - far; s <= home.s + far; s += 140) { if (Math.abs(s - near) <= 1540 && !no(s)) spots.push(s); yield; } if (spots.length) break; } if (!spots.length) best = home.s;
    const sea = !['fields', 'forest'].includes(home.name); // where no sea is to be had, a straight and level bit of road will do
    for (const s of spots) { if (!sea) { const f = road.at(s, {}), score = -Math.abs(f.curvature) * 160 - Math.abs(f.grade) * 45 - Math.abs(s - near) / 4000; if (score > top) { top = score; best = s; } continue; } const o = yield* outlook(s), score = o.layers * 0.55 + Math.min(o.breaks, 5) * 0.35 - Math.abs(o.sea - 0.62) * 3.2 - o.blocked * 5 - o.drop * 0.012 + Math.min(o.height, 45) * 0.018 - o.bend * 160 - Math.abs(road.at(s, probed2).grade) * 22; if (score > top) { top = score; best = s; } }
    return best;
  }

  /** The country a stop near s is planned for, and the nearest free spot in it. Cheap: no looking around. */
  function stopCountry(near) { for (let d = 0; d <= 1400; d += 70) for (const e of d ? [1, -1] : [1]) if (regions.free(near + e * d)) return { s: near + e * d, name: regions.name(near + e * d) }; return { s: near, name: regions.name(near) }; }
  const planned = n => START_S + n * 4200 + (hash2(n, 5, seed) - 0.5) * 900;
  /** Scenic pull-offs on the sea side, roughly every 4 km (index 0 is the start). */
  function viewpoint(n) {
    let v = viewpoints.get(n);
    if (!v) { v = { s: START_S }; viewpoints.set(n, v); if (n > 0) { v.s = quietly(() => { const steps = early?.n === n ? early.steps : scout(planned(n)); let r; do r = steps.next(); while (!r.done); return r.value; }); } }
    return v;
  }
  /** Scouting can be triggered from inside height(), so its scratch values must survive; and no stop may ask for another. */
  function quietly(work) { const shared = [zFrame, nearFrame, pull, stackFrame], kept = shared.map(o => ({ ...o })); scouting = true; try { return work(); } finally { scouting = false; shared.forEach((o, i) => Object.assign(o, kept[i])); } }
  /** One small step towards viewpoint(n), for a frame with time to spare. True once it is known; the answer is the same either way. */
  let early = null;
  function prepare(n) {
    if (n <= 0 || viewpoints.has(n)) return true; if (early?.n !== n) early = { n, steps: scout(planned(n)) };
    viewpoints.set(n, { s: START_S }); let r; try { r = quietly(() => early.steps.next()); } finally { viewpoints.delete(n); } if (!r.done) return false; viewpoints.set(n, { s: r.value }); early = null; return true;
  }
  function pulloff(s) {
    if (scouting) return 0;
    const n = Math.round((s - START_S) / 4200);
    let best = 0;
    for (let k = n - 1; k <= n + 1; k++) {
      if (k < 0) continue;
      best = Math.max(best, 1 - smoothstep(20, 46, Math.abs(s - viewpoint(k).s)));
    }
    return best;
  }

  const land = {}, shape = {}, walls = {}, probed = {}, fields = createFields({ road, seed }), sites = createSites({ road, seed, fields });
  /** 0 to 1: near an overlook in the countryside, where the fields give way and the sea comes close. */
  /** Room behind the rail for what a stop is there for, 0 to 1. A coin viewer wants the drop close instead. */
  const plan = createStopPlan({ country: n => (n === 0 ? 'cliffs' : stopCountry(planned(n)).name), seed });
  function apron(s) { if (scouting) return 0; let best = 0; const n = Math.round((s - START_S) / 4200); for (let k = Math.max(0, n - 1); k <= n + 1; k++) if (!['coin', 'hydrophone', 'foghorn'].includes(plan(k))) best = Math.max(best, 1 - smoothstep(16, 40, Math.abs(s - viewpoint(k).s))); return best; }
  function bay(s) { if (scouting) return 0; let best = 0; const n = Math.round((s - START_S) / 4200); for (let k = Math.max(0, n - 1); k <= n + 1; k++) best = Math.max(best, 1 - smoothstep(60, 200, Math.abs(s - viewpoint(k).s))); return best; }
  /** Where a low wall runs along the sea side of the road: metres from the centre line, or 0 for none. In the town it has
   *  openings, wide enough to drive down to the beach. */
  function wallAt(s) {
    const w = regionsAt(s, walls); if (sites.mouth(s, -1, 1)) return 0; if (w.town >= 0.5) return pulloff(s) > 0 || pulloff(s + 4) > 0 || pulloff(s - 4) > 0 || s % 260 < 16 ? 0 : 14.5;
    return w.pass >= 0.25 && !hasRail(s) && pulloff(s) <= 0.01 ? HALF_WIDTH + 1.55 : 0;
  }
  /** 0 to 1: how far out over the inlet the bridge is at s. */
  function span(s) { const b = bridgeNear(s); const e = Math.min(75, (b.to - b.from) * 0.2); return smoothstep(b.from, b.from + e, s) * (1 - smoothstep(b.to - e, b.to, s)); }
  const onBridge = s => span(s) > 0.02;

  /** Distance from the road's centre to the edge of the land: woods stand well back from the sea, the pass hangs over it. */
  function shoreline(z, pullAmount) {
    const w = regionsAt(road.sAtZ(z), shape), plain = cliffline(z, pullAmount) + 195 * regions.parting(road.sAtZ(z)); if (w.fields) return lerp(plain, Math.max(172 + 46 * noise(z / 380, 5.5), 13 + pullAmount * 17), w.fields); if (!(w.forest || w.town || w.pass)) return plain;
    return Math.max(lerp(lerp(plain + 190 * w.forest, 24, w.town), 15 + 5 * noise(z / 90, 9.1), w.pass), 13 + pullAmount * 17);
  }
  function cliffline(z, pullAmount) {
    const n = 0.5 + 0.5 * noise(z / 460, 1.7);
    const cove = smoothstep(0.35, 0.75, noise(z / 900, 40.2)); // wide coves with a beach
    return Math.max(18 + 38 * n * n + 6 * noise(z / 70, 9.1) + 60 * cove, 17 + pullAmount * 17);
  }

  /** Every carnival there is, built when someone comes near. Asked about a point or a stretch of road, it answers for the
   *  nearest one, or says there is nothing there. */
  const under = {}, stand = {}, piers = new Map(), nearest = s => { const f = regions.fairNear(s); if (!piers.has(f)) piers.set(f, createPier({ road, shoreline, noise, site: f })); return piers.get(f); };
  const blocks = new Map(), near = s => { const b = Math.floor(s / 256); let P = blocks.get(b); if (P === undefined) { const f = regions.fairNear(b * 256); P = Math.max(f.from - s, s - f.to, 0) < 1900 ? nearest(b * 256) : null; blocks.set(b, P); } return P; }, by = z => near(road.sAtZ(z)); // a causeway runs out square to the road, so it can lie far along it
  const pier = { nearest, near, at: (x, z, out) => by(z)?.at(x, z, out) ?? null, carve: (x, z, h) => by(z)?.carve(x, z, h) ?? h, reserved: (x, z) => by(z)?.reserved(x, z) ?? false, waters: (x, z) => by(z)?.waters(x, z) ?? false, railing: (x, z, a, out) => by(z)?.railing(x, z, a, out) ?? null, solids: (x, z, a, out) => by(z)?.solids(x, z, a, out) ?? out, mouth: s => near(s)?.mouth(s) ?? false };

  /** A lighthouse stands on its own rock offshore every 6.4 km or so. */
  function lighthouse(n) {
    let l = lights.get(n);
    if (!l) {
      const at = START_S + 760 + n * 6400, F = regions.fairNear(at), P = Math.abs((F.from + F.to) / 2 - at) < 5000 ? pier.nearest(at) : null; if (P && at - P.s < 3200 && P.s - at <= 3200) { l = { ...P.centre, s: P.s, y: 11.5, isle: true }; lights.set(n, l); return l; } // this one has an island, and a carnival before it
      const f = road.at(at, {}), off = Math.max(215, shoreline(f.z, 0) + 150) + 60 * hash2(n, 9, seed);
      l = { x: f.x - Math.cos(f.heading) * off, z: f.z + Math.sin(f.heading) * off, s: at, y: 15 }; lights.set(n, l);
    }
    return l;
  }

  function stacks(x, z) {
    if (pier.waters(x, z)) return -100;
    const n = Math.max(0, Math.round((road.sAtZ(z) - START_S - 760) / 6400)), light = lighthouse(n);
    const ld = Math.hypot(x - light.x, z - light.z);
    if (ld < 90 && !light.isle) return lerp(-14, light.y + (ld < 11 ? 0 : 2.2 * noise(x / 9, z / 9) * smoothstep(11, 20, ld)), 1 - smoothstep(20, 50, ld * (1 + 0.22 * noise(x / 15, z / 15))));
    // While scouting, other stops are ignored: asking for them would scout those too, for ever.
    const nearView = scouting ? 1e9 : Math.abs(z - road.at(viewpoint(Math.max(0, Math.round((road.sAtZ(z) - START_S) / 4200))).s, stackFrame).z);
    if (nearView < 210) return -100; // keep the view from the pull-offs open
    const ci = Math.floor(x / STACK_CELL), cj = Math.floor(z / STACK_CELL);
    let h = -100;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      if (hash2(i, j, seed + 3) > 0.2) continue;
      const cx = (i + 0.2 + 0.6 * hash2(i, j, 11)) * STACK_CELL, cz = (j + 0.2 + 0.6 * hash2(i, j, 12)) * STACK_CELL;
      const size = hash2(i, j, 13), radius = 21 + 26 * size * size, top = 5 + 26 * hash2(i, j, 14) * (0.4 + size);
      const d = Math.hypot((x - cx) * (0.6 + 0.4 * hash2(i, j, 15)), z - cz) * (1 + 0.45 * noise(x / 24 + i, z / 24 + j) + 0.15 * noise(x / 9, z / 9));
      h = Math.max(h, lerp(-14, top * (1 + 0.45 * noise(x / 31 + 9, z / 31)) + 2 * noise(x / 9, z / 9), 1 - smoothstep(radius * 0.66, radius * 1.15, d)));
    }
    return h;
  }

  /** Land shape ignoring the road's own cut and fill. q: metres seaward of the road. */
  function natural(x, z, frame, q, pullAmount) {
    const W = regionsAt(frame.s, land), wild = W.forest || W.town || W.pass || W.fields;
    if (q > 0) {
      const edge = shoreline(z, pullAmount);
      const plateau = frame.y - 0.035 * q * (1 - 0.55 * W.fields) + 1.7 * fbm(x / 32, z / 32, 3) * smoothstep(8, 26, q);
      if (q < edge - 6) return plateau;
      let cove = smoothstep(0.35, 0.75, noise(z / 900, 40.2)); if (wild) cove = lerp(cove * (1 - W.pass), 1, W.town) * (1 - 0.8 * W.fields);
      let run = lerp(20 + 16 * (0.5 + 0.5 * noise(z / 120, 77)), 95, cove); if (W.pass) run = lerp(run, 60 + frame.y * 1.25, W.pass); if (W.town) run = lerp(run, 62, W.town);
      const t = (q - edge + 6 + 5 * fbm(x / 17, z / 17, 2)) / run;
      const drop = lerp(smoothstep(0, 1, t), clamp(t, 0, 1) ** 0.6, 0.35);
      // Ledges give the cliff faces strata instead of a smooth ramp.
      const ledge = 2.6 * noise(x / 21 + z / 34, drop * 5) * Math.sin(Math.PI * clamp(t, 0, 1));
      const seabed = -3 - 11 * smoothstep(edge + run * 0.7, edge + run + 170, q);
      let h = lerp(plateau, seabed + 1.4 * fbm(x / 26, z / 26, 2), drop) + ledge;
      const out = smoothstep(edge + run + 22, edge + run + 70, q) * (1 - smoothstep(420, 520, q));
      if (out > 0) h = Math.max(h, lerp(-14, stacks(x, z), out));
      return h;
    }
    const u = -q, D = x - frame.baseline;
    const far = lerp(u, Math.max(u * 0.5, D), smoothstep(60, 420, u));
    const foothills = far * 0.16 * (0.75 + 0.7 * noise(x / 270 + 5, z / 270)) + 15 * fbm(x / 140, z / 140, 4) * smoothstep(10, 120, u);
    const range = smoothstep(140, 2300, far);
    const mountains = 500 * range * ridged(x / 1500, z / 1500, far > 900 ? 3 : 4) + 60 * range * fbm2(x / 330, z / 330, 3);
    const valley = -13 * smoothstep(18, 70, u) * smoothstep(0.1, 0.6, noise(z / 340, 61)) * (1 - smoothstep(110, 330, u));
    if (!wild) return frame.y + Math.max(-frame.y + 3, foothills + valley) + mountains;
    // The town needs level ground behind the road; the pass has a wall of rock beside it and peaks above.
    const level = 1 - W.town * smoothstep(330, 170, u) - W.fields * 0.62 * smoothstep(1500, 500, u), // downs, not foothills
      crag = W.pass * (52 * smoothstep(9, 70, u) * (0.62 + 0.6 * noise(x / 60, z / 48)) + 26 * fbm(x / 34, z / 34, 3) * smoothstep(12, 40, u));
    return frame.y + Math.max(-frame.y + 3, (foothills + valley) * level) + mountains * (0.35 + 0.65 * level) * (1 - 0.62 * W.fields) + crag;
  }

  /** Ground height. `lod` skips the exact road projection for distant columns. */
  function height(x, z, info) { const s = road.sAtZ(z); if (info) info.spur = 99; return spurLand(s, x, z, sites.clear(s, x, z, pier.carve(x, z, levelled(s, x, z, coast(x, z, info)))), info); }
  /** Every stop stands on one plane, as steep along the road as the road is there and level across it, so that a fence is
   *  straight and nothing hangs in the air; with a hollow in it where there is to be water. */
  const pads = new Map(), at = {}, roadside = {};
  function pad(s) {
    if (scouting) return null; const n = Math.round((s - START_S) / 4200); for (let k = Math.max(0, n - 1); k <= n + 1; k++) { const v = viewpoint(k); if (Math.abs(v.s - s) > 62) continue; let p = pads.get(k); if (!p) { const f = road.at(v.s, {}), kind = plan(k), near = ['coin', 'hydrophone', 'foghorn'].includes(kind); p = { s: v.s, x: f.x, z: f.z, y: f.y - 0.14, cos: Math.cos(f.heading), sin: Math.sin(f.heading), heading: f.heading, grade: (road.at(v.s + 16, {}).y - road.at(Math.max(0, v.s - 16), {}).y) / 32, far: near ? 19.4 : 31, kind, bare: STOP_BARE[kind] ?? [], water: STOP_WATER[kind] ?? null }; pads.set(k, p); } return p; }
    return null;
  }
  const onPad = (p, x, z) => { const dx = x - p.x, dz = z - p.z; at.out = dz * p.sin - dx * p.cos; at.along = dx * p.sin + dz * p.cos; return at; }, ring = (e, out, along) => Math.hypot((out - e[0]) / e[2], (along - e[1]) / e[3]);
  function levelled(s, x, z, h) {
    const p = pad(s); if (!p) return h; const { out, along } = onPad(p, x, z), k0 = (1 - smoothstep(23, 44, Math.abs(along))) * smoothstep(5.4, 7.4, out) * (1 - smoothstep(p.far, p.far + 10, out)); if (k0 <= 0) return h; road.project(x, z, roadside); const k = k0 * smoothstep(5.4, 7.4, roadside.lateral); if (k <= 0) return h; // where the road bends round it, the road comes first
    let y = p.y + p.grade * along; if (p.water) y -= 0.75 * (1 - smoothstep(0.72, 1.06, ring(p.water, out, along))); return lerp(h, y, k);
  }
  /** Where nothing grows at a stop: under what is built, in the water, and no trees at all. */
  function bare(s, x, z, trees = false) { const p = pad(s); if (!p) return false; const { out, along } = onPad(p, x, z); if (trees) return out > 5 && out < p.far + 4 && Math.abs(along) < 27; return (p.water && ring(p.water, out, along) < 1.12) || p.bare.some(e => ring(e, out, along) < 1); }

  // --- Forks: the other road, as far as its tunnel ---------------------------------------------------------------------------
  const spurs = new Map(), spurAt = {}, spurOn = {};
  /** The fork ahead or beside s that has a second road here, with that road; or null. A road that has gone through has none. */
  function spur(s) { const k = regions.forkNear(s); if (!k || k.taken || s < k.s - 12 || s > k.s + 1000) return null; let p = spurs.get(k.n); if (!p) { const { turns, ...rest } = road.options; p = { fork: k, road: createRoad({ ...rest, turns: [...Array.from({ length: k.n }, (_, i) => turns[i] ?? 0), 1] }) }; spurs.set(k.n, p); } return p; }
  /** Where (x, z) lies along the second road, if it is near it: `s` and `lateral` of that road. */
  function besideSpur(s, x, z, out, reach = 72) { const p = spur(s); if (!p) return null; const at = p.road.at(p.road.sAtZ(z), spurAt); if (Math.abs((at.x - x) * Math.cos(at.heading)) > reach) return null; p.road.project(x, z, out); out.d = out.s - p.fork.s; return out.d > 1 && out.d < 960 ? p : null; }
  /** Land over a tunnel: high enough to hold it, a hill of its own if there was none. Open before the portal, and wider so to the sides. */
  function hill(h, y, lat, d, x, z, exit) {
    const back = 34 * smoothstep(9, 30, lat), over = smoothstep(FORK.portal - back - 1, FORK.portal - back * 0.2 + 1, d) * (1 - smoothstep(FORK.exit + back * 0.2 - 1, FORK.exit + back + 1, d)) * (exit ? 1 : 1 - smoothstep(850, 935, d));
    if (over <= 0) return null; return [over, Math.max(h, lerp(h, y + 10.5 + 3 * noise(x / 27, z / 27) + 2, 1 - smoothstep(24, 54, lat)))];
  }
  function spurLand(s, x, z, h, info) {
    if (!besideSpur(s, x, z, spurOn) || spurOn.d > 940) return h; const p = spurOn, lat = Math.abs(p.lateral); if (info && p.d < FORK.portal + 14) info.spur = lat;
    road.at(s, zFrame); const own = Math.abs((zFrame.x - x) * Math.cos(zFrame.heading)), side = lerp(p.y - 0.12 - 0.05 * Math.max(0, lat - HALF_WIDTH), h, Math.max(smoothstep(HALF_WIDTH + 1.6, HALF_WIDTH + 18, lat), 1 - smoothstep(HALF_WIDTH + 0.6, HALF_WIDTH + 5, own))), up = hill(h, p.y, lat, p.d, x, z, false), under = Math.min(side, lerp(p.y + p.bank * clamp(p.lateral, -HALF_WIDTH, HALF_WIDTH) - 0.1, Math.max(side, p.y), smoothstep(HALF_WIDTH + 0.2, HALF_WIDTH + 3, lat))); return up ? lerp(under, up[1], up[0]) : under;
  }
  /** Every tunnel mouth that can be seen from the road between s0 and s1: which road, where on it, and which way is in. */
  function portals(s0, s1) { const out = [], k = regions.forkNear(s0); for (const f of new Set([k, regions.forkNear(s1)])) { if (!f) continue; if (f.taken) { const s = f.s + FORK.exit; if (s >= s0 && s < s1) out.push({ road, s, way: -1, fork: f }); } else { const p = spur(f.s), s = f.s + FORK.portal, own = road.sAtZ(p.road.at(s, {}).z); if (own >= s0 && own < s1) out.push({ road: p.road, s, way: 1, fork: f }); } } return out; }
  /** The same, but standing on whatever has been built there: for cameras. */
  /** Height of the land as it is drawn. Close beside a second road the points lie closer than the lattice knows; there it is the exact height. */
  const lattice = createLattice(road, height), beside = {};
  function drawn(x, z) {
    const z0 = Math.floor(z / CHUNK) * CHUNK, two = spur(road.sAtZ(z0)) ?? spur(road.sAtZ(z0 + CHUNK)); if (two) { two.road.at(Math.max(two.fork.s, two.road.sAtZ(z)), beside); if (Math.abs(x - beside.x) < 26) return height(x, z); }
    return lattice(x, z);
  }
  function top(x, z) { surface(x, z, under); if (under.tunnel) return under.height; const h = drawn(x, z), p = pier.at(x, z, stand) ?? sites.at(road.sAtZ(z), x, z, stand); return p ? Math.max(h, p.height) : h; }
  /** The inlet under the bridge, and the river valley it comes down. */
  function coast(x, z, info) {
    const g0 = shore(x, z, info), s = road.sAtZ(z), g = bridgeNear(s), h = g.kind === 'viaduct' ? railbed(g, s, x, z, g0) : g0; if (s <= g.from || s >= g.to) return h; road.at(s, zFrame);
    // Its sides lean back further the further inland, so it runs up into the hills as a valley, not as a trench.
    const u = -(zFrame.x - x) * Math.cos(zFrame.heading), long = g.to - g.from, lean = Math.min(75, long * 0.27) + 0.8 * Math.min(1, long / 820) * Math.max(0, u - 30), b = smoothstep(g.from, g.from + lean, s) * (1 - smoothstep(g.to - lean, g.to, s));
    return Math.min(h, lerp(h, -9 + 1.5 * noise(x / 40, z / 40), b * (1 - smoothstep(160, 900, u))));
  }
  const bedAt = {};
  /** The ground under the railway beside a viaduct: level with the track, then a hill for it to vanish into. */
  function railbed(g, s, x, z, h) {
    if (Math.max(g.from - s, s - g.to) > TRACK.reach + TRACK.hill + 60) return h; road.at(s, bedAt); if (Math.abs((bedAt.x - x) * Math.cos(bedAt.heading) - TRACK.d) > 40) return h;
    road.project(x, z, bedAt); const out = Math.max(g.from - bedAt.s, bedAt.s - g.to), o = Math.abs(bedAt.lateral - TRACK.d); if (out <= -12 || out > TRACK.reach + TRACK.hill + 30 || o > 26) return h; const y = bedAt.y + TRACK.lift; // square to the road, as the track is built, whichever way the road runs
    const bed = lerp(h, y - 0.75, (1 - smoothstep(3.6, 11, o)) * smoothstep(-12, -2, out)), over = smoothstep(TRACK.reach + 9, TRACK.reach + 14, out) * (1 - smoothstep(TRACK.reach + TRACK.hill - 25, TRACK.reach + TRACK.hill + 25, out)); return over > 0 ? lerp(out > TRACK.reach + 14 ? lerp(bed, h, smoothstep(TRACK.reach + 14, TRACK.reach + 40, out)) : bed, Math.max(h, y + 8.6 + 1.2 * noise(x / 9, z / 9)), over * (1 - smoothstep(6, 9.6, o))) : bed;
  }
  /** Is this spot kept clear for the railway? */
  const railway = (s, d) => { const g = bridgeNear(s); return g.kind === 'viaduct' && s > g.from - TRACK.reach - TRACK.hill && s < g.to + TRACK.reach + TRACK.hill && Math.abs(d - TRACK.d) < 9; };
  function shore(x, z, info) {
    const s = road.sAtZ(z);
    road.at(s, zFrame);
    const p = pulloff(s);
    const q = (zFrame.x - x) * Math.cos(zFrame.heading);
    if (Math.abs(q) > 75) {
      if (info) { info.lateral = q; info.pull = 0; info.s = s; }
      return sites.level(s, x, z, natural(x, z, zFrame, q, p));
    }
    road.project(x, z, nearFrame);
    const d = nearFrame.lateral, flatSea = HALF_WIDTH + 1.5 + pulloff(nearFrame.s) * 13 + apron(nearFrame.s) * 10, flatLand = HALF_WIDTH + 2.1;
    if (info) { info.lateral = d; info.s = nearFrame.s; info.pull = pulloff(nearFrame.s); }
    const land = sites.level(s, x, z, natural(x, z, zFrame, q, p));
    const edge = d > 0 ? flatSea : flatLand;
    // At a place the forecourt is level a few steps from the tarmac: what stands there is built level, and would hang over a falling verge.
    let t = smoothstep(edge, edge + (d > 0 ? 13 : 20), Math.abs(d)); const firm = sites.hold(s, x, z); if (firm > 0) t = Math.max(t, lerp(t, smoothstep(HALF_WIDTH + 0.9, HALF_WIDTH + 6, Math.abs(d)), firm));
    // Verge falls away slightly so rain and grass both have somewhere to go.
    const verge = nearFrame.y + nearFrame.bank * clamp(d, -HALF_WIDTH, HALF_WIDTH) - 0.09 - 0.05 * Math.max(0, Math.abs(d) - HALF_WIDTH);
    const bored = regions.forkNear(nearFrame.s); if (bored?.taken) { const up = hill(land, nearFrame.y, Math.abs(d), nearFrame.s - bored.s, x, z, true); if (up) return lerp(lerp(verge, land, t), up[1], up[0]); }
    return lerp(verge, land, t);
  }

  /** What a tyre rests on. Fills `out` with height, offroad and road frame. */
  function surface(x, z, out = {}) {
    road.project(x, z, pull); out.side = out.tunnel = false; const own = Math.abs(pull.lateral), other = {}, fork = besideSpur(pull.s, x, z, other, 16);
    if (fork && !(own <= HALF_WIDTH && other.d < FORK.portal)) {
      const lat = Math.abs(other.lateral), bore = other.d >= FORK.portal; if (bore ? lat < HALF_WIDTH + 2.5 : lat < own) {
        out.lateral = other.lateral; out.s = other.s; out.heading = other.heading; out.curvature = other.curvature; out.gravel = 0; out.part = null; out.side = true; out.tunnel = bore; out.offroad = !bore && lat > HALF_WIDTH + 0.5 && !(own < HALF_WIDTH + 7 && lat < HALF_WIDTH + 7);
        out.height = bore || lat <= HALF_WIDTH ? other.y + other.bank * other.lateral : lerp(other.y, height(x, z), smoothstep(HALF_WIDTH, HALF_WIDTH + 0.7, lat)); return out; } }
    if (road.tunnel(pull.s) && own < HALF_WIDTH + 2.5) { out.lateral = pull.lateral; out.s = pull.s; out.heading = pull.heading; out.curvature = pull.curvature; out.gravel = 0; out.part = null; out.offroad = false; out.tunnel = true; out.height = pull.y + pull.bank * pull.lateral; return out; }
    const d = pull.lateral, a = Math.abs(d);
    out.lateral = d; out.s = pull.s; out.heading = pull.heading; out.curvature = pull.curvature;
    out.gravel = 0; out.part = null;
    if (d > HALF_WIDTH - 0.2 && pier.at(x, z, stand)) { // onto the ramp: a seam no wheel can feel
      const k = smoothstep(HALF_WIDTH - 0.2, HALF_WIDTH + 1.4, a); out.height = lerp(pull.y + pull.bank * Math.min(d, HALF_WIDTH), stand.height, k); out.offroad = stand.offroad; out.part = stand.part; return out; }
    if (d > HALF_WIDTH - 0.2 && sites.at(pull.s, x, z, stand)) { out.height = lerp(pull.y + pull.bank * Math.min(d, HALF_WIDTH), stand.height, smoothstep(HALF_WIDTH - 0.2, HALF_WIDTH + 1.4, a)); out.offroad = false; out.part = 'quay'; return out; }
    if (a <= HALF_WIDTH) { out.height = pull.y + pull.bank * d; out.offroad = false; return out; }
    const paved = pull.y + pull.bank * clamp(d, -HALF_WIDTH, HALF_WIDTH);
    const p = pulloff(pull.s);
    const ground = sites.edge(pull.s, x, z, drawn(x, z));
    out.height = lerp(paved, ground, smoothstep(HALF_WIDTH, HALF_WIDTH + 0.7, a));
    out.offroad = a > HALF_WIDTH + 0.5 && !(fork && a < HALF_WIDTH + 7 && Math.abs(other.lateral) < HALF_WIDTH + 7) && !(d > 0 && d < HALF_WIDTH + 13 && p > 0.5);
    out.gravel = d > 0 && d < HALF_WIDTH + 13 && p > 0.5 ? 1 : 0;
    if (a < 80 && sites.paved(pull.s, x, z) > 0.5) { out.offroad = false; out.gravel = 1; } // a forecourt
    return out;
  }

  /** Metres of verge before a dangerous drop, for guard rails. */
  function dropOnSeaSide(frame) {
    const rx = -Math.cos(frame.heading), rz = Math.sin(frame.heading);
    return frame.y - height(frame.x + rx * 24, frame.z + rz * 24);
  }

  const railCache = new Map();
  /** Guard rail wherever the sea-side verge ends in a drop. 16 m sections. */
  function hasRail(s) {
    if (pier.mouth(s) || sites.mouth(s, -1) || regions.inFork(s, 20, 760) || onBridge(s) || onBridge(s + 16) || onBridge(s - 16)) return false;
    const i = Math.floor(s / 16);
    let r = railCache.get(i);
    if (r === undefined) {
      const need = k => { const f = road.at(k * 16 + 8, {}); return pulloff(k * 16 + 8) < 0.01 && dropOnSeaSide(f) > 3.2; };
      r = need(i) || (need(i - 1) && need(i + 1)); railCache.set(i, r);
    }
    return r;
  }

  const made = { fields, bay, stopCountry: n => (n === 0 ? 'cliffs' : stopCountry(planned(n)).name), railway, pier, sites, spur, portals, top, wallAt, span, onBridge, outlook: (...a) => { const look = outlook(...a); let r; do r = look.next(); while (!r.done); return r.value; }, hasRail, lighthouse, height, pad, bare, drawn, surface, pulloff, viewpoint, prepare, shoreline, dropOnSeaSide, noise, fbm };
  made.boards = createBoards({ road, terrain: made, seed }); return made;
}

export const START_S = 2400;
