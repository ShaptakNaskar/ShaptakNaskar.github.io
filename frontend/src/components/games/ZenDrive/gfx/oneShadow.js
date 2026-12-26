// A car is some thirty meshes, and each used to be drawn again for the shadow map. A shadow has no colours, so the
// parts that move together can cast it as one shape.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function oneShadow(model) {
  const sets = new Map(), made = [];
  model.root.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.castShadow || Array.isArray(o.material)) return; const key = `${o.parent.uuid}|${o.material.side}`; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(o); });
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const g = mergeGeometries(list.map(o => { o.updateMatrix(); const n = new THREE.BufferGeometry(); n.setAttribute('position', o.geometry.attributes.position.clone()); const count = o.geometry.attributes.position.count; n.setIndex(o.geometry.index ? [...o.geometry.index.array] : Array.from({ length: count }, (_, i) => i)); return n.applyMatrix4(o.matrix); }));
    if (!g) continue; g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: list[0].material.side, colorWrite: false, depthWrite: false })); m.name = 'shadow'; m.castShadow = true; m.userData.count = g.index.count;
    // In the picture itself it draws nothing at all.
    m.onBeforeRender = () => { g.drawRange.count = 0; }; m.onBeforeShadow = () => { g.drawRange.count = Infinity; }; m.onAfterRender = () => { g.drawRange.count = Infinity; };
    list[0].parent.add(m); list.forEach(o => { o.castShadow = false; }); made.push(m);
  }
  const dispose = model.dispose; model.dispose = () => { made.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); dispose?.(); };
  return model;
}
