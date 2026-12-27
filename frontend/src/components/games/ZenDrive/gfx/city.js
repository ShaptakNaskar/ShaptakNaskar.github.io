// Night City, a map of its own: four districts along a six-lane road, each with its own silhouette, light and landmark.
// Downtown is a canyon of towers; the harbour is wide open, cranes and stacked boxes by the water; the neon quarter is low,
// tight and covered in signs; the skyway runs on pillars above the roofs.
// Everything in one slice of road is one mesh with one material, and the slices are joined like all others, so a whole
// skyline costs a few draw commands. Windows are not geometry: each wall knows how far along and how high a point on it
// is (in metres, so nothing shifts when the origin moves), and the shader decides which windows there are and who is up.
import * as THREE from 'three';
import { hash2, mulberry32 } from '../sim/noise.js';
import { FORK } from '../sim/regions.js';
import { CITY_HALF, HALF_WIDTH } from '../sim/road.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';
import { patch } from './shared.js';

const PLAIN = 0, GLASS = 1, NEON = 2; // what a face is
const STONES = [[0.20, 0.21, 0.23], [0.27, 0.25, 0.24], [0.13, 0.15, 0.19], [0.32, 0.30, 0.28], [0.16, 0.14, 0.17]], CONCRETE = [0.36, 0.36, 0.35], STEEL = [0.10, 0.11, 0.12];
const PINK = [1, 0.08, 0.42], CYAN = [0.05, 0.75, 1], AMBER = [1, 0.42, 0.06], VIOLET = [0.52, 0.16, 1], GREEN = [0.10, 1, 0.55], WHITE = [0.95, 0.95, 1], RED = [1, 0.05, 0.03], SODIUM = [1, 0.62, 0.28];
const CRATES = [[0.34, 0.07, 0.05], [0.05, 0.16, 0.30], [0.36, 0.22, 0.05], [0.08, 0.24, 0.17], [0.30, 0.31, 0.32]], RUST = [0.40, 0.13, 0.04];
/** The colours of each district: signs, and the line of light along either barrier. */
const PALETTE = { downtown: { signs: [CYAN, WHITE, CYAN, VIOLET], rail: [CYAN, WHITE] }, harbour: { signs: [AMBER, SODIUM], rail: [AMBER, AMBER] }, neon: { signs: [PINK, VIOLET, PINK, AMBER, GREEN], rail: [PINK, VIOLET] }, skyway: { signs: [GREEN, WHITE], rail: [GREEN, GREEN] } };

export function createCityMaterial() {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), 'zd-city', {
    vPars: `${V_WORLD} attribute vec4 aFace;varying vec4 vFace;`, vPost: `${V_WORLD_POST} vFace=aFace;`,
    fPars: `${HEADLIGHTS} varying vec4 vFace;float gWin;vec3 gGlow;float cHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`,
    replace: [['#include <color_fragment>', /* glsl */`vec3 vc=vColor.rgb;gWin=0.;gGlow=vec3(0.);
      if(vFace.w>1.5){gGlow=vc*vc*(.10+1.5*uNight);vc*=.4;}
      else if(vFace.w>.5){float seed=vFace.z;vec2 size=vec2(2.4+floor(seed*7.)*.35,3.3),q=vFace.xy/size,id=floor(q),r=fract(q),fw=max(fwidth(q),vec2(.0001));
        vec2 lo=vec2(.14,.24),hi=vec2(.86,.80);if(seed>.62){lo.x=.03;hi.x=.97;} // some have bands of glass
        vec2 e=smoothstep(lo-fw,lo+fw,r)*(1.-smoothstep(hi-fw,hi+fw,r));float far=smoothstep(.35,1.1,max(fw.x,fw.y)),area=(hi.x-lo.x)*(hi.y-lo.y);gWin=mix(e.x*e.y,area,far);
        float busy=.16+.44*cHash(vec2(floor(id.y/3.),seed*91.)),who=cHash(id+seed*137.),lit=mix(step(who,busy),busy,far);
        vec3 tone=mix(vec3(1.,.60,.27),vec3(.62,.80,1.),step(.74,cHash(id.yx+seed*31.)));tone=mix(tone,vec3(.95,.66,.40),far);
        gGlow=tone*gWin*lit*uNight*(.16+.62*mix(cHash(id*1.7+seed*11.),.5,far));vc=mix(vc,vec3(.030,.042,.058),gWin);}
      diffuseColor.rgb*=vc;`]],
    fRough: 'roughnessFactor=mix(mix(roughnessFactor,.4,uWet*.6),.12,gWin);', fEmissive: 'totalEmissiveRadiance+=gGlow;', fLight: APPLY_LIGHTS,
  });
}

