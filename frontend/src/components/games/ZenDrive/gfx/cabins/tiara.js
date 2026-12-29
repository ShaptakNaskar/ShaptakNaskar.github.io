// The Tiara GT's cabin, 1983: grey cloth, grained plastic, a deep pod with a digital cluster in it, a radio with a green
// window. Fitted inside the car's own shell. x: to the left (the driver sits at -0.34), y up, z forward; metres.
import * as THREE from 'three';

const PLASTIC = [[0.048, 0.049, 0.053], 0.66, 0, 1], SOFT = [[0.082, 0.083, 0.088], 0.80, 0, 1], GREY = [[0.150, 0.150, 0.156], 0.80, 0, 1], CLOTH = [[0.150, 0.150, 0.160], 0.95, 0, 2], ROOF = [[0.36, 0.35, 0.33], 0.95, 0, 3], BLACK = [[0.012, 0.012, 0.013], 0.5], GLOSS = [[0.010, 0.010, 0.012], 0.12], SATIN = [[0.34, 0.35, 0.36], 0.34, 1, 4], CHROME = [[0.62, 0.63, 0.64], 0.12, 1], LEATHER = [[0.022, 0.022, 0.024], 0.48, 0, 6], RED = [[0.34, 0.030, 0.022], 0.5], WHITE = [[0.62, 0.62, 0.58], 0.6], CARPET = [[0.040, 0.040, 0.044], 1, 0, 2], MIRROR = [[0.86, 0.88, 0.90], 0.03, 1], AMBER = [[0.9, 0.42, 0.06], 0.5, 0, 5], GREEN = [[0.12, 0.8, 0.5], 0.5, 0, 5];
const knob = (k, x, y, z, r, m = PLASTIC, turn = 0.5) => { k.turned([[0, 0.024], [r * 0.86, 0.024], [r, 0.021], [r * 1.02, 0.002], [r * 1.25, 0]], x, y, z, m, { lean: 0.12 }); k.box(r * 0.16, r * 0.9, 0.002, x + Math.sin(turn) * r * 0.45, y + Math.cos(turn) * r * 0.45 + 0.003, z - 0.0245, WHITE, { r: 0.0005, turn: [0, 0, -turn] }); };
const vent = (k, x, y, z, w, h) => { k.frame([w + 0.018, h + 0.018, 0.008], [w, h, 0.005], 0.012, x, y, z - 0.012, PLASTIC, { bevel: 0.002 }); k.box(w + 0.004, h + 0.004, 0.004, x, y, z + 0.022, BLACK, { ao: 0.2 }); for (let i = 0; i < 4; i++) k.box(w, 0.0028, 0.017, x, y + (i - 1.5) * h / 4, z + 0.003, SOFT, { r: 0.001, turn: [0.35, 0, 0] }); k.box(0.006, h * 0.5, 0.008, x + 0.004, y, z - 0.009, GREY, { r: 0.002 }); };

