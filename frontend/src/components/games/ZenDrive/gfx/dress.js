// What people have built along each stretch: the town, the bridge, the walls and snow poles of the pass. One mesh per
// slice of road, joined in fours with the rest of the slice, so a whole town costs a handful of draw commands.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, patch } from './shared.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';
import { hash2, mulberry32 } from '../sim/noise.js';
import { HALF_WIDTH } from '../sim/road.js';
import { buildSite } from './sites.js';
import { bridgework } from './bridges.js';

const tint = (g, c) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const WALLS = [[0.62, 0.58, 0.48], [0.60, 0.42, 0.36], [0.34, 0.47, 0.52], [0.60, 0.52, 0.28], [0.66, 0.65, 0.62], [0.40, 0.50, 0.38], [0.55, 0.36, 0.42]], ROOFS = [[0.30, 0.11, 0.07], [0.12, 0.13, 0.15], [0.26, 0.15, 0.10]], WHITE = [0.68, 0.67, 0.63], IRON = [0.08, 0.085, 0.09], OXIDE = [0.42, 0.09, 0.05], STONE = [0.27, 0.26, 0.24], WOOD = [0.26, 0.19, 0.12];
const PANE = v => [0.5, v, 2]; // blue above 1.5 marks a window; green says when its light is on
const TOWER = 0.23, SAG = 34, TOP = 43;

/** Vertex colours carry two flags: blue above 1.5 is glass, and 4 added to red is a sign face, lit by its own lamps after dark. */
export function createDressMaterial() {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 'zd-dress', { vPars: V_WORLD, vPost: V_WORLD_POST, fPars: `${HEADLIGHTS} float gPane,gLit;`,
    replace: [['#include <color_fragment>', 'vec3 vc=vColor.rgb;gLit=step(3.,vc.r);vc.r-=4.*gLit;gPane=step(1.5,vc.b);float wear=texture2D(uNoise,vWp.xz/9.+vWp.y*.11).r;diffuseColor.rgb*=mix(vc*(.82+.34*wear),vec3(.020,.026,.034),gPane);']],
    fRough: 'roughnessFactor=mix(mix(roughnessFactor,.35,uWet*.7),.08,gPane);', fEmissive: 'totalEmissiveRadiance+=gPane*step(vColor.g,.62)*vec3(1.,.56,.22)*uNight*(.55+.9*vColor.g)+gLit*diffuseColor.rgb*uNight*.2;', fLight: APPLY_LIGHTS });
}

/** The light a street lamp puts on the ground. Drawn 1.6 m nearer the eye than it lies, so uneven ground cannot cut it. */
export function createPool() {
  return { geometry: new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2).scale(7.5, 1, 7.5), material: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uNight: U.uNight }, vertexShader: 'varying vec2 vQ;uniform float uNight;void main(){vQ=position.xz/7.5;vec4 v=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);v.xyz*=max(.05,1.-1.6/length(v.xyz));gl_Position=uNight>.05?projectionMatrix*v:vec4(2.,2.,2.,1.);}', fragmentShader: 'varying vec2 vQ;uniform float uNight;void main(){float d=length(vQ);float a=pow(max(0.,1.-d),1.5)*uNight;gl_FragColor=vec4(vec3(9.,5.6,2.7)*a,1.);}' }) };
}

