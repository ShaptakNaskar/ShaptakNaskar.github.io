// The world made easy to draw, for Lite. The same places with fewer corners and fewer changes of material:
// - land and sea get lighter lists of triangles over the same points: nothing under deep water, where the sea is opaque, and
//   far away only every fourth row and second column;
// - houses, rails, posts, poles and signs of a stretch become one or two meshes with one material.
// Everything is made in small steps, and the full meshes stay as they are for the other levels.
import * as THREE from 'three';
import { patch } from './shared.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';
import { ROWS } from '../sim/lattice.js';

export const FAR = 430; // metres from which land and sea are drawn roughly
const DEEP = -7, STEP = 4;

/** Triangles over the grids in `parts` ([first point, points per row]); skip(a, b, c, d) leaves a square out. rough: every fourth row and second column, except along the edges of the stretch, which must fit a fine neighbour. */
function weave(parts, rough, skip) {
  const ix = [], tri = (...t) => ix.push(...t);
  parts.forEach(([base, N], n) => {
    if (!rough) { for (let r = 0; r < ROWS; r++) for (let c = 0; c < N - 1; c++) { const a = base + r * N + c, b = a + N; if (skip(a, a + 1, b, b + 1, c)) continue; if ((r + c) % 2) tri(a, b, a + 1, a + 1, b, b + 1); else tri(a, b + 1, a + 1, a, b, b + 1); } return; }
    for (let r = 0; r < ROWS; r += STEP) { const low = n === 0 && r === 0, high = n === parts.length - 1 && r === ROWS - STEP;
      for (let c = 0; c < N - 1; c += 2) { const e = Math.min(c + 2, N - 1), a = base + r * N, b = a + STEP * N, m = c + 1; if (skip(a + c, a + e, b + c, b + e, c)) continue;
        if (m < e && low) tri(a + c, b + c, a + m, a + m, b + c, b + e, a + m, b + e, a + e); else if (m < e && high) tri(a + c, b + c, b + m, a + c, b + m, a + e, a + e, b + m, b + e); else tri(a + c, b + c, a + e, a + e, b + c, b + e); } }
  }); return ix;
}
const over = (g, index) => { const t = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) t.setAttribute(n, a); const top = g.attributes.position.count; t.setIndex(new THREE.BufferAttribute(top < 65536 ? Uint16Array.from(index) : Uint32Array.from(index), 1)); t.boundingSphere = g.boundingSphere; return t; };

/** grid: { parts, seaward } as world.js leaves it on the geometry. Returns { near, far }. */
export function* easyLand(g) { const { parts, seaward } = g.userData.grid, y = g.attributes.position.array, deep = i => y[i * 3 + 1] < DEEP, skip = (a, b, c, d, col) => col + 2 < seaward && deep(a) && deep(b) && deep(c) && deep(d); const near = over(g, weave(parts, false, skip)); yield; return { near, far: over(g, weave(parts, true, skip)) }; }
/** The sea keeps its own triangles near by: which squares it has depends on the shore. */
export function* easySea(g) { const { parts } = g.userData.grid, d = g.attributes.aDepth.array, dry = i => d[i] < -3; yield; return { near: g, far: over(g, weave(parts, true, (a, b, c, e) => dry(a) && dry(b) && dry(c) && dry(e))) }; }

export const STILL = { still: ['dress', 'rail', 'poles'], stillFine: ['dressFine', 'eyes', 'railEyes', 'posts', 'railPosts', 'chevron', 'chevronFlip'] };
const KIND = { dress: 0, dressFine: 0, rail: 2, railPosts: 2 }; // the rest are painted things

