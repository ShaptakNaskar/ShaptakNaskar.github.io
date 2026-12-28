// Places that belong on the sea side of the road. The same measure as in sites.js, but here x runs out towards the sea: the
// road is at x = 0, the edge of the land beyond the level ground, and what faces the road looks to -x.
import * as THREE from 'three';
import { bench, bush, flag, house, sheet, sign, some } from './moreSites.js';
import { WHITE, CREAM, IRON, STEEL, RED, TEAL, GOLD, BLUE, GREEN, STONE, WOOD, PALE, SLATE, RUST, LAMP } from './palette.js';

const PI = Math.PI, ROAD = -PI / 2, SAND = [0.50, 0.42, 0.28], ORANGE = [0.60, 0.22, 0.03], PINK = [0.60, 0.24, 0.30], BRIGHT = [RED, TEAL, GOLD, BLUE, ORANGE, PINK], CONCRETE = [0.36, 0.36, 0.34];
const parasol = (k, x, z, c = k.one(BRIGHT), y = 0) => { k.tube(0.05, 0.05, 2.3, x, y, z, WHITE, 5); k.put(new THREE.ConeGeometry(1.5, 0.6, 10).translate(x, y + 2.4, z), c); };
const table = (k, x, z) => { k.box(0.9, 0.08, 1.9, x, 0.74, z, PALE); k.box(0.1, 0.74, 1.3, x, 0, z, WOOD); for (const e of [-0.8, 0.8]) { k.box(0.32, 0.07, 1.9, x + e, 0.44, z, PALE); k.box(0.1, 0.44, 1.4, x + e, 0, z, WOOD); } k.solid(x, z, 1); };
/** A coin telescope on its post, looking out to sea. */
const scope = (k, x, z, turn = 0) => { k.tube(0.16, 0.1, 1.2, x, 0, z, IRON, 8); k.put(new THREE.CylinderGeometry(0.2, 0.27, 0.8, 10).rotateZ(-PI / 2).rotateY(turn).translate(x, 1.45, z), STEEL); k.solid(x, z, 0.3); };
/** The rail at the edge, with a gap for nobody. */
const edge = (k, x, half, c = WHITE) => k.fence(x, -half, x, half, c);
/** Planks on posts that go down to whatever is below. */
function deck(k, x0, x1, w, z = 0, c = PALE, step = 5) {
  k.box(x1 - x0, 0.22, w, (x0 + x1) / 2, -0.08, z, c); for (let x = x0 + 1; x <= x1; x += step) for (const e of [-1, 1]) { const g = Math.max(-14, k.h?.(x, z + e * (w / 2 - 0.3)) ?? -6); k.box(0.32, Math.max(0.4, -g + 0.8), 0.32, x, Math.min(g - 0.6, -0.4), z + e * (w / 2 - 0.3), WOOD); }
}
const handrail = (k, x0, x1, z, c = WHITE) => { for (const y of [0.55, 1.05]) k.rod([x0, y, z], [x1, y, z], 0.08, c); k.small(() => { for (let x = x0; x <= x1 + 0.01; x += 2.5) k.box(0.1, 1.05, 0.1, x, 0, z, c); }); };

