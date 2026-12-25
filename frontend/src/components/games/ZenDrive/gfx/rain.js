// Rain as streaks: each drop is drawn along its motion relative to the camera,
// so it falls straight at a standstill and comes at the windscreen at speed.
import * as THREE from 'three';
import { COMMON, SAFE_STEP, U } from './shared.js';

const DROPS = 6500, BOX = [34, 17, 34];
export function createRain() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(DROPS * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = 0;
  const uniforms = { ...U, uCam: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3(0, -9, 0) }, uNear: { value: 0.8 } };
  const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `${SAFE_STEP}attribute vec4 aSeed;uniform vec3 uCam,uFall,uRel;uniform float uNear;varying vec2 vQ;varying vec3 vW;varying float vA;
      void main(){vec3 box=vec3(${BOX.map(v => v.toFixed(1)).join()});vec3 p=mod(aSeed.xyz*box+uFall*(.85+.3*aSeed.w)-uCam,box)-box*.5;float d=length(p);vec3 along=uRel*(.017+.007*aSeed.w);vec3 mid=p+uCam;vec3 side=normalize(cross(along,p)+1e-5);float w=.0040+.0014*d*.35;
       vec3 pos=mid+along*(position.y-.5)+side*position.x*w;vQ=vec2(position.x,position.y);vW=pos;vA=smoothstep(uNear,uNear+1.6,d)*smoothstep(17.,9.,d);gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader: `${SAFE_STEP}${COMMON}varying vec2 vQ;varying vec3 vW;varying float vA;void main(){float a=(1.-vQ.x*vQ.x)*smoothstep(0.,.25,vQ.y)*smoothstep(1.,.6,vQ.y)*vA;vec3 q=vW-uCarPos;float z=dot(q,uCarDir);float cone=z>1.?smoothstep(.62,.95,z/length(q))*uHead/(1.+z*z*.03):0.;vec3 c=uAmbient*1.75+vec3(.6,.7,1.)*uFlash*mix(1.2,.2,uNight)+vec3(1.,.9,.75)*cone*.5;gl_FragColor=vec4(c,a*(.40-.16*uNight+min(cone*.4,.35)));}` });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 980; mesh.name = 'rain'; mesh.visible = false;
  const last = new THREE.Vector3(), vel = new THREE.Vector3(), inst = new THREE.Vector3(); let primed = false;
  return { mesh, cut() { primed = false; },
    update(dt, camera, amount, wind, near = 0.8) {
      uniforms.uNear.value = near;
      mesh.visible = amount > 0.01; if (primed && dt > 0) { inst.copy(camera.position).sub(last).divideScalar(dt); if (inst.lengthSq() < 160 * 160) vel.lerp(inst, 1 - Math.exp(-dt * 14)); } last.copy(camera.position); primed = true; if (!mesh.visible) return;
      const wx = wind * 1.6, wz = wind * 0.9, f = uniforms.uFall.value; f.x = (f.x + wx * dt) % 340; f.y = (f.y - 9.5 * dt) % 170; f.z = (f.z + wz * dt) % 340; uniforms.uCam.value.copy(camera.position); uniforms.uRel.value.set(wx - vel.x, -9.5 - vel.y, wz - vel.z); const l = uniforms.uRel.value.length(); if (l > 46) uniforms.uRel.value.multiplyScalar(46 / l); g.instanceCount = Math.floor(DROPS * Math.min(1, amount)); },
    dispose() { g.dispose(); material.dispose(); } };
}
