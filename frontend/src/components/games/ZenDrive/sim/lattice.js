// The land is drawn as triangles between rows and columns of points. This is where those points are, and how high the drawn
// land is anywhere between them, so that a car drives on the ground one sees. Far from the road the points lie far apart, and
// the exact height between two of them can be metres above or below the picture.
import { lerp, smoothstep } from './noise.js';

export const CHUNK = 64, ROWS = 16, ROW = CHUNK / ROWS;
// Column offsets from the road centre (+ is inland/left, matching +x).
export const COLUMNS = (() => {
  const side = (limit, dense) => { const out = [3, 5, 6.4, 8]; let o = 8; while (o < limit) { o += o < 40 ? 2.6 : o < dense ? 7 : Math.max(9, o * 0.095); out.push(o); } return out; };
  return [...side(3400, 330).reverse().map(v => -v), 0, ...side(3600, 60)];
})();
/** Metres from the road, along a row, at which column c stands. sec: 1 / cos of the road's heading there. */
export const columnAt = (c, sec) => { const o = COLUMNS[c]; return o * lerp(sec, 1, smoothstep(12, 90, Math.abs(o))); };

export function createLattice(road, height) {
  const rows = new Map(), f = {}, N = COLUMNS.length; let last = null, lastKey = NaN;
  function row(r) {
    if (r === lastKey) return last; let w = rows.get(r);
    if (!w) { road.at(road.sAtZ(r * ROW), f); const sec = 1 / Math.cos(f.heading); w = { x: new Float32Array(N), h: new Float32Array(N).fill(NaN) }; for (let c = 0; c < N; c++) w.x[c] = f.x + columnAt(c, sec); if (rows.size > 48) rows.delete(rows.keys().next().value); rows.set(r, w); }
    lastKey = r; last = w; return w;
  }
  const high = (w, r, c) => { let h = w.h[c]; if (h !== h) h = w.h[c] = height(w.x[c], r * ROW); return h; };
  /** Height of the drawn land at a point. */
  return function drawn(x, z) {
    const r = Math.floor(z / ROW), t = z / ROW - r, a = row(r), b = row(r + 1), at = c => a.x[c] + (b.x[c] - a.x[c]) * t;
    if (x < at(0) || x >= at(N - 1)) return height(x, z); let lo = 0, hi = N - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (at(mid) <= x) lo = mid; else hi = mid; }
    const c = lo, ax = a.x[c], ax1 = a.x[c + 1], bx = b.x[c], bx1 = b.x[c + 1]; // two triangles; which way they are cut alternates
    if ((((r % ROWS) + ROWS) % ROWS + c) % 2) {
      const cut = lerp(ax1, bx, t); if (x <= cut) { const k = (x - lerp(ax, bx, t)) / (ax1 - ax || 1); return high(a, r, c) * (1 - t - k) + high(b, r + 1, c) * t + high(a, r, c + 1) * k; }
      const k = (lerp(ax1, bx1, t) - x) / (bx1 - bx || 1); return high(a, r, c + 1) * (1 - t) + high(b, r + 1, c + 1) * (t - k) + high(b, r + 1, c) * k;
    }
    const cut = lerp(ax, bx1, t); if (x >= cut) { const k = (lerp(ax1, bx1, t) - x) / (ax1 - ax || 1); return high(a, r, c) * k + high(a, r, c + 1) * (1 - t - k) + high(b, r + 1, c + 1) * t; }
    const k = (x - lerp(ax, bx, t)) / (bx1 - bx || 1); return high(a, r, c) * (1 - t) + high(b, r + 1, c) * (t - k) + high(b, r + 1, c + 1) * k;
  };
}
