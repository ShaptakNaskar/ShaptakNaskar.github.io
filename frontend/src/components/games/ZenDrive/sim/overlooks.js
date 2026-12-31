// Overlooks: a coin viewer at the rail and one thing out there to find with it.
// The weathervane by the road is the shape of what is waiting, so each stop is
// different and can be read from a long way off.
import { hash2 } from './noise.js';
import { HALF_WIDTH } from './road.js';
import { createStopPlan } from './stops.js';

// off: how far it can sit to either side of straight out (rad); d: metres; y: height above the sea.
export const SIGHTS = {
  whale: { size: 14, seek: 'a whale', name: 'Humpback whale', line: 'She sleeps with half her brain at a time.', d: 250, y: 0, off: [0.20, 0.55], radius: 9 },
  sail: { size: 11, seek: 'a red sail', name: 'The red sail', line: 'Out most evenings. Nobody has seen her come in.', d: 300, y: 0, off: [0.22, 0.62], radius: 8 },
  balloon: { size: 27, seek: 'a balloon', name: 'Hot-air balloon', line: 'No engine, no steering, no hurry.', d: 520, y: 78, off: [0.25, 0.70], radius: 16, fair: true },
  trawler: { size: 17, seek: 'a trawler', name: 'The last trawler', line: 'Home before the cafe shuts.', d: 360, y: 0, off: [0.22, 0.62], radius: 10 },
  wreck: { size: 24, seek: 'a shipwreck', name: 'Wreck on the bar', line: 'Aground since before the road was built.', d: 235, y: -0.7, off: [0.24, 0.58], radius: 13 },
  biplane: { size: 10, seek: 'an old plane', name: 'Mail plane', line: 'Same loop every day. There is no mail.', d: 300, y: 52, off: [0.10, 0.40], radius: 13, fair: true },
};
export const STORM_LINE = 'Nothing flies in this. She still goes out.';
const KINDS = Object.keys(SIGHTS);

/** What stands in the lay-by itself, inside the rail, as [x, z, r]; the rest is behind it. */
export const STOP_SOLIDS = { panorama: [[15.6, 13.6, 0.6]], tripod: [[17, 4.4, 0.4]], carwash: [-5.4, 5.4].flatMap(z => [8.3, 16.4].map(x => [x, z, 0.4])), rainbarn: [...[-7.6, 0, 7.6].flatMap(z => [7.6, 17].map(x => [x, z, 0.3])), [16.2, 4.4, 0.9], [16.2, -5.6, 1]] };
export const RAIL = HALF_WIDTH + 13.4; // where the low rail stands, metres from the road's centre

