// Builds car.glb from the Khronos "Car Concept" sample (CC BY 4.0).
// Removes every trademarked logo, merges ~95 meshes into rigid groups, and
// simplifies. Usage: node build-car.mjs CarConcept.glb out.glb
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, simplifyPrimitive, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [src, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const mats = ['mech','glass','black','interior1','mat','hardware','trim','interior2','dash','plate','paint2','paint1','signal','brakelight','headlight','mirror','caliper','disc','tyreside','tyretread','rimface','rim',,,,,,,'interior1'];
const srcMats = doc.getRoot().listMaterials();
const DROP = /License|Emblem|^Engine$/;
const mul = (m, v, w) => [0,1,2].map(i => m[i]*v[0] + m[4+i]*v[1] + m[8+i]*v[2] + m[12+i]*w);
const buckets = new Map(); // group -> material -> {pos,nor,uv,uv1,idx}
const nodes = {};
function add(group, name, node, matrix, ratio, side) {
  const mesh = node.getMesh(); if (!mesh) return;
  for (const prim of mesh.listPrimitives()) {
    const mat = mats[srcMats.indexOf(prim.getMaterial())];
    let key = mat; if (/Hatch|Windshield$|Rearwindow|Window/.test(name) && mat === 'glass') key = 'glass';
    const g = buckets.get(group) ?? buckets.set(group, new Map()).get(group);
    const b = g.get(key) ?? g.set(key, { pos: [], nor: [], uv: [], uv1: [], idx: [] }).get(key);
    const A = s => prim.getAttribute(s), base = b.pos.length / 3, n = A('POSITION').getCount();
    for (let i = 0; i < n; i++) {
      b.pos.push(...mul(matrix, A('POSITION').getElement(i, []), 1));
      const q = mul(matrix, A('NORMAL').getElement(i, []), 0), l = Math.hypot(...q) || 1; b.nor.push(q[0]/l, q[1]/l, q[2]/l);
      b.uv.push(...(A('TEXCOORD_0')?.getElement(i, []) ?? [0, 0])); b.uv1.push(...(A('TEXCOORD_1')?.getElement(i, []) ?? [0, 0]));
    }
    let idx = Uint32Array.from(prim.getIndices().getArray());
    if (ratio < 1) {
      const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set(A('POSITION').getElement(i, []), i * 3);
      idx = MeshoptSimplifier.simplify(idx, pos, 3, Math.floor(idx.length * ratio / 3) * 3, ratio < 0.2 ? 0.05 : 0.004)[0];
    }
    for (const i of idx) b.idx.push(base + i);
  }
}
const walk = (n, f, up = []) => { f(n, up); n.listChildren().forEach(c => walk(c, f, [...up, n])); };
const root = doc.getRoot().listScenes()[0].listChildren()[0], R = root.getMatrix();
const rotOnly = m => { const r = m.slice(); r[12]=r[13]=r[14]=0; return r; };
const mm = (a, b) => { const o = []; for (let c=0;c<4;c++) for (let r=0;r<4;r++) o.push([0,1,2,3].reduce((s,k)=>s+a[k*4+r]*b[c*4+k],0)); return o; };
walk(root, (n, up) => {
  const name = n.getName(); if (DROP.test(name)) return;
  const wheel = [n, ...up].find(x => /^Wheel(Front|Rear)[LR]$/.test(x.getName()));
  if (wheel) {
    const w = wheel.getMatrix(), id = wheel.getName();
    nodes[id] = mul(R, [w[12], w[13], w[14]], 1);
    if (/BrakePad/.test(name)) { // calipers keep their mounted pose but lose the showroom steering angle
      const a = -Math.atan2(w[1], w[0]), c = Math.cos(a), s = Math.sin(a);
      add('caliper_' + id, name, n, mm(rotOnly(R), mm([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1], rotOnly(w))), 0.4);
    } else if (/Front/.test(id)) add(/L$/.test(id) ? 'wheel_L' : 'wheel_R', name, n, rotOnly(R), /Rim/.test(name) ? 0.42 : 1);
    return;
  }
  const steer = [n, ...up].find(x => x.getName() === 'InteriorSteeringCylinder');
  if (steer) { nodes.steer = steer.getWorldMatrix(); add('steer', name, n, [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1], 0.6); return; }
  add('body', name, n, n.getWorldMatrix(), /Wipers$/.test(name) ? 0.04 : /Seats|Door..0|Pedal|Cage|Pillar$|HoodInterior|Windshield$|Window|Rearwindow/.test(name) ? 0.45 : 1);
});
const o = new Document(), buf = o.createBuffer(), scene = o.createScene();
let tris = 0;
for (const [g, ms] of buckets) for (const [m, b] of ms) {
  const material = o.getRoot().listMaterials().find(x => x.getName() === m) ?? o.createMaterial(m);
  const acc = (a, t) => o.createAccessor().setType(t).setArray(new Float32Array(a)).setBuffer(buf);
  const p = o.createPrimitive().setMaterial(material).setAttribute('POSITION', acc(b.pos,'VEC3')).setAttribute('NORMAL', acc(b.nor,'VEC3'))
    .setAttribute('TEXCOORD_0', acc(b.uv,'VEC2')).setAttribute('TEXCOORD_1', acc(b.uv1,'VEC2'))
    .setIndices(o.createAccessor().setType('SCALAR').setArray(new Uint32Array(b.idx)).setBuffer(buf));
  tris += b.idx.length / 3; console.log(g, m, b.idx.length / 3);
  scene.addChild(o.createNode(`${g}__${m}`).setMesh(o.createMesh(`${g}__${m}`).addPrimitive(p)));
}
o.getRoot().setExtras({ mounts: nodes, credit: 'Car Concept, CC BY 4.0, Khronos/DGG after Unity Fan (CC0); logos removed, simplified' });
await o.transform(prune({ keepAttributes: true, keepLeaves: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 15, quantizeTexcoord: 14, quantizeNormal: 10 }));
await io.write(out, o); console.log('triangles', tris, JSON.stringify(nodes));