/** Collects flat faces for one slice. */
function sheet() {
  const pos = [], nor = [], col = [], face = [];
  /** a, b, c, d counter-clockwise seen from outside; w by h metres. */
  function quad(a, b, c, d, color, kind = PLAIN, w = 1, h = 1, seed = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const [p, s, t] of [[a, 0, 0], [b, w, 0], [c, w, h], [a, 0, 0], [c, w, h], [d, 0, h]]) { pos.push(p[0], p[1], p[2]); nor.push(nx, ny, nz); col.push(color[0], color[1], color[2]); face.push(s, t, seed, kind); }
  }
  /** A box standing at (x, y, z), turned by `turn`: w across, d along. kind for its walls; its top is always plain, or neon. */
  function box(x, y, z, w, h, d, turn, color, kind = PLAIN, seed = 0, under = false) {
    const c = Math.cos(turn), s = Math.sin(turn), p = (u, v, up) => [x + c * u + s * v, y + up, z - s * u + c * v], a = w / 2, b = d / 2;
    quad(p(a, b, 0), p(a, -b, 0), p(a, -b, h), p(a, b, h), color, kind, d, h, seed); quad(p(-a, -b, 0), p(-a, b, 0), p(-a, b, h), p(-a, -b, h), color, kind, d, h, seed);
    quad(p(-a, b, 0), p(a, b, 0), p(a, b, h), p(-a, b, h), color, kind, w, h, seed); quad(p(a, -b, 0), p(-a, -b, 0), p(-a, -b, h), p(a, -b, h), color, kind, w, h, seed);
    const flat = kind === GLASS ? PLAIN : kind; quad(p(-a, b, h), p(a, b, h), p(a, -b, h), p(-a, -b, h), color, flat); if (under) quad(p(-a, -b, 0), p(a, -b, 0), p(a, b, 0), p(-a, b, 0), color, flat);
  }
  const geometry = () => { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aFace', face, 4]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.computeBoundingSphere(); return g; };
  return { quad, box, geometry, get empty() { return !pos.length; } };
}

/** Rows of buildings: metres from the middle of the road (- is inland), spacing, width, depth along the road, height, empty plots. */
const ROWS = {
  downtown: [[-30, 27, [15, 21], [15, 22], [26, 70], 0.04], [-62, 34, [20, 26], [20, 28], [60, 130], 0.08], [-104, 44, [24, 34], [24, 34], [90, 210], 0.14], [-168, 62, [28, 40], [28, 40], [80, 230], 0.25], [30, 27, [14, 20], [15, 22], [22, 60], 0.08], [64, 36, [18, 26], [18, 28], [50, 120], 0.15], [108, 50, [22, 32], [22, 34], [50, 150], 0.30]],
  harbour: [[-58, 62, [30, 38], [44, 54], [9, 14], 0.15], [-112, 74, [34, 44], [40, 58], [10, 17], 0.25], [-260, 90, [26, 38], [26, 38], [40, 120], 0.45]],
  neon: [[-23, 14, [9, 12], [10, 13], [7, 17], 0.03], [-39, 16, [10, 14], [11, 14], [9, 22], 0.08], [-58, 19, [11, 15], [12, 16], [9, 24], 0.12], [-82, 25, [13, 18], [14, 20], [12, 30], 0.2], [23, 14, [9, 12], [10, 13], [7, 16], 0.03], [39, 16, [10, 14], [11, 14], [8, 20], 0.1], [60, 22, [12, 16], [13, 18], [8, 22], 0.2]],
  skyway: [[-29, 21, [12, 17], [13, 18], [10, 33], 0.12], [-52, 25, [14, 20], [15, 21], [14, 38], 0.12], [-82, 32, [16, 24], [18, 26], [10, 30], 0.15], [-190, 85, [24, 34], [24, 34], [90, 190], 0.45], [29, 21, [12, 17], [13, 18], [10, 33], 0.14], [54, 26, [14, 20], [15, 21], [12, 36], 0.18], [90, 36, [16, 24], [18, 26], [8, 28], 0.3]],
};

