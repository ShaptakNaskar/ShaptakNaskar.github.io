// What stands in the fields: hedges, walls and fences between them, crops in rows, bales, animals. Near the road only;
// further off the ground's own colour does the work.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2, mulberry32 } from '../sim/noise.js';
import { beast, kit } from './sites.js';

const HEDGE = [0.045, 0.082, 0.022], STONE = [0.30, 0.285, 0.25], WOOD = [0.30, 0.23, 0.15];
/** Crops with a height of their own: across, up, metres between rows, colour, and a second colour on top. */
const ROWS = { vines: [0.5, 1.45, 3.4, [0.075, 0.125, 0.025], null], maize: [1.7, 2.1, 2.2, [0.085, 0.155, 0.028], [0.34, 0.27, 0.08]], sunflowers: [1.5, 1.5, 2.3, [0.075, 0.125, 0.025], [0.62, 0.40, 0.02]], lavender: [0.95, 0.5, 2.1, [0.22, 0.11, 0.40], null], greens: [0.6, 0.32, 1.9, [0.075, 0.20, 0.085], null], wheat: [2.4, 0.62, 2.4, [0.50, 0.36, 0.10], null] };

export function* farmland({ road, terrain, seed, s0, s1, ox, oz, solids }) {
  const { fields } = terrain; if (fields.inside(s0) < 0.5 && fields.inside(s1) < 0.5) return null;
  const f = {}, near = [[], [], []], fine = [[], [], []], spot = (s, d) => { road.at(s, f); const x = f.x - Math.cos(f.heading) * d, z = f.z + Math.sin(f.heading) * d; return [x - ox, terrain.height(x, z), z - oz]; };
  const quad = (o, a, b, c, d, col) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; for (const p of [a, b, c, a, c, d]) { o[0].push(p[0], p[1], p[2]); o[1].push(nx, ny, nz); o[2].push(col[0], col[1], col[2]); } };
  /** A bank from a to b on the ground: w across, h up. */
  const bank = (o, a, b, w, h, col, h2 = h, top = col) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, px = -dz / l * w / 2, pz = dx / l * w / 2, L = [[a[0] + px, a[1] - 0.3, a[2] + pz], [b[0] + px, b[1] - 0.3, b[2] + pz]], R = [[a[0] - px, a[1] - 0.3, a[2] - pz], [b[0] - px, b[1] - 0.3, b[2] - pz]], up = (p, v, y, k) => [p[0] - v * px * k, y, p[2] - v * pz * k], ya = a[1] + h, yb = b[1] + h2, LT = [up(L[0], 1, ya, 0.18), up(L[1], 1, yb, 0.18)], RT = [up(R[0], -1, ya, 0.18), up(R[1], -1, yb, 0.18)];
    quad(o, L[0], L[1], LT[1], LT[0], col); quad(o, R[1], R[0], RT[0], RT[1], col); quad(o, LT[0], LT[1], RT[1], RT[0], top); quad(o, L[0], LT[0], RT[0], R[0], col); quad(o, R[1], RT[1], LT[1], L[1], col); };
  const clear = (s, d) => fields.inside(s) > 0.6 && !(Math.abs(d) < fields.deep + 3 && fields.village(s, 9)) && terrain.bay(s) < 0.05 && !terrain.pier.mouth(s) && terrain.pulloff(s) <= 0 && !terrain.sites.near(s).some(p => p.half && p.side === (d < 0 ? 1 : -1) && Math.abs(d) < p.deep + 16 && Math.abs(p.s - s) < p.half + 7) && !terrain.boards.reserved(s, d, false);
  function border(kind, a, b, tier, k) {
    if (a[1] < 6 || b[1] < 6 || kind === 'none') return; const v = 0.8 + 0.4 * hash2(k, tier, seed + 3), at = (o, r) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 3)); for (let i = 0; i <= n; i++) o.push({ x: a[0] + (b[0] - a[0]) * i / n + ox, z: a[2] + (b[2] - a[2]) * i / n + oz, r }); };
    if (kind === 'hedge') { bank(near, a, b, 1.5, 1.15 + 0.5 * hash2(k, 3, seed), HEDGE.map(c => c * v), 1.15 + 0.5 * hash2(k + 1, 3, seed), HEDGE.map(c => c * v * 1.5)); if (tier === 0) at(solids, 0.6); }
    else if (kind === 'wall') { bank(near, a, b, 0.62, 0.95, STONE.map(c => c * v), 0.95, STONE.map(c => c * v * 1.25)); if (tier === 0) at(solids, 0.4); }
    else { for (const t of [0, 0.5]) { const p = [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t); bank(fine, p, [p[0] + 0.12, p[1], p[2] + 0.12], 0.13, 1.15, WOOD); } for (const h of [0.45, 0.9]) { const lift = p => [p[0], p[1] + h + 0.3, p[2]]; bank(fine, lift(a), lift(b), 0.07, -0.22, WOOD); } if (tier === 0) at(solids, 0.25); }
  }
  const STEP = [6.4, 9, 16], edges = fields.TIERS;
  for (const side of [-1, 1]) for (let tier = 0; tier < 3; tier++) {
    yield; const d = side * edges[tier], step = STEP[tier]; for (let i = Math.ceil(s0 / step); i * step < s1; i++) { const s = i * step, p = fields.plot(s, side * (edges[tier] + 0.6)); if (!clear(s, d) || !clear(s + step, d)) continue; if (Math.abs(s - p.from - 14) < step * 0.6) { if (tier === 0) { const a = spot(s, d), b = spot(s + 3.6, d); for (const h of [0.35, 0.75, 1.15]) bank(fine, [a[0], a[1] + h + 0.3, a[2]], [b[0], b[1] + h + 0.3, b[2]], 0.08, -0.2, WOOD); } continue; } border(p.front, spot(s, d), spot(s + step, d), tier, i); }
    for (let j = Math.floor(s0 / 132) - 1; j <= Math.floor(s1 / 132) + 1; j++) { const p = fields.plot(j * 132 + 66, side * (edges[tier] + 0.6)); if (!p || p.from < s0 || p.from >= s1) continue; for (let a = p.near; a < p.far - 0.1; a += step * 1.1) { const b = Math.min(p.far, a + step * 1.1); if (clear(p.from, side * a) && clear(p.from, side * b)) border(p.end, spot(p.from, side * a), spot(p.from, side * b), tier, Math.round(a) + j * 31); } }
  }
  const things = kit(seed); things.h = null; const extra = []; for (const side of [-1, 1]) {
    yield; const seen = new Set(); for (let s = s0 + 0.5; s < s1 + 20; s += 20) { const p = fields.plot(Math.min(s, s1 - 0.5), side * 12); if (!p || seen.has(p)) continue; seen.add(p); const r = mulberry32(p.seed), from = Math.max(p.from + 2.5, s0), to = Math.min(p.to - 2.5, s1), R = ROWS[p.crop];
      if (R && to - from > 1) { const [w, h, gap, col, top] = R, deep = Math.min(p.far - 3, p.crop === 'wheat' ? 34 : 50); for (let d = p.near + 2.4 + (p.crop === 'wheat' ? 0 : 0.6); d < deep; d += gap) for (let a = from; a < to - 0.5; a += 10.7) { const b = Math.min(to, a + 10.7); if (!clear(a, side * d) || !clear(b, side * d)) continue; const A = spot(a, side * d), B = spot(b, side * d); if (A[1] < 6) continue; const v = 0.82 + 0.36 * hash2(Math.round(a), Math.round(d * 3), seed), hh = h * (0.9 + 0.2 * hash2(Math.round(a), Math.round(d), seed + 1)); bank(d < 26 ? near : fine, A, B, w, hh, col.map(c => c * v), hh, (top ?? col.map(c => c * 1.2)).map(c => c * v)); } }
      const place = (n, fn) => { for (let i = 0; i < n; i++) { const a = p.from + 8 + (p.to - p.from - 16) * r(), d = side * (p.near + 5 + 46 * r()), q = mulberry32(Math.floor(r() * 1e9)); if (a < s0 || a >= s1 || !clear(a, d)) continue; const at = spot(a, d); if (at[1] < 6) continue; const k = kit(Math.floor(q() * 1e9)); fn(k, i); const g = mergeGeometries(k.main); k.main.forEach(x => x.dispose()); extra.push(g.rotateY(q() * 6.28).translate(at[0], at[1], at[2])); solids.push({ x: at[0] + ox, z: at[2] + oz, r: 0.8 }); } };
      if (p.crop === 'pasture') { const kind = ['sheep', 'sheep', 'cow', 'horse', null][Math.floor(r() * 5)]; if (kind) place(kind === 'sheep' ? 11 : kind === 'cow' ? 7 : 3, k => beast(k, kind, 0, 0, 0)); }
      if (p.crop === 'hay') { const round = r() < 0.6; place(9, k => (round ? k.lying(0.78, 1.35, 0, 0.74, 0, [0.52, 0.40, 0.14], 0, 12) : [0, 1, 2].forEach(i => k.box(1.1, 0.5, 2.1, 0, i * 0.5, 0, [0.5, 0.39, 0.15])))); }
      if (p.crop === 'plough' || p.crop === 'greens') place(1, k => { k.box(0.1, 2, 0.1, 0, 0, 0, WOOD); k.box(1.7, 0.1, 0.1, 0, 1.45, 0, WOOD); k.box(0.6, 0.75, 0.3, 0, 0.95, 0, k.one([[0.4, 0.07, 0.05], [0.1, 0.2, 0.4], [0.3, 0.25, 0.1]])); k.put(new THREE.IcosahedronGeometry(0.2, 1).translate(0, 2, 0), [0.6, 0.5, 0.3]); k.put(new THREE.ConeGeometry(0.42, 0.4, 9).translate(0, 2.25, 0), [0.2, 0.15, 0.08]); });
    } }
  yield; const make = o => { if (!o[0].length) return null; const g = new THREE.BufferGeometry(); ['position', 'normal', 'color'].forEach((n, i) => g.setAttribute(n, new THREE.Float32BufferAttribute(o[i], 3))); return g; }, small = [make(fine), ...extra].filter(Boolean); return { main: make(near), fine: small.length ? mergeGeometries(small) : null };
}
