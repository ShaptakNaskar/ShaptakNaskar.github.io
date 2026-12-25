// Runs inside a browser: grows trees with ez-tree (MIT), builds two mesh LODs
// and an 8-view impostor atlas for each species. Driven by bake-trees.mjs.
import * as THREE from 'three';
import { Tree, TreePreset } from '@dgreenheck/ez-tree';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
const b64 = ab => { let s = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const wind = { x: -0.62, y: 0.55, z: 0.1 };
const SPECIES = [
  { name: 'pine', preset: 'Pine Medium', height: 15, lods: [
      o => { o.branch.children[0] = 62; o.leaves.count = 13; o.leaves.size = 2.5; o.leaves.billboard = 'double'; o.branch.sections[1] = 5; o.branch.segments[1] = 4; },
      o => { o.branch.children[0] = 40; o.leaves.count = 7; o.leaves.size = 4.1; o.leaves.billboard = 'single'; o.branch.sections[0] = 6; o.branch.segments[0] = 5; o.branch.sections[1] = 2; o.branch.segments[1] = 3; }] },
  { name: 'cypress', preset: 'Oak Medium', height: 9.5, mod: o => { o.seed = 4471; o.bark.type = 'pine'; o.leaves.type = 'pine'; o.branch.force.direction = wind; o.branch.force.strength = 0.022; o.leaves.start = 0.02; o.leaves.angle = 30; }, lods: [
      o => { o.leaves.count = 12; o.leaves.size = 4.6; for (const l of [0,1,2,3]) { o.branch.sections[l] = [8,5,4,3][l]; o.branch.segments[l] = [7,5,4,3][l]; } },
      o => { o.leaves.count = 6; o.leaves.size = 7.2; o.leaves.billboard = 'single'; for (const l of [0,1,2,3]) { o.branch.sections[l] = [5,3,2,2][l]; o.branch.segments[l] = [5,3,3,3][l]; } }] },
  { name: 'oak', preset: 'Oak Medium', height: 10, mod: o => { o.seed = 911; o.leaves.start = 0.02; }, lods: [
      o => { o.leaves.count = 11; o.leaves.size = 4.6; for (const l of [0,1,2,3]) { o.branch.sections[l] = [8,5,4,3][l]; o.branch.segments[l] = [7,5,4,3][l]; } },
      o => { o.leaves.count = 6; o.leaves.size = 7; o.leaves.billboard = 'single'; for (const l of [0,1,2,3]) { o.branch.sections[l] = [5,3,2,2][l]; o.branch.segments[l] = [5,3,3,3][l]; } }] },
  { name: 'bush', preset: 'Bush 1', height: 1.9, mod: o => { o.leaves.start = 0.02; }, lods: [
      o => { o.leaves.count = 6; o.leaves.size *= 2.2; o.leaves.billboard = 'single'; o.branch.children[0] = 5; for (const l of [0,1,2,3]) { o.branch.sections[l] = [3,2,2,2][l]; o.branch.segments[l] = 3; o.branch.children[l] = Math.min(o.branch.children[l] ?? 0, [6,4,3,0][l]); } }] },
];
window.bake = async () => {
  const out = {}, info = {};
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
  r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0, 0);
  const group = new THREE.Group(); const atlasA = document.createElement('canvas'), atlasN = document.createElement('canvas');
  atlasA.width = atlasN.width = 2048; atlasA.height = atlasN.height = 256 * SPECIES.length;
  const ca = atlasA.getContext('2d'), cn = atlasN.getContext('2d');
  for (const [si, s] of SPECIES.entries()) {
    const tex = {};
    for (const [li, lod] of s.lods.entries()) {
      const t = new Tree(); t.loadPreset(s.preset); const o = t.options; s.mod?.(o); lod(o); t.generate(); await new Promise(q => setTimeout(q, 700));
      const meshes = []; t.traverse(m => m.isMesh && m.geometry.attributes.position?.count && meshes.push(m));
      const box = new THREE.Box3().setFromObject(t), k = s.height / box.max.y; let tris = 0;
      const c = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) * 0.5, (box.min.z + box.max.z) / 2), ext = Math.max(box.max.x - c.x, box.max.z - c.z, 1);
      for (const [mi, m] of meshes.entries()) {
        const leaf = !!(m.material.alphaTest > 0 || m === t.leavesMesh), g = m.geometry.clone(), p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3);
        for (const a of Object.keys(g.attributes)) if (!['position','normal','uv'].includes(a)) g.deleteAttribute(a);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rad = Math.hypot(x - c.x, z - c.z) / ext, h = y / box.max.y;
          if (leaf) { // Round the canopy's shading normals: cards light as one volume.
            const v = new THREE.Vector3((x - c.x) / ext, (y - c.y * 0.75) / (box.max.y * 0.6), (z - c.z) / ext).normalize().multiplyScalar(1.6).add(new THREE.Vector3(n.getX(i), Math.abs(n.getY(i)), n.getZ(i)).multiplyScalar(0.5)).normalize(); n.setXYZ(i, v.x, v.y, v.z);
          }
          col[i * 3] = leaf ? Math.min(1, 0.32 + 0.6 * rad + 0.3 * h) : 0.55 + 0.35 * h * rad; col[i * 3 + 1] = Math.min(1, h * h * 0.6 + rad * 0.5) * (leaf ? 1 : 0.7); col[i * 3 + 2] = leaf ? 1 : 0;
          p.setXYZ(i, x * k, y * k, z * k);
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); tris += (g.index?.count ?? p.count) / 3;
        const e = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: leaf ? 'leaf' : 'bark' })); e.name = `${s.name}_${li}_${leaf ? 'leaf' : 'bark'}`; group.add(e);
        tex[leaf ? 'leaf' : 'bark'] = m.material.map;
      }
      info[`${s.name}_${li}`] = tris;
      if (li === 0) {
        const sc = new THREE.Scene(), R = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z) * k, H = s.height, half = Math.max(R, H / 2) * 1.03;
        info[s.name] = { half, height: H };
        const cam = new THREE.OrthographicCamera(-half, half, half * 2 - H * 0.015, -H * 0.015, -100, 100); r.setSize(1024, 1024);
        const kids = group.children.filter(e => e.name.startsWith(s.name + '_0'));
        for (let pass = 0; pass < 2; pass++) for (let v = 0; v < 8; v++) {
          sc.clear(); const a = v / 8 * Math.PI * 2;
          for (const e of kids) { const isLeaf = e.name.endsWith('leaf');
            const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { m: { value: tex[isLeaf ? 'leaf' : 'bark'] } }, vertexShader: 'attribute vec3 color;varying vec2 u;varying vec3 n,c;void main(){u=uv;n=normal;c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
              fragmentShader: `uniform sampler2D m;varying vec2 u;varying vec3 n,c;void main(){vec4 t=texture2D(m,u);if(${isLeaf ? 't.a<.35' : 'false'})discard;gl_FragColor=${pass ? 'vec4(normalize(n)*.5+.5,1.)' : 'vec4(t.rgb,1.)*vec4(vec3(c.r),1.)'};${pass ? '' : '\n#include <colorspace_fragment>\n'}}` });
            sc.add(new THREE.Mesh(e.geometry, mat)); }
          cam.position.set(Math.sin(a), 0, Math.cos(a)); cam.lookAt(0, 0, 0); r.render(sc, cam);
          const cx = pass ? cn : ca; cx.imageSmoothingQuality = 'high'; cx.drawImage(r.domElement, 0, 0, 1024, 1024, v * 256, si * 256, 256, 256);
        }
      }
    }
    for (const kind of ['leaf', 'bark']) { const im = tex[kind].image, cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d'); x.drawImage(im, 0, 0, 512, 512); out[`${s.name}_${kind}.png`] = cv.toDataURL('image/png').split(',')[1]; }
  }
  out['impostor_a.png'] = atlasA.toDataURL('image/png').split(',')[1]; out['impostor_n.png'] = atlasN.toDataURL('image/png').split(',')[1];
  out['trees.glb'] = b64(await new GLTFExporter().parseAsync(group, { binary: true }));
  return { out, info };
};
