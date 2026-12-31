// Sky, sun, moon, clouds and image-based light, all from one physical model.
// A small sky-view table is ray-marched when the sun moves; the dome, the
// distance haze and the reflections all read it, so they always agree.
import * as THREE from 'three';
import { U, SAFE_STEP, COMMON, SKY_LOOKUP, FULLSCREEN, fullscreen, pass, LITE } from './shared.js';
import { clamp, lerp, smoothstep } from '../sim/noise.js';

const RAY = [5.802e-3, 13.558e-3, 33.1e-3], OZ = [0.65e-3, 1.881e-3, 0.085e-3], RG = 6360, RT = 6460;
export const SUN_POWER = 20, MOON_POWER = 0.19;

/** Sunlight surviving the atmosphere to sea level, per channel. */
export function transmittance(elevationSin, haze = 1) {
  const od = [0, 0, 0], r = RG + 0.05, mu = Math.max(elevationSin, -0.045);
  const b = r * mu, len = -b + Math.sqrt(Math.max(0, b * b + RT * RT - r * r)), n = 40;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) ** 2 * len, t1 = ((i + 1) / n) ** 2 * len, t = (t0 + t1) / 2, dt = t1 - t0;
    const h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG);
    const dr = Math.exp(-h / 8), dm = Math.exp(-h / 1.2) * haze, dz = Math.max(0, 1 - Math.abs(h - 25) / 15);
    for (let c = 0; c < 3; c++) od[c] += (RAY[c] * dr + 4.44e-3 * dm + OZ[c] * dz) * dt;
  }
  const fade = smoothstep(-0.05, 0.012, elevationSin);
  return od.map(v => Math.exp(-v) * fade);
}

const LUT = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform vec3 uSunDir,uMoonDir; uniform float uHaze,uMoon;
const vec3 RAY=vec3(5.802e-3,13.558e-3,33.1e-3),OZ=vec3(.65e-3,1.881e-3,.085e-3); const float RG=6360.,RT=6460.;
float shell(vec3 p,vec3 d,float r){float b=dot(p,d),c=dot(p,p)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
float ground(vec3 p,vec3 d){float b=dot(p,d),c=dot(p,p)-RG*RG,h=b*b-c;return(h<0.||b>0.)?-1.:-b-sqrt(h);}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.2)*uHaze,max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 d){return RAY*d.x+4.44e-3*d.y+OZ*d.z;}
vec3 toLight(vec3 p,vec3 l){float r=length(p),mu=dot(p,l)/r;float hz=-sqrt(max(0.,1.-(RG/r)*(RG/r)));float vis=smoothstep(hz-.012,hz+.012,mu);if(vis<=0.)return vec3(0.);
 float len=shell(p,l,RT);vec3 od=vec3(0.);for(int i=0;i<8;i++){float a=float(i)/8.,b=float(i+1)/8.;a*=a;b*=b;vec3 q=p+l*len*(a+b)*.5;od+=ext(dens(max(0.,length(q)-RG)))*len*(b-a);}return exp(-od)*vis;}
vec3 march(vec3 d,vec3 l,float power){vec3 p=vec3(0.,RG+.06,0.);float g=ground(p,d),len=g>0.?g:shell(p,d,RT);float mu=dot(d,l);
 float pr=.0596831*(1.+mu*mu),gg=.78,k=1.+gg*gg-2.*gg*mu,pm=.0795775*(1.-gg*gg)/(k*sqrt(k));vec3 T=vec3(1.),L=vec3(0.);
 for(int i=0;i<28;i++){float a=float(i)/28.,b=float(i+1)/28.;a*=a;b*=b;vec3 q=p+d*len*(a+b)*.5;float dt=len*(b-a),h=max(0.,length(q)-RG);vec3 n=dens(h),e=ext(n),s=toLight(q,l);
  float up=dot(normalize(q),l);vec3 ms=vec3(.62,.8,1.)*.040*smoothstep(-.22,.35,up);
  vec3 S=s*(RAY*n.x*pr+3.996e-3*n.y*pm)+ms*(RAY*n.x+3.996e-3*n.y);vec3 st=exp(-e*dt);L+=T*(S-S*st)/max(e,1e-7);T*=st;}
 return L*power;}