export const TIARA = {
  screen: { at: [-0.352, 0.6835, 0.628], w: 0.312, tilt: 0.24, hood: 0.80 }, lower: 0.020, radio: { at: [0.026, 0.6665, 0.5985], w: 0.092, tilt: 0.12 }, glow: [0.30, 1.0, 0.78],
  /** What of the old car is taken out while one looks from the seat: x, y, z of a triangle's middle. */
  gone(x, y, z) {
    const a = Math.abs(x); if (z > 0.38 && z < 0.90 && y > 0.30 && y < 0.80 && a < 0.60) return true; if (z > 0.42 && z < 1.05 && y > 0.12 && y < 0.60 && a < 0.62) return true; if (z > 0.54 && z < 0.80 && y > 0.24 && y < 0.835 && a < 0.665) return true; if (z >= 0.80 && z < 0.875 && y > 0.24 && y < 0.803 && a < 0.665) return true;
    if (a < 0.14 && z > -0.62 && z < 0.64 && y > 0.205 && y < 0.55) return true; if (Math.abs(x + 0.365) < 0.10 && z > 0.45 && y > 0.48 && y < 0.72) return true;
    if (a > 0.57 && a < 0.695 && z > -0.60 && z < 0.80 && y > 0.21 && y < 0.775) return true; return a < 0.52 && z > -0.64 && z < 0.43 && y > 1.03 && y < 1.186;
  },
  /** Body panels seen from inside, and the colour they are trimmed in. */
  pillar: (x, y, z) => y > 0.785 && z < 0.82 && z > -1.2 && Math.abs(x) > 0.40, lined: [0.085, 0.085, 0.090],
  build(k) {
    // The dashboard: a padded top, a crease, a lower half that falls away.
    k.sweep([[0.875, 0.788], [0.82, 0.797], [0.765, 0.802], [0.72, 0.797], [0.690, 0.778], [0.668, 0.745], [0.652, 0.700], [0.645, 0.660]], -0.656, 0.656, SOFT, { bow: 0.03 });
    k.sweep([[0.645, 0.655], [0.634, 0.648], [0.632, 0.636], [0.640, 0.600], [0.652, 0.550], [0.672, 0.500], [0.705, 0.468], [0.76, 0.455], [0.84, 0.40], [0.90, 0.30]], -0.656, 0.656, PLASTIC, { bow: 0.03, ao: 0.75 });
    for (const [x, w] of [[0.395, 0.50], [-0.62, 0.05]]) k.box(w, 0.0035, 0.004, x, 0.6535, 0.6425 + 0.03 * x * x, RED, { r: 0.001 });
    // The glove box: a lid with a shadow round it, and its catch.
    k.box(0.402, 0.122, 0.016, 0.385, 0.562, 0.651, BLACK, { r: 0.01, turn: [-0.24, 0, 0], ao: 0.3 }); k.box(0.394, 0.114, 0.022, 0.385, 0.562, 0.648, PLASTIC, { r: 0.012, turn: [-0.24, 0, 0], ao: 0.85 }); k.box(0.045, 0.014, 0.008, 0.385, 0.606, 0.628, BLACK, { r: 0.004, turn: [-0.24, 0, 0] });
    vent(k, 0.565, 0.722, 0.664, 0.105, 0.040); vent(k, -0.622, 0.560, 0.640, 0.040, 0.040);
    // The pod over the cluster. Its lip reaches back to keep the sun off the glass.
    k.frame([0.482, 0.222, 0.042], [0.362, 0.176, 0.016, 0.004], 0.150, -0.345, 0.714, 0.592, SOFT); k.sweep([[0.598, 0.792], [0.628, 0.776], [0.646, 0.757]], -0.526, -0.164, BLACK, { n: 4, fine: 8, ao: 0.4 }); k.frame([0.382, 0.204, 0.016], [0.306, 0.146, 0.008, -0.0185], 0.006, -0.352, 0.702, 0.601, BLACK, { bevel: 0.003, ao: 0.5 });
    k.sweep([[0.596, 0.824], [0.63, 0.829], [0.68, 0.826], [0.74, 0.812], [0.79, 0.797]], -0.572, -0.118, SOFT, { n: 6, fine: 16 });
    // Switches on either side of it, at the ends of one's fingers.
    for (const [x, i] of [[-0.562, 0], [-0.128, 1]]) { k.box(0.034, 0.135, 0.016, x, 0.714, 0.584, PLASTIC, { r: 0.006 }); for (let q = 0; q < 4; q++) { k.box(0.024, 0.024, 0.008, x, 0.762 - q * 0.032, 0.575, GREY, { r: 0.003 }); k.box(0.010, 0.0022, 0.001, x, 0.766 - q * 0.032, 0.5708, (q + i) % 3 ? WHITE : q ? AMBER : GREEN, { r: 0.0004 }); } }
    // The middle: vents, radio, heater, a tray.
    k.box(0.232, 0.350, 0.05, 0.026, 0.640, 0.640, PLASTIC, { r: 0.012, turn: [0.10, 0, 0] }); k.frame([0.222, 0.340, 0.012], [0.206, 0.324, 0.010], 0.004, 0.026, 0.640, 0.610, SATIN, { bevel: 0.0012 }).rotateX(0); for (const x of [-0.026, 0.078]) vent(k, x, 0.762, 0.622, 0.088, 0.046);
    k.box(0.196, 0.062, 0.020, 0.026, 0.664, 0.610, GLOSS, { r: 0.004, turn: [0.10, 0, 0] }); for (const x of [-0.052, 0.104]) k.turned([[0, 0.020], [0.0085, 0.020], [0.0105, 0.018], [0.0110, 0]], x, 0.672, 0.6, SATIN, { lean: 0.12 }); for (let i = 0; i < 6; i++) k.box(0.0135, 0.0085, 0.006, -0.016 + i * 0.0168, 0.6455, 0.598, GREY, { r: 0.002 });
    k.box(0.200, 0.074, 0.012, 0.026, 0.584, 0.613, PLASTIC, { r: 0.005, turn: [0.10, 0, 0] }); [-0.040, 0.026, 0.092].forEach((x, i) => knob(k, x, 0.586, 0.606, 0.0175, SOFT, [-0.9, 0.3, 1.3][i])); for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; k.box(0.0022, 0.0045, 0.001, 0.026 + Math.sin(a) * 0.0275, 0.586 + Math.cos(a) * 0.0275, 0.6055, i > 3 ? RED : WHITE, { r: 0.0004, turn: [0, 0, -a] }); }
    k.box(0.170, 0.034, 0.05, 0.026, 0.516, 0.636, BLACK, { r: 0.006, ao: 0.3 }); k.box(0.030, 0.030, 0.012, 0.102, 0.552 - 0.0365, 0.612, GREY, { r: 0.006 }); k.box(0.232, 0.03, 0.06, 0.026, 0.482, 0.640, PLASTIC, { r: 0.01, ao: 0.7 });
    // The tunnel, the lever in its boot, the handbrake.
    k.box(0.200, 0.150, 1.12, 0, 0.275, 0.05, PLASTIC, { r: 0.03, ao: 0.6 }); k.box(0.150, 0.012, 0.34, 0, 0.352, 0.40, BLACK, { r: 0.005, ao: 0.7 }); for (let i = 0; i < 6; i++) k.put(new THREE.TorusGeometry(0.055 - i * 0.0072, 0.0085, 8, 24).rotateX(Math.PI / 2).scale(1, 1, 1.15).translate(0, 0.363 + i * 0.0115, 0.40 - i * 0.002), LEATHER, 0.8);
    k.rod([0, 0.42, 0.39], [0, 0.492, 0.372], 0.0062, CHROME); k.put(new THREE.SphereGeometry(0.0245, 24, 16).scale(1, 1.12, 1).translate(0, 0.512, 0.367), LEATHER); k.put(new THREE.CircleGeometry(0.0135, 20).rotateX(-Math.PI / 2).translate(0, 0.5402, 0.367), GREY); k.put(new THREE.TorusGeometry(0.0185, 0.0022, 8, 24).rotateX(Math.PI / 2).translate(0, 0.493, 0.372), SATIN);
    k.box(0.05, 0.03, 0.09, 0.045, 0.362, -0.10, BLACK, { r: 0.01, ao: 0.7 }); k.rod([0.045, 0.370, -0.08], [0.045, 0.425, 0.115], 0.0125, LEATHER); k.put(new THREE.SphereGeometry(0.009, 12, 8).translate(0.045, 0.4285, 0.127), CHROME); k.box(0.12, 0.05, 0.20, -0.01, 0.372, -0.36, CLOTH, { r: 0.02, ao: 0.8 }); // an armrest
    for (const s of [-1, 1]) { const x = v => s * v; // the doors: vinyl above, cloth in the middle, a pocket below
      k.box(0.020, 0.56, 0.36, x(0.650), 0.47, 0.80, CARPET, { r: 0.004, ao: 0.4 }); // beside one's feet
      k.box(0.022, 0.545, 1.20, x(0.655), 0.488, 0.075, PLASTIC, { r: 0.008, ao: 0.7 }); k.rod([x(0.652), 0.764, -0.52], [x(0.652), 0.764, 0.672], 0.019, SOFT, { n: 18 }); k.box(0.016, 0.105, 1.12, x(0.643), 0.700, 0.075, SOFT, { r: 0.007 }); k.box(0.018, 0.150, 0.86, x(0.641), 0.572, 0.010, CLOTH, { r: 0.007, ao: 0.9 }); k.box(0.006, 0.0032, 1.10, x(0.634), 0.6485, 0.075, RED, { r: 0.001 });
      k.box(0.062, 0.042, 0.42, x(0.612), 0.498, -0.03, SOFT, { r: 0.016 }); k.box(0.030, 0.020, 0.120, x(0.604), 0.521, 0.07, BLACK, { r: 0.006, ao: 0.4 }); k.box(0.020, 0.115, 0.70, x(0.632), 0.330, 0.06, PLASTIC, { r: 0.01, ao: 0.5 });
      k.frame([0.10, 0.045, 0.012], [0.082, 0.030, 0.008], 0.004, 0, 0, 0, SATIN, { bevel: 0.0015 }).rotateY(s * Math.PI / 2).translate(x(0.633), 0.690, 0.33); k.box(0.006, 0.010, 0.066, x(0.630), 0.692, 0.33, CHROME, { r: 0.003 });
      const c = new THREE.LatheGeometry([[0, 0.022], [0.013, 0.020], [0.016, 0.004], [0.022, 0]].map(p => new THREE.Vector2(...p)), 20).rotateZ(s * Math.PI / 2).translate(x(0.630), 0.430, 0.33); k.put(c, SOFT); k.rod([x(0.612), 0.430, 0.33], [x(0.606), 0.462, 0.262], 0.006, SATIN); k.put(new THREE.SphereGeometry(0.0115, 14, 10).translate(x(0.600), 0.464, 0.258), BLACK);
      k.put(new THREE.CylinderGeometry(0.062, 0.066, 0.008, 32).rotateZ(Math.PI / 2).translate(x(0.640), 0.350, 0.475), [[0.03, 0.03, 0.032], 0.7, 0, 3], 0.8); k.put(new THREE.TorusGeometry(0.065, 0.004, 8, 32).rotateY(Math.PI / 2).translate(x(0.637), 0.350, 0.475), PLASTIC);
      // Pillars and the edge of the roof, in the same cloth-like stuff as the lining.
      k.rod([x(0.668), 0.785, 0.745], [x(0.522), 1.158, 0.222], 0.027, GREY, { flat: 0.62, n: 18 }); k.rod([x(0.522), 1.158, 0.230], [x(0.505), 1.160, -0.62], 0.024, ROOF, { flat: 0.7, n: 14 });
    }
    { const n = 14, P = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= 8; j++) { const x = -0.525 + 1.05 * i / n, z = 0.222 - 0.85 * j / 8; P.push(x, 1.172 - 0.022 * (x / 0.52) ** 4 - 0.008 * (z > 0.15 ? (z - 0.15) / 0.07 : 0), z); } for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const a = i * 9 + j, b = a + 9; I.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); k.put(g, ROOF, 0.8); }
    k.rod([-0.52, 1.157, 0.222], [0.52, 1.157, 0.222], 0.017, ROOF, { n: 14 }); for (const s of [-1, 1]) { k.box(0.350, 0.014, 0.125, s * 0.265, 1.146, 0.142, ROOF, { r: 0.006, turn: [-0.10, 0, 0], ao: 0.9 }); k.rod([s * 0.445, 1.150, 0.203], [s * 0.09, 1.150, 0.203], 0.004, GREY); }
    k.box(0.05, 0.018, 0.05, 0, 1.152, 0.185, GREY, { r: 0.006 }); k.rod([0, 1.150, 0.185], [0, 1.100, 0.172], 0.006, BLACK); k.box(0.218, 0.062, 0.030, 0, 1.086, 0.168, PLASTIC, { r: 0.013, turn: [0.10, 0.16, 0] }); k.box(0.202, 0.048, 0.004, 0.0025, 1.0845, 0.1535, MIRROR, { r: 0.0019, turn: [0.10, 0.16, 0] });
    k.box(1.30, 0.34, 0.012, 0, 0.36, 0.925, CARPET, { r: 0.004, ao: 0.25 }); k.box(1.30, 0.012, 1.26, 0, 0.203, 0.30, CARPET, { r: 0.004, ao: 0.35 }); for (const [x, w] of [[-0.29, 0.034], [-0.37, 0.05], [-0.45, 0.04]]) k.box(w, 0.055, 0.010, x, 0.33, 0.80, SATIN, { r: 0.004, turn: [-0.5, 0, 0], ao: 0.6 });
  },
  /** Turns with the driver's hands: laid flat, its middle at 0, the driver on the side of -z. */
  wheel(k) {
    k.put(new THREE.TorusGeometry(0.172, 0.0145, 18, 72), LEATHER); for (const a of [0.62, Math.PI - 0.62]) k.put(new THREE.TorusGeometry(0.1705, 0.0172, 16, 14, 0.34).rotateZ(a - 0.17), LEATHER); // thicker where the thumbs go
    for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2]) { const l = 0.124, s = new THREE.Shape(); s.moveTo(0.038, -0.027); s.lineTo(0.038 + l, -0.0165); s.lineTo(0.038 + l, 0.0165); s.lineTo(0.038, 0.027); s.closePath(); for (let i = 0; i < 3; i++) { const h = new THREE.Path(); h.absarc(0.078 + i * 0.0265, 0, 0.0088 - i * 0.0014, 0, Math.PI * 2); s.holes.push(h); } k.put(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, 0.006).rotateZ(a), SATIN); }
    k.box(0.108, 0.080, 0.038, 0, -0.006, 0.004, LEATHER, { r: 0.017 }); k.put(new THREE.TorusGeometry(0.0195, 0.0016, 8, 32).translate(0, 0, -0.0165), CHROME); k.box(0.0165, 0.0036, 0.002, 0, 0.0065, -0.0168, RED, { r: 0.0008 }); k.box(0.0036, 0.0165, 0.002, 0, -0.001, -0.0168, RED, { r: 0.0008 }); k.box(0.012, 0.012, 0.002, 0.171, 0, -0.0143, RED, { r: 0.001 }).rotateZ(Math.PI / 2); // red at the top: straight ahead
  },
  /** Behind it, and still: the column and its two stalks. */
  column(k) { k.box(0.098, 0.060, 0.170, 0, -0.030, 0.112, PLASTIC, { r: 0.020, ao: 0.6 }); for (const s of [-1, 1]) { k.rod([s * 0.04, -0.012, 0.062], [s * 0.138, 0.010, 0.050], 0.0052, BLACK); k.rod([s * 0.112, 0.0042, 0.053], [s * 0.146, 0.0118, 0.049], 0.0082, PLASTIC); k.box(0.003, 0.012, 0.012, s * 0.130, 0.0082, 0.0415, WHITE, { r: 0.001 }); } },
  /** The strip under the cluster: a clock and a station. */
  strip(g, y, W, h, { clock }) { g.fillStyle = '#04100c'; g.fillRect(0, y, W, h); g.fillStyle = '#5cf5c8'; g.textBaseline = 'middle'; g.font = '700 54px "Dash Chakra", sans-serif'; g.textAlign = 'left'; g.fillText(clock, 26, y + h / 2 + 3); g.textAlign = 'right'; g.fillText('98.4', W * 0.62 - 26, y + h / 2 + 3); g.fillRect(W * 0.31, y + 14, 3, h - 28); },
};
