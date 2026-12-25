// Lighthouses on their rocks, sweeping a real beam through the haze.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, origin } from './shared.js';
import { START_S } from '../sim/terrain.js';

const paint = (g, r, gg, b) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([r, gg, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

export function createLandmarks({ terrain, road, materials }) {
  const group = new THREE.Group(), W = [0.78, 0.77, 0.73], R = [0.42, 0.05, 0.035], K = [0.05, 0.05, 0.055], ring = (r0, r1, y, h, c, n = 28) => paint(new THREE.CylinderGeometry(r1, r0, h, n).translate(0, y + h / 2, 0), ...c);
  const tower = mergeGeometries([ring(4.3, 3.95, -2, 6, W), ring(3.95, 3.6, 4, 6, R), ring(3.6, 3.25, 10, 6, W), ring(3.25, 2.95, 16, 6, R), ring(2.95, 2.75, 22, 4, W), ring(4.0, 4.0, 26, 0.45, K), ring(4.0, 4.0, 27.5, 0.08, K), ring(2.3, 2.3, 26.4, 0.7, W), ring(2.35, 2.35, 29.3, 0.35, K), ring(2.6, 0.15, 29.6, 1.9, R), ring(0.09, 0.05, 31.4, 1.6, K),
    ...Array.from({ length: 10 }, (_, i) => paint(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5).translate(Math.cos(i / 10 * 6.283) * 3.9, 27, Math.sin(i / 10 * 6.283) * 3.9), ...K)), ...Array.from({ length: 8 }, (_, i) => paint(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5).translate(Math.cos(i / 8 * 6.283) * 2.25, 28.2, Math.sin(i / 8 * 6.283) * 2.25), ...K)),
    paint(new THREE.BoxGeometry(9, 4.2, 6).translate(8.2, 1.2, 0), ...W), paint(new THREE.CylinderGeometry(0.01, 4.6, 2.5, 4, 1).rotateY(Math.PI / 4).scale(1.45, 1, 0.98).translate(8.2, 4.5, 0), 0.10, 0.09, 0.09)].map(g => g.index ? g.toNonIndexed() : g));
  const mesh = new THREE.Mesh(tower, materials.props); mesh.castShadow = false; mesh.receiveShadow = false; group.add(mesh);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.9, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); group.add(lamp);
  let angle = 0, current = null;
  function rebase() { current = null; }
  function update(dt, post, camera) {
    const s = road.sAtZ(camera.position.z + origin.z), n = Math.max(0, Math.round((s - START_S - 760) / 6400)); if (current !== n) { const l = terrain.lighthouse(n); current = n; mesh.position.set(l.x - origin.x, l.y - 0.5, l.z - origin.z); lamp.position.copy(mesh.position); lamp.position.y += 28.3; }
    angle += dt * 0.62; const night = U.uNight.value, u = post.uniforms; u.uBeamPos.value.copy(lamp.position); u.uBeamDir.value.set(Math.sin(angle), -0.012, Math.cos(angle)).normalize();
    // The lamp flares as the beam crosses the eye.
    const to = camera.position.clone().sub(lamp.position).normalize(), hit = Math.pow(Math.max(0, to.dot(u.uBeamDir.value)), 900); u.uBeam.value = night * 0.16; lamp.material.color.setRGB(1, 0.84, 0.58).multiplyScalar(0.12 + night * (1.6 + hit * 90));
  }
  return { group, update, rebase, dispose() { tower.dispose(); lamp.geometry.dispose(); lamp.material.dispose(); } };
}
