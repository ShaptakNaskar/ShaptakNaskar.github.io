// MV6 Rallye, 1983: nothing that does not make it faster. A riveted aluminium panel, fuses in reach, a light that says "now".
import * as THREE from 'three';
import { BLACK, CHROME, RED, SATIN, WHITE, bezel, cloth, column, dial, disc, enamel, grain, lamp, plate, rim, spoke, surround, toggle } from './parts.js';

const ALU = [[0.42, 0.43, 0.44], 0.42, 1, 4], PANEL = [[0.030, 0.031, 0.033], 0.66, 0, 1], SHELL = enamel(0.33, 0.34, 0.34), FLOCK = [[0.030, 0.030, 0.033], 1], SUEDE = [[0.030, 0.030, 0.032], 0.98, 0, 3], YELLOW = [[0.62, 0.42, 0.02], 0.5], NET = cloth(0.02, 0.02, 0.022), STRAP = [[0.42, 0.025, 0.02], 0.8];
const X = 0.340, Y = 0.928, Z = 0.536, T = 0.22, rivet = (k, x, y, z) => k.turned([[0, 0.0026], [0.0032, 0.0018], [0.0045, 0]], x, y, z, SATIN, { n: 10 });

export const RALLY = {
  steer: { at: [X, 0.895, 0.315], tilt: 0.30 }, // the model came without a wheel
  screens: [dial(0, X - 0.062, Y, Z, 0.056, T), dial(1, X + 0.062, Y, Z, 0.056, T), plate(0.082, 0.960, 0.5405, 0.130, 0.10), lamp(0.503, 0.952, 0.5330, 0.013, 0.10), dial(2, -0.300, 0.940, 0.5405, 0.036, 0.10)], level: [0.85, 0.50], hood: 1.05, lower: 0, room: 0.42, glow: [1.0, 0.36, 0.24], lined: [0.24, 0.25, 0.25],
  gone(x, y, z) { const a = Math.abs(x); return a < 0.70 && z > -0.62 && z < 0.905 && y > 0.90 && y < 1.008 && !(z > 0.80 && y > 0.998); },
  pillar: (x, y, z) => (y > 0.99 && z < 0.88 && z > -1.6) || (Math.abs(x) > 0.66 && z < 0.95 && z > -1.0),
  build(k) {
    k.sweep([[0.905, 1.008], [0.80, 0.998], [0.68, 1.000], [0.60, 1.008], [0.558, 1.006], [0.546, 0.990]], -0.690, 0.690, FLOCK); k.box(1.30, 0.130, 0.005, 0, 0.930, 0.5475, ALU, { r: 0.002, turn: [0.10, 0, 0] }); k.sweep([[0.552, 0.866], [0.58, 0.850], [0.70, 0.80], [0.84, 0.70], [0.88, 0.45], [0.84, 0.30]], -0.690, 0.690, PANEL, { ao: 0.5 });
    for (let i = 0; i < 14; i++) for (const y of [0.876, 0.985]) rivet(k, -0.63 + i * 0.097, y, 0.541 + (y - 0.93) * 0.1);
    k.box(0.286, 0.132, 0.006, X, Y, 0.5405, PANEL, { r: 0.004, turn: [T, 0, 0] }); for (const s of [-1, 1]) bezel(k, X + s * 0.062, Y, Z, 0.056, T, BLACK, { deep: 0.012 }); surround(k, 0.082, 0.960, 0.5405, 0.130, 0.037, BLACK, 0.10); k.turned([[0.013, 0.003], [0.0165, 0.002], [0.018, -0.012]], 0.503, 0.952, 0.5330, BLACK, { lean: 0.10 }); bezel(k, -0.300, 0.940, 0.5405, 0.036, 0.10, BLACK, { deep: 0.004 });
    // Switches under wire guards, a red one under a lid, the fuses, and labels punched on tape.
    for (let i = 0; i < 6; i++) { const x = 0.104 - i * 0.036; toggle(k, x, 0.905, 0.543, i === 5 ? RED : CHROME); k.box(0.026, 0.008, 0.001, x, 0.888, 0.5415, i % 2 ? YELLOW : RED, { r: 0.0004 }); k.box(0.016, 0.002, 0.001, x, 0.888, 0.5407, WHITE, { r: 0.0004 }); if (i < 5) k.rod([x - 0.018, 0.905, 0.545], [x - 0.018, 0.905, 0.505], 0.0018, CHROME, { n: 6 }); }
    k.box(0.190, 0.084, 0.012, -0.505, 0.934, 0.539, BLACK, { r: 0.004, turn: [0.10, 0, 0] }); for (let i = 0; i < 16; i++) k.box(0.0085, 0.020, 0.008, -0.585 + (i % 8) * 0.0225, 0.950 - (i > 7 ? 0.034 : 0), 0.531, [RED, YELLOW, [[0.03, 0.12, 0.42], 0.5], WHITE][(i * 7) % 4], { r: 0.0015, turn: [0.10, 0, 0] });
    k.box(0.110, 0.050, 0.030, -0.170, 0.950, 0.530, BLACK, { r: 0.004 }); k.box(0.090, 0.022, 0.002, -0.170, 0.958, 0.5145, [[0.60, 0.10, 0.03], 0.4, 0, 5], { r: 0.001 }); // the co-driver's distance box
    // The levers stand high, next to the wheel.
    k.box(0.180, 0.10, 0.60, 0, 0.36, 0.22, PANEL, { r: 0.02, ao: 0.6 }); k.rod([0.02, 0.40, 0.30], [0.075, 0.800, 0.235], 0.0095, ALU); k.put(new THREE.CylinderGeometry(0.019, 0.016, 0.070, 20).rotateX(0.16).translate(0.077, 0.822, 0.232), BLACK); k.rod([-0.05, 0.38, 0.14], [-0.035, 0.760, 0.045], 0.0100, ALU); k.rod([-0.037, 0.70, 0.060], [-0.034, 0.790, 0.037], 0.0150, RED);
    for (const s of [-1, 1]) { const x = v => s * v; k.box(0.006, 0.52, 1.20, x(0.716), 0.640, -0.03, ALU, { r: 0.002, ao: 0.8 }); for (let i = 0; i < 7; i++) for (const y of [0.40, 0.875]) k.box(0.004, 0.008, 0.008, x(0.711), y, -0.58 + i * 0.185, CHROME, { r: 0.002 }); k.box(0.010, 0.20, 0.62, x(0.706), 0.56, 0.02, NET, { r: 0.004 }); k.rod([x(0.698), 0.664, -0.28], [x(0.698), 0.664, 0.32], 0.0045, RED); k.rod([x(0.700), 0.780, 0.06], [x(0.700), 0.780, 0.20], 0.013, STRAP, { flat: 0.4 }); k.box(0.030, 0.020, 1.24, x(0.704), 0.918, -0.03, PANEL, { r: 0.008 }); k.rod([x(0.655), 0.44, 0.50], [x(0.655), 0.62, -0.42], 0.019, SHELL, { n: 16 }); }
    k.box(1.40, 0.008, 1.40, 0, 0.300, 0.18, ALU, { ao: 0.5 }); k.rod([-0.40, 0.36, 0.46], [-0.14, 0.36, 0.46], 0.052, RED, { n: 24 }); k.rod([-0.14, 0.36, 0.46], [-0.11, 0.36, 0.46], 0.018, BLACK); for (const x of [0.25, 0.33, 0.42]) k.box(0.050, 0.070, 0.006, x, 0.44, 0.74, ALU, { r: 0.003, turn: [-0.5, 0, 0] });
  },
  wheel(k) { rim(k, 0.168, 0.0155, SUEDE); for (const a of [0.0, Math.PI, -Math.PI / 2]) spoke(k, a, 0.036, 0.162, 0.040, 0.030, BLACK, { holes: 2, z: 0.020 }); k.box(0.020, 0.034, 0.033, 0, 0.168, 0, YELLOW, { r: 0.006 }); disc(k, 0.040, 0.020, BLACK, 0.016); for (let i = 0; i < 6; i++) k.turned([[0, 0.003], [0.0035, 0.002], [0.0045, 0]], Math.cos(i * Math.PI / 3) * 0.030, Math.sin(i * Math.PI / 3) * 0.030, 0.012, CHROME, { n: 8 }); disc(k, 0.013, 0.004, RED, 0.005); },
  column: k => column(k, 0.026, BLACK, grain(0.03, 0.03, 0.03)),
};