/** The slice from s0 to s1, or null where there is no city. x and z come out less (ox, oz). */
export function* city({ road, terrain, seed, s0, s1, ox, oz, solids }) {
  const { wide, forkNear, quarter, list, index, cities } = road.regions; if (road.regions.at(s0, {}).city <= 0 && road.regions.at(s1, {}).city <= 0) return null;
  const k = sheet(), f = {}, q = {}, near = {}, fork = forkNear((s0 + s1) / 2), way = fork?.city && !fork.taken ? terrain.spur(fork.s + 10)?.road : null;
  const spot = (s, d, lift = 0) => { road.at(s, f); return [f.x - Math.cos(f.heading) * d - ox, f.y + lift, f.z + Math.sin(f.heading) * d - oz]; }, every = (step, fn) => { for (let i = Math.ceil(s0 / step); i * step < s1; i++) fn(i * step, i); };
  const mouth = cities.reduce((m, c) => (s1 > c.from && s0 < c.to + 600 ? c.from + 420 : m), 0), inside = s => wide(s) >= 1, own = s => { quarter(s, q); let best = 'downtown'; for (const n in PALETTE) if (q[n] > q[best]) best = n; return best; }, floor = (x, z) => terrain.height(x + ox, z + oz);
  /** Something that follows a road: `at(s)` says how far to the side. */
  const strip = (at, w, y0, y1, color, kind, from = s0, to = s1, path = road, lift = () => 0) => { const n = Math.max(1, Math.round((to - from) / 6)), g = {}, ring = s => { path.at(s, g); const c = Math.cos(g.heading), t = Math.sin(g.heading), d = at(s), r = (Math.abs(d) < 20 ? g.bank * d : 0) + lift(s); return [d - w / 2, d + w / 2].map(e => [[g.x - c * e - ox, g.y + r + y0, g.z + t * e - oz], [g.x - c * e - ox, g.y + r + y1, g.z + t * e - oz]]); };
    let p = ring(from); for (let i = 1; i <= n; i++) { const e = ring(from + (to - from) * i / n); k.quad(p[0][0], e[0][0], e[0][1], p[0][1], color, kind); k.quad(e[1][0], p[1][0], p[1][1], e[1][1], color, kind); k.quad(p[0][1], e[0][1], e[1][1], p[1][1], color, kind); p = e; } };
  /** Where nothing may stand: the way out and the hill over its tunnel, and the open place round an overlook. */
  function kept(s, d, r) {
    if (d > 0 && terrain.plaza(s) > 0.02) return true; if (!fork?.city) return false; const e = s - fork.s; if (d > 0 && !fork.taken && e > -590 && e < -400 && d - r < 27) return true; // the sign before the way out, and the view of it
    if (fork.taken) return e > 300; if (d < 0 || e < 40 || e > 1120) return false;
    const p = spot(s, d), l = way.project(p[0] + ox, p[2] + oz, near).lateral; return Math.abs(l) < r + (e > 250 ? 58 : 13);
  }

  // --- The road's own things ---------------------------------------------------------------------------------------------
  const main = own((s0 + s1) / 2), look = PALETTE[main];
  for (const side of [-1, 1]) { const at = s => side * (road.half(s) + 0.75 + (side > 0 ? road.regions.slip(s) : 0)), rail = look.rail[side < 0 ? 0 : 1]; for (let s = s0; s < s1 - 0.01; s = Math.min(s1, s + 8)) { const e = Math.min(s1, s + 8), m = (s + e) / 2; if (!terrain.barrier(m, side)) continue; strip(at, 0.5, -0.4, 0.92, CONCRETE, PLAIN, s, e); strip(at, 0.12, 0.93, 1.02, rail, NEON, s, e); } }
  if (wide(s0) > 0.85 && wide(s1) > 0.85) strip(() => 0, 0.56, -0.1, 0.92, CONCRETE, PLAIN);
  if (way) { const a = Math.max(fork.s + 196, way.sAtZ(road.at(s0, f).z)), b = Math.min(fork.s + FORK.portal - 3, way.sAtZ(road.at(s1, f).z)); if (b > a) for (const side of [-1, 1]) { strip(() => side * (HALF_WIDTH + 0.75), 0.5, -0.4, 0.92, CONCRETE, PLAIN, a, b, way); strip(() => side * (HALF_WIDTH + 0.75), 0.12, 0.93, 1.02, AMBER, NEON, a, b, way); } }
  // The water's edge is a quay with a rail of light, and the far side of the bay is land too: a long embankment.
  const slab = (when, a, b, low, high) => { for (let s = s0; s < s1 - 0.01; s = Math.min(s1, s + 16)) { const e = Math.min(s1, s + 16); if (!when((s + e) / 2)) continue; const P = [s, e].map(v => [a(v), b(v)].map(d => { const p = spot(v, d); return [p[0], high(v), p[2]]; })), dn = p => [p[0], low, p[2]], [[A, B], [C, D]] = P;
    k.quad(A, B, D, C, CONCRETE); k.quad(dn(C), dn(A), A, C, CONCRETE); k.quad(dn(B), dn(D), D, B, CONCRETE); if (!when((s + e) / 2 - 16)) k.quad(dn(A), dn(B), B, A, CONCRETE); if (!when((s + e) / 2 + 16)) k.quad(dn(D), dn(C), C, D, CONCRETE); } };
  { const edge = s => terrain.quay(s), level = s => { const p = spot(s, edge(s) - 9), y = f.y; return Math.min(y, Math.max(y - 2.6, floor(p[0], p[2]) + 0.12)); }, rise = s => { const y = level(s); road.at(s, f); return y - f.y; }, bay = s => inside(s) && own(s) === 'harbour'; slab(s => edge(s) > 0, s => edge(s) - 8, s => edge(s) + 10, -8, level);
    for (let s = s0; s < s1 - 0.01; s = Math.min(s1, s + 16)) { const e = Math.min(s1, s + 16); if (edge((s + e) / 2) > 0 && edge(s) > 0 && edge(e) > 0) { const post = s => edge(s) + 9; strip(post, 0.12, 0.95, 1.07, look.rail[1], NEON, s, e, road, rise); strip(post, 0.08, 0.45, 0.53, STEEL, PLAIN, s, e, road, rise); } if (bay((s + e) / 2)) { const A = spot(s, 519.6), B = spot(e, 519.6); A[1] = B[1] = 4.7; const up = p => [p[0], 5.3, p[2]]; k.quad(B, A, up(A), up(B), SODIUM, NEON); k.quad(A, B, up(B), up(A), SODIUM, NEON); } } slab(bay, () => 520, () => 740, -8, () => 5); }
  yield;
  every(40, s => { if (wide(s) < 0.95) return; const [x, y, z] = spot(s, 0), h = f.heading, tall = main === 'harbour' ? 15 : 10; k.box(x, y + 0.9, z, 0.2, tall, 0.2, h, STEEL); k.box(x, y + tall + 0.7, z, 8.4, 0.14, 0.16, h, STEEL); for (const e of [-1, 1]) { const [lx, , lz] = spot(s, e * 4); k.box(lx, y + tall + 0.5, lz, 1.1, 0.16, 0.4, h, main === 'harbour' ? AMBER : main === 'neon' ? PINK : WHITE, NEON, 0, true); } });
  // The raised road: a slab under it, and a pillar every 32 m.
  { const high = s => { road.at(s, f); return terrain.stilts(f); }; for (let s = s0; s < s1 - 0.01; s = Math.min(s1, s + 16)) { const e = Math.min(s1, s + 16); if (high((s + e) / 2) < 1.5) continue; const g = {}, edge = CITY_HALF + 1.1, P = [s, e].map(v => { road.at(v, g); return [-edge, edge].map(d => [g.x - Math.cos(g.heading) * d - ox, g.y + g.bank * d, g.z + Math.sin(g.heading) * d - oz]); }), low = p => [p[0], p[1] - 1.9, p[2]]; k.quad(low(P[0][0]), low(P[0][1]), low(P[1][1]), low(P[1][0]), CONCRETE); k.quad(low(P[0][0]), low(P[1][0]), P[1][0], P[0][0], CONCRETE); k.quad(low(P[1][1]), low(P[0][1]), P[0][1], P[1][1], CONCRETE); }
    every(32, s => { const up = high(s); if (up < 4) return; const [x, y, z] = spot(s, 0), g = floor(x, z) - 1; k.box(x, g, z, 5, y - 1.9 - g, 2.6, f.heading, CONCRETE); k.box(x, y - 3.4, z, 22, 1.6, 3, f.heading, CONCRETE); }); }

  // --- Buildings -----------------------------------------------------------------------------------------------------------
  function building(s, i, row, kind, [mid, step, width, depth, height, gaps]) {
    if (road.regions.at(s, {}).city < 1 || s < mouth + (Math.abs(mid) < 55 ? 17 : -160) || own(s) !== kind) return; const r = mulberry32(i * 7349 + row * 911 + seed + kind.length * 77), pick = ([a, b]) => a + (b - a) * r(); if (r() < gaps) return;
    const w = pick(width), d = Math.min(step - 1.5, pick(depth)), top = height[0] + (height[1] - height[0]) * r() ** 1.7, at = mid + Math.sign(mid) * r() * (kind === 'neon' ? 2 : 6), half = Math.hypot(w, d) / 2; if (kept(s, at, half)) return;
    const [x, , z] = spot(s, at), h = f.heading, c = Math.cos(h), n = Math.sin(h); let y = 1e9; for (const [u, v] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) y = Math.min(y, floor(x + c * u + n * v, z - n * u + c * v)); if (y < 1.5) return; y -= 1;
    if (Math.abs(mid) < 75) for (const e of [-1, 0, 1]) solids.push({ x: x + ox + n * e * d * 0.3, z: z + oz + c * e * d * 0.3, r: Math.min(w, d) * 0.5 });
    const stone = STONES[Math.floor(r() * 5)], self = r() * 0.98 + 0.01, glow = PALETTE[kind].signs[Math.floor(r() * PALETTE[kind].signs.length)], close = Math.abs(mid) < 40, face = mid < 0 ? -1 : 1, out = (m, v) => [x + c * face * (w / 2 + m) + n * v, z - n * face * (w / 2 + m) + c * v];
    if (kind === 'harbour' && Math.abs(mid) < 200) { // sheds: long, low, one lit door
      k.box(x, y, z, w, top, d, h, STONES[(i + row) % 5].map(v => v * 1.2)); k.box(x, y + top, z, w * 0.7, 1.4, d, h, STEEL); const [ax, az] = out(0.1, (r() - 0.5) * d * 0.6); k.box(ax, y + 1, az, 0.3, 5, 6, h, SODIUM, NEON); return; }
    const step1 = top > 40 ? 0.55 + 0.25 * r() : 1; k.box(x, y, z, w, top * step1, d, h, stone, GLASS, self); if (step1 < 1) { k.box(x, y + top * step1, z, w * 0.72, top * (1 - step1), d * 0.72, h, stone, GLASS, self); if (r() < 0.5) { k.box(x, y + top, z, 0.4, 14, 0.4, h, STEEL); k.box(x, y + top + 14, z, 0.8, 0.8, 0.8, h, RED, NEON); } }
    const crown = r(), size = step1 < 1 ? 0.72 : 1;
    if (kind === 'neon') { // signs on everything, across and up
      if (close) for (let j = 0, m = 1 + Math.floor(r() * 3); j < m; j++) { const tone = PALETTE.neon.signs[Math.floor(r() * 5)], high = 3 + r() * 6, [ax, az] = out(1, (r() - 0.5) * (d - 1)); k.box(ax, y + 3.5 + r() * 4, az, 1.5, high, 0.3, h, tone, NEON); }
      if (close && r() < 0.8) { const [ax, az] = out(0.15, 0); k.box(ax, y + 3.6, az, 0.3, 0.9, d * 0.86, h, glow, NEON); } if (r() < 0.45) k.box(x, y + top + 1, z, w * 0.75, 2.6, 0.3, h, PALETTE.neon.signs[Math.floor(r() * 5)], NEON); return; }
    if (kind === 'skyway') { if (crown < 0.5) k.box(x, y + top, z, w + 0.2, 0.35, d + 0.2, h, glow, NEON); else k.box(x, y + top, z, w * 0.35, 2.2, d * 0.35, h, STEEL); return; } // seen from above, so it is the roofs that are lit
    if (crown < 0.42) k.box(x, y + top - 0.9, z, w * size + 0.3, 0.5, d * size + 0.3, h, glow, NEON); if (close) { const [ax, az] = out(0.12, 0); k.box(ax, y + 4.6, az, 0.25, 0.35, d * 0.92, h, glow, NEON); }
    if (r() < 0.4) for (const e of [-1, 1]) { const [ax, az] = out(0.1, e * (d / 2 - 0.4)); k.box(ax, y + 6, az, 0.35, top * step1 - 8, 0.35, h, glow, NEON); }
  }
  const kinds = [...new Set([own(s0), main, own(s1)])];
  for (const kind of kinds) for (const [row, plan] of ROWS[kind].entries()) { yield; every(plan[1], (s, i) => building(s, i, row, kind, plan)); }

  // --- What else belongs to each -------------------------------------------------------------------------------------------
  yield; const only = (kind, step, fn) => every(step, (s, i) => { if (inside(s - 20) && own(s) === kind) fn(s, i, mulberry32(i * 3571 + step * 13 + seed)); });
  const clear = s => s > mouth + 200, crossing = (s, c, thick = 1.1, broad = 11) => { const [x, y, z] = spot(s, 0), h = f.heading; k.box(x, y + 7.4, z, 130, thick, broad, h, CONCRETE, PLAIN, 0, true); for (const e of [-1, 1]) { const ax = x + Math.sin(h) * e * (broad / 2 + 0.1), az = z + Math.cos(h) * e * (broad / 2 + 0.1); k.box(ax, y + 7.4 + thick, az, 130, 0.9, 0.3, h, CONCRETE); k.box(ax, y + 7.7, az, 130, 0.14, 0.34, h, c, NEON); const [px, , pz] = spot(s, e * (CITY_HALF + 2.6)); k.box(px, y - 3, pz, 1.4, 10.5, 8, h, CONCRETE); } };
  only('downtown', 420, (s, i) => { if (clear(s) && !kept(s, 40, 20) && !(fork?.city && s > fork.s - 240 && s < fork.s + 420)) crossing(s, i % 2 ? CYAN : WHITE); });
  if (kinds.includes('neon')) only('neon', 62, (s, i) => { const [x, y, z] = spot(s, 0), h = f.heading; k.box(x, y + 7.2, z, 34, 0.09, 0.09, h, PALETTE.neon.signs[i % 5], NEON); for (const e of [-11, -6.5, -2, 2.5, 7, 11.5]) { const [ax, , az] = spot(s, e); k.box(ax, y + 6.1, az, 0.9, 1, 0.9, h, i % 2 ? PINK : AMBER, NEON); } }); // lanterns over the road
  if (kinds.includes('harbour')) {
    only('harbour', 13, (s, i, r) => { const inland = -24 - 9 * (i % 2); for (const at of [inland, 31]) { if (r() < 0.25 || kept(s, at, 8)) continue; const [x, , z] = spot(s, at), h = f.heading, g = floor(x, z), n = 1 + Math.floor(r() * 4); if (g < 2) continue; for (let j = 0; j < n; j++) k.box(x, g + j * 2.6 - 0.1, z, 2.5, 2.6, 12, h, CRATES[Math.floor(r() * 5)]); solids.push({ x: x + ox, z: z + oz, r: 1.6 }); } });
    only('harbour', 190, s => { if (kept(s, 44, 26)) return; const [x, , z] = spot(s, 45), h = f.heading, g = floor(x, z), c = Math.cos(h), n = Math.sin(h), at = (u, v) => [x + c * u + n * v, z - n * u + c * v]; // a crane: four legs, a boom out over the water
      for (const u of [-7, 7]) for (const v of [-9, 9]) { const [ax, az] = at(u, v); k.box(ax, g - 6, az, 1.4, 44, 1.4, h, RUST); } for (const v of [-9, 9]) { const [ax, az] = at(-14, v); k.box(ax, g + 37, az, 74, 2.2, 1.6, h, RUST); } for (const u of [-46, -30, -14, 2, 18]) { const [ax, az] = at(u, 0); k.box(ax, g + 37.4, az, 1, 1.2, 18, h, RUST); } const [bx, bz] = at(2, 0); k.box(bx, g + 38, bz, 5, 20, 5, h, RUST); k.box(bx, g + 58, bz, 1.2, 1.2, 1.2, h, RED, NEON); const [ex, ez] = at(-50, 0); k.box(ex, g + 37, ez, 1.2, 1.2, 1.2, h, RED, NEON); });
    only('harbour', 29, (s, i, r) => { for (const [far, tall, odds] of [[532, 14, 0.85], [566, 90, 0.4], [650, 170, 0.35]]) { if (r() > odds) continue; const [x, , z] = spot(s, far + r() * (tall < 20 ? 3 : 40)), w = tall < 20 ? 18 + 8 * r() : 22 + 16 * r(), top = (tall < 20 ? 7 : 26) + tall * r() ** 1.5; k.box(x, 4.8, z, w, top, w, f.heading, STONES[i % 5], GLASS, r() * 0.98 + 0.01); if (r() < 0.35) k.box(x, top + 4, z, w + 0.4, 0.8, w + 0.4, f.heading, [CYAN, PINK, WHITE][i % 3], NEON); } }); // the rest of the city, across the water
  }
  // A ring of light over the raised road, every 150 m: from inside them the road looks like a runway.
  if (kinds.includes('skyway')) only('skyway', 150, s => { const [x, y, z] = spot(s, 0), h = f.heading, c = Math.cos(h), n = Math.sin(h), R = 15.6, m = 14; let last = null; for (let j = 0; j <= m; j++) { const a = Math.PI * j / m, u = Math.cos(a) * R, v = Math.sin(a) * R * 0.72; if (last) { const mu = (u + last[0]) / 2, mv = (v + last[1]) / 2, l = Math.hypot(u - last[0], v - last[1]) + 0.2, t = Math.atan2(v - last[1], u - last[0]), P = (e, b, w) => { const pu = mu + Math.cos(t) * e - Math.sin(t) * b, pv = mv + Math.sin(t) * e + Math.cos(t) * b; return [x + c * pu + n * w, y + 0.6 + pv, z - n * pu + c * w]; }, A = l / 2; for (const w of [-0.35, 0.35]) { const o = [P(-A, -0.3, w), P(A, -0.3, w), P(A, 0.3, w), P(-A, 0.3, w)]; k.quad(...(w < 0 ? [o[1], o[0], o[3], o[2]] : o), GREEN, NEON); } k.quad(P(-A, 0.3, -0.35), P(-A, 0.3, 0.35), P(A, 0.3, 0.35), P(A, 0.3, -0.35), STEEL); k.quad(P(A, -0.3, -0.35), P(A, -0.3, 0.35), P(-A, -0.3, 0.35), P(-A, -0.3, -0.35), GREEN, NEON); } last = [u, v]; } });
  // One landmark in each stretch, two thirds of the way along it.
  { const part = list[index((s0 + s1) / 2)], s = part.district ? part.from + (part.to - part.from) * (part.fork ? 0.12 : 0.66) : -1; if (s >= s0 && s < s1 && inside(s)) {
    if (part.district === 'downtown') { const [x, , z] = spot(s, -240), g = floor(x, z) - 2, h = f.heading; let y = g; for (const [w, tall] of [[52, 90], [40, 80], [28, 70], [16, 60]]) { k.box(x, y, z, w, tall, w, h, STONES[2], GLASS, 0.8); y += tall; k.box(x, y - 0.8, z, w + 0.6, 0.9, w + 0.6, h, CYAN, NEON); } k.box(x, y, z, 1.6, 62, 1.6, h, WHITE, NEON); }
    if (part.district === 'neon') { const [x, y, z] = spot(s, 0), h = f.heading; for (const e of [-1, 1]) { const [ax, , az] = spot(s, e * 15.6); k.box(ax, y - 3, az, 2, 17, 2, h, PINK, NEON); solids.push({ x: ax + ox, z: az + oz, r: 1.4 }); } k.box(x, y + 10, z, 36, 1.2, 1.6, h, PINK, NEON, 0, true); k.box(x, y + 13.6, z, 44, 1.8, 2.4, h, PINK, NEON, 0, true); }
    if (part.district === 'harbour') { const [x, , z] = spot(s, 112), h = f.heading, c = Math.cos(h), n = Math.sin(h), at = v => [x + n * v, z + c * v]; k.box(x, -3, z, 32, 15, 210, h, [0.10, 0.03, 0.03]); for (let v = -72; v < 92; v += 13) for (let u = -12; u <= 12; u += 2.7) { const p = at(v), t = 1 + Math.floor(hash2(Math.round(u * 10), v, seed) * 6); for (let j = 0; j < t; j++) k.box(p[0] + c * u, 12 + j * 2.6, p[1] - n * u, 2.5, 2.6, 12, h, CRATES[Math.floor(hash2(Math.round(u * 10) + j, v, seed + 4) * 5)]); } const p = at(-90); k.box(p[0], 12, p[1], 28, 30, 12, h, [0.5, 0.5, 0.48], GLASS, 0.3); }
    if (part.district === 'skyway') { const [x, , z] = spot(s, -150), g = floor(x, z) - 2, h = f.heading; k.box(x, g, z, 9, 150, 9, h, STONES[0]); for (const [y, w] of [[118, 34], [124, 40], [130, 34]]) k.box(x, g + y, z, w, 5.6, w, h, STONES[2], GLASS, 0.75); k.box(x, g + 123.4, z, 41, 0.7, 41, h, GREEN, NEON); k.box(x, g + 150, z, 1.2, 40, 1.2, h, RED, NEON); }
  } }
  return k.empty ? null : { geometry: k.geometry() };
}
