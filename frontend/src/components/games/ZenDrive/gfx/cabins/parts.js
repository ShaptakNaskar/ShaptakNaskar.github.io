// Pieces most cabins share, in the car's own measure (see tiara.js): x to the left, y up, z forward; metres.
import * as THREE from 'three';

export const BLACK = [[0.012, 0.012, 0.013], 0.5], CHROME = [[0.62, 0.63, 0.64], 0.12, 1], SATIN = [[0.34, 0.35, 0.36], 0.34, 1, 4], WHITE = [[0.62, 0.62, 0.58], 0.6], RUBBER = [[0.022, 0.022, 0.023], 0.85, 0, 1], RED = [[0.40, 0.030, 0.022], 0.5];
export const grain = (r, g, b, rough = 0.72) => [[r, g, b], rough, 0, 1], cloth = (r, g, b) => [[r, g, b], 0.95, 0, 3], leather = (r, g, b, rough = 0.52) => [[r, g, b], rough, 0, 6], pleats = (r, g, b) => [[r, g, b], 0.62, 0, 8], enamel = (r, g, b) => [[r, g, b], 0.22];

/** One dial for the list of screens: which = 0 speed, 1 revs, 2 the little clock. */
export const dial = (which, x, y, z, r, tilt) => ({ at: [x, y, z], r, tilt, uv: which === 2 ? [400, 40, 38] : [which ? 270 : 90, 90, 87] });
/** The next stop, on its plate; and the trip. */
export const plate = (x, y, z, w, tilt) => ({ at: [x, y, z], w, tilt, uv: [2, 184, 216, 60] });
export const lamp = (x, y, z, r, tilt) => ({ at: [x, y, z], r, tilt, uv: [252, 214, 24] });

/** The ring a dial sits in. deep: how far its tube comes toward the driver. */
export function bezel(k, x, y, z, r, tilt, m = CHROME, { deep = 0.012, wide = 0.10, tube = BLACK } = {}) {
  k.turned([[r * 1.0, -0.002], [r * 1.01, deep * 0.9]], x, y, z, tube, { lean: tilt, n: 36, ao: 0.4 });
  k.turned([[r * 1.01, deep * 0.9], [r * (1.01 + wide * 0.4), deep], [r * (1.01 + wide), deep * 0.8], [r * (1.03 + wide), -0.004]], x, y, z, m, { lean: tilt, n: 36 });
}
/** The frame round a plate. */
export function surround(k, x, y, z, w, h, m, turn = 0) { k.box(w + 0.012, h + 0.012, 0.006, x, y - 0.0005, z + 0.0045, m, { r: 0.003, turn: [turn, 0, 0] }); }
export function toggle(k, x, y, z, m = CHROME) { k.turned([[0, 0.006], [0.006, 0.006], [0.0075, 0]], x, y, z, m, { n: 12 }); k.rod([x, y, z - 0.004], [x, y - 0.010, z - 0.024], 0.0028, m, { n: 8 }); }
export function pull(k, x, y, z, m = BLACK, r = 0.011) { k.turned([[0, 0.028], [r * 0.8, 0.027], [r, 0.022], [r * 0.7, 0.014], [0.004, 0.012], [0.004, 0]], x, y, z, m, { n: 18 }); }
/** An eyeball vent. */
export function eyeball(k, x, y, z, r, m = BLACK, ring = CHROME) { k.turned([[r, 0.004], [r * 1.12, 0.007], [r * 1.2, 0]], x, y, z, ring, { n: 28 }); k.turned([[0, 0.006], [r * 0.5, 0.010], [r, 0.002]], x, y, z, m, { n: 28 }); for (let i = -1; i <= 1; i++) k.box(r * 1.5, 0.002, 0.008, x, y + i * r * 0.42, z - 0.010, SATIN, { r: 0.0008 }); }

