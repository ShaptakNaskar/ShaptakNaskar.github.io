// A car of one's own is a dozen parts, each a draw command of its own, twice with its shadow. Eleven others like that are
// more than all the rest of the coast. Here the parts of a car that share a surface become one shape, whose corners follow
// the body or the wheel they belong to, as a skin follows its bones. It looks the same; only the cabin is left as it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Call it when the model shows the shape it is to keep. `shade`: whether it throws a shadow on the map. */
export function weld(model, shade) {
  const sets = new Map(), bones = [], made = [], hidden = [];
  const go = o => { if (/^cabin/.test(o.name)) return; if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.visible && o.name !== 'shadow' && !Array.isArray(o.material) && !o.material.transparent && o.geometry.attributes.normal) { const m = o.material, key = m.map ? `${m.map.uuid}|${m.customProgramCacheKey?.()}|${!!o.geometry.attributes.color}` : m.uuid; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(o); } o.children.forEach(go); }; go(model.root);
  const lists = [...sets.values()].filter(l => l.length); if (!lists.some(l => l.length > 1)) return model; // one already
  for (const l of lists) for (const o of l) if (!bones.includes(o.parent)) bones.push(o.parent);
  const frame = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  for (const list of lists) {
    const names = Object.keys(list[0].geometry.attributes).filter(n => list.every(o => o.geometry.attributes[n])), parts = list.map(o => {
      o.updateMatrix(); const g = new THREE.BufferGeometry(), n = o.geometry.attributes.position.count; for (const a of names) g.setAttribute(a, o.geometry.attributes[a].clone()); g.setIndex(o.geometry.index ? [...o.geometry.index.array] : Array.from({ length: n }, (_, i) => i)); g.applyMatrix4(o.matrix);
      const at = new Uint16Array(n * 4), w = new Float32Array(n * 4), b = bones.indexOf(o.parent); for (let i = 0; i < n; i++) { at[i * 4] = b; w[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g; });
    const g = mergeGeometries(parts); parts.forEach(x => x.dispose()); if (!g) continue;
    const one = new THREE.SkinnedMesh(g, list[0].material); one.bind(frame, new THREE.Matrix4()); one.name = 'welded'; one.frustumCulled = false; one.receiveShadow = list.some(o => o.receiveShadow); one.castShadow = shade; model.root.add(one); made.push(one); hidden.push(...list);
  }
  model.root.traverse(o => { if (o.name === 'shadow') hidden.push(o); }); for (const o of hidden) { o.layers.mask = 0; o.castShadow = false; }
  const { dispose } = model; model.dispose = () => { made.forEach(m => m.geometry.dispose()); frame.dispose(); dispose?.(); }; return model;
}