export const COAST = {
  footpier(k) {
    const c = k.one(BRIGHT), end = k.range(66, 78), w = 5; deck(k, 15, end, w); deck(k, end, end + 13, 13); for (const e of [-1, 1]) { handrail(k, 16, end, e * w / 2); handrail(k, end, end + 13, e * 6.5); } k.rod([end + 13, 1.05, -6.5], [end + 13, 1.05, 6.5], 0.1, WHITE);
    for (const e of [-1, 1]) { k.box(1.6, 4.6, 1.6, 15, 0, e * 3.6, WHITE); k.put(new THREE.ConeGeometry(1.5, 1.6, 4).rotateY(PI / 4).translate(15, 5.4, e * 3.6), c); } k.box(0.5, 1.3, 6.4, 15, 3.5, 0, c); k.small(() => some(k, 9, i => k.box(0.2, 0.22, 0.22, 14.7, 4.05, -2.8 + i * 0.7, LAMP))); k.wall(15.4, -4, 15.4, 4, 0.6);
    k.put(new THREE.CylinderGeometry(4, 4, 3.2, 8).translate(end + 6.5, 1.7, 0), WHITE); k.put(new THREE.ConeGeometry(5, 3.4, 8).translate(end + 6.5, 5, 0), c); k.tube(0.08, 0.05, 3, end + 6.5, 6.6, 0, IRON, 5); some(k, 6, i => { const x = 22 + i * 8; for (const e of [-1, 1]) if ((i + (e > 0)) % 2) { k.tube(0.07, 0.06, 3.2, x, 0, e * 2.3, IRON, 5); k.box(0.34, 0.34, 0.34, x, 3.2, e * 2.3, LAMP); } });
    const s = k.one([-1, 1]); k.box(2.4, 2.4, 3, 13, 0, s * 10, k.one([CREAM, PINK])); k.box(3.4, 0.2, 3.6, 12.7, 2.4, s * 10, c); k.solid(13, s * 10, 1.7); bench(k, 13, -s * 9, 0); k.light(12, -s * 12, 5);
  },
  beach(k) {
    sheet(k, 15, 38, 20, 0, SAND, 0.05); const c0 = Math.floor(k.r() * 6); some(k, 10, i => { const z = -16.6 + i * 3.7, x = 26.4; if (i === 4 || i === 5) return; const c = BRIGHT[(i + c0) % 6]; k.box(2.5, 2.1, 2.5, x, 0.25, z, c); k.roof(3, 1.1, 2.9, x, 2.35, z, WHITE, true); k.box(0.1, 1.7, 0.9, x - 1.28, 0.3, z, WHITE); k.solid(x, z, 1.5); });
    const s = k.one([-1, 1]), z = s * 12; for (const a of [-0.9, 0.9]) for (const b of [-0.9, 0.9]) k.rod([15 + a * 1.4, 0, z + b * 1.4], [15 + a, 2.6, z + b], 0.14, WHITE); k.box(2.4, 0.15, 2.4, 15, 2.6, z, PALE); k.box(1.8, 1.5, 1.8, 15, 2.75, z, RED); k.box(2.8, 0.18, 2.8, 15, 4.25, z, WHITE); k.solid(15, z, 1.6); flag(k, 13, z - s * 3, 5, GOLD);
    some(k, 7, i => { const x = 15 + (i % 3) * 3, q = -s * 2.6 - s * Math.floor(i / 2) * 3.4; parasol(k, x, q); k.small(() => k.box(0.9, 0.08, 1.9, x + 0.9, 0.04, q + 0.4, k.one(BRIGHT), k.range(-0.5, 0.5))); k.solid(x, q, 0.2); }); k.small(() => some(k, 5, i => k.put(new THREE.IcosahedronGeometry(1, 1).scale(0.07, 1.15, 0.3).translate(12.6, 1.2, -s * (15 + i * 0.75)), k.one(BRIGHT))));
  },
  lifeboat(k) {
    house(k, 26, 0, 12, 9, 5, k.one([WHITE, STONE, CREAM]), k.one([SLATE, RED]), { cross: true, door: null, rise: 3.4 }); k.box(0.2, 4, 5.6, 19.9, 0, 0, BLUE); const hull = new THREE.CylinderGeometry(1.35, 0.5, 8, 9, 1).rotateX(PI / 2).scale(1, 0.9, 1), s = k.one([-1, 1]), z = s * 12;
    k.put(hull.translate(17, 1.75, z), BLUE); k.box(2.5, 0.45, 7.4, 17, 2, z, ORANGE); k.box(1.7, 1.2, 2.8, 17, 2.4, z - 0.4, ORANGE); k.box(1.72, 0.5, 2.2, 17, 2.8, z - 0.2, SLATE); for (const e of [-2.4, 2.4]) { k.box(2.2, 0.8, 0.3, 17, 0, z + e, IRON); } k.wall(17, z - 3.2, 17, z + 3.2, 1.3);
    flag(k, 13, -s * 7, 7, RED); k.small(() => some(k, 3, i => k.put(new THREE.TorusGeometry(0.4, 0.12, 6, 14).rotateY(PI / 2).translate(19.8, 1.6, 3.4 + i * 0.05 - i * 3.4), i % 2 ? WHITE : RED))); sign(k, 12, -s * 13, BLUE, 3, 1.4); bench(k, 22, -s * 10); k.light(13, s * 3, 5);
  },
  anchor(k) {
    const x = 20, y = 1, c = k.one([IRON, RUST, WHITE]); k.tube(4.6, 4.2, 0.5, x, 0, 0, STONE, 20); k.tube(2.6, 2.3, 0.7, x, 0.4, 0, CONCRETE, 16); k.box(0.7, 7.6, 0.7, x, y, 0, c); k.box(0.55, 0.55, 5.2, x, y + 6, 0, c); k.put(new THREE.TorusGeometry(0.75, 0.2, 8, 18).rotateY(PI / 2).translate(x, y + 8.3, 0), c); k.put(new THREE.TorusGeometry(3, 0.34, 8, 22, PI).rotateZ(PI).rotateY(PI / 2).translate(x, y + 3.5, 0), c);
    for (const e of [-1, 1]) k.put(new THREE.ConeGeometry(0.8, 1.7, 4).translate(x, y + 4, e * 3), c); k.solid(x, 0, 4.2); k.small(() => some(k, 16, i => { const a = i / 16 * PI * 2; k.put(new THREE.TorusGeometry(0.3, 0.09, 5, 10).rotateY(a + (i % 2) * PI / 2).translate(x + Math.cos(a) * 5.6, 0.35, Math.sin(a) * 5.6), IRON); }));
    const f = [RED, WHITE, BLUE, GOLD, GREEN]; some(k, 5, i => { if (i !== 2) flag(k, 27, (i - 2) * 5, 7, f[i]); }); for (const e of [-1, 1]) { bench(k, 13, e * 8, PI); k.light(14, e * 12, 4.2); } edge(k, 29, 13);
  },
  cliffcafe(k) {
    const s = k.one([-1, 1]), c = k.one(BRIGHT); k.box(7, 3.4, 11, 17.5, 0, s * 10, WHITE); k.box(8.6, 0.35, 12.4, 17.5, 3.4, s * 10, SLATE); k.block(17.5, s * 10, 7, 11); some(k, 3, i => k.glass(2.6, 1.9, 13.96, 1.7, s * 10 + (i - 1) * 3.4, ROAD, 0.15)); k.glass(6, 2.2, 17.5, 1.6, s * 4.45, s > 0 ? PI : 0, 0.1); k.box(1.4, 0.18, 10, 13.2, 2.8, s * 10, c); sign(k, 11.5, -s * 15, c, 3.4, 1.5);
    k.box(12, 0.14, 19, 21, 0, -s * 5.5, PALE); some(k, 9, i => { const x = 18 + (i % 3) * 3.4, z = -s * (0.4 + Math.floor(i / 3) * 5.2); k.tube(0.45, 0.45, 0.06, x, 0.86, z, WHITE, 10); k.tube(0.05, 0.05, 0.8, x, 0.1, z, IRON, 5); if (k.r() < 0.8) parasol(k, x, z, k.r() < 0.6 ? c : WHITE); k.small(() => { for (const e of [-0.8, 0.8]) { k.box(0.42, 0.06, 0.42, x, 0.5, z + e, WOOD); k.box(0.42, 0.5, 0.06, x, 0.5, z + e * 1.25, WOOD); } }); k.solid(x, z, 0.7); });
    edge(k, 28, 16); k.small(() => some(k, 12, i => k.box(0.16, 0.16, 0.16, 27.9, 2.4 - 0.5 * Math.sin((i % 6) / 5 * PI), -15 + i * 2.7, LAMP))); k.rod([27.9, 0, -15.4], [27.9, 2.5, -15.4], 0.1, IRON); k.rod([27.9, 0, 15.4], [27.9, 2.5, 15.4], 0.1, IRON); k.car(12.5, s * 1, 0.05);
  },
  picnic(k) {
    some(k, 4, i => table(k, 19 + (i % 2) * 4.4 + k.range(-0.4, 0.4), -10.5 + i * 7)); k.box(0.2, 1.4, 2.6, 13, 1, 13.5, GREEN); k.box(0.24, 0.18, 3, 13, 2.4, 13.5, WOOD); for (const e of [-1.2, 1.2]) k.box(0.14, 2.4, 0.14, 13, 0, 13.5 + e, WOOD); k.solid(13, 13.5, 0.9); k.small(() => k.box(0.05, 1.1, 2.2, 12.87, 1.15, 13.5, CREAM));
    scope(k, 25.5, 3); scope(k, 25.5, -13); k.tube(0.32, 0.36, 1, 15.5, 0, -14, GREEN, 9); k.solid(15.5, -14, 0.4); if (k.r() < 0.8) k.car(13.5, -7, 0.1); if (k.r() < 0.6) k.car(13.5, 6.5, PI - 0.06); some(k, 3, i => bush(k, 23.5 + i * 0.5, 15 - i * 14.6, k.range(0.7, 1.1))); edge(k, 27, 16, k.one([WOOD, PALE]));
  },
  telescopes(k) {
    const x = 20; k.tube(9.2, 9, 0.35, x, -0.15, 0, STONE, 32); some(k, 16, i => { const a = i / 16 * PI * 2, l = i % 4 ? i % 2 ? 2.6 : 4.6 : 7; k.put(new THREE.ConeGeometry(0.55, l, 3).rotateX(PI / 2).scale(1, 0.05, 1).translate(0, 0.22, l / 2).rotateY(a).translate(x, 0, 0), i % 4 ? i % 2 ? CREAM : GOLD : RED); });
    some(k, 13, i => { const a = -1.15 + 2.3 * i / 12, px = x + Math.cos(a) * 9, pz = Math.sin(a) * 9; k.box(0.7, 1, 1.5, px, 0, pz, k.worn(STONE), -a); k.solid(px, pz, 0.6); }); for (const a of [-0.7, 0, 0.7]) scope(k, x + Math.cos(a) * 7.4, Math.sin(a) * 7.4, -a);
    const s = k.one([-1, 1]); k.tube(0.5, 0.12, 5.5, x, 0, 0, STEEL, 8); k.put(new THREE.TorusGeometry(1.5, 0.08, 6, 24).translate(x, 6, 0), GOLD); k.put(new THREE.TorusGeometry(1.5, 0.08, 6, 24).rotateY(PI / 2).translate(x, 6, 0), GOLD); k.put(new THREE.IcosahedronGeometry(0.55, 1).translate(x, 6, 0), BLUE); k.solid(x, 0, 0.7); for (const e of [-1, 1]) bench(k, 14, e * 11, 0.3 * e); k.light(12, s * 13, 4.5); if (k.r() < 0.7) k.car(12.5, -s * 13.5, 0.1);
  },
  battery(k) {
    some(k, 9, i => { const z = -16 + i * 4, gap = i % 2; k.box(2.2, gap ? 0.9 : 2.1, 4.05, 26, -0.1, z, k.worn(STONE)); k.solid(26, z, 1.9); if (!gap || k.r() < 0.12) return; k.put(new THREE.CylinderGeometry(0.24, 0.42, 3.4, 12).rotateZ(-PI / 2 + 0.06).translate(24.4, 1.35, z), IRON); k.box(2, 0.5, 1, 23.4, 0.35, z, WOOD); for (const a of [-0.6, 0.7]) for (const b of [-0.6, 0.6]) k.put(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 10).rotateX(PI / 2).translate(23.4 + a, 0.36, z + b), WOOD); k.solid(23.4, z, 1); });
    k.small(() => some(k, 2, q => some(k, 14, i => { const l = i < 9 ? 0 : i < 13 ? 1 : 2, j = l === 0 ? i : l === 1 ? i - 9 : 0; k.put(new THREE.IcosahedronGeometry(0.2, 0).translate(18.6 + (l ? 0.2 : 0) + (j % (3 - l)) * 0.4, 0.2 + l * 0.32, (q ? 7 : -9) + Math.floor(j / (3 - l)) * 0.4 + l * 0.2), IRON); }))); const s = k.one([-1, 1]); k.box(5, 2.6, 5, 17, 0, s * 15, k.worn(STONE)); k.roof(5.8, 1.7, 5.8, 17, 2.6, s * 15, SLATE); k.block(17, s * 15, 5, 5); k.box(0.12, 1.9, 1, 14.45, 0, s * 15, WOOD); flag(k, 21, 0, 9, k.one([RED, BLUE, GOLD])); sign(k, 12, -s * 14, WOOD, 2.4, 1.2, 1.4);
  },
  glassdeck(k) {
    const c = k.one([RED, STEEL, WHITE]), x = 24, out = 13; k.box(6, 3, 10, 19, 0, 11, CONCRETE); k.box(7, 0.3, 11, 19, 3, 11, c); k.block(19, 11, 6, 10); k.glass(7, 1.8, 15.95, 1.6, 11, ROAD, 0.2); for (const e of [-1, 1]) { k.rod([x - 4, 0.1, e * 3], [x + out, 0.1, e * 3], 0.55, c); k.rod([x - 5, 9, e * 3.2], [x + out - 1, 0.5, e * 3.1], 0.13, STEEL); k.rod([x - 5, 9, e * 3.2], [x + 5, 0.5, e * 3.1], 0.13, STEEL); k.rod([x - 5, 9, e * 3.2], [x - 11, 0, e * 3.4], 0.16, STEEL); k.box(0.6, 9.2, 0.6, x - 5, 0, e * 3.2, c); k.solid(x - 5, e * 3.2, 0.5); }
    k.box(0.5, 0.5, 6.8, x - 5, 8.6, 0, c); some(k, 6, i => { const u = x - 2.6 + i * 2.6; k.put(new THREE.BoxGeometry(2.4, 0.07, 5.4).translate(u, 0.34, 0), [0.20, 0.36, 0.40]); k.box(0.16, 0.24, 6, u + 1.3, 0.05, 0, c); }); for (const e of [-1, 1]) { k.glass(out + 3, 1.1, x + out / 2 - 1.5, 0.95, e * 2.9, e > 0 ? 0 : PI, 0.9); k.rod([x - 3, 1.55, e * 2.9], [x + out, 1.55, e * 2.9], 0.09, STEEL); } k.glass(5.8, 1.1, x + out, 0.95, 0, ROAD, 0.9); k.rod([x + out, 1.55, -2.9], [x + out, 1.55, 2.9], 0.09, STEEL);
    k.wall(x - 4, -3, x - 4, 3, 0.6); k.fence(x - 1, -15, x - 1, -4, STEEL); sign(k, 12.5, -13, c, 3, 1.4); k.car(13, -6, 0.05); k.light(14, 3.6, 5);
  },
  daymark(k) {
    const c = k.one([RED, BLUE, SLATE]), n = 6, x = 20; if (k.r() < 0.5) some(k, n, i => k.tube(3 - i * 0.36, 2.64 - i * 0.36, 2.5, x, i * 2.5, 0, i % 2 ? WHITE : c, 8)); else { for (const a of [-1, 1]) for (const b of [-1, 1]) k.rod([x + a * 3, 0, b * 3], [x + a * 0.6, 14, b * 0.6], 0.3, WHITE); some(k, 9, i => { const w = 5.6 - i * 0.5; if (i > 1) k.box(w * 0.9, 0.7, w, x, 2 + i * 1.25, 0, i % 2 ? WHITE : c); }); }
    k.put(new THREE.IcosahedronGeometry(1.3, 1).translate(x, 16.2, 0), c); k.tube(4.4, 4.2, 0.4, x, 0, 0, STONE, 16); k.solid(x, 0, 3.6); some(k, 12, i => { const a = i / 12 * PI * 2; if (Math.cos(a) < -0.8) return; k.box(0.6, 0.7, 0.6, x + Math.cos(a) * 8, 0, Math.sin(a) * 8, WHITE); k.solid(x + Math.cos(a) * 8, Math.sin(a) * 8, 0.4); }); const s = k.one([-1, 1]); house(k, 19, s * 12, 5, 6, 2.8, WHITE, SLATE); bench(k, 14, -s * 10); sign(k, 12, -s * 13, STONE, 2);
  },
  vans(k) {
    const n = 4 + Math.floor(k.r() * 2); some(k, n, i => { const z = -14 + i * (28 / (n - 1)), x = 20 + k.range(-1, 1), c = k.one([...BRIGHT, GREEN]); k.box(4.6, 1, 1.95, x, 0.4, z, c); k.box(4.4, 0.95, 1.85, x - 0.1, 1.4, z, WHITE); k.box(4.2, 0.12, 1.7, x - 0.1, 2.35, z, c); k.box(3.4, 0.5, 1.88, x - 0.2, 1.65, z, SLATE); for (const a of [-1.5, 1.5]) for (const b of [-0.85, 0.85]) k.put(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10).rotateX(PI / 2).translate(x + a, 0.34, z + b), IRON); k.wall(x - 1.5, z, x + 1.5, z, 1);
      if (k.r() < 0.75) { k.put(new THREE.BoxGeometry(2.6, 0.06, 2).rotateX(0.16).translate(x, 2.1, z + 1.9), k.one([c, CREAM])); for (const a of [-1.2, 1.2]) k.rod([x + a, 0, z + 2.8], [x + a, 1.95, z + 2.8], 0.06, WHITE); } k.small(() => { if (k.r() < 0.5) k.put(new THREE.IcosahedronGeometry(1, 1).scale(1.2, 0.07, 0.3).translate(x, 2.55, z), k.one(BRIGHT)); for (const e of [1.4, 2.3]) k.box(0.45, 0.4, 0.45, x + 3.4, 0, z + e - 1.4, k.one(BRIGHT)); }); });
    some(k, 9, i => { const a = i / 9 * PI * 2; k.small(() => k.put(new THREE.IcosahedronGeometry(0.24, 0).translate(13.5 + Math.cos(a) * 0.8, 0.12, 6.6 + Math.sin(a) * 0.8), STONE)); }); k.live.push(['fire', 13.5, 0.1, 6.6, 0, 0.6]); k.solid(13.5, 6.6, 0.8); edge(k, 28, 17, PALE);
  },
  hangglide(k) {
    const c = k.one(BRIGHT), d = k.one(BRIGHT), s = k.one([-1, 1]), wing = (x, y, z, turn, tone) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 2.2, -4.9, 0.25, -1.1, 0, 0.1, -0.7, 0, 0, 2.2, 0, 0.1, -0.7, 4.9, 0.25, -1.1, 0, 0, 2.2, 0, 0.1, -0.7, -4.9, 0.25, -1.1, 0, 0, 2.2, 4.9, 0.25, -1.1, 0, 0.1, -0.7], 3)); g.computeVertexNormals(); k.put(g.rotateX(-0.12).rotateY(turn).translate(x, y, z), tone); for (const e of [-0.8, 0.8]) k.rod([x, y + 0.1, z], [x + Math.cos(turn) * e, y - 1.7, z - Math.sin(turn) * e], 0.07, STEEL); };
    const g = new THREE.BoxGeometry(12, 0.25, 7).rotateZ(-0.16).translate(27, 0.4, 0); k.put(g, PALE); k.wall(21.5, -3, 21.5, 3, 0.5); for (const z of [-3, 3]) for (const x of [22.5, 27, 31.5]) { const q = Math.max(-9, k.h?.(x, z) ?? -4); k.box(0.25, 1.3 - (x - 22) * 0.16 - q + 0.4, 0.25, x, q - 0.4, z, WOOD); } wing(24, 3.4, 0, PI / 2, c); wing(17, 2, s * 11, 0.4, d); k.solid(17, s * 11, 1.2); k.solid(24, 0, 1);
    k.tube(0.07, 0.06, 7, 20, 0, -s * 8, WHITE, 6); k.put(new THREE.CylinderGeometry(0.5, 0.22, 2.6, 10, 1, true).rotateZ(-1.35).translate(21.3, 6.7, -s * 8), ORANGE); k.solid(20, -s * 8, 0.2); k.box(4, 2.5, 5, 16, 0, -s * 13, WOOD); k.roof(4.8, 1.3, 5.8, 16, 2.5, -s * 13, d); k.solid(16, -s * 13, 2.6); k.box(0.1, 1.8, 0.9, 13.96, 0, -s * 13, CREAM); k.car(13, s * 4, 0.1); sign(k, 11.5, -s * 7.4, c, 2.4, 1.2, 1.5);
  },
  birdhide(k) {
    const s = k.one([-1, 1]), z0 = s * 4; for (const a of [-2, 2]) for (const b of [-3.4, 3.4]) { k.box(0.24, 2.4, 0.24, 24 + a, 0, z0 + b, WOOD); k.solid(24 + a, z0 + b, 0.4); } k.box(4.6, 0.2, 7.4, 24, 2.3, z0, PALE); k.box(4.4, 2.3, 7.2, 24, 2.5, z0, WOOD); k.box(4.46, 0.35, 6.2, 24, 3.75, z0, SLATE); k.put(new THREE.BoxGeometry(5.8, 0.18, 8.4).rotateZ(-0.12).translate(24, 5.1, z0), GREEN); some(k, 9, i => k.box(0.4, 0.1, 1.4, 21.4 - i * 0.42, 2.15 - i * 0.26, z0, PALE)); k.wall(18.4, z0, 21, z0, 0.7); k.solid(24, z0, 2);
    k.small(() => some(k, 40, () => { const x = 19 + k.r() * 9, z = -s * (4 + k.r() * 13), h = k.range(1.1, 2); k.rod([x, 0, z], [x + 0.12, h, z + 0.1], 0.05, [0.30, 0.29, 0.12]); k.box(0.1, 0.32, 0.1, x + 0.12, h - 0.1, z + 0.1, WOOD); })); sheet(k, 8, 11, 23.5, -s * 10.5, [0.05, 0.12, 0.14], 0.07); some(k, 3, i => { const x = 21 + i * 2, z = -s * (8 + i * 2.2); k.put(new THREE.IcosahedronGeometry(0.34, 1).scale(1.4, 0.75, 0.85).translate(x, 0.26, z), WHITE); k.rod([x - 0.35, 0.35, z], [x - 0.5, 0.95, z], 0.09, WHITE); });
    k.box(9, 0.14, 1.5, 15.5, 0, z0, PALE); sign(k, 11.5, z0 - s * 3.4, GREEN, 2.2, 1.2, 1.2); k.car(13, -s * 12, 0.06); for (const [x, z, h] of [[17, s * 13, 2.6], [15, -s * 5, 3]]) { k.tube(0.06, 0.05, h, x, 0, z, WOOD, 5); k.box(0.36, 0.45, 0.36, x, h, z, k.one(BRIGHT)); k.roof(0.6, 0.25, 0.5, x, h + 0.45, z, SLATE); k.solid(x, z, 0.2); }
  },
};