/** Everything built in the slice of road from s0 to s1, or null. Heights in the world; x and z less (ox, oz). */
export function* dress({ road, terrain, seed, s0, s1, ox, oz, solids }) {
  const { at: regionsAt, bridgeNear } = road.regions;
  const here = terrain.sites.between(s0, s1), live = [], parts = [], fine = [], pools = [], f = {}, add = g => parts.push(g), mid = regionsAt((s0 + s1) / 2, {}); if (!(mid.town > 0.05 || mid.pass > 0.05 || here.length || terrain.onBridge(s0) || terrain.onBridge(s1) || terrain.span((s0 + s1) / 2) > 0 || terrain.railway(s0, -19) || terrain.railway(s1, -19))) return null;
  /** Put a shape built around (0, 0, 0), with +z along the road and +x inland, at (s, lateral). */
  const place = (g, s, d, y, turn = 0) => { road.at(s, f); add(g.rotateY(f.heading + turn).translate(f.x - Math.cos(f.heading) * d - ox, y, f.z + Math.sin(f.heading) * d - oz)); }, spot = (s, d) => { road.at(s, f); return [f.x - Math.cos(f.heading) * d, f.z + Math.sin(f.heading) * d]; }, ground = (s, d) => terrain.height(...spot(s, d));
  const pane = (h, w, x, y, z, turn, c) => tint(new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, y, z), c), box = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c), every = (step, fn) => { for (let i = Math.ceil(s0 / step); i * step < s1; i++) fn(i * step, i); };
  const beam = (a, b, w, h, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.BoxGeometry(w, h, d.length()); g.applyMatrix4(new THREE.Matrix4().lookAt(B, A, new THREE.Vector3(0, 1, 0))); const m = A.add(B).multiplyScalar(0.5); add(tint(g.translate(m.x, m.y, m.z), c)); }, on = (s, d, lift) => { road.at(s, f); return [f.x - Math.cos(f.heading) * d - ox, f.y + lift, f.z + Math.sin(f.heading) * d - oz]; };

  // --- The town: a row of houses behind the road, another behind those, lamps and a sea wall ----------------------------
  if (mid.town > 0.05) {
    const house = (s, d, i, row) => { const r = mulberry32(i * 911 + row * 77 + seed); if (regionsAt(s, {}).town < 0.6 || terrain.sites.near(s).some(p => p.side > 0 && (p.half ? p.half + 8 : 0) > Math.abs(p.s - s)) || r() < (row ? 0.3 : 0.1) || terrain.pulloff(s) > 0) return; const w = 8 + 3.5 * r(), l = 8 + 4 * r(), floors = r() < 0.55 ? 2 : r() < 0.6 ? 1 : 3, h = 3 * floors + 0.6, y = ground(s, d), wall = WALLS[Math.floor(r() * 7)], roof = ROOFS[Math.floor(r() * 3)], g = [], sills = [], tall = 1.6 + 1.6 * r();
      g.push(box(w, h + 1.5, l, 0, h / 2 - 0.75, 0, wall), box(w + 0.3, 0.25, l + 0.3, 0, h, 0, WHITE)); // walls and eaves
      if (r() < 0.75) { const k = new THREE.BufferGeometry(), a = w / 2 + 0.5, b = l / 2 + 0.5, t = tall, p = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [0, t, -b], [0, t, b]], tri = (...q) => q.flatMap(n => p[n]); k.setAttribute('position', new THREE.Float32BufferAttribute([...tri(0, 3, 5), ...tri(0, 5, 4), ...tri(1, 4, 5), ...tri(1, 5, 2), ...tri(0, 4, 1), ...tri(3, 2, 5)], 3)); k.computeVertexNormals(); g.push(tint(k.translate(0, h + 0.1, 0), roof)); g.push(box(0.7, 1.8, 0.7, w * 0.22, h + tall * 0.75, l * 0.2, STONE)); } else g.push(box(w - 0.4, 0.7, l - 0.4, 0, h + 0.35, 0, WHITE));
      for (let q = 0; q < floors; q++) for (const side of [-1, 1]) { const n = Math.floor(l / 2.7); for (let j = 0; j < n; j++) { const z = (j - (n - 1) / 2) * 2.5; if (q === 0 && side < 0 && j === (i & 1)) { g.push(box(0.12, 2.2, 1.1, side * w / 2, 1.1, z, ROOFS[(i + 1) % 3])); continue; } if (side > 0 && row) continue; g.push(pane(1.35, 1.15, side * (w / 2 + 0.03), 1.75 + q * 3, z, side * Math.PI / 2, PANE(r()))); if (!row && side < 0) sills.push(box(0.16, 0.10, 1.4, side * w / 2, 1.0 + q * 3, z, WHITE)); } } // front windows look at the road
      for (const side of [-1, 1]) for (let q = 0; q < floors; q++) g.push(pane(1.3, 1.2, w * 0.18, 1.75 + q * 3, side * (l / 2 + 0.03), side > 0 ? 0 : Math.PI, PANE(r())));
      if (floors === 1 && !row) g.push(tint(new THREE.BoxGeometry(2.2, 0.08, l * 0.8).rotateZ(-0.28).translate(-w / 2 - 1, 2.75, 0), i % 2 ? OXIDE : [0.10, 0.30, 0.34])); // a shop's awning
      place(mergeGeometries(g), s, d, y, 0); if (sills.length) { place(mergeGeometries(sills), s, d, y, 0); fine.push(parts.pop()); } const [x, z] = spot(s, d); for (const e of [-1, 0, 1]) solids.push({ x: x + Math.sin(f.heading) * e * l * 0.3, z: z + Math.cos(f.heading) * e * l * 0.3, r: Math.min(w, l) * 0.5 }); };
    every(14, (s, i) => { house(s, -17.5 - 2 * hash2(i, 3, seed), i, 0); house(s + 6, -36 - 5 * hash2(i, 4, seed), i, 1); if (i % 2) house(s + 3, -58 - 9 * hash2(i, 6, seed), i, 2); });
    yield; const before = parts.length; every(28, s => { if (regionsAt(s, {}).town < 0.4) return; for (const d of [-7.2, 7.4]) { if (terrain.sites.mouth(s, d > 0 ? -1 : 1, 0) || terrain.boards.hides(s, d) || (d > 0 && terrain.pulloff(s) > 0)) continue; { const [px, pz] = spot(s, d < 0 ? -6 : 6.2); pools.push([px - ox, Math.max(ground(s, d), f.y - 0.25) + 0.16, pz - oz]); } const y = ground(s, d), g = [box(0.14, 5.2, 0.14, 0, 2.6, 0, IRON), box(1.3, 0.10, 0.10, d < 0 ? -0.6 : 0.6, 5.15, 0, IRON), box(0.7, 0.14, 0.34, d < 0 ? -1.1 : 1.1, 5.05, 0, [0.5, 0.05, 2])]; place(mergeGeometries(g), s, d, y); const [x, z] = spot(s, d); solids.push({ x, z, r: 0.15 }); } });
    every(4, s => { if (regionsAt(s, {}).town < 0.5 || !terrain.wallAt(s) || !terrain.wallAt(s + 2) || !terrain.wallAt(s - 2)) return; const y = ground(s, 14.5); place(mergeGeometries([box(0.45, 1.1, 4.05, 0, 0.15, 0, STONE), box(0.6, 0.12, 4.05, 0, 0.74, 0, WHITE)]), s, 14.5, y); });
    every(19, (s, i) => { if (regionsAt(s, {}).town < 0.6 || terrain.sites.mouth(s, -1, 36) || terrain.pulloff(s) > 0) return; const c = [[0.10, 0.36, 0.42], OXIDE, [0.60, 0.44, 0.10], WHITE][i % 4], d = 31 + 9 * hash2(i, 9, seed), y = ground(s, d); if (y < 1) return; place(mergeGeometries(i % 3 ? [tint(new THREE.ConeGeometry(1.7, 0.7, 8).translate(0, 2.3, 0), c), tint(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 4).translate(0, 1.1, 0), WHITE), box(0.6, 0.12, 1.9, 1.1, 0.25, 0.3, WHITE)] : [box(2.2, 2.2, 2.4, 0, 1.0, 0, c), tint(new THREE.ConeGeometry(2.0, 1.1, 4).rotateY(Math.PI / 4).translate(0, 2.65, 0), WHITE)]), s, d, y); const [hx, hz] = spot(s, d); solids.push({ x: hx, z: hz, r: i % 3 ? 0.12 : 1.25 }); });
    fine.push(...parts.splice(before));
  }

  yield; let airy = null;
  // --- The bridge: girder, parapets, two towers and the cables between them ----------------------------------------------
  const B = bridgeNear((s0 + s1) / 2), len = B.to - B.from; if (B.kind && B.kind !== 'hanging') { if (s1 > B.from - 190 && s0 < B.to + 190) { const g = yield* bridgework({ road, terrain, seed, s0, s1, ox, oz, B, solids }); if (g.solid) parts.push(g.solid); airy = g.open; } } else if (s1 > B.from - 10 && s0 < B.to + 10) {
    const towers = [B.from + len * TOWER, B.to - len * TOWER], cable = s => { const m = Math.min(1, Math.max(0, (s - B.from) / len)), a = TOWER, b = 1 - TOWER; return m < a ? 1.2 + (TOP - 1.2) * (m / a) ** 1.6 : m > b ? 1.2 + (TOP - 1.2) * ((1 - m) / a) ** 1.6 : TOP - SAG * (1 - ((m - 0.5) / (0.5 - a)) ** 2); }, a0 = Math.max(s0, B.from), a1 = Math.min(s1, B.to);
    for (let s = Math.floor(a0 / 4) * 4; s < a1; s += 4) { if (s < B.from) continue; const n = s + 4.02; for (const d of [-1, 1]) { const e = d * (HALF_WIDTH + 0.32); beam(on(s, e, -0.05), on(n, e, -0.05), 0.42, 1.5, OXIDE); beam(on(s, e, 1.12), on(n, e, 1.12), 0.12, 0.12, OXIDE); beam(on(s, e, 0.55), on(s, e, 1.12), 0.09, 0.09, OXIDE); beam(on(s, d * 3.6, -1.7), on(n, d * 3.6, -1.7), 0.5, 2.2, [0.30, 0.065, 0.04]); beam(on(s, e, cable(s)), on(n, e, cable(n)), 0.34, 0.34, OXIDE); if (s % 12 === 0 && cable(s) > 2) beam(on(s, e, 0.4), on(s, e, cable(s)), 0.07, 0.07, IRON); } beam(on(s, -HALF_WIDTH, -0.72), on(s, HALF_WIDTH, -0.72), 0.5, 0.9, [0.30, 0.065, 0.04]); beam(on(s, 0, -0.34), on(n, 0, -0.34), HALF_WIDTH * 2 + 0.7, 0.34, STONE); }
    for (const t of towers) if (t >= s0 && t < s1) { road.at(t, f); const y = f.y, g = []; for (const d of [-1, 1]) { g.push(box(2.0, TOP + y + 11, 2.6, d * (HALF_WIDTH + 1.9), (TOP - y - 9) / 2, 0, OXIDE), box(5, 9, 6.5, d * (HALF_WIDTH + 1.9), -y - 1.5, 0, STONE)); } for (const h of [-3.6, 15, 28, TOP - 1]) g.push(box(HALF_WIDTH * 2 + 5, h > TOP - 2 ? 3 : 1.7, 1.7, 0, h, 0, OXIDE)); for (const h of [15, 28]) for (const d of [-1, 1]) g.push(tint(new THREE.BoxGeometry(0.6, 15.5, 0.6).rotateZ(d * 0.72).translate(0, h + 6.4, 0), OXIDE)); g.push(box(0.5, 0.5, 0.5, HALF_WIDTH + 1.9, TOP + 1.4, 0, [0.5, 0.05, 2]), box(0.5, 0.5, 0.5, -HALF_WIDTH - 1.9, TOP + 1.4, 0, [0.5, 0.05, 2])); place(mergeGeometries(g), t, 0, y); }
  }

  // --- The pass: a low stone wall on the drop, striped poles for the snow --------------------------------------------------
  if (mid.pass > 0.05) {
    every(3, (s, i) => { if (regionsAt(s, {}).pass < 0.25 || !terrain.wallAt(s)) return; const h = 0.62 + 0.16 * hash2(i, 2, seed); place(box(0.55, h + 0.5, 2.7, 0, h / 2 - 0.25, 0, STONE.map(x => x * (0.75 + 0.5 * hash2(i, 5, seed)))), s, HALF_WIDTH + 1.55, ground(s, HALF_WIDTH + 1.55), 0.05 * (hash2(i, 7, seed) - 0.5)); });
    every(24, s => { if (regionsAt(s, {}).pass < 0.4) return; for (const d of [-HALF_WIDTH - 1.5, HALF_WIDTH + 2.4]) { if (terrain.boards.hides(s, d) || (d > 0 && terrain.pulloff(s) > 0.01)) continue; place(mergeGeometries([0, 1, 2, 3, 4].map(k => box(0.10, 0.56, 0.10, 0, 0.28 + k * 0.56, 0, k % 2 ? WHITE : OXIDE))), s, d, ground(s, d)); } });
  }
  // --- Whatever stands beside the road here --------------------------------------------------------------------------------
  for (const p of here) {
    yield; const h = (x, z) => { const w = terrain.sites.world(p, x * p.side, z); return terrain.height(w.x, w.z) - p.y; }, b = yield* buildSite(p, terrain.sites, h, regionsAt(p.s, {}).pass > 0.5 && p.y > 105), set = g => g.rotateY(p.heading).translate(p.x - ox, p.y - 0.1, p.z - oz), at = (x, z) => [p.x + p.cos * x + p.sin * z, p.z - p.sin * x + p.cos * z];
    if (b.main) parts.push(set(b.main)); if (b.fine) fine.push(set(b.fine)); for (const [x, z, r] of b.solids) { const [X, Z] = at(x, z); solids.push({ x: X, z: Z, r }); } for (const [x, y, z] of b.lamps) { const [X, Z] = at(x, z); pools.push([X - ox, p.y + y + 0.12, Z - oz]); } for (const [kind, x, y, z, turn, k] of b.live) { const [X, Z] = at(x, z); live.push([kind, X - ox, p.y - 0.1 + y, Z - oz, p.heading + turn, k]); }
  }
  yield; const one = list => { if (!list.length) return null; const g = mergeGeometries(list.map(p => { if (p.index) p = p.toNonIndexed(); return p; })); list.forEach(p => p.dispose()); g.computeBoundingSphere(); return g; }; return { main: one(parts), fine: one(fine), airy, pools, live };
}