/** One mesh out of many: tone is the colour, and in w which of the three old materials it had. */
export function* fuse(list, material) {
  const count = list.reduce((n, o) => { const g = o.geometry, k = o.isInstancedMesh ? o.count : 1, sheet = o.name === 'rail' ? 2 : 1; return [n[0] + g.attributes.position.count * k * sheet, n[1] + (g.index?.count ?? g.attributes.position.count) * k * sheet]; }, [0, 0]);
  const pos = new Float32Array(count[0] * 3), nor = new Float32Array(count[0] * 3), tone = new Float32Array(count[0] * 4), ix = new Uint32Array(count[1]), m = new THREE.Matrix4(); let v = 0, e = 0;
  for (const o of list) {
    const g = o.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, n = g.attributes.position.count, I = g.index, c = I?.count ?? n, kind = KIND[o.name] ?? 1;
    for (let copy = 0; copy < (o.isInstancedMesh ? o.count : 1); copy++) {
      if (o.isInstancedMesh) o.getMatrixAt(copy, m); else m.identity(); const q = m.elements; if (copy % 24 === 23) yield;
      for (const back of o.name === 'rail' ? [false, true] : [false]) { // the rail is a sheet, seen from both sides
        for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], d = N[i * 3 + 2], j = (v + i) * 3, s = back ? -1 : 1; pos[j] = q[0] * x + q[4] * y + q[8] * z + q[12]; pos[j + 1] = q[1] * x + q[5] * y + q[9] * z + q[13]; pos[j + 2] = q[2] * x + q[6] * y + q[10] * z + q[14];
          nor[j] = s * (q[0] * a + q[4] * b + q[8] * d); nor[j + 1] = s * (q[1] * a + q[5] * b + q[9] * d); nor[j + 2] = s * (q[2] * a + q[6] * b + q[10] * d); const t = (v + i) * 4; tone[t] = C[i * 3]; tone[t + 1] = C[i * 3 + 1]; tone[t + 2] = C[i * 3 + 2]; tone[t + 3] = kind; }
        for (let i = 0; i < c; i += 3) { const A = I ? I.getX(i) : i, B = I ? I.getX(i + 1) : i + 1, D = I ? I.getX(i + 2) : i + 2; ix[e++] = v + A; ix[e++] = v + (back ? D : B); ix[e++] = v + (back ? B : D); } v += n;
      }
    } yield;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aTone', new THREE.BufferAttribute(tone, 4)); g.setIndex(new THREE.BufferAttribute(v < 65536 ? Uint16Array.from(ix) : ix, 1)); yield; g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
}
/** What `dress`, `props` and `metal` do, in one: see dress.js and ground.js, and change them together. */
export function createStillMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0 }), 'zd-still', {
    vPars: `${V_WORLD} attribute vec4 aTone; varying vec4 vTone;`, vMain: 'vTone=aTone;', vPost: V_WORLD_POST, fPars: `${HEADLIGHTS} varying vec4 vTone; float gPane,gLit,gRough,gMetal; vec3 gGlow;`,
    fMap: `vec3 vc=vTone.rgb;gPane=gLit=gMetal=0.;gGlow=vec3(0.);float n=texture2D(uNoise,vTone.a>1.5?vec2(vWp.x+vWp.z,vWp.y*3.)/8.:vWp.xz/9.+vWp.y*.11).r;
     if(vTone.a<.5){gLit=step(3.,vc.r);vc.r-=4.*gLit;gPane=step(1.5,vc.b);diffuseColor.rgb=mix(vc*(.82+.34*n),vec3(.020,.026,.034),gPane);gRough=mix(mix(.72,.35,uWet*.7),.08,gPane);gGlow=gPane*step(vc.g,.62)*vec3(1.,.56,.22)*uNight*(.55+.9*vc.g)+gLit*diffuseColor.rgb*uNight*.2;}
     else if(vTone.a<1.5){float rf=step(1.01,max(vc.r,max(vc.g,vc.b)));vc=mix(vc,vc/8.,rf);diffuseColor.rgb=vc;gRough=.7;vec3 q=vWp-(uCarPos+uCarDir*2.);float z=dot(q,uCarDir),l=length(q);gGlow=vc*rf*uHead*smoothstep(.72,.97,z/max(l,.01))*.85/(1.+l*l*.00028)*smoothstep(-.2,.4,dot(normalize(cameraPosition-vWp),-uCarDir));}
     else{diffuseColor.rgb=vc*(.62+.55*n);gRough=mix(.62,.34,n);gMetal=.75;}`,
    fRough: 'roughnessFactor=gRough;', fMetal: 'metalnessFactor=gMetal;', fEmissive: 'totalEmissiveRadiance+=gGlow;', fLight: APPLY_LIGHTS,
  });
}
