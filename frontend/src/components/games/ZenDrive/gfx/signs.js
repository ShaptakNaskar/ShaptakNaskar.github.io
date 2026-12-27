// Signs at a fork: a picture of the country each way leads to, on the board where that way lies. No words, no names.
// Everything is cut from flat shapes, so it stays sharp at any distance and joins the mesh of its slice of road.
import * as THREE from 'three';
import { tint } from './sites.js';

const lit = c => [c[0] + 4, c[1], c[2]], FIELD = lit([0.02, 0.105, 0.075]), EDGE = lit([0.86, 0.86, 0.82]), INK = lit([0.95, 0.95, 0.90]), DIM = lit([0.42, 0.52, 0.47]), // lit: see dress.js
  STEEL = [0.30, 0.31, 0.32], LAMP = [0.5, 0.05, 2], BACK = [0.16, 0.17, 0.18];
const PI = Math.PI;
/** Flat pieces facing the driver (who looks along +z), each a hair in front of the last. */
function sheet() {
  let depth = 0; const out = [], put = (g, c) => { depth -= 0.006; out.push(tint(g.translate(0, 0, depth), c)); return out; };
  return { out, poly: (p, c) => { const s = new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))); put(new THREE.ShapeGeometry(s, 8).rotateY(PI), c); }, // x to the driver's right
    disc: (x, y, r, c) => put(new THREE.CircleGeometry(r, 20).rotateY(PI).translate(-x, y, 0), c), box: (x, y, w, h, c, turn = 0) => put(new THREE.PlaneGeometry(w, h).rotateZ(turn).translate(x, y, 0).rotateY(PI), c) };
}
const PICTURE = {
  cliffs(p) { // a headland dropping to the sea, a road along its top, the sun, and waves
    p.poly([[-1.1, -0.78], [-1.1, 0.52], [-0.55, 0.40], [-0.12, 0.34], [-0.02, 0.22], [-0.10, -0.05], [0.04, -0.28], [0.0, -0.5], [0.12, -0.78]], INK); p.disc(0.62, 0.42, 0.24, INK);
    for (const [y, a] of [[-0.24, 0.32], [-0.48, 0.24], [-0.72, 0.22]]) { const n = 4, w = (1.12 - a) / n; for (let i = 0; i < n; i++) p.box(a + (i + 0.5) * w, y, w * 1.12, 0.085, INK, i % 2 ? 0.42 : -0.42); }
  },
  forest(p) { for (const [x, s] of [[-0.55, 0.95], [0.6, 0.86], [0.03, 1.22]]) { p.box(x, -0.66, 0.13, 0.3, INK); for (const [y, w] of [[-0.55, 0.4], [-0.2, 0.33], [0.12, 0.25]]) p.poly([[x - w * s, y * s], [x + w * s, y * s], [x, (y + 0.5) * s]], INK); } },
  town(p) { for (const [x, w, h] of [[-0.66, 0.52, 0.62], [0.04, 0.62, 0.95], [0.72, 0.5, 0.52]]) { p.box(x, -0.75 + h / 2, w, h, INK); p.poly([[x - w * 0.62, -0.76 + h], [x + w * 0.62, -0.76 + h], [x, -0.46 + h]], INK); for (const o of [-0.13, 0.13]) p.box(x + o, -0.5 + h * 0.35, 0.11, 0.15, FIELD); } },
  bridge(p) { p.box(0, -0.36, 2.05, 0.12, INK); for (const x of [-0.52, 0.52]) p.box(x, 0.02, 0.12, 1.4, INK); const y = x => (Math.abs(x) < 0.52 ? -0.18 + 0.78 * (x / 0.52) ** 2 : 0.6 - 0.86 * ((Math.abs(x) - 0.52) / 0.5)); for (let i = 0; i < 24; i++) { const a = -1.02 + i * 0.085, b = a + 0.085; p.box((a + b) / 2, (y(a) + y(b)) / 2, Math.hypot(b - a, y(b) - y(a)) + 0.03, 0.055, INK, Math.atan2(y(b) - y(a), b - a)); if (i % 2) p.box(a, (y(a) - 0.36) / 2, 0.03, Math.max(0.02, y(a) + 0.36), INK); } for (const x of [-0.8, 0, 0.8]) p.box(x, -0.68, 0.34, 0.07, DIM); },
  city(p) { for (const [x, w, h] of [[-0.86, 0.3, 0.7], [-0.47, 0.36, 1.2], [-0.03, 0.4, 1.62], [0.41, 0.36, 0.98], [0.84, 0.34, 1.3]]) { p.box(x, -0.78 + h / 2, w, h, INK); for (let y = -0.62; y < h - 0.95; y += 0.22) for (const o of [-0.08, 0.08]) p.box(x + o, y, 0.07, 0.1, FIELD); } p.box(-0.03, 0.95, 0.04, 0.28, INK); p.disc(-0.72, 0.62, 0.17, INK); p.disc(-0.64, 0.67, 0.15, FIELD); },
  pass(p) { p.poly([[-1.05, -0.75], [-0.35, 0.62], [0.35, -0.75]], INK); p.poly([[-0.25, -0.75], [0.45, 0.32], [1.08, -0.75]], INK); p.poly([[-0.57, 0.18], [-0.42, 0.05], [-0.32, 0.2], [-0.2, 0.04], [-0.12, 0.17], [-0.24, -0.02], [-0.46, -0.06]], FIELD); for (const [x, y] of [[0.78, 0.62], [0.3, 0.72], [0.98, 0.22]]) for (const a of [0, PI / 3, 2 * PI / 3]) p.box(x, y, 0.25, 0.035, INK, a); },
};
function arrow(p, x, y, lean, s = 1) { const c = Math.cos(lean), n = Math.sin(lean), at = (a, b) => [x + (a * c + b * n) * s, y + (b * c - a * n) * s]; p.poly([at(-0.11, -0.72), at(0.11, -0.72), at(0.11, 0.18), at(0.42, 0.18), at(0, 0.72), at(-0.42, 0.18), at(-0.11, 0.18)], INK); }
function arch(p, x, y, s) { const ring = (r, c) => p.poly([[x - r, y - 0.5 * s], ...Array.from({ length: 13 }, (_, i) => { const a = PI - i / 12 * PI; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), [x + r, y - 0.5 * s]], c); ring(0.56 * s, INK); ring(0.40 * s, FIELD); p.poly([[x - 0.17 * s, y - 0.5 * s], [x + 0.17 * s, y - 0.5 * s], [x + 0.035 * s, y + 0.05 * s], [x - 0.035 * s, y + 0.05 * s]], INK); }

/** One panel, w by h, middle at the origin: where it leads, which way to go for it, and whether through a tunnel. */
function panel(country, lean, through, w, h) {
  const p = sheet(), r = 0.16; p.box(0, 0, w, h, EDGE); p.box(0, 0, w - r, h - r, FIELD); const q = sheet(); PICTURE[country](q); const s = h * 0.44; q.out.forEach(g => g.scale(s, s, 1).translate(-(w * 0.20), h * 0.03, -0.03)); // the picture on the right, the arrow on the left
  const m = sheet(); arrow(m, -w * 0.31, through ? h * 0.13 : 0, lean, h * (through ? 0.36 : 0.46)); if (through) arch(m, -w * 0.31, -h * 0.30, h * 0.24); m.out.forEach(g => g.translate(0, 0, -0.03)); return [...p.out, ...q.out, ...m.out];
}
const solid = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);