void main(){float az=(vUv.x-.5)*6.2831853,v=vUv.y*2.-1.;float el=sign(v)*v*v*1.5707963;vec3 d=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el));
 if(d.y<0.)d=normalize(vec3(d.x,-d.y*.06,d.z)); // below the horizon: haze colour, for fog
 vec3 c=march(d,uSunDir,${SUN_POWER.toFixed(1)}); if(uMoon>0.)c+=march(d,uMoonDir,uMoon); o=vec4(c+vec3(.0011,.0016,.003),1.);}`;

export const CLOUDS = /* glsl */`
float cloudShape(vec2 p){vec2 w=uWind*uTime*.0009;float a=texture(uNoise,p*.021+w).r,b=texture(uNoise,p*.083+w*1.7+.3).b,c=texture(uNoise,p*.31+w*2.4).g;return a*.62+b*.27+c*.13;}
// No early exit below the horizon: with one, Direct3D warns (X3595) about the texture reads in the loop. It is cleared at the end
// instead. Giving the reads their slopes silences it too, but costs a third more on an Intel HD 530.
vec4 clouds(vec3 d,vec3 sky){float up=step(.004,d.y);d.y=max(d.y,.004);
 float t=1.7/(d.y+.055);vec2 p=d.xz*t;float cut=mix(.72,.34,uCloud);float n=cloudShape(p);float dn=smoothstep(cut,cut+.24,n);
 vec2 cp=d.xz*(5.2/(d.y+.12));float ci=smoothstep(.42,.95,texture(uNoise,vec2(cp.x*.013+cp.y*.009,cp.y*.019-cp.x*.008)+uWind*uTime*.0004).r*.75+texture(uNoise,cp*.05).g*.3)*.34;
 vec3 l=uKeyDir;vec2 sd=normalize(l.xz+1e-4)*min(2.2,length(l.xz)/max(l.y,.12));float sh=0.;for(int i=1;i<4;i++)sh+=smoothstep(cut,cut+.3,cloudShape(p+sd*float(i)*.16));
 float mu=max(dot(d,l),0.);float lit=exp(-sh*.95)*(1.-.45*dn)+.10;float silver=pow(mu,14.)*(1.-dn)*2.6+pow(mu,3.)*.35;
 vec3 col=uKeyColor*(lit*(.17+silver*.20))+uAmbient*(.55+.25*(1.-dn));
 vec3 cc=uKeyColor*(.10+pow(mu,6.)*.22)+uAmbient*.5;
 float a=dn*.96;vec3 rgb=mix(cc,col,a);a=1.-(1.-a)*(1.-ci);float hz=smoothstep(.0,.20,d.y);a*=hz*mix(1.,.72,uNight)*up;return vec4(mix(sky,rgb,smoothstep(.0,.26,d.y)),a);}
