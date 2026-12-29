// Phoenix 455, 1971: oxblood vinyl, engine-turned aluminium, two chrome tunnels, a wooden rim. The driver sits at 0.375.
import { BLACK, CHROME, SATIN, WHITE, bezel, column, cloth, dial, disc, door, grain, lever, plate, pleats, pull, rim, spoke, surround } from './parts.js';

const SKIN = grain(0.115, 0.030, 0.022, 0.62), DARK = grain(0.062, 0.020, 0.016), PLEAT = pleats(0.135, 0.034, 0.025), TURNED = [[0.50, 0.51, 0.52], 0.34, 1, 7], WOOD = [[0.17, 0.062, 0.020], 0.28], CARPET = cloth(0.050, 0.018, 0.015);
const X = 0.375, Y = 0.824, Z = 0.262, T = 0.16;

export const PHOENIX = {
  screens: [dial(0, X - 0.069, Y, Z, 0.058, T), dial(1, X + 0.069, Y, Z, 0.058, T), dial(2, -0.300, 0.800, 0.2805, 0.034, 0.10), plate(-0.105, 0.800, 0.2805, 0.146, 0.04)], level: [0.85, 0.62], hood: 0.92, sill: -4.4, lower: 0.018, room: 0.36, glow: [0.42, 1.0, 0.72], lined: [0.10, 0.045, 0.036],
  gone(x, y, z) { const a = Math.abs(x); if (a < 0.80 && z > 0.10 && z < 0.72 && y > 0.40 && y < 0.957) return true; if (Math.abs(x - X) < 0.12 && z > 0.08 && z < 0.62 && y > 0.40 && y < 0.82) return true; if (a > 0.70 && a < 0.83 && z > -0.72 && z < 0.62 && y > 0.29 && y < 0.93) return true; return a < 0.16 && z > -0.5 && z < 0.62 && y > 0.345 && y < 0.70; },
  pillar: (x, y, z) => z < 0.73 && z > -1.6,
  build(k) {
    k.sweep([[0.745, 0.947], [0.62, 0.938], [0.48, 0.926], [0.36, 0.914], [0.310, 0.900], [0.292, 0.872], [0.290, 0.840]], -0.772, 0.772, SKIN, { bow: 0.015 }); k.sweep([[0.290, 0.842], [0.288, 0.780], [0.294, 0.725], [0.330, 0.688], [0.42, 0.655], [0.56, 0.60], [0.66, 0.50], [0.69, 0.30]], -0.772, 0.772, DARK, { bow: 0.015, ao: 0.75 });
    // The panel in front of the driver, and the hood that shades it.
    k.box(0.572, 0.160, 0.008, X, Y, 0.281, TURNED, { r: 0.003, turn: [T, 0, 0] }); k.frame([0.626, 0.206, 0.026], [0.566, 0.154, 0.012], 0.080, X, Y + 0.002, 0.212, SKIN); k.frame([0.578, 0.166, 0.013], [0.560, 0.148, 0.011], 0.003, X, Y + 0.002, 0.2105, CHROME, { bevel: 0.0014 });
    for (const s of [-1, 1]) bezel(k, X + s * 0.069, Y, Z, 0.058, T, CHROME, { deep: 0.030, wide: 0.11 }); surround(k, -0.105, 0.800, 0.2805, 0.146, 0.041, CHROME, 0.04);
    for (let i = 0; i < 3; i++) pull(k, 0.130 + i * 0.036, Y - 0.040, 0.272, BLACK, 0.010); for (let i = 0; i < 2; i++) pull(k, 0.590 + i * 0.034, Y - 0.028 + i * 0.002, 0.272, CHROME, 0.010); for (const x of [0.603, 0.147]) { k.box(0.055, 0.026, 0.008, x, Y + 0.030, 0.274, BLACK, { r: 0.003 }); for (let i = 0; i < 3; i++) k.box(0.050, 0.002, 0.006, x, Y + 0.022 + i * 0.008, 0.269, SATIN, { r: 0.0006 }); }
    // The passenger's side: a turned strip with a clock in it, a glove box, a chrome line.
    k.box(0.700, 0.082, 0.006, -0.352, 0.800, 0.289, TURNED, { r: 0.003, turn: [0.02, 0, 0] }); for (const y of [0.757, 0.843]) k.box(0.712, 0.005, 0.008, -0.352, y, 0.286, CHROME, { r: 0.002 }); bezel(k, -0.300, 0.800, 0.2805, 0.034, 0.10, CHROME, { deep: 0.004 }); k.box(0.36, 0.070, 0.012, -0.48, 0.712, 0.314, SKIN, { r: 0.008, turn: [-0.45, 0, 0] }); pull(k, -0.33, 0.722, 0.306, CHROME, 0.008);
    // The middle: heater, radio, and the tunnel with its lever.
    k.box(0.215, 0.150, 0.06, 0, 0.690, 0.322, DARK, { r: 0.010 }); k.box(0.190, 0.046, 0.006, 0, 0.722, 0.291, BLACK, { r: 0.003 }); k.box(0.120, 0.018, 0.003, 0, 0.726, 0.287, [[0.10, 0.36, 0.26], 0.4, 0, 5], { r: 0.001 }); for (const s of [-1, 1]) pull(k, s * 0.080, 0.722, 0.289, CHROME, 0.011); for (let i = 0; i < 3; i++) { k.box(0.17, 0.003, 0.004, 0, 0.682 - i * 0.017, 0.291, SATIN, { r: 0.001 }); k.box(0.010, 0.010, 0.012, [-0.04, 0.03, 0.06][i], 0.682 - i * 0.017, 0.286, CHROME, { r: 0.002 }); }
    k.box(0.235, 0.12, 1.15, 0, 0.375, 0.02, DARK, { r: 0.035, ao: 0.6 }); k.box(0.150, 0.008, 0.36, 0, 0.440, 0.20, TURNED, { r: 0.004, ao: 0.8 }); lever(k, 0, 0.445, 0.20, [0.02, 0.185, -0.045], WHITE);
    for (const s of [-1, 1]) { door(k, s, { x: 0.752, y0: 0.29, y1: 0.905, z0: -0.70, z1: 0.36, skin: DARK, top: SKIN, insert: PLEAT, rest: SKIN, trim: CHROME }); k.box(0.02, 0.56, 0.36, s * 0.772, 0.60, 0.52, CARPET, { ao: 0.4 }); }
    k.box(1.52, 0.010, 1.10, 0, 0.292, 0.14, CARPET, { ao: 0.35 }); k.box(1.52, 0.30, 0.010, 0, 0.42, 0.685, CARPET, { ao: 0.25 }); for (const [x, w] of [[0.30, 0.05], [0.42, 0.10]]) k.box(w, 0.06, 0.010, x, 0.42, 0.60, SATIN, { r: 0.004, turn: [-0.5, 0, 0], ao: 0.6 });
  },
  wheel(k) { rim(k, 0.180, 0.0125, WOOD); rim(k, 0.180, 0.0040, CHROME).translate(0, 0, 0.0108); for (const a of [0.10, Math.PI - 0.10, -Math.PI / 2]) spoke(k, a, 0.036, 0.174, 0.036, 0.024, SATIN, { holes: 3 }); disc(k, 0.046, 0.004, SKIN, 0.024); k.turned([[0.047, 0.002], [0.050, 0.006], [0.053, 0]], 0, 0, 0.004, CHROME, { n: 32 }); disc(k, 0.017, -0.017, CHROME, 0.005); },
  column: k => column(k, 0.036, DARK),
};