/** Beside the road, well before the fork. ways: [{ country, side, through }], drawn in the order they lie, left to right. */
export function roadsideSign(ways) {
  const W = 6, H = 3.3, out = []; [...ways].sort((a, b) => a.side - b.side).forEach((v, i) => out.push(...panel(v.country, v.side * (v.through ? 0.75 : 0), v.through, W, H).map(g => g.translate(0, 3.2 + (1 - i) * (H + 0.12), 0)))); // two boards, one above the other
  out.push(solid(W, H * 2 + 0.12, 0.08, 0, 3.2 + (H + 0.12) / 2, 0.06, BACK)); for (const x of [-2, 2]) out.push(solid(0.2, 9, 0.2, x, 3.3, 0.2, STEEL)); for (const x of [-1.7, 1.7]) out.push(solid(0.6, 0.1, 0.22, x, 1.3, -0.85, LAMP), solid(0.06, 0.06, 0.9, x, 1.3, -0.4, STEEL)); return out;
}
/** Over the road, just before it: each board above the side where its way goes. */
export function gantry(ways, half) {
  const W = 5.5, H = 3, y = 7.9, out = [], span = half + 2.4; for (const v of ways) out.push(...panel(v.country, v.side * (v.through ? 0.75 : 0), v.through, W, H).map(g => g.translate(-(v.side || -ways.find(o => o.side).side) * (W / 2 + 0.12), y, -0.2)));
  out.push(solid(span * 2, 0.24, 0.24, 0, y + 0.9, 0.1, STEEL), solid(span * 2, 0.24, 0.24, 0, y - 0.9, 0.1, STEEL), solid(W * 2 + 0.3, H, 0.06, 0, y, -0.12, BACK)); for (let i = -6; i < 6; i++) { const a = span / 6; out.push(tint(new THREE.BoxGeometry(Math.hypot(a, 1.8), 0.1, 0.1).rotateZ((i % 2 ? 1 : -1) * Math.atan2(1.8, a)).translate((i + 0.5) * a, y, 0.1), STEEL)); }
  for (const s of [-1, 1]) out.push(solid(0.34, y + 3, 0.34, s * span, (y + 1) / 2 - 1, 0.1, STEEL)); for (const x of [-3.4, -1.3, 1.3, 3.4]) out.push(solid(0.6, 0.1, 0.22, x, y - H / 2 - 0.25, -1, LAMP), solid(0.06, 0.06, 0.9, x, y - H / 2 - 0.2, -0.5, STEEL)); return out;
}
