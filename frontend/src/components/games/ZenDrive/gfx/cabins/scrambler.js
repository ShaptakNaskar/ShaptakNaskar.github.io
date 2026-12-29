// Scrambler 19, 1974: two chrome clocks over the headlamp, turning with the bars, and a leather tag for the next stop.
// Measured from the bike's steering head, because that is what they are bolted to.
import { BLACK, CHROME, SATIN, bezel, dial, leather, plate } from './parts.js';

const HIDE = leather(0.20, 0.085, 0.032), T = 0.85, Y = 0.096, Z = 0.092;

export const SCRAMBLER = {
  screens: [dial(0, 0.072, Y, Z, 0.062, T), dial(1, -0.072, Y, Z, 0.062, T), plate(0, Y - 0.054, Z - 0.054, 0.104, T)], level: [0.95, 0.60], hood: 9, lower: 0, glow: [1.0, 0.66, 0.30],
  build(k) {
    for (const s of [-1, 1]) { const x = s * 0.072; bezel(k, x, Y, Z, 0.062, T, CHROME, { wide: 0.12, deep: 0.010 }); k.turned([[0.068, 0], [0.069, -0.012], [0.062, -0.040], [0.034, -0.062], [0, -0.066]], x, Y, Z, CHROME, { lean: T, n: 36 }); k.rod([x * 0.8, Y - 0.05, Z + 0.035], [x * 0.55, Y - 0.115, Z + 0.015], 0.007, BLACK); }
    k.box(0.150, 0.006, 0.040, 0, Y - 0.036, Z + 0.020, SATIN, { r: 0.002, turn: [-0.5, 0, 0] }); k.box(0.122, 0.044, 0.006, 0, Y - 0.0575, Z - 0.0505, HIDE, { r: 0.003, turn: [T, 0, 0] });
  },
};
