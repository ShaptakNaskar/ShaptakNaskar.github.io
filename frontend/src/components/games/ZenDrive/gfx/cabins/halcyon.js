// Halcyon, the concept: its own red cabin stays; the little screen makes way for one wide pane of light. The driver sits in the middle.
import * as THREE from 'three';
import { BLACK, SATIN, leather, spoke } from './parts.js';

const HIDE = leather(0.030, 0.028, 0.028), GRIP = leather(0.20, 0.030, 0.024), SHELL = [[0.020, 0.020, 0.022], 0.22], EDGE = [[0.85, 0.40, 0.12], 0.4, 0, 5];

export const HALCYON = {
  steer: { at: [0, 0.612, 0.930], tilt: 0.42, turns: 1.15 },
  screens: [{ at: [0, 0.808, 1.052], w: 0.430, tilt: 0.24, uv: [0, 0, 330, 112] }], level: [1.5, 0.62], hood: 0.93, lower: 0, glow: [1.0, 0.62, 0.32],
  build(k) {
    k.box(0.456, 0.166, 0.014, 0, 0.806, 1.0605, SHELL, { r: 0.007, turn: [0.24, 0, 0] }); k.box(0.436, 0.0022, 0.002, 0, 0.7315, 1.0315, EDGE, { r: 0.0008 }); k.sweep([[1.066, 0.888], [1.074, 0.898], [1.12, 0.892], [1.24, 0.862], [1.36, 0.828]], -0.200, 0.200, SHELL, { n: 8, fine: 20 });
    k.rod([-0.09, 0.735, 1.07], [-0.12, 0.70, 1.30], 0.011, SATIN); k.rod([0.09, 0.735, 1.07], [0.12, 0.70, 1.30], 0.011, SATIN); k.box(0.30, 0.05, 0.05, 0, 0.715, 1.30, BLACK, { r: 0.012 });
  },
  /** Flat above and below, so the screen stays in view; the hands go left and right. */
  wheel(k) {
    const loop = [[-0.120, 0.074], [0, 0.078], [0.120, 0.074], [0.163, 0.048], [0.172, 0], [0.160, -0.052], [0.112, -0.090], [0, -0.097], [-0.112, -0.090], [-0.160, -0.052], [-0.172, 0], [-0.163, 0.048]].map(([x, y]) => new THREE.Vector3(x, y, 0)), path = new THREE.CatmullRomCurve3(loop, true, 'centripetal'); k.put(new THREE.TubeGeometry(path, 120, 0.0130, 14, true), HIDE);
    for (const s of [-1, 1]) { k.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.160, 0.050], [0.171, 0.022], [0.172, -0.008], [0.166, -0.040]].map(([x, y]) => new THREE.Vector3(s * x, y, 0))), 24, 0.0158, 14), GRIP); k.box(0.014, 0.076, 0.004, s * 0.112, 0.012, 0.036, SATIN, { r: 0.002, turn: [0, 0, -s * 0.12] }); }
    for (const a of [0, Math.PI]) spoke(k, a, 0.040, 0.166, 0.046, 0.026, SATIN, { z: 0.004 }); spoke(k, -Math.PI / 2, 0.030, 0.092, 0.030, 0.022, SATIN, { z: 0.004 });
    k.box(0.108, 0.066, 0.030, 0, 0, 0.004, SHELL, { r: 0.014 }); k.box(0.052, 0.0024, 0.002, 0, -0.018, -0.0118, EDGE, { r: 0.0008 }); for (const s of [-1, 1]) for (const y of [0.010, -0.008]) k.box(0.012, 0.012, 0.004, s * 0.074, y, 0.0015, BLACK, { r: 0.0016 });
  },
  column(k) { k.turned([[0.030, 0], [0.036, -0.03], [0.044, -0.16], [0.060, -0.34]], 0, 0, 0.022, BLACK, { n: 28 }); },
};
