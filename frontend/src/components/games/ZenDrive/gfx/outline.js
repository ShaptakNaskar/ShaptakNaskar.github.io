// The outline of a car as it stands: how high it is and how far it reaches to either side, every few centimetres of its
// length. The car wash steers its brushes by this, so they fit a bike and a bus alike.
import * as THREE from 'three';

/** from: where it begins, in metres along the car (+ is forward). step: metres. top, side: metres above the ground and from the middle. */
export function outlineOf(root, step = 0.1, half = 6) {
  const n = Math.round(2 * half / step) + 1, top = new Array(n).fill(0), side = new Array(n).fill(0), v = [0, 1, 2].map(() => new THREE.Vector3()), back = new THREE.Matrix4(), m = new THREE.Matrix4(); let low = Infinity, a = n, b = -1;
  root.updateWorldMatrix(true, true); back.copy(root.matrixWorld).invert();
  const put = (i, x, y) => { if (i < 0 || i >= n) return; top[i] = Math.max(top[i], y); side[i] = Math.max(side[i], Math.abs(x)); a = Math.min(a, i); b = Math.max(b, i); };
  const walk = o => {
    if (!o.visible) return; const g = o.geometry, p = g?.attributes.position;
    if (o.isMesh && p && !o.isInstancedMesh && [].concat(o.material).some(q => q.isMeshStandardMaterial && q.visible)) {
      m.multiplyMatrices(back, o.matrixWorld); const count = g.index ? g.index.count : p.count, at = k => (g.index ? g.index.getX(k) : k);
      for (let t = 0; t + 2 < count; t += 3) {
        for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(p, at(t + k)).applyMatrix4(m); low = Math.min(low, v[k].y); }
        for (let k = 0; k < 3; k++) { const p0 = v[k], p1 = v[(k + 1) % 3], parts = Math.max(1, Math.ceil(Math.abs(p1.z - p0.z) / step)); for (let q = 0; q < parts; q++) { const u = q / parts; put(Math.round((p0.z + (p1.z - p0.z) * u + half) / step), p0.x + (p1.x - p0.x) * u, p0.y + (p1.y - p0.y) * u); } }
      }
    }
    for (const c of o.children) walk(c);
  };
  walk(root); if (b < a) return null; return { from: a * step - half, step, top: top.slice(a, b + 1).map(y => y - low), side: side.slice(a, b + 1) };
}
