// Two cars that touch. Both are real cars with the same rules, so both feel it: what one gets the other loses.
import { clamp } from '../sim/noise.js';

/** m, M: the motions; c, C: the cars' specs. Returns how hard they met, in m/s, and leaves on `out.side` where I was hit. */
export function bump(m, c, M, C, out = {}) {
  if (Math.abs(M.x - m.x) + Math.abs(M.z - m.z) > (c.length + C.length) * 0.75 + 2 || Math.abs(M.y - m.y) > 1.6) return 0;
  const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), gx = Math.sin(M.yaw), gz = Math.cos(M.yaw), ra = c.halfWidth * 0.95, rb = C.halfWidth * 0.95, la = Math.max(0, c.length / 2 - ra), lb = Math.max(0, C.length / 2 - rb); let best = null;
  const meet = (a, b) => { const dx = m.x + fx * a - M.x - gx * b, dz = m.z + fz * a - M.z - gz * b, d = Math.hypot(dx, dz) || 0.001, over = ra + rb - d; if (over > 0 && (!best || over > best.over)) best = { over, nx: dx / d, nz: dz / d, a, b }; };
  for (const k of [-1, -0.5, 0, 0.5, 1]) { { const a = la * k; meet(a, clamp((m.x + fx * a - M.x) * gx + (m.z + fz * a - M.z) * gz, -lb, lb)); } { const b = lb * k; meet(clamp((M.x + gx * b - m.x) * fx + (M.z + gz * b - m.z) * fz, -la, la), b); } }
  if (!best) return 0;
  // Crossed like an X, or nearly in the same place, the nearest points say nothing about the way out, and the push would turn
  // to and fro for ever. Then it is sideways, to the side each is on already.
  const X = m.x - M.x, Z = m.z - M.z, across = X * gz - Z * gx, sine = fx * gz - fz * gx, t = -across / (sine || 1e-9), u = X * gx + Z * gz + t * (fx * gx + fz * gz);
  if (best.over > (ra + rb) * 0.45 || (Math.abs(t) < la && Math.abs(u) < lb)) { const k = across >= 0 ? 1 : -1, deep = ra + rb + Math.abs(sine) * la - Math.abs(across); if (deep > 0) { best.nx = gz * k; best.nz = -gx * k; best.over = deep; } }
  const { over, nx, nz, a, b } = best, share = C.mass / (c.mass + C.mass), quick = Math.max(m.speed, M.speed, 1.2) / 120; // never pushed apart faster than they drive
  const mine = Math.min(over * share, quick), its = Math.min(over * (1 - share), quick); m.x += nx * mine; m.z += nz * mine; M.x -= nx * its; M.z -= nz * its;
  const dx = m.vx - M.vx, dz = m.vz - M.vz, into = -(dx * nx + dz * nz); if (into <= 0.02) return 0;
  const inv = 1 / c.mass + 1 / C.mass, J = into * 1.05 / inv, tx = -nz, tz = nx, slip = dx * tx + dz * tz, F = -Math.sign(slip) * Math.min(Math.abs(slip) / inv, 0.12 * J), jx = nx * J + tx * F, jz = nz * J + tz * F; // metal folds, sides rub
  m.vx += jx / c.mass; m.vz += jz / c.mass; M.vx -= jx / C.mass; M.vz -= jz / C.mass; m.speed = Math.hypot(m.vx, m.vz); M.speed = Math.hypot(M.vx, M.vz); if (into > 1) m.drift = M.drift = 0;
  m.yawRate = clamp(m.yawRate + (fz * nx - fx * nz) * a * into * 0.03 * share * 2, -1.2, 1.2); M.yawRate = clamp(M.yawRate - (gz * nx - gx * nz) * b * into * 0.03 * (1 - share) * 2, -1.2, 1.2);
  out.side = nx * fz - nz * fx > 0 ? 1 : -1; return into;
}
