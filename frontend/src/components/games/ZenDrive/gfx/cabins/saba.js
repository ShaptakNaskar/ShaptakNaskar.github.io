// Saba V12, 1995: tan leather sewn over everything, an arched hood, a polished gate for the lever. The driver sits at 0.377.
import * as THREE from 'three';
import { BLACK, CHROME, SATIN, bezel, column, cloth, dial, disc, door, eyeball, leather, rim, spoke, stitch } from './parts.js';

const TAN = leather(0.36, 0.185, 0.072), DEEP = leather(0.155, 0.074, 0.030), DARK = leather(0.026, 0.024, 0.022), CARPET = cloth(0.085, 0.046, 0.024), THREAD = [[0.74, 0.60, 0.40], 0.8];
const X = 0.377, Y = 0.854, Z = 0.792, T = 0.16;

export const SABA = {
  screens: [dial(0, X - 0.062, Y, Z, 0.053, T), dial(1, X + 0.062, Y, Z, 0.053, T), { at: [X, 0.7865, 0.7600], w: 0.140, tilt: T, uv: [0, 184, 296, 60] }], level: [0.85, 0.66], hood: 0.95, sill: -6.3, lower: 0.002, room: 0.26, glow: [0.62, 0.37, 0.16], lined: [0.13, 0.072, 0.034],
  gone(x, y, z) { const a = Math.abs(x); if (a < 0.70 && z > 0.60 && z < 1.17 && y > 0.31 && y < 0.955) return true; if (a < 0.16 && z > -0.10 && z < 0.95 && y > 0.485 && y < 0.90) return true; return a > 0.61 && a < 0.76 && z > -0.30 && z < 0.80 && y > 0.40 && y < 0.83; },
  pillar: (x, y, z) => (y > 0.93 && z < 1.15 && z > -0.8) || (y < 0.96 && y > 0.3 && z < 1.21 && z > -0.8 && Math.abs(x) < 1.0),
  build(k) {
    k.sweep([[1.195, 0.906], [1.09, 0.892], [0.98, 0.880], [0.89, 0.862], [0.825, 0.838], [0.782, 0.795], [0.768, 0.745]], -0.705, 0.705, TAN); k.sweep([[0.768, 0.748], [0.770, 0.700], [0.788, 0.630], [0.815, 0.560], [0.86, 0.515], [0.93, 0.480], [0.90, 0.31]], -0.672, 0.672, DEEP, { ao: 0.8 });
    for (const y of [0, 1]) stitch(k, [[-0.66, 0.7535 - y * 0.011, 0.7655], [-0.30, 0.7535 - y * 0.011, 0.7655], [0.06, 0.7535 - y * 0.011, 0.7655]], THREAD, 0.014);
    // The hood, sewn along its edge, and the black well behind the clocks.
    k.arch([0.392, 0.194], [0.334, 0.166], 0.085, X, 0.758, 0.722, TAN); k.arch([0.356, 0.176], [0.002, 0.001], 0.004, X, 0.758, 0.803, BLACK, { ao: 0.5 }); stitch(k, Array.from({ length: 13 }, (_, i) => { const t = -Math.PI / 2 + Math.PI * i / 12; return [X + Math.sin(t) * 0.181, 0.766 + Math.cos(t) ** 0.72 * 0.1735, 0.7165]; }), THREAD, 0.0115);
    k.box(0.300, 0.110, 0.006, X, 0.846, 0.800, BLACK, { turn: [T, 0, 0], ao: 0.5 }); k.box(0.330, 0.042, 0.030, X, 0.7850, 0.7785, BLACK, { turn: [T, 0, 0], r: 0.004 }); for (const s of [-1, 1]) bezel(k, X + s * 0.062, Y, Z, 0.053, T, SATIN, { deep: 0.006, wide: 0.05 });
    // Middle: two round vents over the radio, then the tunnel sweeping back between the seats.
    k.sweep([[0.86, 0.862], [0.800, 0.838], [0.752, 0.790], [0.715, 0.715], [0.665, 0.625], [0.585, 0.560], [0.45, 0.528], [0.20, 0.512], [-0.15, 0.500]], -0.128, 0.122, TAN, { n: 10 }); for (const s of [-1, 1]) k.box(0.012, 0.21, 1.02, s * 0.125 - 0.003, 0.415, 0.33, DEEP, { r: 0.004, ao: 0.6 });
    for (const s of [-1, 1]) eyeball(k, -0.003 + s * 0.052, 0.800, 0.748, 0.032, BLACK, SATIN); k.box(0.180, 0.052, 0.012, -0.003, 0.716, 0.706, BLACK, { r: 0.004, turn: [0.42, 0, 0] }); k.box(0.110, 0.016, 0.003, -0.003, 0.722, 0.6985, [[0.75, 0.32, 0.05], 0.4, 0, 5], { r: 0.001, turn: [0.42, 0, 0] }); for (let i = 0; i < 5; i++) k.box(0.022, 0.010, 0.006, -0.055 + i * 0.026, 0.700, 0.691, SATIN, { r: 0.002, turn: [0.42, 0, 0] });
    for (let i = 0; i < 3; i++) k.turned([[0, 0.016], [0.011, 0.015], [0.013, 0]], -0.053 + i * 0.05, 0.646, 0.668, SATIN, { lean: 0.6, n: 20 });
    // The gate, and the ball on its thin stick.
    k.box(0.100, 0.006, 0.125, 0, 0.5325, 0.44, CHROME, { r: 0.003 }); for (const x of [-0.028, 0, 0.028]) k.box(0.0095, 0.002, 0.092, x, 0.5362, 0.44, BLACK, { r: 0.0008, ao: 0.2 }); k.box(0.066, 0.002, 0.0095, 0, 0.5362, 0.44, BLACK, { r: 0.0008, ao: 0.2 }); k.rod([0, 0.53, 0.44], [0.004, 0.622, 0.425], 0.0055, CHROME); k.put(new THREE.SphereGeometry(0.0215, 24, 18).translate(0.004, 0.632, 0.424), BLACK);
    // The passenger's side: a grab rail and a lid with a seam.
    k.box(0.36, 0.080, 0.012, -0.42, 0.690, 0.768, DEEP, { r: 0.010, turn: [-0.14, 0, 0] }); k.box(0.040, 0.010, 0.010, -0.42, 0.722, 0.756, SATIN, { r: 0.003 }); k.rod([-0.58, 0.805, 0.768], [-0.26, 0.805, 0.768], 0.010, DARK); eyeball(k, -0.625, 0.812, 0.782, 0.026, BLACK, SATIN); eyeball(k, 0.628, 0.800, 0.772, 0.026, BLACK, SATIN);
    for (const s of [-1, 1]) { door(k, s, { x: 0.662, y0: 0.42, y1: 0.800, z0: -0.28, z1: 0.80, skin: DEEP, top: TAN, insert: TAN, rest: DEEP, pull: SATIN, crank: 0 }); stitch(k, [[s * 0.646, 0.735, -0.2], [s * 0.646, 0.735, 0.2], [s * 0.646, 0.735, 0.66]], THREAD, 0.016); }
    k.box(1.30, 0.010, 1.10, 0, 0.316, 0.38, CARPET, { ao: 0.35 }); k.box(1.30, 0.22, 0.010, 0, 0.42, 0.915, CARPET, { ao: 0.25 }); for (const x of [0.30, 0.37, 0.45]) k.box(0.042, 0.062, 0.008, x, 0.42, 0.85, SATIN, { r: 0.004, turn: [-0.5, 0, 0], ao: 0.6 });
  },
  wheel(k) { rim(k, 0.172, 0.0150, DARK); for (const a of [0.02, Math.PI - 0.02, -Math.PI / 2]) spoke(k, a, 0.040, 0.166, 0.052, 0.030, DARK, { thick: 0.012, z: 0.002 }); disc(k, 0.042, 0.004, DARK, 0.022); disc(k, 0.017, -0.0165, CHROME, 0.004); stitch(k, Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * Math.PI * 2) * 0.1578, Math.sin(i / 24 * Math.PI * 2) * 0.1578, -0.004]), THREAD, 0.017); },
  column: k => column(k, 0.036, DARK),
};
