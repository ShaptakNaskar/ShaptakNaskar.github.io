// The inside of a tunnel: one long mesh that follows a stretch of road, with its own floor, walls and lamps, all drawn from
// the distance along the road. Past `SHAFT.sight` metres the lamplight in the air is all there is to see, so the endless
// shaft and a real tunnel look the same from the middle of its straight, and one can stand in for the other.
import * as THREE from 'three';
import { COMMON, SAFE_STEP, U, origin } from './shared.js';
import { HEADLIGHTS } from './ground.js';
import { HALF_WIDTH } from '../sim/road.js';
import { FORK } from '../sim/regions.js';
import { SHAFT } from '../sim/tunnel.js';

const W = SHAFT.half, TOP = SHAFT.high, SPRING = 3.3, STEP = 4;
/** The wall seen along the road, from the left kerb over the crown to the right: [across, up, part]. Part 0 is the floor. */
const RING = [[-W, 0.16, 1], [-W, SPRING, 1], ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 - (i + 1) / 10); return [Math.cos(a) * W, SPRING + Math.sin(a) * (TOP - SPRING), 1]; }), [W, SPRING, 1], [W, 0.16, 1]];
export const MOUTH = RING.map(([x, y]) => [x, y]);

function build(road, s0, s1, ox, oz, caps) {
  const n = Math.max(1, Math.round((s1 - s0) / STEP)), pos = [], nor = [], at = [], idx = [], f = {}, line = [...RING, [HALF_WIDTH + 0.15, 0.16, 0], [HALF_WIDTH + 0.1, 0, 0], [-HALF_WIDTH - 0.1, 0, 0], [-HALF_WIDTH - 0.15, 0.16, 0], [-W, 0.16, 0]], R = line.length;
  for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; road.at(s, f); const c = Math.cos(f.heading), sn = Math.sin(f.heading);
    line.forEach(([a, y, part], k) => { pos.push(f.x + c * a - ox, f.y + y, f.z - sn * a - oz); const p = line[Math.max(0, k - 1)], q = line[Math.min(R - 1, k + 1)], tx = q[0] - p[0], ty = q[1] - p[1], l = Math.hypot(tx, ty) || 1, nx = ty / l, ny = -tx / l; nor.push(c * nx, part ? ny : Math.max(ny, 0.02), -sn * nx); at.push(-a, s, y, part); if (i < n && k < R - 1) { const u = i * R + k, v = u + R; idx.push(u, v, u + 1, u + 1, v, v + 1); } }); }
  for (const [s, i] of [[s0, 0], [s1, n]]) if (caps.includes(s)) { road.at(s, f); const m = pos.length / 3; pos.push(f.x - ox, f.y + 2.5, f.z - oz); nor.push(0, 0, i ? -1 : 1); at.push(0, s, 2.5, 1); for (let k = 0; k < R - 1; k++) idx.push(m, i * R + k, i * R + k + 1); } // closed where nobody can see that far
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at.map((v, i) => i % 4 === 1 ? v - s0 : v), 4)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
const material = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { ...U, uFrom: { value: 0 }, uDay: { value: 1 } },
  vertexShader: 'attribute vec4 aT;varying vec4 vT;varying vec3 vWp,vN;void main(){vT=aT;vN=normal;vec4 w=modelMatrix*vec4(position,1.);vWp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `${SAFE_STEP}${COMMON}${HEADLIGHTS} varying vec4 vT;varying vec3 vN;uniform float uFrom,uDay;
  void main(){float s=mod(vT.y+uFrom,768.),d=vT.x,y=vT.z,dist=distance(cameraPosition,vWp);vec3 n=normalize(vN);if(dot(n,cameraPosition-vWp)<0.)n=-n;
   vec4 n1=texture2D(uNoise,vec2(d/6.+.3,s/48.)),n2=texture2D(uNoise,vec2(y*.31+d*.07,s/16.)),n3=texture2D(uNoise,vec2(d/3.,s/3.));vec3 c;float glow=0.,rough=1.;
   if(vT.w<.5){ // tarmac and kerb
    c=vec3(.052,.053,.056)*(.75+.5*n1.r)*(.85+.3*n3.g);float lane=abs(abs(d)-1.95);c*=1.-.22*exp(-lane*lane*7.);float fw=max(fwidth(d)*.7,.004);
    float dash=smoothstep(.0,.06,fract(s/12.)*12.)*smoothstep(4.06,4.,fract(s/12.)*12.);float paint=max(smoothstep(.06+fw,.06-fw,abs(abs(d)-4.18)),smoothstep(.055+fw,.055-fw,abs(d))*dash);c=mix(c,mix(vec3(.62,.62,.58),vec3(.66,.42,.07),step(abs(d),1.)),paint*.8);c=mix(c,vec3(.24,.235,.22)*(.8+.4*n3.r),step(${(HALF_WIDTH + 0.08).toFixed(2)},abs(d)));}
   else{ // cast concrete in 8 m rings, tiled up to the spring line, stained from above
    float ring=abs(fract(s/8.)-.5);c=vec3(.30,.285,.26)*(.72+.5*n1.g)*(1.-.35*smoothstep(.488,.497,ring));float tile=step(y,2.4);vec2 q=vec2(s/.8,y/.4);float grout=max(smoothstep(.46,.49,abs(fract(q.x)-.5)),smoothstep(.44,.48,abs(fract(q.y)-.5)))*smoothstep(34.,8.,dist);c=mix(c,vec3(.44,.43,.38)*(.86+.2*n3.b)*(1.-.35*grout),tile);
    c=mix(c,vec3(.50,.12,.05),smoothstep(.10,.08,abs(y-2.3)));c*=1.-.45*smoothstep(.45,.8,n2.r)*smoothstep(.6,4.2,y)-.35*smoothstep(1.1,.16,y);
    float row=smoothstep(.17,.14,abs(abs(d)-2.9));float on=smoothstep(.60,.57,abs(fract(s/16.)-.5)*16./2.);glow=row*on*step(4.,y);}
   // Two rows of sodium lamps, one every sixteen metres.
   float p=(fract(s/16.)-.5)*16.,h=max(4.9-y,.25);float lit=0.;for(int i=-1;i<=1;i++){float q=p-float(i)*16.;for(int k=0;k<2;k++){vec3 L=vec3((k==0?2.9:-2.9)-d,h,-q);float r=dot(L,L);lit+=L.y*inversesqrt(r)/(r*.16+1.3);}}
   float pow_=mix(.62,1.25,uDay);vec3 sod=vec3(1.,.56,.20);vec3 col=c*sod*(lit*1.9+.16)*pow_+c*carLight(vWp,n)*.9;col+=vec3(1.,.66,.28)*glow*mix(5.,7.,uDay);
   vec3 air=sod*.052*pow_;col=mix(col,air,smoothstep(26.,${(SHAFT.sight - 14).toFixed(1)},dist));gl_FragColor=vec4(col,1.);}`,
});

/** Shows one tunnel at a time. */
export function createTube(scene) {
  const mat = material(), group = new THREE.Group(); group.name = 'tunnel'; scene.add(group); let mesh = null, key = '', ox = 0, oz = 0, endless = null;
  function set(road, s0, s1, name, shift) { if (key === name) { mat.uniforms.uFrom.value = ((s0 + shift) % 768 + 768) % 768; return; } clear(); const f = road.at((s0 + s1) / 2, {}); ox = f.x; oz = f.z; mesh = new THREE.Mesh(build(road, s0, s1, ox, oz, name.startsWith('in') ? [s1] : name.startsWith('out') ? [s0] : [s0, s1]), mat); mesh.name = 'tube'; mesh.frustumCulled = false; mesh.castShadow = true; group.add(mesh); key = name; mat.uniforms.uFrom.value = ((s0 + shift) % 768 + 768) % 768; }
  function clear() { if (mesh) { group.remove(mesh); mesh.geometry.dispose(); mesh = null; } key = ''; endless = null; }
  const M = FORK.straight + FORK.half;
  return {
    group, clear, get shown() { return key; },
    /** The way in: from the portal to well past the middle of the straight. */
    entry(road, fork) { set(road, fork.s + FORK.portal, fork.s + M + SHAFT.sight + 12, `in${fork.n}`, 0); },
    /** The way out. `shift`: how far the pattern had run on in the shaft. */
    exit(road, fork, shift = 0) { set(road, fork.s + M - SHAFT.sight - 12, fork.s + FORK.exit, `out${fork.n}`, shift); },
    /** No end either way: a straight that keeps the car in its middle, moved on by whole lamps. */
    shaft(sh) { const s = sh.mid; set(sh.road, s - 320, s + 320, `shaft${sh.fork.n}`, 0); endless = sh; },
    update(z, night, inside) { group.visible = !!mesh; if (!mesh) return; let by = 0; if (endless) { by = Math.round((z - endless.z0) / 64) * 64; mat.uniforms.uFrom.value = ((endless.mid - 320 + by) % 768 + 768) % 768; } mesh.position.set(ox - origin.x, 0, oz + by - origin.z); mat.uniforms.uDay.value = 1 - night * 0.6; void inside; },
    dispose() { clear(); mat.dispose(); scene.remove(group); },
  };
}

/** The face of a tunnel, in the frame of the road: x across, y up, z into the hill. Behind it a lid over the gap in the land. */
export function portalFace(tint) {
  const s = new THREE.Shape([[-19, -1.5], [-16.5, 9.5], [-9, 13.2], [9, 13.2], [16.5, 9.5], [19, -1.5]].map(p => new THREE.Vector2(...p))), hole = new THREE.Path([[-W, -1.5], ...MOUTH, [W, -1.5]].map(p => new THREE.Vector2(...p))); s.holes.push(hole);
  const STONE = [0.30, 0.285, 0.26], RIM = [0.42, 0.40, 0.36], box = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c), out = [tint(new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }).translate(0, 0, -0.8), STONE), box(18.6, 0.7, 2.4, 0, 13.3, 0, RIM), box(20, 0.8, 9, 0, 7.1, 5, STONE)];
  for (const k of [-1, 1]) out.push(box(4.6, 1, 9, k * (HALF_WIDTH + 2.9), -0.56, -4.4, STONE), box(0.5, 1.1, 8, k * (W + 1.2), 0.5, -4.6, RIM), box(1.2, 8, 9, k * 9.4, 3.4, 5, STONE));
  for (let i = 0; i < MOUTH.length - 1; i++) { const [a, b] = [MOUTH[i], MOUTH[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = new THREE.BoxGeometry(l + 0.1, 0.55, 2.1).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2 * 1.045, (a[1] + b[1]) / 2 + (a[1] > 3 ? 0.22 : 0), -0.1); out.push(tint(g, RIM)); }
  return out;
}
