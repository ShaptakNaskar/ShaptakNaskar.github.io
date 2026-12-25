// Seeded gradient noise. Pure functions of position so any piece of the world
// can be built independently and always comes out the same.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic 0..1 hash of two integers and a salt. */
export function hash2(i, j, salt = 0) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(salt | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function createNoise(seed) {
  const random = mulberry32(seed);
  const perm = new Uint8Array(512), gx = new Float64Array(256), gz = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    const a = random() * Math.PI * 2;
    gx[i] = Math.cos(a) * 1.5; gz[i] = Math.sin(a) * 1.5;
  }
  for (let i = 255; i > 0; i--) { const j = (random() * (i + 1)) | 0; const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  /** Gradient noise, roughly -1..1, C2 continuous. */
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = perm[perm[X] + Z], b = perm[perm[X + 1] + Z], c = perm[perm[X] + Z + 1], d = perm[perm[X + 1] + Z + 1];
    const n00 = gx[a] * fx + gz[a] * fz, n10 = gx[b] * (fx - 1) + gz[b] * fz;
    const n01 = gx[c] * fx + gz[c] * (fz - 1), n11 = gx[d] * (fx - 1) + gz[d] * (fz - 1);
    const p = n00 + u * (n10 - n00), q = n01 + u * (n11 - n01);
    return p + v * (q - p);
  };
  const fbm = (x, z, octaves) => {
    let sum = 0, amp = 0.5;
    for (let i = 0; i < octaves; i++) { sum += noise(x, z) * amp; x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; amp *= 0.5; }
    return sum;
  };
  /** Sharp-crested noise, 0..1, for ridgelines. */
  const ridged = (x, z, octaves) => {
    let sum = 0, amp = 0.55, weight = 1;
    for (let i = 0; i < octaves; i++) {
      const r = (1 - Math.min(1, Math.abs(noise(x, z)) * 1.35)) ** 2 * weight;
      sum += r * amp; weight = Math.min(1, r * 1.6); x = x * 2.07 + 31.7; z = z * 2.07 + 11.3; amp *= 0.5;
    }
    return sum;
  };
  return { noise, fbm, ridged };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach toward a target. */
export const damp = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt);
