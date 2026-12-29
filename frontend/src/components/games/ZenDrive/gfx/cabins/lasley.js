// Lasley, 1967: one cream clock in the middle of the car, a painted panel, a shelf for the map. The driver sits at 0.289.
import { BLACK, CHROME, RUBBER, bezel, column, cloth, dial, disc, door, enamel, eyeball, grain, lever, plate, pleats, rim, spoke, surround, toggle } from './parts.js';

const PAINT = enamel(0.16, 0.26, 0.21), PAD = grain(0.034, 0.034, 0.036), CREAM = pleats(0.46, 0.42, 0.33), VINYL = grain(0.38, 0.35, 0.28), CARPET = cloth(0.075, 0.070, 0.062);
const CX = -0.050, CY = 0.800, CZ = 0.500, T = 0.24;

export const LASLEY = {
  screens: [dial(0, CX, CY, CZ, 0.074, T), dial(1, 0.289, 0.848, 0.520, 0.038, 0.24), plate(-0.262, 0.752, 0.5535, 0.128, 0.05), dial(2, -0.440, 0.752, 0.5535, 0.030, 0.05)], level: [0.62, 0.34], hood: 0.95, lower: 0.012, room: 0.42, glow: [0.45, 1.0, 0.80], lined: [0.36, 0.34, 0.28],
  gone(x, y, z) { const a = Math.abs(x); if (a < 0.60 && z > 0.50 && z < 0.80 && y > 0.29 && y < 0.862) return true; if (Math.abs(x - 0.289) < 0.10 && z > 0.36 && z < 0.80 && y > 0.36 && y < 0.78) return true; if (a < 0.10 && z > 0.30 && z < 0.70 && y > 0.28 && y < 0.66) return true; return a > 0.54 && a < 0.61 && z > -0.50 && z < 0.66 && y > 0.27 && y < 0.83; },
  pillar: (x, y, z) => z > -1.2 && (z < 0.655 || (z < 0.90 && y < 0.77)),
  build(k) {
    k.sweep([[0.672, 0.872], [0.628, 0.866], [0.590, 0.850], [0.568, 0.826], [0.566, 0.806]], -0.520, 0.520, PAD); k.sweep([[0.566, 0.808], [0.566, 0.760], [0.566, 0.702]], -0.566, 0.566, PAINT); for (const y of [0.806, 0.700]) k.box(1.13, 0.006, 0.010, 0, y, 0.563, CHROME, { r: 0.002 });
    k.sweep([[0.566, 0.700], [0.545, 0.690], [0.540, 0.676], [0.560, 0.666], [0.66, 0.664], [0.78, 0.664]], -0.566, 0.566, PAD); k.sweep([[0.78, 0.664], [0.80, 0.52], [0.76, 0.36], [0.70, 0.27]], -0.566, 0.566, CARPET, { ao: 0.5 }); // the shelf, and what is under it
    // The one clock, in a round nacelle of its own; the rev counter somebody added on the rail.
    k.turned([[0.079, 0], [0.088, -0.008], [0.090, -0.050], [0.086, -0.095]], CX, CY, CZ, PAINT, { lean: T, n: 44 }); bezel(k, CX, CY, CZ, 0.074, T, CHROME, { wide: 0.09, deep: 0.010 }); k.turned([[0.041, 0], [0.045, -0.006], [0.044, -0.030], [0.030, -0.046], [0, -0.050]], 0.289, 0.848, 0.520, BLACK, { lean: 0.24, n: 32 }); bezel(k, 0.289, 0.848, 0.520, 0.038, 0.24, CHROME, { wide: 0.08, deep: 0.007 });
    surround(k, -0.262, 0.752, 0.5535, 0.128, 0.036, CHROME, 0.05); bezel(k, -0.440, 0.752, 0.5535, 0.030, 0.05, CHROME, { deep: 0.003 }); for (let i = 0; i < 5; i++) toggle(k, 0.085 + i * 0.030, 0.752, 0.561); eyeball(k, 0.505, 0.754, 0.560, 0.030); eyeball(k, -0.525, 0.754, 0.560, 0.026);
    lever(k, 0, 0.275, 0.36, [0, 0.26, -0.03], BLACK, RUBBER, 0.021); for (const s of [-1, 1]) door(k, s, { x: 0.548, y0: 0.275, y1: 0.806, z0: -0.46, z1: 0.560, skin: VINYL, top: PAINT, insert: CREAM, trim: CHROME, crank: 0.30 });
    k.box(1.10, 0.010, 1.10, 0, 0.270, 0.18, CARPET, { ao: 0.45 }); for (const x of [0.22, 0.30, 0.38]) k.box(0.040, 0.050, 0.008, x, 0.38, 0.70, RUBBER, { r: 0.004, turn: [-0.5, 0, 0] });
  },
  wheel(k) { rim(k, 0.172, 0.0098, BLACK); for (const a of [0.32, Math.PI - 0.32, -Math.PI / 2]) spoke(k, a, 0.030, 0.166, 0.022, 0.015, CHROME, { thick: 0.003 }); disc(k, 0.040, 0.004, BLACK, 0.020); k.turned([[0.041, 0.002], [0.044, 0.005], [0.046, 0]], 0, 0, 0.004, CHROME, { n: 32 }); disc(k, 0.015, -0.014, CHROME, 0.004); },
  column: k => column(k, 0.028, BLACK),
};
