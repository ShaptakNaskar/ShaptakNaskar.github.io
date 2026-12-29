// Bokaroo, 1967: a flat steel dash in the body's own colours, screws you can see, a wheel made for ruts. The driver sits at 0.354.
import { BLACK, CHROME, RUBBER, SATIN, bezel, cloth, column, dial, disc, door, enamel, grain, lever, plate, pull, rim, spoke, surround, toggle } from './parts.js';

const PAINT = enamel(0.28, 0.30, 0.25), STEEL = [[0.23, 0.245, 0.21], 0.34], PAD = grain(0.040, 0.036, 0.030), CANVAS = cloth(0.21, 0.165, 0.095), MAT = [[0.030, 0.030, 0.030], 0.9, 0, 8];
const X = 0.354, Y = 1.100, Z = 0.366, T = 0.12, screw = (k, x, y, z) => { k.turned([[0, 0.003], [0.0045, 0.002], [0.006, 0]], x, y, z, SATIN, { n: 12 }); k.box(0.008, 0.0012, 0.001, x, y, z - 0.003, BLACK, { r: 0.0003, turn: [0, 0, x * 40] }); };

export const BOKAROO = {
  screens: [dial(0, X - 0.052, Y, Z, 0.066, T), dial(1, X + 0.083, Y + 0.004, Z, 0.050, T), plate(0.072, Y + 0.022, 0.3705, 0.130, 0.04), dial(2, -0.066, Y + 0.012, 0.3705, 0.032, 0.04)], level: [0.85, 0.60], hood: 1.21, lower: 0.012, room: 0.5, glow: [1.0, 0.74, 0.36], lined: [0.13, 0.13, 0.115],
  gone(x, y, z) { const a = Math.abs(x); if (a < 0.68 && z > 0.28 && z < 0.64 && y > 0.86 && y < 1.205) return true; if (Math.abs(x - X) < 0.12 && z > 0.20 && z < 0.72 && y > 0.72 && y < 1.12) return true; return a > 0.63 && a < 0.695 && z > -0.23 && z < 0.60 && y > 0.53 && y < 1.15; },
  pillar: (x, y, z) => z > -1.8 && (z < 0.63 || (z < 0.85 && y < 1.02)),
  build(k) {
    k.sweep([[0.640, 1.182], [0.56, 1.184], [0.46, 1.186], [0.400, 1.184], [0.376, 1.180], [0.366, 1.173], [0.380, 1.164]], -0.655, 0.655, PAD); k.sweep([[0.380, 1.168], [0.380, 1.05], [0.380, 0.985], [0.388, 0.972], [0.44, 0.966], [0.58, 0.930], [0.70, 0.90]], -0.655, 0.655, PAINT, { fine: 60 });
    k.box(0.440, 0.152, 0.005, X - 0.005, Y - 0.002, 0.3755, STEEL, { r: 0.002, turn: [0.03, 0, 0] }); for (const [x, y] of [[0.145, 0.065], [0.145, -0.067], [0.560, 0.065], [0.560, -0.067]]) screw(k, x, Y + y, 0.372);
    bezel(k, X - 0.052, Y, Z, 0.066, T, CHROME, { deep: 0.014 }); bezel(k, X + 0.083, Y + 0.004, Z, 0.050, T, CHROME, { deep: 0.012 }); surround(k, 0.072, Y + 0.022, 0.3705, 0.130, 0.037, BLACK, 0.04); bezel(k, -0.066, Y + 0.012, 0.3705, 0.032, 0.04, CHROME, { deep: 0.003 });
    for (let i = 0; i < 4; i++) { pull(k, 0.075 + i * 0.040, 1.024, 0.378, i % 2 ? CHROME : BLACK, 0.011); k.box(0.022, 0.006, 0.002, 0.075 + i * 0.040, 1.002, 0.3785, BLACK, { r: 0.0006 }); } for (let i = 0; i < 3; i++) toggle(k, 0.500 + i * 0.024, 1.022, 0.378);
    // The passenger holds on: a steel rail, and a lid with a press catch.
    k.box(0.340, 0.100, 0.008, -0.370, 1.040, 0.3765, STEEL, { r: 0.006 }); pull(k, -0.370, 1.076, 0.372, CHROME, 0.010); k.rod([-0.55, 1.128, 0.335], [-0.19, 1.128, 0.335], 0.011, BLACK); for (const x of [-0.545, -0.195]) k.rod([x, 1.128, 0.335], [x, 1.128, 0.385], 0.008, CHROME); for (const x of [-0.62, -0.155]) screw(k, x, 1.128, 0.379);
    lever(k, 0.02, 0.702, 0.32, [0.05, 0.26, -0.07], BLACK); lever(k, -0.09, 0.702, 0.30, [0, 0.15, -0.02], [[0.45, 0.05, 0.03], 0.35], RUBBER, 0.017); // a second, short one for low range
    for (const s of [-1, 1]) { door(k, s, { x: 0.630, y0: 0.54, y1: 1.140, z0: -0.22, z1: 0.42, skin: PAINT, top: PAINT, insert: CANVAS, trim: SATIN, crank: 0.22 }); k.box(0.012, 0.52, 0.24, s * 0.648, 0.84, 0.53, PAINT, { ao: 0.5 }); for (const z of [-0.17, 0.36]) for (const y of [0.60, 1.07]) k.box(0.006, 0.010, 0.010, s * 0.628, y, z, SATIN, { r: 0.002 }); }
    k.box(1.30, 0.010, 0.72, 0, 0.532, 0.33, MAT, { ao: 0.5 }); k.box(1.30, 0.42, 0.010, 0, 0.74, 0.70, PAINT, { ao: 0.3 }); for (const x of [0.27, 0.35, 0.44]) k.box(0.052, 0.058, 0.010, x, 0.68, 0.62, RUBBER, { r: 0.004, turn: [-0.5, 0, 0] });
  },
  wheel(k) { rim(k, 0.186, 0.0112, BLACK); for (const a of [0.16, Math.PI - 0.16, -Math.PI / 2]) spoke(k, a, 0.034, 0.180, 0.030, 0.022, BLACK, { thick: 0.006 }); disc(k, 0.042, 0.004, BLACK, 0.024); disc(k, 0.020, -0.0175, CHROME, 0.004); },
  column: k => column(k, 0.030, BLACK, null),
};
