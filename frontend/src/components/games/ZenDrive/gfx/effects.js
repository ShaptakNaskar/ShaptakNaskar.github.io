// Tyre smoke, dust and rubber on the road.
import * as THREE from 'three';
import { COMMON, SAFE_STEP, U, origin } from './shared.js';
import { CAR } from '../sim/car.js';
import { smoothstep } from '../sim/noise.js';

const PUFFS = 110, MARKS = 900;
export function createEffects({ groundAt }) {
  const group = new THREE.Group(); group.name = 'effects';
  // Smoke: soft billboards that swell, drift downwind and take the scene's light.
  const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage), look = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage); q.setAttribute('aAt', at); q.setAttribute('aLook', look);
  const keepAlpha = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthWrite: false };
  const smokeMat = new THREE.ShaderMaterial({ ...keepAlpha, uniforms: { ...U }, vertexShader: 'attribute vec4 aAt,aLook;varying vec2 vU;varying vec4 vL;varying vec3 vW;void main(){vU=position.xy;vL=aLook;vec4 c=viewMatrix*vec4(aAt.xyz,1.);float r=aLook.z*6.283,s=sin(r),k=cos(r);c.xy+=mat2(k,s,-s,k)*position.xy*aAt.w;vW=aAt.xyz+vec3(0.,position.y*aAt.w,0.);gl_Position=projectionMatrix*c;}',
    fragmentShader: `${SAFE_STEP}${COMMON}varying vec2 vU;varying vec4 vL;varying vec3 vW;void main(){float d=length(vU);float n=texture2D(uNoise,vU*.13+vL.z*7.3).r;float a=smoothstep(1.,.15,d+(n-.5)*.75)*smoothstep(1.,.62,d)*vL.x;if(a<.004)discard;vec3 base=mix(vec3(.62,.63,.65),vec3(.36,.27,.17),vL.y);vec3 lit=uAmbient*.62+uKeyColor*(.10+.10*max(vU.y,0.)+.05*max(uKeyDir.y,0.));lit+=vec3(1.,.05,.03)*uTail*.12;gl_FragColor=vec4(base*lit,a);}` });
  const smoke = new THREE.Mesh(q, smokeMat); smoke.frustumCulled = false; smoke.renderOrder = 965; group.add(smoke);
  const puffs = Array.from({ length: PUFFS }, () => ({ life: 1, span: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, grow: 0, dust: 0, seed: 0, alpha: 0 })); let nextPuff = 0, owed = 0;

  // Rubber: a ring buffer of road-hugging quads, two rear tyres.
  const pos = new THREE.BufferAttribute(new Float32Array(MARKS * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage), dark = new THREE.BufferAttribute(new Float32Array(MARKS * 4), 1).setUsage(THREE.DynamicDrawUsage), ix = new Uint32Array(MARKS * 6), mg = new THREE.BufferGeometry();
  for (let i = 0; i < MARKS; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); mg.setAttribute('position', pos); mg.setAttribute('aDark', dark); mg.setIndex(new THREE.BufferAttribute(ix, 1));
  const markMat = new THREE.ShaderMaterial({ ...keepAlpha, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute float aDark;varying float vD;void main(){vD=aDark;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying float vD;void main(){gl_FragColor=vec4(vec3(.004),vD);}' });
  const marks = new THREE.Mesh(mg, markMat); marks.frustumCulled = false; marks.renderOrder = 4; group.add(marks); let head = 0, ox = origin.x, oz = origin.z; const trail = [null, null];

  function update(dt, car) {
    const m = car.motion, s = Math.sin(m.yaw), c = Math.cos(m.yaw), off = car.surface.offroad || car.surface.gravel ? 1 : 0, heat = m.grounded ? smoothstep(1.02, 1.5, m.skid) * smoothstep(3, 9, m.speed + (m.throttle > 0.9 ? 4 : 0)) : 0, dust = off && m.grounded ? smoothstep(5, 22, m.speed) * 0.6 : 0;
    if (origin.x !== ox || origin.z !== oz) { const dx = ox - origin.x, dz = oz - origin.z; for (let i = 0; i < MARKS * 4; i++) { pos.array[i * 3] += dx; pos.array[i * 3 + 2] += dz; } for (const p of puffs) { p.x += dx; p.z += dz; } trail[0] = trail[1] = null; ox = origin.x; oz = origin.z; pos.clearUpdateRanges(); pos.needsUpdate = true; }
    const wheels = [1, -1].map(k => ({ x: m.x - s * CAR.rear + c * CAR.halfTrack * k - ox, z: m.z - c * CAR.rear - s * CAR.halfTrack * k - oz }));
    owed += dt * Math.max(heat * 46, dust * 30); let guard = 0;
    while (owed > 1 && guard++ < 8) { owed -= 1; const w = wheels[nextPuff % 2], p = puffs[nextPuff]; nextPuff = (nextPuff + 1) % PUFFS; const r = Math.random; Object.assign(p, { life: 0, span: 0.7 + r() * 0.7, x: w.x + (r() - 0.5) * 0.3, y: groundAt(w.x, w.z) + 0.18, z: w.z + (r() - 0.5) * 0.3, vx: m.vx * 0.16 + (r() - 0.5) * 1.1, vy: 0.5 + r() * 0.7, vz: m.vz * 0.16 + (r() - 0.5) * 1.1, size: 0.28, grow: off ? 2.0 : 1.7, dust: off, seed: r(), alpha: off ? 0.20 : 0.10 + 0.22 * heat }); }
    puffs.forEach((p, i) => { if (p.life < 1) { p.life = Math.min(1, p.life + dt / p.span); p.vx += (U.uWind.value.x * 1.6 - p.vx) * dt * 1.6; p.vz += (U.uWind.value.y * 1.6 - p.vz) * dt * 1.6; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } const a = p.life >= 1 ? 0 : p.alpha * Math.min(1, p.life * 9) * (1 - p.life) ** 1.3; at.setXYZW(i, p.x, p.y, p.z, a ? p.size + p.grow * Math.sqrt(p.life) : 0); look.setXYZW(i, a, p.dust, p.seed, 0); });
    at.needsUpdate = look.needsUpdate = true;
    const paint = off ? 0 : heat * 0.62; let wrote = false;
    wheels.forEach((w, i) => { const y = groundAt(w.x, w.z), last = trail[i]; if (paint < 0.05) { trail[i] = null; return; } if (!last) { trail[i] = { ...w, y, d: 0 }; return; } const dx = w.x - last.x, dz = w.z - last.z, l = Math.hypot(dx, dz); if (l < 0.35) return; if (l > 6) { trail[i] = null; return; }
      const nx = -dz / l * 0.125, nz = dx / l * 0.125, k = head * 4, P = pos.array, prev = last.edge ?? [last.x + nx, last.z + nz, last.x - nx, last.z - nz], edge = [w.x + nx, w.z + nz, w.x - nx, w.z - nz]; P.set([prev[0], last.y + 0.022, prev[1], prev[2], last.y + 0.022, prev[3], edge[0], y + 0.022, edge[1], edge[2], y + 0.022, edge[3]], k * 3); dark.array.set([last.d, last.d, paint, paint], k); head = (head + 1) % MARKS; for (let e = 0; e < 60; e++) { const j = ((head + e) % MARKS) * 4; for (let v = 0; v < 4; v++) dark.array[j + v] *= 0.94; } trail[i] = { ...w, y, d: paint, edge }; wrote = true; });
    if (wrote) { pos.needsUpdate = true; dark.needsUpdate = true; }
  }
  return { group, update, clear() { trail[0] = trail[1] = null; dark.array.fill(0); dark.needsUpdate = true; for (const p of puffs) p.life = 1; }, dispose() { q.dispose(); mg.dispose(); smokeMat.dispose(); markMat.dispose(); } };
}
