// Coastal terrain as a pure function of (x, z): mountains inland on the left,
// the road on a shelf, cliffs, coves and sea stacks on the right.
import { clamp, createNoise, hash2, lerp, smoothstep } from './noise.js';
import { CITY_HALF, createRoad, HALF_WIDTH } from './road.js';
import { FORK } from './regions.js';
import { createPier } from './places.js';
import { createSites } from './sites.js';

export const SEA_LEVEL = 0;
const STACK_CELL = 120;

export function createTerrain(road, seed = 1) {
  const { regions } = road, regionsAt = regions.at, bridgeNear = regions.bridgeNear;
  const { noise, fbm, ridged } = createNoise(seed + 1234);
  const { fbm: fbm2 } = createNoise(seed + 991);
  const stackFrame = {}, zFrame = {}, nearFrame = {}, pull = {};
  const viewpoints = new Map(), lights = new Map(); let scouting = false;

  /** What a person standing at the rail would see: open sea, headlands, and how near the drop is. */
  function outlook(s, lateral = 17) {
    const f = road.at(s, {}), x = f.x - Math.cos(f.heading) * lateral, z = f.z + Math.sin(f.heading) * lateral, eye = f.y + 1.6; let sea = 0, land = 0, blocked = 0, breaks = 0, last = null, drop = 90; const layers = new Set(), n = 21;
    for (let i = 0; i < n; i++) { const a = f.heading - Math.PI / 2 + (i / (n - 1) - 0.5) * 3.4, dx = Math.sin(a), dz = Math.cos(a); let top = -1, at = 0; for (let d = 14; d < 2300; d *= 1.2) { const y = height(x + dx * d, z + dz * d), e = (Math.max(y, 0) - eye) / d; if (i === 10 && y < 2) drop = Math.min(drop, d); if (y > 1 && e > top) { top = e; at = d; } } const shut = top > 0.003; if (!shut) sea++; else if (at > 110) { land++; layers.add(Math.round(Math.log(at) * 2)); } else blocked++; if (last !== null && shut !== last) breaks++; last = shut; }
    return { sea: sea / n, land: land / n, blocked: blocked / n, breaks, layers: layers.size, drop, height: eye, bend: Math.abs(f.curvature) };
  }
  /** Best mix nearby: plenty of sea, but framed by headlands, with the edge close and the road straight. */
  function scout(near) {
    // This can be triggered from inside height(), so its scratch values must survive.
    const shared = [zFrame, nearFrame, pull, stackFrame], kept = shared.map(o => ({ ...o })); let best = near, top = -1e9; scouting = true;
    // Never in the woods, on a bridge or at the carnival's turn-off; if that leaves nothing close by, look further.
    if (regions.at(near, {}).city > 0) { scouting = false; shared.forEach((o, i) => Object.assign(o, kept[i])); return cityStop(near); }
    const no = s => { const P = pier.near(s); return regions.shut(s) || regions.at(s, urb).city > 0 || (!!P && Math.abs(P.s - s) < 330) || sites.near(s).some(p => p.sea && Math.abs(p.s - s) < 150); }; let spots = []; for (const far of regions.cities.length ? [560, 980, 1540, 2300, 3000] : [560, 980, 1540]) { for (let s = near - far; s <= near + far; s += 140) if (!no(s)) spots.push(s); if (spots.length) break; }
    for (const s of spots) { const o = outlook(s), score = o.layers * 0.55 + Math.min(o.breaks, 5) * 0.35 - Math.abs(o.sea - 0.62) * 3.2 - o.blocked * 5 - o.drop * 0.012 + Math.min(o.height, 45) * 0.018 - o.bend * 160; if (score > top) { top = score; best = s; } }
    scouting = false; shared.forEach((o, i) => Object.assign(o, kept[i])); return best;
  }

  /** In the city: the harbour if it is near, or a gap between the towers; on a straight, and never on the raised road. */
  function cityStop(near) {
    let best = near, top = -1e9; const q = {}, f = {}; for (const far of [1750, 2500, 3300]) { if (top > -1e9) break; for (let s = near - far; s <= near + far; s += 50) { if (regions.shut(s) || regions.wide(s) < 1) continue; regions.quarter(s - 260, q); let sky = q.skyway; regions.quarter(s + 260, q); sky += q.skyway; if (sky > 0) continue; regions.quarter(s, q); let bend = 0; for (const d of [-60, 0, 60]) bend = Math.max(bend, Math.abs(road.at(s + d, f).curvature)); const score = q.harbour * 2 - bend * 400 - Math.abs(s - near) / 1500; if (score > top) { top = score; best = s; } } } return best;
  }
  /** 0 to 1: the open place around an overlook in the city, with a clear view to the water. */
  function plaza(s) { if (scouting || regions.at(s, urb).city < 0.5) return 0; let best = 0; const n = Math.round((s - START_S) / 4200); for (let k = Math.max(0, n - 1); k <= n + 1; k++) best = Math.max(best, 1 - smoothstep(80, 190, Math.abs(s - viewpoint(k).s))); return best; }
  /** How far the road stands above the ground here: only the city's raised road does, on pillars. */
  const urb = {}, quarters = {}, stilts = f => (regions.at(f.s, urb).city > 0 && f.y > 18 ? (f.y - 17) * smoothstep(0, 1, regions.quarter(f.s, quarters).skyway * 4) : 0);
  /** Where the quay's edge is, metres from the road, or 0 where the city does not come down to the water. */
  function quay(s) { if (regions.at(s, urb).city < 1 || regions.wide(s) < 1) return 0; const open = Math.max(regions.quarter(s, quarters).harbour, plaza(s)), k = regions.forkNear(s); return open > 0.75 && !(k?.city && s > k.s - 60 && s < k.s + 1300) ? shoreline(road.at(s, {}).z, 0) : 0; }
  /** Does the barrier stand at s, on the sea side (1) or inland (-1)? It opens for the way out and for an overlook. */
  function barrier(s, side) { if (regions.wide(s) < 0.02) return false; if (side < 0) return true; const k = regions.forkNear(s); return !(k?.city && s > k.s + 124 && s < k.s + 156) && pulloff(s) <= 0; }

  /** Scenic pull-offs on the sea side, roughly every 4 km (index 0 is the start). */
  function viewpoint(n) {
    let v = viewpoints.get(n);
    if (!v) { v = { s: START_S }; viewpoints.set(n, v); if (n > 0) v.s = scout(START_S + n * 4200 + (hash2(n, 5, seed) - 0.5) * 900); }
    return v;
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

  const land = {}, shape = {}, walls = {}, sites = createSites({ road, seed });
  /** Where a low wall runs along the sea side of the road: metres from the centre line, or 0 for none. In the town it has
   *  openings, wide enough to drive down to the beach. */
  function wallAt(s) {
    const w = regionsAt(s, walls); if (sites.mouth(s, -1, 1)) return 0; if (w.town >= 0.5) return pulloff(s) > 0 || pulloff(s + 4) > 0 || pulloff(s - 4) > 0 || s % 260 < 16 ? 0 : 14.5;
    return w.pass >= 0.25 && !hasRail(s) && pulloff(s) <= 0.01 ? HALF_WIDTH + 1.55 : 0;
  }
  /** 0 to 1: how far out over the inlet the bridge is at s. */
  function span(s) { const b = bridgeNear(s); return smoothstep(b.from, b.from + 75, s) * (1 - smoothstep(b.to - 75, b.to, s)); }
  const onBridge = s => span(s) > 0.02;

  /** Distance from the road's centre to the edge of the land: woods stand well back from the sea, the pass hangs over it. */
  function shoreline(z, pullAmount) {
    const w = regionsAt(road.sAtZ(z), shape), plain = cliffline(z, pullAmount) + 195 * regions.parting(road.sAtZ(z)); if (w.city) { const at = road.sAtZ(z), open = Math.max(regions.quarter(at, quarters).harbour, plaza(at)); return lerp(plain, lerp(178, 44, open) + 170 * regions.parting(at), w.city); } if (!(w.forest || w.town || w.pass)) return plain;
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
      const f = road.at(at, {}), off = regions.at(at, {}).city > 0 ? 9000 : Math.max(215, shoreline(f.z, 0) + 150) + 60 * hash2(n, 9, seed);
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
    const W = regionsAt(frame.s, land), wild = W.forest || W.town || W.pass || W.city;
    if (q > 0) {
      const edge = shoreline(z, pullAmount);
      const plateau = frame.y - 0.035 * q * (1 - 0.6 * W.city) + 1.7 * fbm(x / 32, z / 32, 3) * smoothstep(8, 26, q);
      if (q < edge - 6) return plateau;
      let cove = smoothstep(0.35, 0.75, noise(z / 900, 40.2)); if (wild) cove = lerp(cove * (1 - W.pass), 1, Math.max(W.town, W.city));
      let run = lerp(20 + 16 * (0.5 + 0.5 * noise(z / 120, 77)), 95, cove); if (W.pass) run = lerp(run, 60 + frame.y * 1.25, W.pass); if (W.town) run = lerp(run, 62, W.town); if (W.city) run = lerp(run, 14, W.city); // a quay, not a beach
      const t = (q - edge + 6 + 5 * fbm(x / 17, z / 17, 2)) / run;
      const drop = lerp(smoothstep(0, 1, t), clamp(t, 0, 1) ** 0.6, 0.35);
      // Ledges give the cliff faces strata instead of a smooth ramp.
      const ledge = 2.6 * noise(x / 21 + z / 34, drop * 5) * Math.sin(Math.PI * clamp(t, 0, 1));
      const seabed = -3 - 11 * smoothstep(edge + run * 0.7, edge + run + 170, q);
      let h = lerp(plateau, seabed + 1.4 * fbm(x / 26, z / 26, 2), drop) + ledge;
      const out = smoothstep(edge + run + 22, edge + run + 70, q) * (1 - smoothstep(420, 520, q));
      if (out > 0 && W.city < 0.5) h = Math.max(h, lerp(-14, stacks(x, z), out));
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
    const level = 1 - W.town * smoothstep(330, 170, u) - W.city * smoothstep(480, 270, u), crag = W.pass * (52 * smoothstep(9, 70, u) * (0.62 + 0.6 * noise(x / 60, z / 48)) + 26 * fbm(x / 34, z / 34, 3) * smoothstep(12, 40, u));
    return frame.y + Math.max(-frame.y + 3, (foothills + valley) * level) + mountains * (0.35 + 0.65 * level) * (1 - 0.8 * W.city) + crag;
  }

  /** Ground height. `lod` skips the exact road projection for distant columns. */
  function height(x, z, info) { const s = road.sAtZ(z); if (info) info.spur = 99; return spurLand(s, x, z, sites.clear(s, x, z, pier.carve(x, z, coast(x, z, info))), info); }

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
    road.at(s, zFrame); const own = Math.abs((zFrame.x - x) * Math.cos(zFrame.heading)), HALF = road.half(s), side = lerp(p.y - 0.12 - 0.05 * Math.max(0, lat - HALF_WIDTH), h, Math.max(smoothstep(HALF_WIDTH + 1.6, HALF_WIDTH + 18, lat), 1 - smoothstep(HALF + 0.6, HALF + 5, own))), up = hill(h, p.y, lat, p.d, x, z, false), under = Math.min(side, lerp(p.y + p.bank * clamp(p.lateral, -HALF_WIDTH, HALF_WIDTH) - 0.1, Math.max(side, p.y), smoothstep(HALF_WIDTH + 0.2, HALF_WIDTH + 3, lat))); return up ? lerp(under, up[1], up[0]) : under;
  }
  /** Every tunnel mouth that can be seen from the road between s0 and s1: which road, where on it, and which way is in. */
  function portals(s0, s1) { const out = [], k = regions.forkNear(s0); for (const f of new Set([k, regions.forkNear(s1)])) { if (!f) continue; if (f.taken) { const s = f.s + FORK.exit; if (s >= s0 && s < s1) out.push({ road, s, way: -1, fork: f }); } else { const p = spur(f.s), s = f.s + FORK.portal, own = road.sAtZ(p.road.at(s, {}).z); if (own >= s0 && own < s1) out.push({ road: p.road, s, way: 1, fork: f }); } } return out; }
  /** The same, but standing on whatever has been built there: for cameras. */
  function top(x, z) { surface(x, z, under); if (under.tunnel) return under.height; const h = height(x, z), p = pier.at(x, z, stand) ?? sites.at(road.sAtZ(z), x, z, stand); return p ? Math.max(h, p.height) : h; }
  /** The inlet under the bridge, and the river valley it comes down. */
  function coast(x, z, info) {
    const h = shore(x, z, info), s = road.sAtZ(z), g = bridgeNear(s); if (s <= g.from || s >= g.to) return h; road.at(s, zFrame);
    // Its sides lean back further the further inland, so it runs up into the hills as a valley, not as a trench.
    const u = -(zFrame.x - x) * Math.cos(zFrame.heading), lean = 75 + 0.8 * Math.max(0, u - 30), b = smoothstep(g.from, g.from + lean, s) * (1 - smoothstep(g.to - lean, g.to, s));
    return Math.min(h, lerp(h, -9 + 1.5 * noise(x / 40, z / 40), b * (1 - smoothstep(160, 900, u))));
  }
  function shore(x, z, info) {
    const s = road.sAtZ(z);
    road.at(s, zFrame); zFrame.y -= stilts(zFrame);
    const p = pulloff(s);
    const q = (zFrame.x - x) * Math.cos(zFrame.heading);
    if (Math.abs(q) > 75) {
      if (info) { info.lateral = q; info.pull = 0; info.s = s; }
      return sites.level(s, x, z, natural(x, z, zFrame, q, p));
    }
    road.project(x, z, nearFrame); nearFrame.y -= stilts(nearFrame);
    const d = nearFrame.lateral, wide = regions.wide(nearFrame.s), HALF = HALF_WIDTH + (CITY_HALF - HALF_WIDTH) * wide, flatSea = HALF + 1.5 + 4 * wide + pulloff(nearFrame.s) * 13, flatLand = HALF + 2.1 + 4 * wide;
    if (info) { info.lateral = d; info.s = nearFrame.s; info.pull = pulloff(nearFrame.s); }
    const land = sites.level(s, x, z, natural(x, z, zFrame, q, p));
    const edge = d > 0 ? flatSea : flatLand;
    const t = smoothstep(edge, edge + (d > 0 ? 13 : 20), Math.abs(d));
    // Verge falls away slightly so rain and grass both have somewhere to go.
    const verge = nearFrame.y + nearFrame.bank * clamp(d, -HALF, HALF) - 0.09 - 0.05 * Math.max(0, Math.abs(d) - HALF);
    const bored = regions.forkNear(nearFrame.s); if (bored?.taken) { const up = hill(land, nearFrame.y, Math.abs(d), nearFrame.s - bored.s, x, z, true); if (up) return lerp(lerp(verge, land, t), up[1], up[0]); }
    return lerp(verge, land, t);
  }

  /** What a tyre rests on. Fills `out` with height, offroad and road frame. */
  function surface(x, z, out = {}) {
    road.project(x, z, pull); out.side = out.tunnel = out.ramp = false; out.wide = out.slip = 0; const own = Math.abs(pull.lateral), HALF = road.half(pull.s), other = {}, fork = besideSpur(pull.s, x, z, other, 16);
    const slip = regions.slip(pull.s); if (fork && !((own <= HALF || (pull.lateral > 0 && own <= HALF + slip)) && other.d < FORK.portal)) {
      const lat = Math.abs(other.lateral), bore = other.d >= FORK.portal; if (bore ? lat < HALF_WIDTH + 2.5 : lat < own) {
        out.lateral = other.lateral; out.s = other.s; out.heading = other.heading; out.curvature = other.curvature; out.gravel = 0; out.part = null; out.side = true; out.tunnel = bore; out.offroad = !bore && lat > HALF_WIDTH + 0.5 && !(own < HALF + 7 && lat < HALF_WIDTH + 7); out.ramp = !!fork.fork.city && other.d > 196 && !bore;
        out.height = bore || lat <= HALF_WIDTH ? other.y + other.bank * other.lateral : lerp(other.y, height(x, z), smoothstep(HALF_WIDTH, HALF_WIDTH + 0.7, lat)); return out; } }
    if (road.tunnel(pull.s) && own < HALF_WIDTH + 2.5) { out.lateral = pull.lateral; out.s = pull.s; out.heading = pull.heading; out.curvature = pull.curvature; out.gravel = 0; out.part = null; out.offroad = false; out.tunnel = true; out.height = pull.y + pull.bank * pull.lateral; return out; }
    const d = pull.lateral, a = Math.abs(d); out.slip = slip; out.wide = regions.wide(pull.s);
    out.lateral = d; out.s = pull.s; out.heading = pull.heading; out.curvature = pull.curvature;
    out.gravel = 0; out.part = null;
    if (d > HALF_WIDTH - 0.2 && pier.at(x, z, stand)) { // onto the ramp: a seam no wheel can feel
      const k = smoothstep(HALF_WIDTH - 0.2, HALF_WIDTH + 1.4, a); out.height = lerp(pull.y + pull.bank * Math.min(d, HALF_WIDTH), stand.height, k); out.offroad = stand.offroad; out.part = stand.part; return out; }
    if (d > HALF_WIDTH - 0.2 && sites.at(pull.s, x, z, stand)) { out.height = lerp(pull.y + pull.bank * Math.min(d, HALF_WIDTH), stand.height, smoothstep(HALF_WIDTH - 0.2, HALF_WIDTH + 1.4, a)); out.offroad = false; out.part = 'quay'; return out; }
    if (d > 30 && out.wide === 1) { const e = quay(pull.s); if (e && d > e - 8 && d < e + 10) { const f = pull.heading, x9 = x + Math.cos(f) * (d - e + 9), z9 = z - Math.sin(f) * (d - e + 9); out.height = Math.min(pull.y, Math.max(pull.y - 2.6, height(x9, z9) + 0.12)); out.offroad = false; return out; } } // on the quay
    if (a <= HALF || (d > 0 && a <= HALF + slip)) { out.height = pull.y + pull.bank * d; out.offroad = false; return out; }
    const paved = pull.y + pull.bank * clamp(d, -HALF, HALF);
    const p = pulloff(pull.s);
    const ground = height(x, z);
    out.height = lerp(paved, ground, smoothstep(HALF, HALF + 0.7, a));
    out.offroad = a > HALF + 0.5 && !(fork && a < HALF + 7 && Math.abs(other.lateral) < HALF_WIDTH + 7) && !(d > 0 && d < HALF + 13 && p > 0.5);
    out.gravel = d > 0 && d < HALF + 13 && p > 0.5 ? 1 : 0;
    if (d < 0 && a < 80 && sites.paved(pull.s, x, z) > 0.5) { out.offroad = false; out.gravel = 1; } // a forecourt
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
    if (regions.wide(s) > 0 || pier.mouth(s) || sites.mouth(s, -1) || regions.inFork(s, 20, 760) || onBridge(s) || onBridge(s + 16) || onBridge(s - 16)) return false;
    const i = Math.floor(s / 16);
    let r = railCache.get(i);
    if (r === undefined) {
      const need = k => { const f = road.at(k * 16 + 8, {}); return pulloff(k * 16 + 8) < 0.01 && dropOnSeaSide(f) > 3.2; };
      r = need(i) || (need(i - 1) && need(i + 1)); railCache.set(i, r);
    }
    return r;
  }

  return { barrier, quay, plaza, stilts, pier, sites, spur, portals, top, wallAt, span, onBridge, outlook, hasRail, lighthouse, height, surface, pulloff, viewpoint, shoreline, dropOnSeaSide, noise, fbm };
}

export const START_S = 2400;
