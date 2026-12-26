// Two faults in the original models, put right as they load. Wheels here spin about an axle that points straight across
// the car, so anything that is not square to it or does not belong to it is thrown about.

/** Some cars were modelled with the front wheels turned. Finds the angle at which a wheel is narrowest: that is straight. */
export function turnedBy(points) {
  let best = 0, least = Infinity;
  for (let deg = -30; deg <= 30; deg += 0.5) { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); let lo = Infinity, hi = -Infinity; for (const [x, z] of points) { const q = x * c - z * s; if (q < lo) lo = q; if (q > hi) hi = q; } if (hi - lo < least - 1e-4) { least = hi - lo; best = deg; } }
  return Math.abs(best) < 3 ? 0 : best * Math.PI / 180;
}

/** Straighten the front wheels of a traffic model. `known` holds the angles found on the detailed version of the same car. */
export function straighten(position, normal, hub, known = {}) {
  for (const side of [1, -1]) {
    const at = []; for (let i = 0; i < position.count; i++) if (hub.getX(i) > 0 && hub.getY(i) > 0 && position.getX(i) * side > 0) at.push(i); if (!at.length) continue;
    const zc = hub.getY(at[0]), xs = at.map(i => position.getX(i)), xc = (Math.min(...xs) + Math.max(...xs)) / 2, a = known[side] ??= turnedBy(at.map(i => [position.getX(i) - xc, position.getZ(i) - zc])); if (!a) continue; const c = Math.cos(a), s = Math.sin(a);
    for (const i of at) { const x = position.getX(i) - xc, z = position.getZ(i) - zc, nx = normal.getX(i), nz = normal.getZ(i); position.setX(i, xc + x * c - z * s); position.setZ(i, zc + x * s + z * c); normal.setX(i, nx * c - nz * s); normal.setZ(i, nx * s + nz * c); }
  }
  return known;
}

/** Split a wheel's triangles into those within `radius` of the axle and strays, such as a tail lamp named like a rim. */
export function splitWheel(position, index, radius) {
  const wheel = [], stray = [], out = i => Math.hypot(position.getY(i), position.getZ(i)) > radius;
  for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; (t.some(out) ? stray : wheel).push(...t); }
  return { wheel, stray };
}
