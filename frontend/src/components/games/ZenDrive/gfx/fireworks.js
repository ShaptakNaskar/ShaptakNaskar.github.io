// Fireworks over the pier. Shows begin and end when they like, no two alike. All shells live in one set of points whose
// flight is worked out on the graphics card; a second set is their reflection in the sea.
import * as THREE from 'three';
import { U, origin } from './shared.js';
import { clamp } from '../sim/noise.js';

const SHELLS = 10, SPARKS = 260, GOLD = [1, 0.62, 0.22], COLOURS = [[1, 0.16, 0.10], [0.2, 0.9, 0.35], [0.25, 0.45, 1], [1, 0.75, 0.25], [0.95, 0.25, 0.85], [0.75, 0.9, 1], GOLD];
export function createFireworks({ centre, emit }) {
  const group = new THREE.Group(), n = SHELLS * SPARKS, dir = new Float32Array(n * 3), id = new Float32Array(n * 2), rand = () => Math.random(); group.name = 'fireworks';
  for (let i = 0; i < n; i++) { const k = (i % SPARKS + 0.5) / SPARKS, y = 1 - 2 * k, a = i * 2.39996, q = Math.sqrt(1 - y * y); dir.set([Math.cos(a) * q, y, Math.sin(a) * q], i * 3); id.set([Math.floor(i / SPARKS), Math.random()], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aId', new THREE.BufferAttribute(id, 2));
  const arr = () => ({ value: Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 0, 0, 0)) }), at = arr(), look = arr(), form = arr(), shared = { uAt: at, uLook: look, uForm: form, uPx: { value: 900 }, uShift: { value: new THREE.Vector2() } };
  // uAt: where it bursts, and its age in seconds (negative while it climbs). uLook: colour, size of the burst. uForm: kind, twinkle, climb time.
  const mat = flip => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...shared, uTime: U.uTime, uFlip: { value: flip } },
    vertexShader: `uniform vec4 uAt[${SHELLS}],uLook[${SHELLS}],uForm[${SHELLS}];uniform float uTime,uPx,uFlip;uniform vec2 uShift;attribute vec2 aId;varying vec3 vC;
     void main(){int s=int(aId.x+.5);vec4 A=uAt[s],L=uLook[s],F=uForm[s];float t=A.w,r=aId.y;vec3 p=vec3(A.x+uShift.x,A.y,A.z+uShift.y);float a=0.,size=1.;vec3 c=L.rgb;
      if(F.z<=0.){}else if(t<0.){float k=clamp(1.+t/F.z,0.,1.);if(r<.12){float back=r*2.2*(1.-k*.4);p.y=mix(4.,A.y,1.-(1.-k)*(1.-k))-back*22.*(1.-k)-back*3.;p.x+=sin(k*9.+r*50.)*.5*back;a=.55*(1.-r*7.);c=vec3(1.,.66,.32);size=.7;}}
      else{float life=F.x>1.5?3.6:2.5;vec3 d=position;if(F.x>.5&&F.x<1.5){float h=length(d.xz);d=normalize(vec3(d.x,d.y*.10,d.z));}else if(F.x>2.5)d=normalize(d+vec3(0.,.35,0.))*(.35+.65*r);else d*=.86+.18*r;float drag=F.x>1.5?1.25:1.7;p+=d*L.w*(1.-exp(-drag*t))/.9;p.y-=(F.x>1.5?4.6:2.6)*t*t*.55;float k=t/life;a=k<1.?pow(1.-k,1.4)*(1.+7.*exp(-t*11.)):0.;if(k>.45)a*=mix(1.,step(.45,fract(uTime*(7.+9.*r)+r*31.)),F.y);c=mix(c,vec3(1.,.55,.22),smoothstep(.45,1.,k)*.55);c=mix(vec3(1.,.95,.85),c,smoothstep(0.,.22,t));}
      if(uFlip>0.){float up=cameraPosition.y/(cameraPosition.y+max(p.y,.1));vec3 m=mix(cameraPosition,vec3(p.x,-p.y,p.z),up);m.x+=sin(uTime*1.9+m.z*.35+r*9.)*.012*length(m-cameraPosition);m.y=.8;p=m;a*=.30*smoothstep(20.,260.,length(m-cameraPosition))+.03;size*=1.1;}
      vec4 q=viewMatrix*vec4(p,1.);float dd=max(-q.z,1.);float px=1.05*size*uPx/(uFlip>0.?dd*1.4:dd);a*=min(1.,px/1.7)*1.0;vC=c*a*4.2;gl_PointSize=a>.002?clamp(px,1.8,26.):0.;gl_Position=a>.002?projectionMatrix*q:vec4(2.,2.,2.,1.);}`,
    fragmentShader: 'varying vec3 vC;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;gl_FragColor=vec4(vC*(exp(-d*4.)*(1.-d)*1.4+exp(-d*30.)*3.),1.);}' });
  const up = new THREE.Points(g, mat(0)), down = new THREE.Points(g, mat(1)); up.frustumCulled = down.frustumCulled = false; up.renderOrder = 969; down.renderOrder = 956; group.add(up, down); group.visible = false;
  const shells = Array.from({ length: SHELLS }, () => ({ live: false, t: 0, burst: false })); let next = 0, wait = 4, show = 0, rest = 6 + rand() * 20, flash = 0; const tint = new THREE.Color(1, 1, 1);
  function launch(x = (rand() - 0.5) * 120, z = (rand() - 0.5) * 120, big = rand() < 0.18) {
    const i = next; next = (next + 1) % SHELLS; const c = COLOURS[Math.floor(rand() * COLOURS.length)], climb = 1.5 + rand() * 0.8, s = shells[i], kind = big ? 2 : [0, 0, 0, 1, 3][Math.floor(rand() * 5)], size = big ? 95 + rand() * 30 : 46 + rand() * 26, y = big ? 175 + rand() * 45 : 95 + rand() * 75; Object.assign(s, { live: true, t: -climb, burst: false, big, x: centre.x + x, y, z: centre.z + z, c });
    at.value[i].set(s.x, y, s.z, -climb); look.value[i].set(...(kind === 2 ? GOLD : c), size); form.value[i].set(kind, rand() < 0.45 ? 1 : 0, climb, 0); emit('launch', { x: s.x, y: 8, z: s.z });
  }
  /** night 0..1; far: metres from the pier. Returns the light it throws, 0..1. */
  function update(dt, night, storm, far, px) {
    const on = night > 0.35 && storm < 0.5 && far < 4500; flash = Math.max(0, flash - dt * 3.2); shared.uPx.value = px;
    if (on) { if (show > 0) { show -= dt; wait -= dt; if (wait <= 0) { launch(); if (rand() < 0.3) launch(); wait = show < 6 ? 0.25 + rand() * 0.35 : 0.5 + rand() ** 2 * 2.6; } if (show <= 0) rest = 25 + rand() * 80; } else { rest -= dt; if (rest <= 0) { show = 25 + rand() * 45; wait = 0; } } }
    let live = 0; shells.forEach((s, i) => { if (!s.live) return; s.t += dt; at.value[i].w = s.t; if (s.t >= 0 && !s.burst) { s.burst = true; flash = Math.min(1, flash + (s.big ? 0.9 : 0.5)); tint.setRGB(...s.c).lerp(new THREE.Color(1, 0.9, 0.75), 0.45); emit('burst', { x: s.x, y: s.y, z: s.z, big: s.big }); } if (s.t > 3.8) { s.live = false; form.value[i].z = 0; } else live++; });
    group.visible = live > 0; shared.uShift.value.set(-origin.x, -origin.z); return flash * clamp(1.6 - far / 1100, 0.08, 1);
  }
  return { group, update, launch, tint, move(to) { centre = to; }, begin() { show = 40; wait = 0; }, get showing() { return show > 0; }, dispose() { g.dispose(); up.material.dispose(); down.material.dispose(); } };
}
