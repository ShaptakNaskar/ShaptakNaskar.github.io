// The lighter shape of a car, for Lite. An old graphics chip spends more on the corners of a car than on its pixels, and from
// behind the wheel arch nobody can tell a tenth of them from all. zendrive-tools/assets/build-lods.mjs works out which corners
// matter; the file only says which of the model's own corners to join, so colours, maps and lamps stay as they are.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}zendrive/lod/`;
/** Everything of a car that has a lighter shape, always in the same order. */
export function bodies(root) {
  const list = []; const go = o => { if (/^cabin/.test(o.name)) return; if (o.isMesh && !o.isInstancedMesh && o.name && !/shadow|car-one/.test(o.name) && ![o.material].flat().some(m => m.transparent) && o.geometry.attributes.normal) list.push(o); o.children.forEach(go); }; go(root); return list;
}
/** The corners that `index` uses, and nothing else: what is not fetched costs nothing. */
export function compact(from, index) {
  const at = new Map(), ix = new Uint32Array(index.length); for (let i = 0; i < index.length; i++) { let k = at.get(index[i]); if (k === undefined) at.set(index[i], k = at.size); ix[i] = k; }
  const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(from.attributes)) { if (a.isInstancedBufferAttribute) { g.setAttribute(n, a); continue; } const s = a.itemSize, arr = new a.array.constructor(at.size * s); for (const [old, k] of at) for (let c = 0; c < s; c++) arr[k * s + c] = a.array[old * s + c]; g.setAttribute(n, new THREE.BufferAttribute(arr, s, a.normalized)); }
  g.setIndex(new THREE.BufferAttribute(at.size < 65536 ? Uint16Array.from(ix) : ix, 1)); g.computeBoundingSphere(); return g;
}
const MARK = 0x4c4f445a; // 'ZDOL', so that a page saying "not found" is never taken for a shape
/** The file: a mark; how many shapes; for each how many corners the full one has and how many numbers follow; then the numbers. */
export function unpack(buffer) { if (buffer.byteLength % 4 || new Uint32Array(buffer, 0, 1)[0] !== MARK) throw new Error('This is not a file of lighter shapes'); const d = new Uint32Array(buffer), out = []; let p = 2; for (let i = 0; i < d[1]; i++) { const corners = d[p], n = d[p + 1]; if (p + 2 + n > d.length) throw new Error('This file of lighter shapes is cut short'); out.push({ corners, index: d.subarray(p + 2, p + 2 + n) }); p += 2 + n; } return out; }

/** Gives a car model `lite()`, which fetches its lighter shape, and then shows that one whenever view.lite asks for it. */
export function thin(model, id) {
  const full = bodies(model.root).map(mesh => ({ mesh, geometry: mesh.geometry, light: null })), shades = []; let asked = null, on = false, made = false;
  model.root.traverse(o => { if (o.name === 'shadow' && o.userData.from) shades.push({ mesh: o, geometry: o.geometry, light: null }); });
  // Glass seen from both sides is drawn twice, and each time the renderer looks its shader up again. On Lite once will do.
  const panes = []; model.root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.material.transparent && o.material.side === THREE.DoubleSide) panes.push(o.material); });
  const build = list => { if (list.length !== full.length || list.some((l, i) => l.corners !== full[i].geometry.attributes.position.count)) throw new Error(`The lighter ${id} belongs to another model`); full.forEach((f, i) => { f.light = compact(f.geometry, list[i].index); });
    for (const s of shades) { s.light = mergeGeometries(s.mesh.userData.from.map(o => { const f = full.find(q => q.mesh === o), g = new THREE.BufferGeometry(), a = f?.light ?? o.geometry; g.setAttribute('position', a.attributes.position.clone()); g.setIndex(a.index ? [...a.index.array] : Array.from({ length: a.attributes.position.count }, (_, i) => i)); o.updateMatrix(); return g.applyMatrix4(o.matrix); })); s.light.computeBoundingSphere(); }
    model.join?.(mesh => full.find(f => f.mesh === mesh)?.light ?? mesh.geometry); made = true; };
  const set = want => { if (want === on || !made) return; on = want; for (const f of [...full, ...shades]) if (f.light) f.mesh.geometry = on ? f.light : f.geometry; };
  model.lite = () => (asked ??= fetch(`${BASE}${id}.bin`).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then(b => build(unpack(b))).catch(e => { console.warn(`No lighter ${id}`, e); }));
  const { update, dispose } = model; model.update = (car, dt, view) => { const want = !!view.lite && !view.cockpit; if (view.lite && !asked) model.lite(); for (const m of panes) m.forceSinglePass = !!view.lite; set(want); model.joined?.(want && made); update(car, dt, view); };
  model.dispose = () => { set(false); for (const f of [...full, ...shades]) f.light?.dispose(); dispose?.(); }; return model;
}