`;

const DOME = /* glsl */`
precision highp float; in vec3 vDir; out vec4 o; uniform vec3 uMoonDir; uniform float uEnv;
${SAFE_STEP}${COMMON}${SKY_LOOKUP}${CLOUDS}
#ifdef LITE
#define NOISE(p) textureLod(uNoise,p,1.) // stars, moon, storm and lightning are inside conditions: see post.js on Direct3D
#else
#define NOISE(p) texture(uNoise,p)
#endif
#ifdef LITE
uniform sampler2D tClouds;
vec4 cloudsKept(vec3 d){d.y=max(d.y,0.);d=normalize(d);return textureLod(tClouds,d.xz/(1.+d.y)*.5+.5,0.);}
#endif
float h3(vec3 p){p=fract(p*vec3(443.897,441.423,437.195));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
vec3 stars(vec3 d){d=normalize(vec3(d.x,d.y*.86+d.z*.5,d.z*.86-d.y*.5));vec3 c=vec3(0.);for(int i=0;i<2;i++){float k=i==0?95.:210.;vec3 g=floor(d*k),f=fract(d*k)-.5;float r=h3(g+float(i)*7.);if(r>.987){vec3 j=(vec3(h3(g+1.),h3(g+2.),h3(g+3.))-.5)*.5;float s=smoothstep(.16,.0,length(f-j));float m=pow(h3(g+4.),5.)*1.4+.12;c+=s*m*mix(vec3(1.,.78,.6),vec3(.7,.84,1.),h3(g+5.));}}
 float band=exp(-pow(dot(d,normalize(vec3(.5,.35,-.6)))*3.2,2.));
 // Measured along the Milky Way and across it. Measured round the zenith it was pinched there into long streaks. The turn
 // (whole repeats of the texture, so it closes) meets itself straight down, out of sight.
 vec2 q=vec2(atan(dot(d,vec3(.565,.414,.713)),dot(d,vec3(-.582,.813,-.011)))/6.2831853,dot(d,vec3(.584,.409,-.701)));c+=band*vec3(.020,.022,.034)*(NOISE(q*vec2(4.,.7)).r*1.8*smoothstep(.2,.8,NOISE(q*vec2(12.,1.9)+.2).g));return c;}
void main(){vec3 d=normalize(vDir);vec3 sky=skyLookup(vec3(d.x,max(d.y,.0),d.z));vec3 c=sky;
 if(uNight>.02&&uEnv<.5)c+=stars(d)*uNight*(1.-uOver)*smoothstep(-.02,.25,d.y)*.9;
 float mu=dot(d,uSunDir);if(uEnv<.5){float disc=smoothstep(.99994,.99997,mu);c+=uSunColor*disc*26.*pow(1.-uOver,2.)*smoothstep(-.01,.0,d.y);
  float mm=dot(d,uMoonDir);if(mm>.9994&&uNight>.02){vec3 r=normalize(cross(uMoonDir,vec3(0,1,0))),u=cross(r,uMoonDir);vec2 q=vec2(dot(d,r),dot(d,u))/.0205;float rr=dot(q,q);if(rr<1.){float lim=sqrt(1.-rr);float mar=NOISE(q*.13+.37).r;c=mix(c,vec3(.95,.93,.86)*(.55+.45*lim)*mix(.45,1.1,smoothstep(.35,.62,mar)),smoothstep(1.,.93,rr)*uNight);}}
  c+=vec3(.5,.6,.8)*uNight*(pow(max(mm,0.),900.)*.10+pow(max(mm,0.),40.)*.012);}
 c+=uSunColor*(pow(max(mu,0.),420.)*.55+pow(max(mu,0.),36.)*.03)*step(uEnv,.5);
 
#ifdef LITE
 vec4 k=uEnv>.5?clouds(d,sky):cloudsKept(d);
#else
 vec4 k=clouds(d,sky);
#endif
 k.rgb*=mix(1.,.55+.75*k.a,uOver);c=mix(c,k.rgb,k.a*mix(1.,.62,uOver));
 if(uOver>.01&&d.y>0.){vec2 q=d.xz/(d.y+.16);vec2 w=uWind*uTime*.0016;float s=NOISE(q*.045+w).r*.6+NOISE(q*.13+w*1.8).g*.28+NOISE(q*.41+w*2.6).b*.12;float belly=smoothstep(.28,.74,s);c*=mix(1.,mix(.52,1.42,belly),uOver*smoothstep(.0,.22,d.y));}
 if(uFlash>.004&&uEnv<.5&&d.y>0.){float az=atan(d.x,d.z)-uBolt.x;az=atan(sin(az),cos(az));float h=clamp(d.y/.42,0.,1.);float jag=(NOISE(vec2(h*.55+uBolt.y,.31)).r-.5)*.34+(NOISE(vec2(h*2.7+uBolt.y,.77)).g-.5)*.09;float x=abs(az-jag);float br=abs(az-jag-(h<.55?(.55-h)*.35*(NOISE(vec2(h*1.3-uBolt.y,.1)).r-.2):9.));float bolt=(exp(-x*900.)+exp(-x*70.)*.16+(exp(-br*1200.)*.6))*smoothstep(1.,.75,h);c+=vec3(.75,.85,1.)*bolt*uFlash*mix(22.,5.5,uNight);c+=vec3(.5,.62,1.)*uFlash*exp(-abs(az)*1.6)*k.a*mix(1.,.16,uNight);}
 if(uEnv>.5){float g=smoothstep(.015,-.03,d.y);vec3 land=(uAmbient*.9+uKeyColor*max(uKeyDir.y,0.)*.32)*vec3(.115,.105,.06);vec3 sea=sky*.45;c=mix(c,mix(sea,land,smoothstep(-.35,.25,d.x)),g);
  float hill=.05+.10*smoothstep(-.1,.8,d.x);c=mix(c,mix(land*1.2,sky,.45),smoothstep(hill,hill-.03,d.y)*smoothstep(-.02,.0,d.y)*smoothstep(-.15,.25,d.x));c=min(c,vec3(30.));}
 o=vec4(max(c,0.),1.);}`;

// Lite keeps the clouds of the whole sky in one picture and paints it afresh a sixteenth a frame: they drift so slowly that it cannot be seen.
const KEEP = 704, STRIPS = 16, KEPT = `precision highp float; in vec2 vUv; out vec4 o;
${SAFE_STEP}${COMMON}${SKY_LOOKUP}${CLOUDS}
void main(){vec2 p=vUv*2.-1.;float r=dot(p,p);if(r>1.02){o=vec4(0.);return;}vec3 d=normalize(vec3(2.*p.x,max(1.-r,0.),2.*p.y));o=clouds(d,skyLookup(d));}`;

export function createAtmosphere(renderer) {
  const kept = { target: null, at: 0 }, tClouds = { value: null }, keptPass = pass(KEPT, { ...U });
  /** Once a frame on Lite. */
  function keepClouds() {
    if (!LITE.on) return; const first = !kept.target; if (first) { kept.target = new THREE.WebGLRenderTarget(KEEP, KEEP, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); tClouds.value = kept.target.texture; }
    const t = kept.target; t.scissorTest = !first; if (!first) t.scissor.set(0, kept.at * KEEP / STRIPS, KEEP, KEEP / STRIPS); kept.at = (kept.at + 1) % STRIPS; fullscreen(renderer, keptPass, t);
  }
  const lut = new THREE.WebGLRenderTarget(256, 160, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
  U.uSky.value = lut.texture;
  const uMoonDir = { value: new THREE.Vector3() }, uMoon = { value: 0 };
  const lutPass = pass(LUT, { uSunDir: U.uSunDir, uHaze: U.uHaze, uMoonDir, uMoon });
  const domeMat = env => new THREE.ShaderMaterial({
    onBeforeCompile: shader => { if (LITE.on) shader.fragmentShader = `#define LITE\n${shader.fragmentShader}`; }, customProgramCacheKey: () => (LITE.on ? 'zd-sky-lite' : 'zd-sky'),
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: false, depthTest: !env, toneMapped: false, uniforms: { ...U, tClouds, uMoonDir, uEnv: { value: env ? 1 : 0 } }, fragmentShader: DOME,
    vertexShader: env ? 'out vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
      : 'out vec3 vDir;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;vec4 v=inverse(projectionMatrix)*vec4(q,1.,1.);vDir=(inverse(viewMatrix)*vec4(v.xyz/v.w,0.)).xyz;gl_Position=vec4(q,.9999999,1.);}',
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const dome = new THREE.Mesh(g, domeMat(false)); dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'sky';
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), domeMat(true)));
  const greyColor = new THREE.Color(), pmrem = new THREE.PMREMGenerator(renderer); let envTarget = null;
  const state = { hour: 17.2, exposure: 1, sunColor: new THREE.Color(), dome, key: 'sun', envTexture: null };

  const weather = { over: 0, cloud: 0.3 };
  /** hour 0–24. The sun rises over the hills and sets into the sea ahead. */
  function setTime(hour) {
    state.hour = ((hour % 24) + 24) % 24;
    const a = (state.hour - 6) / 12 * Math.PI, e = Math.sin(a) * 1.02, c = Math.cos(a);
    const swing = 0.55; // sunset ahead and to the right of the road
    const dir = U.uSunDir.value.set(c, 0, 0.5 - swing * c * 0.55 + 0.35 * Math.max(0, Math.sin(a))).normalize().multiplyScalar(Math.cos(e)).setY(Math.sin(e)).normalize();
    const T = transmittance(dir.y, U.uHaze.value);
    state.sunColor.setRGB(...T); U.uSunColor.value.setRGB(T[0] * SUN_POWER, T[1] * SUN_POWER, T[2] * SUN_POWER);
    const night = smoothstep(0.02, -0.17, dir.y); U.uNight.value = night;
    // A high, slow moon so night scenes always have a key light over the sea.
    const m = (state.hour < 12 ? state.hour + 24 : state.hour) - 24; // -6..6 through the night
    uMoonDir.value.set(-0.72 - 0.05 * m, 0.52 - 0.02 * m * m * 0.4, 0.62 - 0.06 * m).normalize();
    uMoon.value = MOON_POWER * night;
    const useMoon = dir.y < -0.045; state.key = useMoon ? 'moon' : 'sun';
    U.uKeyDir.value.copy(useMoon ? uMoonDir.value : dir); if (!useMoon) U.uKeyDir.value.y = Math.max(U.uKeyDir.value.y, 0.02);
    if (useMoon) U.uKeyColor.value.setRGB(0.62, 0.76, 1).multiplyScalar(uMoon.value * smoothstep(-0.045, -0.12, dir.y)); else U.uKeyColor.value.copy(U.uSunColor.value);
    const day = smoothstep(-0.09, 0.3, dir.y), zen = lerp(0.006, 1, smoothstep(-0.16, 0.35, dir.y) ** 1.6);
    const warm = Math.exp(-(((dir.y - 0.02) / 0.13) ** 2));
    U.uAmbient.value.setRGB(0.95 * zen + 0.16 * warm + 0.010, 1.4 * zen + 0.10 * warm + 0.015, 2.2 * zen + 0.10 * warm + 0.028);
    // Exposure curve: eyes adapt, but dusk should still feel like dusk.
    const el = Math.asin(clamp(dir.y, -1, 1));
    state.exposure = el > 0.3 ? 0.47 : el > 0 ? lerp(1.35, 0.47, smoothstep(0, 0.3, el)) : lerp(1.35, 4.4, smoothstep(0, -0.22, el)) + 2.6 * Math.exp(-(((el + 0.11) / 0.055) ** 2));
    // Cloud takes the sun away and leaves flat grey light; eyes open up a little.
    const o = weather.over, amb = U.uAmbient.value, grey = (amb.r * 0.3 + amb.g * 0.5 + amb.b * 0.2) * (0.80 + 0.45 * warm); amb.lerp(greyColor.setRGB(grey * 0.93, grey, grey * 1.07), o * 0.92); U.uKeyColor.value.multiplyScalar((1 - o) ** 1.5 * 0.97 + 0.03 - 0.018 * o); U.uSunColor.value.multiplyScalar(1 - 0.985 * o); state.exposure *= 1 + o * lerp(0.38, 0.5, smoothstep(-0.1, 0.15, dir.y));
    U.uOver.value = o; U.uCloud.value = weather.cloud; state.day = day * (1 - o * 0.6); state.elevation = el;
  }
  function refresh() { fullscreen(renderer, lutPass, lut); }
  function updateEnv(scene) {
    const next = pmrem.fromScene(envScene, 0, 0.1, 50, { size: 128 });
    envTarget?.dispose(); envTarget = next; state.envTexture = next.texture; scene.environment = next.texture;
  }
  function dispose() { kept.target?.dispose(); keptPass.dispose(); lut.dispose(); envTarget?.dispose(); pmrem.dispose(); dome.material.dispose(); g.dispose(); envScene.children[0].geometry.dispose(); envScene.children[0].material.dispose(); lutPass.dispose(); }
  return Object.assign(state, { weather, setTime, refresh, keepClouds, keptPass, updateEnv, dispose, moonDir: uMoonDir.value });
}
export { FULLSCREEN };