export function createOverlooks({ road, terrain, seed = 1 }) {
  const plan = createStopPlan({ country: terrain.stopCountry, seed }), cache = new Map(), spot = (s, lateral, out = {}) => { const f = road.at(s, {}); out.x = f.x - Math.cos(f.heading) * lateral; out.z = f.z + Math.sin(f.heading) * lateral; out.y = terrain.height(out.x, out.z); out.heading = f.heading; return out; };
  /** Six different sights in every run of six, in an order that depends on the road. */
  function kind(n) { const round = Math.floor(n / KINDS.length), order = KINDS.map((k, i) => [n === 0 && round === 0 && k === 'whale' ? -1 : hash2(round, i, seed + 71), k]).sort((a, b) => a[0] - b[0]); const list = order.map(o => o[1]); if (round === 0) { list.splice(list.indexOf('whale'), 1); list.unshift('whale'); } return list[n % KINDS.length]; }
  function get(n) { let o = cache.get(n); if (o) return o; const steps = early?.n === n ? early.steps : work(n); let r; do r = steps.next(); while (!r.done); cache.set(n, o = r.value); return o; }
  /** One small step towards get(n). Called every frame for the stop after next: done at once it is a pause of a third of a second on a slow computer. */
  let early = null;
  // The ground at a stop asks where its neighbours are, so the one beyond must be known as well, or it is looked for in that same frame.
  function prepare(n) { if (cache.has(n) || !terrain.prepare(n) || !terrain.prepare(n + 1)) return; if (early?.n !== n) early = { n, steps: work(n) }; const r = early.steps.next(); if (r.done) { cache.set(n, r.value); early = null; } }
  function* work(n) {
    const { s } = terrain.viewpoint(n), what = kind(Array.from({ length: n }, (_, i) => plan(i)).filter(k => k === 'coin').length), info = SIGHTS[what], viewer = spot(s + 2, RAIL - 0.75), eye = viewer.y + 1.52, out = viewer.heading - Math.PI / 2;
    // Put it where the rail really has a clear line to it.
    // Checked down to the waterline and across its whole beat, since boats move and a storm puts a trawler here.
    const seen = function* (a, d) { let worst = 1e9; for (const side of [-0.08, 0, 0.08]) { const tx = viewer.x + Math.sin(out + a + side) * d, tz = viewer.z + Math.cos(out + a + side) * d; if (terrain.height(tx, tz) > -2) return -1; for (let r = 8; r < d; r += r < 110 ? 3 : 14) worst = Math.min(worst, eye + (0.6 - eye) * r / d - terrain.height(viewer.x + (tx - viewer.x) * r / d, viewer.z + (tz - viewer.z) * r / d)); yield; } return worst; };
    let angle = 0, d = info.d, best = -1e9; search: for (const k of [1, 1.25, 1.6, 2.1, 2.8, 3.6]) for (let i = 0; i < 14; i++) { const a = (i % 2 ? 1 : -1) * (info.off[0] + (info.off[1] - info.off[0]) * hash2(n, i, seed + 5)), room = yield* seen(a, info.d * k); if (room > best) { best = room; angle = a; d = info.d * k; } if (room > 1) break search; }
    // Everything at a stop is measured straight out from its middle, on the ground as it is drawn; only the signs far off follow the road.
    const p = terrain.pad(s), at = (x, z, out = {}) => { out.x = p.x - p.cos * x + p.sin * z; out.z = p.z + p.sin * x + p.cos * z; out.y = terrain.drawn(out.x, out.z); out.heading = p.heading; return out; }, here = (a, lateral, out) => (Math.abs(a - s) < 45 ? at(lateral, a - s, out) : spot(a, lateral, out));
    return { n, s, stop: plan(n), pad: p, plane: z => p.y + p.grade * z, kind: what, info, viewer: { ...viewer, eye, out }, angle, clear: best > 0.4, sight: { x: viewer.x + Math.sin(out + angle) * d, y: info.y, z: viewer.z + Math.cos(out + angle) * d }, spot: here };
  }
  /** The next overlook ahead of arc length s, and the road distance to it. */
  function next(s) { let n = Math.max(0, Math.floor((s - terrain.viewpoint(0).s) / 4200) - 1); while (terrain.viewpoint(n).s <= s + 12) n++; return { n, distance: terrain.viewpoint(n).s - s }; }
  function nearest(s) { const n = Math.max(0, Math.round((s - terrain.viewpoint(0).s) / 4200)); let b = n; for (const k of [n - 1, n + 1]) if (k >= 0 && Math.abs(terrain.viewpoint(k).s - s) < Math.abs(terrain.viewpoint(b).s - s)) b = k; return b; }
  function passed(s) { let n = nearest(s); while (n > 0 && terrain.viewpoint(n).s > s + 24) n--; return n; }
  /** The overlook the car is parked at, or null. */
  function parkedAt(s, lateral, speed) { const n = nearest(s); return Math.abs(terrain.viewpoint(n).s - s) < 24 && lateral > HALF_WIDTH + 0.6 && lateral < RAIL + 1 && speed < 1.4 ? n : null; }
  /** Solid things at an overlook, for collisions. */
  function solids(x, z, s, out) { const o = get(nearest(s)); if (Math.abs(o.s - s) > 70) return out; o.solids ??= [...(o.stop === 'coin' ? [[2, RAIL - 0.75, 0.22], [12, RAIL - 1.6, 0.16]] : (STOP_SOLIDS[o.stop] ?? []).map(([x, z, r]) => [z, x, r])), [-7, RAIL - 1.5, 0.5], ...Array.from({ length: 27 }, (_, i) => [-19.5 + i * 1.5, RAIL, 0.16])].map(([ds, l, r]) => ({ ...o.spot(o.s + ds, l), r })); for (const q of o.solids) if (Math.abs(q.x - x) < 14 && Math.abs(q.z - z) < 14) out.push(q); return out; }
  return { plan, get, prepare, ready: n => cache.has(n), next, nearest, passed, parkedAt, solids, spot, kind };
}
