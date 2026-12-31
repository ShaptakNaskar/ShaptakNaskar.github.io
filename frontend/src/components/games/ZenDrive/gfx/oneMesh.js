// A car of some twenty materials as one mesh with one material, for Lite. On an old computer the triangles of a car cost next
// to nothing, but every change of material does: the processor hands over all its numbers again. So each corner knows which
// material it came from, and the shader looks up colour, roughness and light in a table that is read from the real materials
// every frame. Paint, mud and lamps therefore need no second version. What moves has a matrix of its own, one for each corner:
// a real skin would look up four.
import * as THREE from 'three';
import { patch } from './shared.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';

const MOST = 20, JOINTS = 14, MOVE = 'mat4 jm=uJoint[int(aPart.y+.5)];', AO = THREE.ShaderChunk.aomap_fragment.replaceAll('aoMapIntensity', 'aoMapIntensity*vLook.w');

/** parts: [{ mesh, casts }], each moving with its parent, or skinned to carriers. dark: materials whose glow is left out. lit: those the lamps of cars shine on. */
export function oneMesh({ parts, ao, lit, dark = [], shape = m => m.geometry }) {
  const bones = [], bone = o => { let i = bones.indexOf(o); if (i < 0) i = bones.push(o) - 1; return i; }, mats = [...new Set(parts.map(p => p.mesh.material))]; if (mats.length > MOST) throw new Error(`${mats.length} materials`);
  // What throws a shadow comes first, so the shadow map can stop there.
  const list = [...parts].sort((a, b) => b.casts - a.casts), sum = k => list.reduce((n, { mesh }) => { const g = shape(mesh); return n + (k ? g.index?.count ?? g.attributes.position.count : g.attributes.position.count); }, 0), n = sum(0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), part = new Float32Array(n * 2), index = new Uint32Array(sum(1)); let v = 0, e = 0, casting = 0;
  for (const { mesh, casts } of list) {
    const g = shape(mesh), a = g.attributes, c = a.position.count, k = mats.indexOf(mesh.material); pos.set(a.position.array, v * 3); nor.set(a.normal.array, v * 3); if (a.uv) uv.set(a.uv.array, v * 2); if (a.uv1) uv1.set(a.uv1.array, v * 2);  const own = mesh.isSkinnedMesh ? mesh.skeleton.bones.map(bone) : bone(mesh.parent); for (let i = 0; i < c; i++) { part[(v + i) * 2] = k; part[(v + i) * 2 + 1] = mesh.isSkinnedMesh ? own[a.skinIndex.getX(i)] : own; }
    const m = g.index?.count ?? c; for (let i = 0; i < m; i++) index[e + i] = v + (g.index ? g.index.getX(i) : i); v += c; e += m; if (casts) casting = e;
  }
  const g = new THREE.BufferGeometry(), put = (name, array, size) => g.setAttribute(name, new THREE.BufferAttribute(array, size)); put('position', pos, 3); put('normal', nor, 3); put('uv', uv, 2); put('uv1', uv1, 2); put('aPart', part, 2); if (bones.length > JOINTS) throw new Error(`${bones.length} moving parts`); g.setIndex(new THREE.BufferAttribute(index, 1));
  const table = () => ({ value: Array.from({ length: MOST }, () => new THREE.Vector4()) }), uTone = table(), uLook = table(), uShine = table(), uJoint = { value: Array.from({ length: JOINTS }, () => new THREE.Matrix4()) };
  const material = patch(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.025, side: THREE.DoubleSide, aoMap: ao, aoMapIntensity: 0.95 }), 'zd-one', {
    uniforms: { uTone, uLook, uShine, uJoint }, vNormal: `${MOVE}objectNormal=mat3(jm)*objectNormal;`, vPars: `${V_WORLD} uniform mat4 uJoint[${JOINTS}]; attribute vec2 aPart; uniform vec4 uTone[${MOST}],uLook[${MOST}],uShine[${MOST}]; varying vec4 vTone,vLook; varying vec3 vShine; varying vec2 vFl;`, vMain: 'transformed=(jm*vec4(transformed,1.)).xyz;int pt=int(aPart.x+.5);vTone=uTone[pt];vLook=uLook[pt];vShine=uShine[pt].rgb;vFl=uv;', vPost: V_WORLD_POST,
    fPars: `${HEADLIGHTS} varying vec4 vTone,vLook; varying vec3 vShine; varying vec2 vFl;`, fMap: 'diffuseColor.rgb=vTone.rgb;', fRough: 'roughnessFactor=vLook.x;', fMetal: 'metalnessFactor=vLook.y;', fEmissive: 'totalEmissiveRadiance+=vShine;',
    fNormal: 'if(vLook.z>.5){vec2 fl=texture2D(uNoise,vFl*vec2(9.)).ag-.5;float fd=distance(cameraPosition,vWp);normal=normalize(normal+vec3(fl*.13*smoothstep(12.,2.,fd),0.));}', fLight: `if(vTone.a>.5){${APPLY_LIGHTS}}`, fEnd: 'if(vLook.z>.5)gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(3.2));gl_FragColor.a=0.;',
    replace: [['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=vLook.z;'], ['#include <aomap_fragment>', AO]],
  });
  const mesh = new THREE.Mesh(g, material), shade = new THREE.MeshDepthMaterial(); shade.onBeforeCompile = s => { s.uniforms.uJoint = uJoint; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform mat4 uJoint[${JOINTS}]; attribute vec2 aPart;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE}transformed=(jm*vec4(transformed,1.)).xyz;`); }; shade.customProgramCacheKey = () => 'zd-one-shade'; mesh.customDepthMaterial = shade;
  const back = new THREE.Matrix4(), follow = () => { back.copy(mesh.matrixWorld).invert(); bones.forEach((b, i) => uJoint.value[i].multiplyMatrices(back, b.matrixWorld)); };
  mesh.name = 'car-one'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = -5;
  mesh.onBeforeRender = follow; mesh.onBeforeShadow = () => { follow(); g.setDrawRange(0, casting); }; mesh.onAfterShadow = () => { g.setDrawRange(0, Infinity); };
  const read = () => mats.forEach((m, i) => { uTone.value[i].set(m.color.r, m.color.g, m.color.b, lit.includes(m) ? 1 : 0); uLook.value[i].set(m.roughness, m.metalness, m.clearcoat ?? 0, m.aoMap ? 1 : 0); const s = dark.includes(m) ? 0 : m.emissiveIntensity; uShine.value[i].set(m.emissive.r * s, m.emissive.g * s, m.emissive.b * s, 0); }); read();
  return { mesh, read, follow, joints: uJoint.value, casting, dispose() { g.dispose(); material.dispose(); shade.dispose(); } };
}
