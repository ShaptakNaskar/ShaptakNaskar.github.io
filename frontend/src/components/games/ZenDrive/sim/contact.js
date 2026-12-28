// A car on rough ground is a heavy thing on tyres. On the tarmac the handling model keeps it down by itself and nothing here
// runs. Off it, and whenever it has really flown, these are the only rules:
//  - gravity is the only thing that pulls it, and the ground only ever pushes, at right angles to itself, never back up into
//    the air: what comes down stays down;
//  - lifting the car costs speed, all of it: height is paid for, so nothing is ever climbed for free;
//  - tyres hold as much as their weight on the slope allows, and no more. Past that it slides, whatever the pedals say;
//  - a face too steep to stand on is a wall.
import { clamp, smoothstep } from './noise.js';

const G = 9.81, REST = 0.02, DROOP = 0.26, STEP = 0.09; // m: height it rests at; how far the springs keep a wheel on the ground; the highest kerb a wheel gets over at a crawl
/** The slope at which tyres begin to lose it, and where nothing is left. A car made for this holds on for longer. */
export const holds = (steep, dirt) => 1 - smoothstep(0.42 + 0.22 * clamp((dirt.grip - 0.74) / 0.28, 0, 1), 0.80 + 0.30 * clamp((dirt.grip - 0.74) / 0.28, 0, 1), steep);

/** m: the motion after the handling model has moved it over the ground plane. from: where it was. height(x, z): the ground.
 *  out: { hit, steep, gx, gz } — how hard it met the ground (m/s), and the slope there. */
export function standOn(m, from, height, spec, still, dt, out) {
  const s = Math.sin(m.yaw), c = Math.cos(m.yaw), a = 1.3, b = 0.9, was = m.grounded; out.hit = 0; out.wall = 0; out.since = (out.since ?? 9) + dt;
  let h = height(m.x, m.z) + REST; m.vy -= G * dt; m.y += m.vy * dt; let gap = m.y - h;
  if (gap > DROOP || (!was && gap > 0)) { if (was && m.vy > 0) m.vy = out.since < 1.1 ? Math.min(m.vy * 0.2, 1) : m.vy * 0.45; m.grounded = false; // the dampers keep their share of every jump
    out.steep = out.gx = out.gz = 0; return; }
  const fall = (height(m.x + s * a, m.z + c * a) - height(m.x - s * a, m.z - c * a)) / (2 * a), side = (height(m.x + c * b, m.z - s * b) - height(m.x - c * b, m.z + s * b)) / (2 * b);
  let gx = s * fall + c * side, gz = c * fall - s * side, steep = Math.hypot(gx, gz);
  const step = STEP + 0.95 * Math.hypot(m.x - from.x, m.z - from.z);
  if (gap < -step || (gap < -0.03 && h - from.y > 0.03 && 2 * G * (h - from.y) > m.vx * m.vx + m.vz * m.vz)) { // higher than any wheel rolls over, or than it has the speed for: it ran into a bank
    const n = steep || 1, ux = gx / n, uz = gz / n, into = m.vx * ux + m.vz * uz; m.x = from.x; m.z = from.z; h = height(m.x, m.z) + REST; if (into > 0) { m.vx -= ux * into; m.vz -= uz * into; out.wall = into; } gap = m.y - h; if (gap < -0.002) { m.y += Math.min(-gap, (gap < -STEP ? 2.5 : 0.8) * dt); /* the wheels climb out, so that a small edge never holds it for good */ m.vy = Math.max(m.vy, 0); m.grounded = true; out.steep = steep; out.gx = gx; out.gz = gz; m.speed = Math.hypot(m.vx, m.vz); return; }
  }
  if (gap <= 0) { // lifted to the ground, and it pays for what it climbs; what gravity took in this step costs nothing
    const paid = 2 * G * Math.max(0, Math.min(-gap, h - from.y)), v2 = m.vx * m.vx + m.vz * m.vz; if (v2 > 0.01) { const k = Math.sqrt(Math.max(0, 1 - paid / v2)); m.vx *= k; m.vz *= k; } m.y = h;
  }
  const n = 1 / Math.sqrt(1 + gx * gx + gz * gz), into = -(m.vy - gx * m.vx - gz * m.vz) * n; // speed into the ground, square to it
  if (into > 0 && gap <= 0) { out.hit = into; if (!was) out.since = 0; m.vx -= gx * n * into; m.vz -= gz * n * into; m.vy += n * into;
    if (into > 1.2) { const v = Math.sqrt(m.vx * m.vx + m.vz * m.vz + m.vy * m.vy), k = v > 0.1 ? Math.max(0, 1 - 0.7 * (into - 1.2) / v) : 1; m.vx *= k; m.vz *= k; m.vy *= k; } } // a hard landing scrubs off speed as well: that is where the weight is felt
  if (gap <= 0) {
    // Gravity along the slope has already pulled. Across the car the tyres resist it as far as they can; a parked car stands.
    const pull = G * n * n * dt, lx = c, lz = -s, across = -(gx * lx + gz * lz) * pull, along = -(gx * s + gz * c) * pull, can = 0.92 * G * n * dt * holds(steep, spec.dirt), stay = Math.sign(across) * Math.min(Math.abs(across), can);
    let dx = -lx * stay, dz = -lz * stay; if (still && Math.abs(along) < can) { dx -= s * along; dz -= c * along; }
    m.vx += dx; m.vz += dz; if (steep > 0.42) { const v = Math.hypot(m.vx, m.vz), k = Math.min(1, 0.32 * G * n * dt * (1 - holds(steep, spec.dirt)) / (v || 1)); dx -= m.vx * k; dz -= m.vz * k; m.vx -= m.vx * k; m.vz -= m.vz * k; } m.vy += gx * dx + gz * dz; // sliding tyres still drag; // along the slope, so it neither lifts nor sinks the car
  }
  m.grounded = true; out.steep = steep; out.gx = gx; out.gz = gz; m.speed = Math.hypot(m.vx, m.vz);
}