/** The inside of a door. s: 1 left, -1 right; x: its inner face; from z0 to z1 and y0 to y1. */
export function door(k, s, { x, y0, y1, z0, z1, skin, top, insert, rest, pull: handle = CHROME, crank = 0.25, trim }) {
  const X = v => s * v, zm = (z0 + z1) / 2, l = z1 - z0, h = y1 - y0; k.box(0.020, h, l, X(x + 0.014), (y0 + y1) / 2, zm, skin, { r: 0.006, ao: 0.75 }); k.rod([X(x + 0.012), y1, z0], [X(x + 0.012), y1, z1], 0.020, top, { n: 16 });
  k.box(0.016, h * 0.42, l * 0.80, X(x + 0.002), y0 + h * 0.60, zm - l * 0.03, insert, { r: 0.007 }); if (trim) for (const v of [0.375, 0.825]) k.box(0.006, 0.006, l * 0.82, X(x - 0.004), y0 + h * v, zm - l * 0.03, trim, { r: 0.002 });
  if (rest) { k.box(0.062, 0.044, 0.34, X(x - 0.028), y0 + h * 0.42, zm - l * 0.06, rest, { r: 0.016 }); k.box(0.012, 0.018, 0.12, X(x - 0.006), y0 + h * 0.70, zm + l * 0.14, handle, { r: 0.005 }); } else k.rod([X(x - 0.030), y0 + h * 0.66, zm - 0.09], [X(x - 0.030), y0 + h * 0.66, zm + 0.09], 0.008, handle);
  if (crank) { const cy = y0 + h * 0.50, cz = zm + l * crank; k.put(new THREE.CylinderGeometry(0.017, 0.022, 0.018, 20).rotateZ(Math.PI / 2).translate(X(x - 0.010), cy, cz), handle); k.rod([X(x - 0.020), cy, cz], [X(x - 0.026), cy - 0.045, cz - 0.06], 0.0055, handle); k.put(new THREE.SphereGeometry(0.011, 14, 10).translate(X(x - 0.034), cy - 0.046, cz - 0.062), BLACK); }
}
/** The rim of a wheel, laid flat about 0 with the driver on the side of -z. */
export const rim = (k, r, thick, m) => k.put(new THREE.TorusGeometry(r, thick, 16, 72), m);
/** A flat spoke from the hub out to the rim, with holes or without. */
export function spoke(k, a, r0, r1, w0, w1, m, { holes = 0, z = 0.006, thick = 0.004 } = {}) { const s = new THREE.Shape(); s.moveTo(r0, -w0 / 2); s.lineTo(r1, -w1 / 2); s.lineTo(r1, w1 / 2); s.lineTo(r0, w0 / 2); s.closePath(); for (let i = 0; i < holes; i++) { const h = new THREE.Path(), u = (i + 1) / (holes + 1); h.absarc(r0 + (r1 - r0) * u, 0, (w0 + (w1 - w0) * u) * 0.27, 0, Math.PI * 2); s.holes.push(h); } k.put(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1, curveSegments: 12 }).translate(0, 0, z).rotateZ(a), m); }
export const disc = (k, r, z, m, bulge = 0.010) => k.put(new THREE.LatheGeometry([[0, bulge], [r * 0.55, bulge * 0.92], [r * 0.9, bulge * 0.5], [r, 0]].map(p => new THREE.Vector2(...p)), 32).rotateX(-Math.PI / 2).translate(0, 0, z), m);
export const column = (k, r, m, stalks = BLACK) => { k.turned([[r * 0.7, 0], [r, -0.02], [r * 1.05, -0.20]], 0, -0.004, 0.03, m, { n: 24, ao: 0.6 }); if (stalks) for (const s of [-1, 1]) { k.rod([s * 0.03, -0.006, 0.062], [s * 0.128, 0.008, 0.052], 0.0042, CHROME, { n: 10 }); k.put(new THREE.SphereGeometry(0.0085, 12, 10).translate(s * 0.130, 0.0085, 0.052), stalks); } };
/** A lever on the floor: boot, stick and knob. */
export function lever(k, x, y, z, top, m = BLACK, boot = RUBBER, r = 0.024) { for (let i = 0; i < 5; i++) k.put(new THREE.TorusGeometry(0.052 - i * 0.0085, 0.009, 8, 22).rotateX(Math.PI / 2).translate(x, y + 0.008 + i * 0.011, z), boot, 0.8); k.rod([x, y + 0.04, z], [x + top[0], y + top[1] - r * 0.8, z + top[2]], 0.0062, CHROME); k.put(new THREE.SphereGeometry(r, 22, 16).translate(x + top[0], y + top[1], z + top[2]), m); }
/** Sewing: short threads along a line of points. */
export function stitch(k, pts, m = [[0.72, 0.60, 0.42], 0.8], step = 0.011) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n = Math.round(c.getLength() / step); for (let i = 0; i < n; i++) { const a = c.getPointAt(i / n), b = c.getPointAt((i + 0.58) / n); k.rod(a.toArray(), b.toArray(), 0.0011, m, { n: 4 }); } }
