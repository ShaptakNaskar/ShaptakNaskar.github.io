// Draws traffic: one instanced mesh per model and level of detail, plus soft
// shadows, lamp glows, and the pools of light the nearest cars throw.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { COMMON, MELT, SAFE_STEP, U, origin, patch } from './shared.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD } from './ground.js';
import { MODELS } from '../sim/traffic.js';
import { straighten } from './wheelFix.js';
import { smoothstep } from '../sim/noise.js';
import { stack } from './stack.js';
import { compact, unpack } from './thin.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}zendrive/`, CAP = 10, FAR = 62, MELTS = 12;
// Paints people actually buy, plus a few brave ones. Trucks and vans stay sober.
const PAINT = ['#d9d7d0', '#d9d7d0', '#8d9396', '#8d9396', '#24272a', '#24272a', '#6d1a17', '#1e3a57', '#2b5a68', '#a8471c', '#c49a2c', '#39503a', '#5b2433', '#b9c6c4'], WORK = ['#e4e2da', '#e4e2da', '#c9ccc9', '#2f5573', '#7a8f86'];

export async function createTrafficModel(renderer) {
  const group = new THREE.Group(); group.name = 'traffic'; const loader = new GLTFLoader().setPath(BASE).setMeshoptDecoder(MeshoptDecoder), textures = new THREE.TextureLoader().setPath(BASE), types = Object.keys(MODELS);
  const [gltf, ...maps] = await Promise.all([loader.loadAsync('traffic.glb'), ...types.map(async t => { const x = await textures.loadAsync(`traffic_${t}.webp`); x.flipY = false; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; })]); gltf.scene.updateMatrixWorld(true);
  const source = {}; gltf.scene.traverse(o => { if (!o.isMesh) return; const g = new THREE.BufferGeometry(); for (const [from, to, n] of [['position', 'position', 3], ['normal', 'normal', 3], ['uv', 'uv', 2], ['uv1', 'aHub', 2], ['color', 'aKind', 3]]) { const a = o.geometry.attributes[from], arr = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) arr[i * n + c] = a.getComponent(i, c); g.setAttribute(to, new THREE.BufferAttribute(arr, n)); } g.setIndex(o.geometry.index); const rigid = o.matrixWorld.clone(); g.attributes.position.applyMatrix4(rigid); g.attributes.normal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(rigid)); source[/_[01]$/.test(o.name) ? o.name : o.parent.name] = g; });
  for (const type of types) { const found = {}; for (const l of [0, 1]) { const a = source[`${type}_${l}`].attributes; straighten(a.position, a.normal, a.aHub, found); } }
  // Measure each model's actual headlight and taillight centres from its lamp vertices (aKind.r ≈ 0.5 / 0.75)
  // so glows sit on the real lenses instead of floating above/behind compact cars like the Mini.
  const lampPos = {};
  for (const type of types) {
    const g = source[`${type}_0`], p = g.attributes.position, a = g.attributes.aKind, [len, half] = MODELS[type];
    const buckets = [[], [], [], []]; // head L, head R, tail L, tail R
    for (let i = 0; i < p.count; i++) {
      const r = a.getX(i), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(r - 0.5) < 0.12) buckets[x < 0 ? 1 : 0].push([x, y, z]);
      else if (Math.abs(r - 0.75) < 0.12) buckets[x < 0 ? 3 : 2].push([x, y, z]);
    }
    const avg = (pts, fb) => pts.length ? pts.reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]], [0, 0, 0]).map(v => v / pts.length) : fb;
    const h = type === 'boxtruck' ? 0.85 : 0.66;
    lampPos[type] = { head: [avg(buckets[0], [half * 0.66, h, len * 0.48]), avg(buckets[1], [-half * 0.66, h, len * 0.48])], tail: [avg(buckets[2], [half * 0.66, h, -len * 0.48]), avg(buckets[3], [-half * 0.66, h, -len * 0.48])] };
  }
  // One material for all kinds: their pictures are the layers of one texture.
  const pictures = stack(renderer, maps, 640, { anisotropy: 4 }); maps.forEach(m => m.dispose()); const material = patch(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), 'zd-traffic', { uniforms: { tCars: { value: pictures.texture } },
      vPars: `${V_WORLD} attribute vec2 aHub; attribute vec3 aKind; attribute vec4 aPaint,aState; attribute float aLevel,aLayer; varying vec3 vPic; varying float vShare; varying vec3 vKind; varying vec4 vPaint,vState;`,
      vNormal: 'if(aHub.x>0.){float sa=sin(aPaint.w),ca=cos(aPaint.w);objectNormal.yz=mat2(ca,sa,-sa,ca)*objectNormal.yz;}', vMain: 'if(aHub.x>0.){float sa=sin(aPaint.w),ca=cos(aPaint.w);transformed.yz=mat2(ca,sa,-sa,ca)*(transformed.yz-aHub)+aHub;}vPic=vec3(uv,aLayer);vKind=aKind;vPaint=aPaint;vState=aState;float ld=distance(cameraPosition.xz,(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz),lk=clamp((ld-50.)/12.,0.,1.);vShare=aLevel>.5?lk:lk-2.;', vPost: 'vWp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;',
      fPars: `precision highp sampler2DArray; uniform sampler2DArray tCars; varying vec3 vPic; ${HEADLIGHTS}${MELT} varying float vShare; varying vec3 vKind; varying vec4 vPaint,vState; float gGlass,gPaint; vec3 gLamp;`,
      fMap: 'vec4 tx=texture(tCars,vPic);diffuseColor.rgb*=tx.rgb;float zg=zdGrain(gl_FragCoord.xy);if(vShare>=0.?zg>=vShare:zg<vShare+2.)discard;gGlass=1.-step(.12,abs(vKind.r-.25));gPaint=tx.a*step(.5,vKind.g)*(1.-gGlass);diffuseColor.rgb=mix(diffuseColor.rgb,vPaint.rgb,gPaint);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.007,.008),gGlass);diffuseColor.a=1.;float fr=1.-step(.12,abs(vKind.r-.5)),bk=1.-step(.12,abs(vKind.r-.75));float grime=texture2D(uNoise,vWp.xz/9.+vWp.y*.2).r;diffuseColor.rgb*=mix(1.,.72+.42*grime,(1.-gGlass)*smoothstep(.9,.2,vWp.y-uCarPos.y));gLamp=vec3(1.,.90,.72)*fr*(.04+vState.x*4.5)+vec3(1.,.05,.025)*bk*(.03+vState.x*.7+vState.y*3.2)+vec3(1.,.45,.05)*(fr+bk)*vState.z*2.4;',
      fRough: 'roughnessFactor=mix(mix(.62,.24,gPaint),.05,gGlass);roughnessFactor=mix(roughnessFactor,.16,uWet*gPaint*.7);', fEmissive: 'totalEmissiveRadiance+=gLamp;', fLight: APPLY_LIGHTS, fEnd: 'gl_FragColor.a=vState.w;' });
  const sets = {}; types.forEach((type, ti) => {
    const paint = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), stateA = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); sets[type] = { levels: [0, 1].map(l => { const g = source[`${type}_${l}`], p = l ? paint.clone() : paint, s = l ? stateA.clone() : stateA; g.setAttribute('aLevel', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(l), 1)); g.setAttribute('aLayer', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(ti), 1)); g.setAttribute('aPaint', p.setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aState', s.setUsage(THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(g, material, CAP); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.name = `traffic-${type}-${l}`; m.onBeforeShadow = () => { m.userData.all = m.count; if (!m.userData.casts) m.count = 0; }; m.onAfterShadow = () => { m.count = m.userData.all; }; group.add(m); return m; }) }; });
  // Lite: fewer corners (thin.js). They are drawn from far more often than from near.
  const every = types.flatMap(t => sets[t].levels), light = await fetch(`${BASE}lod/traffic.bin`).then(r => (r.ok ? r.arrayBuffer() : null)).then(b => b && unpack(b)).catch(() => null), fits = light?.length === every.length && every.every((m, i) => light[i].corners === m.geometry.attributes.position.count);
  const shapes = every.map(m => ({ full: m.geometry, light: null })); function setLite(on) { if (!fits) return; every.forEach((m, i) => { const s = shapes[i]; if (on) s.light ??= compact(s.full, light[i].index); m.geometry = on ? s.light : s.full; }); }
  const keep = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...keep, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: U, vertexShader: 'varying vec2 vQ;void main(){vQ=position.xz;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: `${SAFE_STEP}varying vec2 vQ;void main(){vec2 q=max(abs(vQ)-vec2(.62,.80),0.)/vec2(.38,.20);float d=1.-min(length(q),1.);gl_FragColor=vec4(0.,0.,0.,.80*d*d*(3.-2.*d));}` }), 40); blob.count = 0; blob.frustumCulled = false; blob.renderOrder = 5; group.add(blob);
  const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); const gAt = new THREE.InstancedBufferAttribute(new Float32Array(160 * 4), 4).setUsage(THREE.DynamicDrawUsage), gCol = new THREE.InstancedBufferAttribute(new Float32Array(160 * 3), 3).setUsage(THREE.DynamicDrawUsage); q.setAttribute('aAt', gAt); q.setAttribute('aCol', gCol); q.instanceCount = 0;
  const glow = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...keep, blendDst: THREE.OneFactor, uniforms: U, vertexShader: 'attribute vec4 aAt;attribute vec3 aCol;varying vec2 vQ;varying vec3 vC;void main(){vQ=position.xy;vC=aCol;vec4 c=viewMatrix*vec4(aAt.xyz,1.);float d=max(-c.z,.15),s=max(.1,(d-.12)/d);c.xyz*=s;c.xy+=position.xy*aAt.w*s*(1.+d*.011);gl_Position=projectionMatrix*c;}', fragmentShader: `${COMMON}varying vec2 vQ;varying vec3 vC;void main(){float d=dot(vQ,vQ);if(d>1.)discard;float a=exp(-d*7.)*(1.-d)+exp(-d*60.)*1.6;gl_FragColor=vec4(vC*a,1.);}` })); glow.frustumCulled = false; glow.renderOrder = 975; group.add(glow);
  const m4 = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3(), tint = new THREE.Color(), dir = new THREE.Vector3(), to = new THREE.Vector3();

  /** sun: the camera of the shadow map. A kind of car is only sent there while one of them stands in its light. */
  function update(cars, camera, lamps, uniforms, time, sun) {
    for (const s of Object.values(sets)) for (const l of s.levels) { l.count = 0; l.userData.casts = false; } let n = 0, k = 0; const lampAt = uniforms.uLampAt.value, lampTo = uniforms.uLampTo.value, near = [];
    for (const c of cars) {
      const x = c.x - origin.x, z = c.z - origin.z, d = Math.hypot(x - camera.position.x, z - camera.position.z), set = sets[c.type]; pos.set(x, c.y, z); quat.setFromEuler(e.set(c.pitch, c.yaw, c.roll)); m4.compose(pos, quat, one);
      const list = c.type === 'boxtruck' || c.type === 'panelvan' ? WORK : PAINT; tint.set(list[Math.floor(c.tint * list.length)]); const blink = c.hazard > 0.05 && (time * 1.5) % 1 < 0.5 ? 1 : 0; for (const [l, mesh] of set.levels.entries()) { if (l ? d < FAR - MELTS : d > FAR) continue; if (mesh.count >= CAP) continue; const i = mesh.count++; mesh.setMatrixAt(i, m4); if (d < 70) mesh.userData.casts = true; else if (!mesh.userData.casts) { to.copy(pos).applyMatrix4(sun.matrixWorldInverse); mesh.userData.casts = Math.abs(to.x) < sun.right + 12 && Math.abs(to.y) < sun.top + 12; } mesh.geometry.attributes.aPaint.setXYZW(i, tint.r, tint.g, tint.b, c.spin); mesh.geometry.attributes.aState.setXYZW(i, lamps, c.braking, blink, c.dir > 0 ? 0.25 : 1); mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.aPaint.needsUpdate = mesh.geometry.attributes.aState.needsUpdate = true; }
      if (n < 40 && d < 180) blob.setMatrixAt(n++, m4.compose(to.set(x, c.y + 0.03, z), quat, size.set(c.half * 1.34, 1, c.length * 0.56)));
      dir.set(0, 0, 1).applyQuaternion(quat); const facing = to.set(camera.position.x - x, 0, camera.position.z - z).normalize().dot(dir), lp = lampPos[c.type];
      if (k < 156) {
        if (facing > 0.05 && lamps > 0.02) { const b = lamps * smoothstep(0.05, 0.6, facing) * 1.5; for (const p of lp.head) { to.set(p[0], p[1], p[2]).applyQuaternion(quat).add(pos); gAt.setXYZW(k, to.x, to.y, to.z, 0.38); gCol.setXYZ(k++, b, b * 0.88, b * 0.68); } }
        else if (facing < -0.05 && (lamps > 0.02 || c.braking > 0.1)) { const b = (lamps * 0.28 + c.braking * 0.8) * smoothstep(-0.05, -0.5, facing); for (const p of lp.tail) { to.set(p[0], p[1], p[2]).applyQuaternion(quat).add(pos); gAt.setXYZW(k, to.x, to.y, to.z, 0.24); gCol.setXYZ(k++, b, b * 0.06, b * 0.03); } }
      }
      near.push([d, x + dir.x * c.length * 0.5, c.y + 0.65, z + dir.z * c.length * 0.5, dir.x, dir.y - 0.03, dir.z, c.braking]);
    }
    blob.count = n; blob.instanceMatrix.needsUpdate = true; q.instanceCount = k; gAt.needsUpdate = gCol.needsUpdate = true; near.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 4; i++) { const v = near[i]; if (v && v[0] < 150) { lampAt[i].set(v[1], v[2], v[3], 1); lampTo[i].set(v[4], v[5], v[6], 0.25 + v[7] * 0.9); } else lampAt[i].w = 0; } uniforms.uLampOn.value = lamps;
  }
  return { group, update, setLite, dispose() { setLite(false); shapes.forEach(s => s.light?.dispose()); material.dispose(); pictures.dispose(); for (const s of Object.values(sets)) { s.levels.forEach(l => { l.geometry.dispose(); l.dispose(); }); } blob.geometry.dispose(); blob.material.dispose(); blob.dispose(); q.dispose(); glow.material.dispose(); } };
}
