// The start and the finish: a banner over the road and a chequered line on it.
import * as THREE from 'three';
import { origin, patch } from '../gfx/shared.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from '../gfx/ground.js';
import { HALF_WIDTH } from '../sim/road.js';

const V = { vPars: V_WORLD, vPost: V_WORLD_POST, fPars: HEADLIGHTS, fLight: APPLY_LIGHTS, fEnd: 'gl_FragColor.a=0.;' };
function squares(g, x, y, w, h, n) { const k = h / n; for (let j = 0; j < n; j++) for (let i = 0; i * k < w; i++) { g.fillStyle = (i + j) % 2 ? '#f2ecdf' : '#16181b'; g.fillRect(x + i * k, y + j * k, Math.min(k, w - i * k) + 0.5, k + 0.5); } }
const texture = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export function createGate({ road, terrain, s, word }) {
  const group = new THREE.Group(), f = road.at(s, {}), trash = [], keep = x => { trash.push(x); return x; }, std = o => keep(patch(new THREE.MeshStandardMaterial({ roughness: 0.75, ...o }), 'zd-gate', V));
  const sign = keep(texture(1024, 128, g => { g.fillStyle = '#16181b'; g.fillRect(0, 0, 1024, 128); squares(g, 0, 0, 250, 128, 4); squares(g, 774, 0, 250, 128, 4); g.fillStyle = '#f2ecdf'; g.font = '800 92px "Overpass Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 512, 72); }));
  const steel = std({ color: 0x2b2f33, roughness: 0.5, metalness: 0.4 }), cloth = std({ map: sign, side: THREE.DoubleSide }), W = HALF_WIDTH + 1.9, top = 6.2, spot = lateral => { const x = f.x - Math.cos(f.heading) * lateral, z = f.z + Math.sin(f.heading) * lateral; return terrain.height(x, z) - f.y; };
  for (const side of [-1, 1]) { const low = Math.min(0, spot(W * side)) - 0.4, post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.11, 0.13, top - low, 10)), steel); post.position.set(-W * side, (top + low) / 2, 0); post.castShadow = true; group.add(post); }
  for (const y of [top - 0.08, top - 1.62]) { const bar = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.06, W * 2, 8)), steel); bar.rotation.z = Math.PI / 2; bar.position.y = y; group.add(bar); }
  for (const turn of [0, Math.PI]) { const g = keep(new THREE.PlaneGeometry(W * 2, 1.45)), board = new THREE.Mesh(g, cloth); board.position.set(0, top - 0.85, turn ? -0.07 : 0.07); board.rotation.y = turn; board.castShadow = !turn; group.add(board); } // readable from both sides
  const lineMap = keep(texture(512, 64, g => squares(g, 0, 0, 512, 64, 3))), line = new THREE.Mesh(keep(new THREE.PlaneGeometry(HALF_WIDTH * 2 - 0.5, 1.15).rotateX(-Math.PI / 2)), std({ map: lineMap, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); line.position.y = 0.025; line.rotation.set(Math.atan(-f.grade), 0, -Math.atan(f.bank), 'YXZ'); line.receiveShadow = true; group.add(line);
  group.rotation.y = f.heading; const place = () => group.position.set(f.x - origin.x, f.y, f.z - origin.z); place();
  return { group, place, dispose() { trash.forEach(x => x.dispose()); } };
}
