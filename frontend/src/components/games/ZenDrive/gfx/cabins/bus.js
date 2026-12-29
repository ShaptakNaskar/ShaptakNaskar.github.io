// Town Bus: a big plain clock on a pedestal, a row of rocker switches, a wheel like a table. The driver sits at 0.55.
import { BLACK, CHROME, RED, SATIN, WHITE, bezel, column, dial, disc, grain, plate, rim, spoke, surround } from './parts.js';

const GREY = grain(0.125, 0.130, 0.135, 0.66), DARK = grain(0.045, 0.047, 0.050, 0.62), GREEN = [[0.05, 0.55, 0.16], 0.4, 0, 5], AMBER = [[0.75, 0.34, 0.04], 0.4, 0, 5], CREAM = [[0.50, 0.46, 0.36], 0.36];
const X = 0.545, Y = 1.262, Z = 4.300, T = 0.42;

export const BUS = {
  screens: [dial(0, X - 0.020, Y + 0.006, Z, 0.086, T), dial(1, X + 0.158, Y + 0.004, Z, 0.062, T), plate(X - 0.216, Y + 0.030, Z, 0.166, T), dial(2, X - 0.262, Y - 0.046, Z - 0.034, 0.030, T)], level: [0.85, 0.62], hood: 1.42, lower: 0.034, room: 0.5, glow: [0.62, 0.82, 1.0], lined: [0.16, 0.165, 0.17],
  gone(x, y, z) { return x > 0.24 && x < 0.86 && z > 3.98 && z < 4.50 && y > 0.97 && y < 1.30 && !(y < 1.125 && z > 4.24 && (x < 0.30 || x > 0.80)); },
  pillar: (x, y, z) => z > 2.6 && z < 4.60 && y > 0.9,
  build(k) {
    k.sweep([[4.585, 1.104], [4.45, 1.116], [4.30, 1.120], [4.262, 1.095], [4.215, 1.02], [4.195, 0.96], [4.195, 0.62]], -0.800, 0.800, GREY, { n: 10, ao: 0.85 });
    for (const s of [-1, 1]) k.box(0.170, 0.60, 0.190, s * 0.865, 0.812, 4.285, GREY, { r: 0.020, ao: 0.85 });
    // The pedestal: a sloped desk with a lip over it.
    k.box(0.660, 0.215, 0.020, X - 0.024, Y - 0.006, Z + 0.016, DARK, { r: 0.012, turn: [T, 0, 0] }); k.sweep([[4.252, 1.130], [4.235, 1.142], [4.245, 1.158], [4.262, 1.164]], X - 0.362, X + 0.314, GREY, { n: 4, fine: 14 }); k.sweep([[4.300, 1.374], [4.302, 1.392], [4.335, 1.400], [4.385, 1.380], [4.420, 1.300], [4.440, 1.110]], X - 0.362, X + 0.314, GREY, { n: 4 });
    for (const x of [X - 0.360, X + 0.312]) k.box(0.018, 0.262, 0.150, x, 1.252, 4.352, GREY, { r: 0.008 }); k.sweep([[4.255, 1.135], [4.225, 1.09], [4.205, 1.02], [4.20, 0.94]], X - 0.362, X + 0.314, GREY, { n: 4, ao: 0.7 });
    bezel(k, X - 0.020, Y + 0.006, Z, 0.086, T, BLACK, { wide: 0.07 }); bezel(k, X + 0.158, Y + 0.004, Z, 0.062, T, BLACK, { wide: 0.08 }); surround(k, X - 0.216, Y + 0.030, Z, 0.166, 0.046, BLACK, T); bezel(k, X - 0.262, Y - 0.046, Z - 0.034, 0.030, T, BLACK, { deep: 0.006 });
    for (let i = 0; i < 4; i++) { k.box(0.024, 0.030, 0.010, X - 0.205 + i * 0.029, Y - 0.046, Z - 0.036, i === 3 ? RED : GREY, { r: 0.004, turn: [T, 0, 0] }); k.box(0.010, 0.0035, 0.001, X - 0.205 + i * 0.029, Y - 0.037, Z - 0.0385, i === 1 ? AMBER : i === 0 ? GREEN : WHITE, { r: 0.0004, turn: [T, 0, 0] }); }
    // Beside it: the box of door buttons and the change tray.
    k.box(0.150, 0.090, 0.130, 0.130, 1.155, 4.320, GREY, { r: 0.012, turn: [0.2, 0, 0] }); for (const [x, m] of [[0.165, GREEN], [0.095, [[0.55, 0.06, 0.03], 0.4, 0, 5]]]) { k.turned([[0, 0.010], [0.016, 0.009], [0.019, 0.004], [0.022, 0]], x, 1.170, 4.252, m, { lean: 0.2 }); k.turned([[0.022, 0.003], [0.026, 0.004], [0.028, 0]], x, 1.170, 4.252, CHROME, { lean: 0.2 }); }
    k.box(0.240, 0.030, 0.150, -0.120, 1.122, 4.350, SATIN, { r: 0.008 }); for (let i = 0; i < 4; i++) k.turned([[0.020, 0.002], [0.024, 0.004], [0.025, 0]], 0, 0, 0, BLACK, { n: 20 }).rotateX(Math.PI / 2).translate(-0.205 + i * 0.056, 1.139, 4.330);
  },
  wheel(k) { rim(k, 0.225, 0.0135, CREAM); for (const a of [0.35, Math.PI - 0.35, -Math.PI / 2]) spoke(k, a, 0.040, 0.218, 0.030, 0.022, BLACK, { thick: 0.010 }); disc(k, 0.054, 0.004, BLACK, 0.022); disc(k, 0.026, -0.015, CREAM, 0.006); },
  column: k => column(k, 0.040, DARK, null),
};
