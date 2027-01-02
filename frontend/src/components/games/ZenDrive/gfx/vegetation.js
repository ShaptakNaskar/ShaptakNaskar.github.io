// Trees with three levels of detail, and wind-blown grass along the verge.
import * as THREE from 'three';
import { MELT, U, origin, patch } from './shared.js';
import { HEADLIGHTS, APPLY_LIGHTS, CORNER_LIGHTS, V_WORLD } from './ground.js';
import { clamp, createNoise, hash2, lerp, mulberry32, smoothstep } from '../sim/noise.js';
import { HALF_WIDTH } from '../sim/road.js';
import { CHUNK } from './world.js';
import { compact } from './thin.js';

const SPECIES = ['pine', 'cypress', 'oak', 'bush'], HALF = [7.725, 4.8925, 5.15, 1.3657], HEIGHT = [15, 9.5, 10, 1.9];
const NEAR = [62, 48, 48, 34], MID = [170, 150, 150, 70];
const CAP = { near: [190, 110, 110, 320], mid: [760, 520, 520, 0], far: 15000 };
const GRASS_TILE = 16, BLADES = 5;

export function createVegetation({ road, terrain, assets, seed }) {
  const regionsAt = road.regions.at;
  const group = new THREE.Group(); group.name = 'vegetation';
  const { noise } = createNoise(seed + 555), chunks = new Map(), f = {}, info = {};

  /** Forest density 0..1, shared by tree placement and distant ground tint. */
  const land = {};
  function forest(x, z, distance, height) {
    const w = regionsAt(road.sAtZ(z), land), thick = 1 - 0.92 * w.town * smoothstep(420, 200, distance) - 0.6 * w.pass; if (w.fields > 0.5) return distance > 700 ? wood(x, z, distance, height) * 0.5 : 0; if (w.forest) return Math.max(wood(x, z, distance, height), w.forest * 0.95 * smoothstep(6, 11, distance)); return wood(x, z, distance, height) * thick * (w.pass ? 1 - w.pass * smoothstep(105, 165, height) : 1);
  }
  function wood(x, z, distance, height) {
    const n = noise(x / 210 + 9, z / 210) * 0.65 + noise(x / 62, z / 62 + 4) * 0.4;
    return smoothstep(-0.10, 0.42, n + 0.12 * smoothstep(60, 500, distance)) * (1 - smoothstep(230, 330, height + 40 * n)) * smoothstep(9, 22, distance);
  }

  function plant(ci) {
    const r = mulberry32(ci * 104729 + seed), z0 = ci * CHUNK, out = [], here0 = regionsAt(road.sAtZ(z0 + CHUNK / 2), {});
    const put = (x, z, sp, scale, lean = 0) => {
      const h = terrain.height(x, z, info), a = Math.min(Math.abs(info.lateral), info.spur ?? 99); if (h < 4 || (info.lateral > 0 && info.lateral < 26 && road.regions.inFork(info.s, 770, 70)) || terrain.railway(info.s, info.lateral) || terrain.pier.reserved(x, z) || terrain.sites.reserved(info.s, x, z) || terrain.boards.reserved(info.s, info.lateral, sp !== 3) || (info.lateral > 0 && terrain.bare(info.s, x, z, true)) || (here0.town > 0.3 && a < 72 && info.lateral < 0) || a < HALF_WIDTH + (sp === 3 ? 2.2 : 5) || (info.pull > 0 && info.lateral > 0 && info.lateral < 70)) return; // nothing grows between a viewer and the sea
     
      if (info.lateral < 0 && a > HALF_WIDTH + 5.7 && a < HALF_WIDTH + 8.7 && sp !== 3) return; // under the wires
      const sx = (terrain.height(x + 2, z) - h) / 2, sz = (terrain.height(x, z + 2) - h) / 2, slope = Math.hypot(sx, sz); if (slope > (sp === 3 ? 1 : 0.72)) return;
      const t = r(); out.push({ x, y: h - 0.12 - slope * 0.3, z, sp, s: scale, a: r() * 6.283, lean, r: 0.78 + 0.34 * t + 0.1 * r(), g: 0.80 + 0.28 * r(), b: 0.70 + 0.3 * r() });
    };
    for (let i = 0; i < 150; i++) { // near band: woods, thickets, lone trees on the inland side
      const z = z0 + r() * CHUNK; road.at(road.sAtZ(z), f); const o = 9 + r() ** 1.3 * 215, x = f.x + o, d = forest(x, z, o, f.y), k = r();
      if (k < d * 0.62) put(x, z, r() < 0.68 ? 0 : r() < 0.5 ? 2 : 1, 0.62 + 0.62 * r()); else if (k > 0.86) put(x, z, 3, 0.6 + 0.9 * r());
    }
    if (here0.fields > 0.2) { // fields: orchards in rows, small woods, lone trees along the edges, and the trees of a village
      const F = terrain.fields, sA = road.sAtZ(z0), sB = road.sAtZ(z0 + CHUNK), at = (s, d, sp, size) => { road.at(s, f); put(f.x - Math.cos(f.heading) * d, f.z + Math.sin(f.heading) * d, sp, size); }, free = (s, d) => F.inside(s) > 0.5 && !(Math.abs(d) < F.deep && F.village(s, 10)) && !(d > 0 && terrain.bay(s) > 0.02);
      for (const side of [-1, 1]) { for (let s = Math.ceil(sA / 7.5) * 7.5; s < sB; s += 7.5) for (let d = 14; d < 165; d += 7.5) { const p = F.plot(s, side * d); if (p?.crop === 'orchard' && free(s, side * d) && s > p.from + 4 && s < p.to - 4 && d > p.near + 4 && d < p.far - 4) at(s, side * d, 2, 0.36 + 0.07 * r()); }
        for (let i = 0; i < 70; i++) { const s = sA + r() * (sB - sA), d = side * (76 + r() ** 1.4 * 620), p = F.plot(s, d), k = r(); if (!p || !free(s, d)) continue; if (p.crop === 'copse') at(s, d, k < 0.75 ? 2 : 0, 0.7 + 0.5 * r()); else if (k < 0.3 && Math.min(Math.abs(d) - p.near, p.far - Math.abs(d), s - p.from, p.to - s) < 6) at(s, d, 2, 0.75 + 0.45 * r()); }
        for (let i = 0; i < 34; i++) { const s = sA + r() * (sB - sA), p = F.plot(s, side * 9.8); if (p?.front === 'hedge' && free(s, side * 9.4) && !terrain.sites.mouth(s, side < 0 ? 1 : -1, 6)) at(s, side * (9.4 + 0.5 * (r() - 0.5)), 3, 0.55 + 0.5 * r()); if (p?.end === 'hedge' && r() < 0.5 && p.from >= sA && p.from < sB && free(p.from, side * 40)) at(p.from + r() - 0.5, side * (11 + 58 * r()), 3, 0.6 + 0.5 * r()); } // what makes a hedge ragged
        for (let i = 0; i < 3; i++) { const s = sA + r() * (sB - sA), p = F.plot(s, side * 40); if (p && r() < 0.55 && free(p.from, side * 40) && p.from >= sA && p.from < sB) at(p.from, side * (12 + 60 * r()), 2, 0.7 + 0.4 * r()); } }
      const v = F.village(sA, 90) ?? F.village(sB, 90); if (v) for (const [s, d, sp, size] of F.layout(v).trees) if (s >= sA && s < sB) at(s, d, sp, size);
    }
    const here = regionsAt(road.sAtZ(z0 + CHUNK / 2), {}); if (here.forest > 0.1) for (let i = 0; i < 120 * here.forest; i++) { // the forest: close on both sides, tall, with undergrowth
      const z = z0 + r() * CHUNK; road.at(road.sAtZ(z), f); const side = r() < 0.5 ? -1 : 1, o = 6.2 + r() ** 1.7 * 120, k = r(); put(f.x + side * o, z, k < 0.72 ? 0 : k < 0.80 ? 2 : 3, k < 0.80 ? 0.95 + 0.65 * r() : 0.7 + 0.8 * r()); }
    for (let i = 0; i < 26; i++) { // sea side: wind-bent cypress and scrub on the cliff top
      const z = z0 + r() * CHUNK; road.at(road.sAtZ(z), f); const o = 9 + r() * 85, x = f.x - o; if (terrain.height(x, z) < 11 || here.pass > 0.5 || here.fields > 0.4) continue;
      const grove = smoothstep(0.05, 0.45, noise(x / 95 + 70, z / 95)); if (r() < grove * 0.5) put(x, z, 1, 0.55 + 0.5 * r(), 0.24 + 0.22 * r()); else if (r() < 0.45) put(x, z, 3, 0.5 + 0.7 * r(), 0.2);
    }
    for (let i = 0; i < 165; i++) { // far band: forested hillsides, impostors only
      const z = z0 + r() * CHUNK; road.at(road.sAtZ(z), f); const o = 215 + r() ** 1.5 * 1350, x = f.x + o, h = terrain.height(x, z);
      if (r() < forest(x, z, o, h)) put(x, z, r() < 0.85 ? 0 : 2, 0.8 + 0.75 * r());
    }
    chunks.set(ci, out); return out;
  }

  // --- Materials ----------------------------------------------------------------
  const SWAY = 'vec4 wr=instanceMatrix*vec4(0.,0.,0.,1.);vec3 wp0=(modelMatrix*wr).xyz;float ph=wp0.x*.13+wp0.z*.11;float gust=texture2D(uNoise,(wp0.xz-uWind*uTime*6.)/190.).r;float sw=color.g*(.10+.55*gust*gust)*1.1*(.35+.65*uGust);transformed.x+=sw*(sin(uTime*1.3+ph)*.45+.35*gust)+color.b*sin(uTime*5.3+position.x*2.+position.y*3.)*.028*gust;transformed.z+=sw*sin(uTime*1.05+ph*1.7)*.35;';
  const leafLight = back => `{vec3 wn=inverseTransformDirection(normal,viewMatrix);vec3 vd=normalize(vWp-cameraPosition);float thru=pow(max(dot(vd,uKeyDir),0.),2.5);reflectedLight.indirectDiffuse+=diffuseColor.rgb*uAmbient*(.42+.50*wn.y)*vOcc;reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.0,.95,.40)*uKeyColor*thru*${back}*vOcc*vOcc;reflectedLight.directDiffuse*=mix(.55,1.,vOcc);}${APPLY_LIGHTS}`;
  const treePars = `${V_WORLD} attribute vec3 color; attribute vec3 aTint; attribute float aLevel; uniform vec4 uBand; varying float vIn,vOut; varying vec3 vTint; varying float vOcc; uniform float uTime,uGust; uniform vec2 uWind; uniform sampler2D uNoise;${CORNER_LIGHTS}`;
  const treePost = back => 'vWp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vTint=aTint;vOcc=color.r;float ld=distance(cameraPosition.xz,(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz);vIn=aLevel>.5?clamp((ld-uBand.x)/(uBand.y-uBand.x),0.,1.):1.;vOut=aLevel>.5?clamp((ld-uBand.z)/max(uBand.w-uBand.z,1.),0.,1.):clamp((ld-uBand.x)/(uBand.y-uBand.x),0.,1.);\n#if defined(LITE) || defined(VERTEX_LEAF)\n{vec3 wn=inverseTransformDirection(normalize(transformedNormal),viewMatrix);vAmb=uAmbient*(.42+.50*wn.y)*vOcc;vCarL=carLight(vWp,wn)+vec3(1.0,.95,.40)*uKeyColor*pow(max(dot(normalize(vWp-cameraPosition),uKeyDir),0.),2.5)*' + back + '*vOcc*vOcc*mix(.55,1.,vOcc);}\n#endif\n';
  // On leaves (and on Lite for bark too), all but the sun and its shadow comes from the corners of each leaf, where it is worked out once for many pixels.
  const treeLight = back => `\n#if defined(LITE) || defined(VERTEX_LEAF)\nreflectedLight.indirectDiffuse+=diffuseColor.rgb*vAmb;reflectedLight.directDiffuse=reflectedLight.directDiffuse*mix(.55,1.,vOcc)+diffuseColor.rgb*vCarL;\n#else\n${leafLight(back)}\n#endif\n`;
  // Where one level hands over to the next, for each kind of tree: from x to y the near one gives way, from z to w the middle one.
  const MELTED = `${MELT}varying float vIn,vOut;`, SHARE = 'float zg=zdGrain(gl_FragCoord.xy);if(zg>=vIn||zg<vOut)discard;', bands = SPECIES.map(() => ({ value: new THREE.Vector4() })), START = 0.80;
  const mats = { leaf: {}, bark: {}, shade: {} };
  const leafShade = map => { const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = s => { s.uniforms.tLeaf = { value: map }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLuv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLuv=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tLeaf; varying vec2 vLuv;').replace('#include <map_fragment>', 'if(textureLod(tLeaf,vLuv,1.).a<.42)discard;'); }; d.customProgramCacheKey = () => 'zd-leaf-shade'; return d; };
  for (const [i, sp] of SPECIES.entries()) {
    const uniforms = { uBand: bands[i] };
    mats.shade[sp] = leafShade(assets.leaves[sp]);
    const leafMat = new THREE.MeshLambertMaterial({ map: assets.leaves[sp], alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: false }); leafMat.defines = { VERTEX_LEAF: '' };
    mats.leaf[sp] = patch(leafMat, 'zd-leaf', {
      uniforms, oneTap: true, vPars: treePars, vMain: SWAY, vPost: treePost('.085'), fPars: `${HEADLIGHTS}${MELTED} \n#if defined(LITE) || defined(VERTEX_LEAF)\nvarying vec3 vCarL,vAmb;\n#endif\n varying vec3 vTint; varying float vOcc;`, fMap: SHARE + 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.80)*vTint*vec3(.70,.66,.62)*mix(.5,1.05,vOcc);', fLight: treeLight('.085'),
      replace: [['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;']],
    });
    mats.bark[sp] = patch(new THREE.MeshLambertMaterial({ map: assets.barks[sp] }), 'zd-bark', {
      uniforms, oneTap: true, vPars: treePars, vMain: SWAY, vPost: treePost('.0'), fPars: `${HEADLIGHTS}${MELTED} \n#ifdef LITE\nvarying vec3 vCarL,vAmb;\n#endif\n varying vec3 vTint; varying float vOcc;`, fMap: SHARE + 'diffuseColor.rgb*=mix(.5,1.,vOcc);', fLight: treeLight('.0'),
    });
  }

  // Lite: leaves and bark of every kind of tree in one material. aSkin: the layer of the picture, 1 for bark, the kind of tree.
  const bandsOf = { value: bands.map(b => b.value) }, tTree = { value: assets.treeStack ?? null }, SKIN = 'attribute vec3 aSkin; varying vec3 vSkin; varying vec2 vTuv;', LAYER = { pine: 0, cypress: 0, oak: 1, bush: 2 }, BARK = { pine: 3, cypress: 3, oak: 4, bush: 4 };
  const whole = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'zd-tree', {
    uniforms: { uBands: bandsOf, tTree }, vPars: treePars.replace('uniform vec4 uBand;', `uniform vec4 uBands[4]; ${SKIN}`), vMain: SWAY, vPost: `vec4 uBand=uBands[int(aSkin.z+.5)];vSkin=aSkin;vTuv=uv;${treePost('(.085*(1.-aSkin.y))')}`,
    fPars: `precision highp sampler2DArray; uniform sampler2DArray tTree; ${HEADLIGHTS}${MELTED} varying vec3 vSkin; varying vec2 vTuv;\n#ifdef LITE\nvarying vec3 vCarL,vAmb;\n#endif\n varying vec3 vTint; varying float vOcc;`,
    fMap: `vec4 tx=texture(tTree,vec3(vTuv,vSkin.x));if(vSkin.y<.5&&tx.a<.42)discard;${SHARE}diffuseColor.rgb=vSkin.y<.5?mix(vec3(dot(tx.rgb,vec3(.33))),tx.rgb,.80)*vTint*vec3(.70,.66,.62)*mix(.5,1.05,vOcc):tx.rgb*mix(.5,1.,vOcc);`, fLight: treeLight('.0'),
    replace: [['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;']],
  });
  const wholeShade = new THREE.MeshDepthMaterial(); wholeShade.onBeforeCompile = s => { s.uniforms.tTree = tTree; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SKIN}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=aSkin;vTuv=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tTree; varying vec3 vSkin; varying vec2 vTuv;').replace('#include <map_fragment>', 'if(texture(tTree,vec3(vTuv,vSkin.x)).a<.10&&vSkin.y<.5)discard;'); }; wholeShade.customProgramCacheKey = () => 'zd-tree-shade';

  // --- Mesh levels ----------------------------------------------------------------
  const source = {}; assets.trees.scene.updateMatrixWorld(true);
  assets.trees.scene.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(); const plain = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[n], k = n === 'color' ? 3 : a.itemSize, arr = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) for (let c = 0; c < k; c++) arr[i * k + c] = a.getComponent(i, c); plain.setAttribute(n, new THREE.BufferAttribute(arr, k)); }
    plain.setIndex(g.index); plain.applyMatrix4(o.matrixWorld); source[o.name] = plain; });
  const barks = ['pine_1', 'cypress_1', 'oak_1', 'bush_0'];
  for (const [i, key] of barks.entries()) { const full = source[`${key}_bark`], light = assets.treeBark?.[i]; if (full && light && light.corners === full.attributes.position.count) { source[`${key}_bark`] = compact(full, light.index); full.dispose(); } }
  /** Leaves and bark together, the bark in its lighter shape. A finest tree of a kind that has a middle one only throws a shadow on Lite, and only with its leaves. */
  function asWhole(sp, si, lod, shadeOnly) {
    const parts = [[source[`${sp}_${lod}_leaf`], LAYER[sp], 0]]; if (!shadeOnly) parts.push([source[`${sp}_${lod}_bark`], BARK[sp], 1]);
    const n = parts.reduce((s, [g]) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry(), ix = []; for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(n * k); let at = 0; for (const [g] of parts) { a.set(g.attributes[name].array.subarray(0, g.attributes.position.count * k), at); at += g.attributes.position.count * k; } out.setAttribute(name, new THREE.BufferAttribute(a, k)); }
    const skin = new Float32Array(n * 3); let v = 0; for (const [g, layer, bark] of parts) { const c = g.attributes.position.count; for (let i = 0; i < c; i++) skin.set([layer, bark, si], (v + i) * 3); for (const i of g.index.array) ix.push(v + i); v += c; } out.setAttribute('aSkin', new THREE.BufferAttribute(skin, 3)); out.setIndex(ix); return out;
  }
  const sets = [];
  SPECIES.forEach((sp, si) => [['near', 0], ['mid', 1]].forEach(([level, lod]) => {
    const cap = CAP[level][si]; if (!cap) return; const matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16), tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); matrix.setUsage(THREE.DynamicDrawUsage); tint.setUsage(THREE.DynamicDrawUsage);
    const meshes = ['leaf', 'bark'].map(part => { const g = source[`${sp}_${lod}_${part}`]; g.setAttribute('aTint', tint); g.setAttribute('aLevel', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(lod), 1)); const m = new THREE.InstancedMesh(g, mats[part][sp], 1); m.instanceMatrix = matrix; m.count = 0; m.frustumCulled = false; m.castShadow = level === 'near' || si !== 3; m.receiveShadow = true; if (part === 'leaf') m.customDepthMaterial = mats.shade[sp]; m.name = `${sp}-${level}-${part}`; group.add(m); return m; });
    const one = new THREE.InstancedMesh(asWhole(sp, si, lod, level === 'near' && !!CAP.mid[si]), whole, 1); one.geometry.setAttribute('aTint', tint); one.geometry.setAttribute('aLevel', new THREE.BufferAttribute(new Float32Array(one.geometry.attributes.position.count).fill(lod), 1)); one.instanceMatrix = matrix; one.count = 0; one.visible = false; one.frustumCulled = false; one.castShadow = one.receiveShadow = true; one.customDepthMaterial = wholeShade; one.name = `${sp}-${level}-whole`; group.add(one);
    const set = { si, level, cap, matrix, tint, meshes, one, n: 0, casts: 0, shade: [], view: [] }; sets.push(set);
    // Trees are sorted nearest first; the shadow map only needs them as far as the last one standing in its light.
    // On Lite the picture shows the middle model right up to the eye, and the finest one only throws its shadow: the middle
    // one's leaves are thinner, and the light let through would flicker over the road.
    set.shown = () => (plain && level === 'near' && CAP.mid[si] ? 0 : set.n);
    if (level === 'near' && CAP.mid[si]) one.castShadow = false; // the middle ones stand there as well; their leaves throw a little more than they show (.10), or the light between them would flicker on the road
    for (const m of [...meshes, one]) { m.onBeforeShadow = () => { m.count = set.casts; }; m.onAfterShadow = () => { m.count = set.shown(); }; }
  }));

  // --- Impostors --------------------------------------------------------------------
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 2, 0, -1, 2, 0], 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const farPos = new THREE.InstancedBufferAttribute(new Float32Array(CAP.far * 4), 4).setUsage(THREE.DynamicDrawUsage), farData = new THREE.InstancedBufferAttribute(new Float32Array(CAP.far * 4), 4).setUsage(THREE.DynamicDrawUsage); quad.setAttribute('aPos', farPos); quad.setAttribute('aData', farData); quad.instanceCount = 0;
  const farMat = patch(new THREE.MeshLambertMaterial({ alphaTest: 0.5 }), 'zd-far', {
    uniforms: { tFA: { value: assets.farA }, tFN: { value: assets.farN }, uFar0: bands[0], uFar1: bands[1], uFar2: bands[2], uFar3: bands[3] },
    vPars: `${V_WORLD} attribute vec4 aPos,aData; uniform vec4 uFar0,uFar1,uFar2,uFar3; varying float vIn,vOut; varying vec2 vU; varying vec3 vTint; varying float vRot; varying float vH;`,
    vMain: `float sp=floor(aData.x);vec2 px=position.xy,pu=uv;
// The empty corners of the picture are left out: a pine is a wedge, a bush fills only the lower part.
vec3 cut=sp<.5?vec3(.82,.26,1.):sp<1.5?vec3(.96,.96,1.):sp<2.5?vec3(.92,.92,1.):vec3(.97,.97,.76);float cw=mix(cut.x,cut.y,uv.y);px=vec2(position.x*cw,position.y*cut.z);pu=vec2(.5+(uv.x-.5)*cw,uv.y*cut.z);
float hs=sp<.5?${HALF[0]}:sp<1.5?${HALF[1]}:sp<2.5?${HALF[2]}:${HALF[3]};vec3 c0=(modelMatrix*vec4(aPos.xyz,1.)).xyz;vec3 to=cameraPosition-c0;to.y=0.;to=normalize(to);vec3 rt=vec3(to.z,0.,-to.x);
      float an=atan(to.x,to.z)-aData.y;float view=mod(floor(an/6.2831853*8.+.5),8.);vRot=aData.y;vU=vec2((view+pu.x*.98+.01)/8.,1.-(sp+1.-(pu.y*.985+.0075))/4.);vH=pu.y;
      transformed=aPos.xyz+rt*px.x*hs*aPos.w+vec3(0.,px.y*hs*aPos.w,0.);vTint=vec3(aData.z,aData.w,aData.z*.9);vec4 bn=sp<.5?uFar0:sp<1.5?uFar1:sp<2.5?uFar2:uFar3;vec2 fb=bn.w>0.?bn.zw:bn.xy;float ld=distance(cameraPosition.xz,c0.xz);vIn=clamp((ld-fb.x)/(fb.y-fb.x),0.,1.);vOut=sp>2.5?smoothstep(215.,258.,ld):0.;`,
    vPost: 'vWp=(modelMatrix*vec4(transformed,1.)).xyz;', fPars: `${HEADLIGHTS}${MELTED} varying vec2 vU; varying vec3 vTint; varying float vRot,vH; uniform sampler2D tFA,tFN;`,
    fMap: SHARE + 'vec4 fa=texture2D(tFA,vU);float dd=distance(cameraPosition,vWp);diffuseColor.rgb=mix(vec3(dot(fa.rgb,vec3(.33))),fa.rgb,.80)*vTint*vec3(.70,.66,.62);diffuseColor.a=fa.a*mix(1.,1.75,smoothstep(150.,900.,dd));float vOcc=mix(.55,1.,vH);',
    fNormal: 'vec3 fn=texture2D(tFN,vU).xyz*2.-1.;float cr=cos(vRot),sr=sin(vRot);fn=vec3(fn.x*cr+fn.z*sr,fn.y,fn.z*cr-fn.x*sr);normal=normalize((viewMatrix*vec4(normalize(fn+vec3(0.,.25,0.)),0.)).xyz);', fLight: leafLight('.05'),
  });
  const far = new THREE.Mesh(quad, farMat); far.frustumCulled = false; far.name = 'far-trees'; far.receiveShadow = false; group.add(far);

  // --- Grass ---------------------------------------------------------------------------
  const blade = new THREE.InstancedBufferGeometry(); { const p = [], n = [], ix = [], r = mulberry32(5);
    for (let b = 0; b < BLADES; b++) { const a = r() * 6.283, d = r() * 0.17, x = Math.cos(a) * d, z = Math.sin(a) * d, t = r() * 6.283, w = 0.013 + r() * 0.012, h = 0.6 + r() * 0.5, lx = Math.cos(t) * 0.34 * h, lz = Math.sin(t) * 0.34 * h, sx = -Math.sin(t) * w, sz = Math.cos(t) * w, i = p.length / 3;
      p.push(x - sx, 0, z - sz, x + sx, 0, z + sz, x + lx * 0.32 - sx * 0.8, h * 0.55, z + lz * 0.32 - sz * 0.8, x + lx * 0.32 + sx * 0.8, h * 0.55, z + lz * 0.32 + sz * 0.8, x + lx, h, z + lz); for (let k = 0; k < 5; k++) n.push(Math.cos(t) * 0.35, 1, Math.sin(t) * 0.35); ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4); }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); blade.setIndex(ix); }
  const grassMat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'zd-grass', {
    uniforms: { uRange: { value: 70 } }, oneTap: true,
    vPars: `${V_WORLD} attribute vec4 aG,aH; varying vec3 vC; varying float vOcc; uniform float uTime,uRange,uGust,uClear; uniform vec3 uCarPos,uCarDir; uniform vec4 uCarSize; uniform vec2 uWind; uniform sampler2D uNoise;`,
    vMain: `vec3 bw=(modelMatrix*vec4(aG.xyz,1.)).xyz;float gd=distance(bw.xz,cameraPosition.xz);float keep=smoothstep(uRange,uRange*.45,gd+aH.w*uRange*.42)*smoothstep(uClear-7.,uClear,gd);vec3 cq=bw-uCarPos;float cl=dot(cq,uCarDir);keep*=max(smoothstep(uCarSize.w-.1,uCarSize.w+.25,length(cq-uCarDir*cl)),smoothstep(uCarSize.z+.05,uCarSize.z+.55,abs(cl)));float ca=cos(aG.w),sa=sin(aG.w);vec3 q=vec3(position.x*ca+position.z*sa,position.y,position.z*ca-position.x*sa);
      float gu=texture2D(uNoise,(bw.xz-uWind*uTime*7.)/84.).r;float bend=position.y*position.y;q*=vec3(aH.x)*keep;q.y*=aH.y;q.x+=bend*(.45+.55*uGust)*(gu*.62-.12+.07*sin(uTime*4.+bw.x*2.+bw.z))*aH.x*keep;q.z+=bend*(gu*.30)*aH.x*keep;transformed=aG.xyz+q;
      vec4 nn1=texture2D(uNoise,bw.xz/256.);float tip=clamp(position.y,0.,1.);vec3 green=mix(vec3(.040,.066,.016),vec3(.135,.180,.042),tip),straw=mix(vec3(.080,.066,.026),vec3(.36,.285,.115),tip);vC=mix(green,straw,aH.z)*(.80+.45*nn1.g);vOcc=mix(.35,1.,tip);`,
    vPost: 'vWp=(modelMatrix*vec4(transformed,1.)).xyz;', fPars: `${HEADLIGHTS} varying vec3 vC; varying float vOcc;`, fMap: 'diffuseColor.rgb=vC;', replace: [['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;']], fLight: leafLight('.10'),
  });
  const tiles = new Map(); let grassDensity = 1, treeReach = 1, setReach = 1, plain = false; const band = () => bands.forEach((b, i) => { const n = NEAR[i] * treeReach * (plain && CAP.mid[i] ? 1e-3 : 1), m = CAP.mid[i] ? MID[i] * treeReach : 0; b.value.set(n * START, n, m * START, m); }); band();
  const GR = GRASS_TILE / 4, GS = 1.3, GC = 22, gh = new Float32Array(2 * (GR + 1) * GC), gl = new Float32Array(gh.length), gp = new Float32Array(gh.length), cx = new Float32Array(GR + 1), sec = new Float32Array(GR + 1);
  function buildTile(ti) {
    const r = mulberry32(ti * 7477 + seed), z0 = ti * GRASS_TILE, ox = Math.round((road.at(road.sAtZ(z0), f), f.x)), A = [], B = [], want = Math.round(2700 * grassDensity), sHere = road.sAtZ(z0), snowy = regionsAt(sHere, {}).pass, farm = regionsAt(sHere, {}).fields > 0.4, homes = farm && terrain.fields.village(sHere + GRASS_TILE / 2, 12), built = terrain.sites.near(sHere).length > 0, stopHere = !!terrain.pad(sHere + 8);
    // Heights come from a coarse grid with the land mesh's own 4 m rows, so
    // tufts sit on the mesh and a tile costs a few hundred samples, not thousands.
    for (let k = 0; k < 2; k++) for (let row = 0; row <= GR; row++) { const z = z0 + row * 4; road.at(road.sAtZ(z), f); cx[row] = f.x; sec[row] = 1 / Math.cos(f.heading);
      for (let c = 0; c < GC; c++) { const j = (k * (GR + 1) + row) * GC + c; gh[j] = terrain.height(f.x + (k ? 1 : -1) * (HALF_WIDTH + c * GS) * sec[row], z, info); gl[j] = (info.spur ?? 99) < HALF_WIDTH + 1.2 ? 0 : info.lateral; gp[j] = info.pull; } }
    for (let i = 0; i < want; i++) {
      const v = r() * GR, row = Math.min(GR - 1, v | 0), tz = v - row, z = z0 + v * 4, k = r() < 0.5 ? 0 : 1, side = k ? -1 : 1, u = r(), d = 0.75 + (u * 0.55 + u * u * 0.45) * 26, cf = d / GS, c = Math.min(GC - 2, cf | 0), tx = cf - c, j = (k * (GR + 1) + row) * GC + c;
      const mix4 = q => lerp(lerp(q[j], q[j + 1], tx), lerp(q[j + GC], q[j + GC + 1], tx), tz), h = mix4(gh), a = Math.abs(mix4(gl)), pullAt = mix4(gp), x = lerp(cx[row], cx[row + 1], tz) + (k ? 1 : -1) * (HALF_WIDTH + d) * lerp(sec[row], sec[row + 1], tz);
      if (a < HALF_WIDTH + 0.65 || h < 3.4) continue; if (pullAt > 0.02 && side > 0 && a < HALF_WIDTH + 13.5 + r() * 2.5) continue;
      const lush = noise(x / 19 + 3, z / 19) * 0.5 + 0.5, edge = smoothstep(HALF_WIDTH + 0.5, HALF_WIDTH + 2.4, a); if (r() > 0.25 + 0.75 * edge * (0.45 + 0.75 * lush)) continue;
      if (Math.abs(gh[j + 1] - gh[j]) / GS > 0.85) continue; if (snowy && r() < snowy * smoothstep(96, 138, h)) continue;
      const dry = clamp(0.32 + (0.5 - lush) * 0.9 + (side > 0 ? 0.24 : 0) + (r() - 0.5) * 0.5, 0, 1), tall = r() > 0.93 ? 1.7 : 1;
      if (farm) { if (homes && a > 6.4 && r() < 0.8) continue; const p = a > 9.2 && !homes ? terrain.fields.plot(sHere + v * 4, side * a) : null; if (p && !['pasture', 'hay', 'poppies', 'orchard'].includes(p.crop) && !(side > 0 && terrain.bay(sHere) > 0.3)) continue; }
      if (built && terrain.sites.paved(sHere, x, z) > 0.05) continue; if (stopHere && side > 0 && terrain.bare(sHere, x, z)) continue;
      A.push(x - ox, h - 0.03, z - z0, r() * 6.283); B.push((0.26 + 0.42 * lush * edge + 0.10 * r()) * tall, tall > 1 ? 1.15 : 0.85 + 0.3 * r(), tall > 1 ? Math.max(dry, 0.75) : dry, r());
    }
    const g = new THREE.InstancedBufferGeometry(); g.index = blade.index; g.setAttribute('position', blade.attributes.position); g.setAttribute('normal', blade.attributes.normal); g.setAttribute('aG', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aH', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, road.at(road.sAtZ(z0), f).y, GRASS_TILE / 2), 42);
    const m = new THREE.Mesh(g, grassMat); m.receiveShadow = true; m.name = 'grass'; m.userData = { ox, z0, n: g.instanceCount }; m.position.set(ox - origin.x, 0, z0 - origin.z); group.add(m); tiles.set(ti, m);
  }

  // --- Per-frame -------------------------------------------------------------------------
  const m = new THREE.Matrix4(), STEP = 3.5, MARGIN = 5; let tick = 0, lastX = 1e9, lastZ = 1e9, lastYaw = 9, lastCone = 0;
  const shade = { x: 0, y: 0, z: 0, reach: 0, ax: 1, az: 0, ux: 0, uy: 1, uz: 0, dx: 0, dz: 0 };
  /** Where the shadow map looks: the middle of its square on the ground, half its width, and the direction of the light. */
  function setShade(x, y, z, reach, dir) { if (reach !== shade.reach) lastX = 1e9; const l = Math.hypot(dir.x, dir.z) || 1, drop = 1 / Math.max(dir.y, 0.25); shade.x = x; shade.y = y; shade.z = z; shade.reach = reach; shade.ax = dir.z / l; shade.az = -dir.x / l; shade.ux = -dir.y * dir.x / l; shade.uy = l; shade.uz = -dir.y * dir.z / l; shade.dx = -dir.x * drop; shade.dz = -dir.z * drop; }
  // The margins cover the crown and the few metres driven between two sortings.
  function casts(t) { const room = HALF[t.sp] * t.s * 1.1 + 6; const x = t.x - shade.x, y = t.y - shade.y, z = t.z - shade.z, up = x * shade.ux + y * shade.uy + z * shade.uz; return Math.abs(x * shade.ax + z * shade.az) < shade.reach + room && up < shade.reach + room && up > -shade.reach - room - HEIGHT[t.sp] * t.s * shade.uy; }
  function place(set, t) {
    if (set.n >= set.cap) return; const c = Math.cos(t.a), s = Math.sin(t.a), k = t.s;
    m.set(c * k, 0, s * k, t.x - origin.x, 0, k, 0, t.y, -s * k, 0, c * k, t.z - origin.z, 0, 0, 0, 1);
    if (t.lean) { m.elements[4] = t.lean * k; m.elements[6] = t.lean * k * 0.25; } // the prevailing wind blows in from the sea
    m.toArray(set.matrix.array, set.n * 16); set.tint.array[set.n * 3] = t.r; set.tint.array[set.n * 3 + 1] = t.g; set.tint.array[set.n * 3 + 2] = t.b; set.n++;
  }
  /** cx/cz: camera world position. fx/fz: view direction on the ground. cone: horizontal half-tan with turn margin. */
  function update(cx, cz, fx, fz, force = false, cone = 2.4) {
    const range = grassMat.uniforms?.uRange?.value ?? 70, t0 = Math.floor((cz - range) / GRASS_TILE), t1 = Math.floor((cz + range + 14) / GRASS_TILE); let built = 0;
    for (const [ti, t] of tiles) if (ti < t0 - 1 || ti > t1 + 1) { group.remove(t); t.geometry.dispose(); tiles.delete(ti); }
    for (let ti = Math.max(0, t0); ti <= t1; ti++) { if (!tiles.has(ti) && (built < 1 || force)) { buildTile(ti); built++; } const t = tiles.get(ti); if (t) { const d = Math.max(0, Math.abs(cz - (t.userData.z0 + 8)) - 8); t.geometry.instanceCount = Math.floor(t.userData.n * clamp(1.15 - d / range, 0.12, 1)); } }
    const fl = Math.hypot(fx, fz), vx = fl > 1e-4 ? fx / fl : 0, vz = fl > 1e-4 ? fz / fl : 1, yaw = Math.atan2(vx, vz); tick++;
    if (force) shade.reach = 0; // moved somewhere new: everything casts until the light has followed
    if (!force && Math.hypot(cx - lastX, cz - lastZ) < STEP && Math.abs(yaw - lastYaw) < 0.12 && Math.abs(cone - lastCone) < 0.18 && tick % 40) return;
    // In the woods the nearest trees hide the rest, so the detailed ones can end much sooner. Looking ahead avoids a spike at the edge.
    const woods = Math.max(regionsAt(road.sAtZ(cz), land).forest, regionsAt(road.sAtZ(cz + vz * 85), land).forest), want = setReach * (1 - 0.64 * woods); if (Math.abs(want - treeReach) > 0.002) { treeReach = want; band(); }
    lastX = cx; lastZ = cz; lastYaw = yaw; lastCone = cone; for (const s of sets) { s.n = s.casts = 0; s.shade.length = s.view.length = 0; } let nf = 0; const P = farPos.array, D = farData.array, flat = fl >= 0.6;
    // Nearest chunks first: what nearer trees cover need not be shaded behind them.
    const order = [...chunks].sort((a, b) => Math.abs(a[0] * CHUNK - cz) - Math.abs(b[0] * CHUNK - cz)).map(c => c[1]); for (const list of order) for (const t of list) {
      const dx = t.x - cx, dz = t.z - cz, d2 = dx * dx + dz * dz, ahead = dx * vx + dz * vz; if (flat && ahead < -45) continue;
      const near = NEAR[t.sp] * treeReach, mid = MID[t.sp] * treeReach;
      const middle = byKey[t.sp][1], last = middle ? mid : near; t.d = d2;
      const rad = HALF[t.sp] * t.s + 6.5, side = Math.abs(dx * vz - dz * vx), inView = !flat || (ahead > -rad && side < Math.max(0, ahead) * cone + rad);
      const inNear = !(plain && middle) && d2 < (near + MARGIN) ** 2;
      const inMid = !!middle && (plain || d2 > Math.max(0, near * START - MARGIN) ** 2) && d2 < (mid + MARGIN) ** 2;
      // Shadow casters go first in each buffer (and each tree casts from one level only), so the shadow pass draws nothing extra.
      if (inNear || inMid) {
        let sh = !shade.reach || casts(t);
        // Skip shadow casters whose trunk AND cast shadow tip both lie outside the view cone.
        if (sh && flat && !inView && shade.reach) {
          const h = Math.min(HEIGHT[t.sp] * t.s, 28), tx = dx + shade.dx * h, tz = dz + shade.dz * h, ta = tx * vx + tz * vz, ts = Math.abs(tx * vz - tz * vx);
          if (!(ta > -rad && ts < Math.max(0, ta) * cone + rad)) sh = false;
        }
        if (inNear) { if (sh && (!middle || d2 < near * near)) byKey[t.sp][0].shade.push(t); else if (inView) byKey[t.sp][0].view.push(t); }
        if (inMid) { if (sh && (plain || d2 >= near * near)) middle.shade.push(t); else if (inView) middle.view.push(t); }
      }
      if (d2 < Math.max(0, last * START - MARGIN) ** 2 || (t.sp === 3 && d2 > 260 * 260)) continue;
      if (nf < CAP.far && inView) { P[nf * 4] = t.x - origin.x; P[nf * 4 + 1] = t.y; P[nf * 4 + 2] = t.z - origin.z; P[nf * 4 + 3] = t.s; D[nf * 4] = t.sp; D[nf * 4 + 1] = t.a; D[nf * 4 + 2] = t.r; D[nf * 4 + 3] = t.g; nf++; }
    }
    // Shadow casters first, nearest first within each group, so the shadow pass stops cleanly at `s.casts`.
    for (const s of sets) { s.shade.sort((a, b) => a.d - b.d); for (const t of s.shade) place(s, t); s.casts = s.n; s.view.sort((a, b) => a.d - b.d); for (const t of s.view) place(s, t); for (const x of s.meshes) { x.count = s.shown(); x.visible = s.n > 0 && !plain; } s.one.count = s.shown(); s.one.visible = s.n > 0 && plain && (s.level === 'mid' || !CAP.mid[s.si]); if (s.n) { s.matrix.clearUpdateRanges(); s.matrix.addUpdateRange(0, s.n * 16); s.matrix.needsUpdate = true; s.tint.clearUpdateRanges(); s.tint.addUpdateRange(0, s.n * 3); s.tint.needsUpdate = true; } }
    quad.instanceCount = nf; if (nf) for (const a of [farPos, farData]) { a.clearUpdateRanges(); a.addUpdateRange(0, nf * 4); a.needsUpdate = true; } stats.far = nf; stats.near = sets.filter(s => s.level === 'near').reduce((a, s) => a + s.n, 0); stats.mid = sets.filter(s => s.level === 'mid').reduce((a, s) => a + s.n, 0);
  }
  const byKey = SPECIES.map((_, i) => [sets.find(s => s.si === i && s.level === 'near'), sets.find(s => s.si === i && s.level === 'mid')]), stats = {};
  /** Trunks near a point, for collisions. */
  function trunks(x, z, reach, out) { const ci = Math.floor(z / CHUNK); for (let c = ci - 1; c <= ci + 1; c++) for (const t of chunks.get(c) ?? []) if (t.sp !== 3 && Math.abs(t.x - x) < reach && Math.abs(t.z - z) < reach) out.push({ x: t.x, z: t.z, r: 0.30 * t.s }); return out; }
  function rebase() { for (const t of tiles.values()) t.position.set(t.userData.ox - origin.x, 0, t.userData.z0 - origin.z); lastX = 1e9; }
  function setQuality({ grass, trees = 1, lite = false }) { grassDensity = grass; plain = lite; for (const s of sets) if (s.level === 'near' && CAP.mid[s.si]) s.meshes[1].castShadow = !lite; setReach = treeReach = trees; lastX = 1e9; band(); for (const t of tiles.values()) { group.remove(t); t.geometry.dispose(); } tiles.clear(); }
  /** Trees and grass gone, materials kept. */
  function clear() { chunks.clear(); for (const t of tiles.values()) { group.remove(t); t.geometry.dispose(); } tiles.clear(); }
  function dispose() { for (const t of tiles.values()) t.geometry.dispose(); Object.values(source).forEach(g => g.dispose()); quad.dispose(); blade.dispose(); farMat.dispose(); grassMat.dispose(); whole.dispose(); wholeShade.dispose(); sets.forEach(s => s.one.geometry.dispose()); SPECIES.forEach(s => { mats.leaf[s].dispose(); mats.bark[s].dispose(); mats.shade[s].dispose(); }); }
  void U; void HEIGHT; void hash2;
  return { group, shadowSorts: [{ material: whole, shade: wholeShade, sort: 'many' }, ...SPECIES.map(s => ({ material: mats.leaf[s], shade: mats.shade[s], sort: 'many' }))], clear, trunks, setShade, forest, plant, uproot: ci => chunks.delete(ci), update, rebase, setQuality, stats, dispose };
}
