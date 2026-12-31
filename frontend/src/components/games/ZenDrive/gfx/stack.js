// Several pictures as the layers of one texture, so that things with different pictures can share one material. Copied by the
// graphics chip: a canvas would lose the colours that lie under transparent parts, and leaves would get dark edges.
import * as THREE from 'three';
import { fullscreen, pass } from './shared.js';

export function stack(renderer, textures, size, { anisotropy = 1 } = {}) {
  const t = new THREE.WebGLArrayRenderTarget(size, size, textures.length, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy });
  const copy = pass('precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D tFrom;void main(){o=textureLod(tFrom,vUv,0.);}', { tFrom: { value: null } }), was = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  textures.forEach((from, i) => { copy.uniforms.tFrom.value = from; renderer.setRenderTarget(t, i); fullscreenTo(renderer, copy, t, i); }); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = shadows; copy.dispose(); return t;
}
const fullscreenTo = (renderer, material, target, layer) => { const set = renderer.setRenderTarget; renderer.setRenderTarget = t => set.call(renderer, t, layer); try { fullscreen(renderer, material, target); } finally { renderer.setRenderTarget = set; } };

// The renderer keeps one material for all plain shadows, and works its shader out anew whenever a shape with copies follows
// one without. With one for each sort it never has to.
const plain = new THREE.MeshDepthMaterial(), many = new THREE.MeshDepthMaterial(), jointed = new THREE.MeshDepthMaterial();
const sort = o => (o.isInstancedMesh ? many : o.isSkinnedMesh ? jointed : plain), holes = m => m.alphaTest > 0 && !!m.map;
Object.defineProperty(THREE.Mesh.prototype, 'customDepthMaterial', { configurable: true, get() { const m = this.material; return (Array.isArray(m) ? m.some(holes) : holes(m)) ? undefined : sort(this); }, set(v) { Object.defineProperty(this, 'customDepthMaterial', { value: v, writable: true, configurable: true, enumerable: true }); } });
